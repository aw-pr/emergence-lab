/**
 * Long work written as a generator, so the same code can run a few
 * milliseconds per animation frame or straight through.
 *
 * "chunk" means more work can follow at once; "frame" means nothing useful
 * can happen before the next frame (the GPU is busy). A step function must
 * never yield "frame" in a loop once `pace.sync` is true.
 */
export type PacedStep = "chunk" | "frame";
export type PacedSteps<T = void> = Generator<PacedStep, T, void>;

export interface BuildPace {
  /** Run straight through: no waiting on fences or frames. */
  sync: boolean;
  /** The frames presented while the work runs; absent when nothing times them. */
  frames?: FramePulse;
  /** The GPU tile size the work has settled on, carried from one sampling call to the next. */
  tile?: TilePacing;
  /** Share of the longest sampling batch submitted, 0 to 1. */
  progress?: number;
  /** Nothing is on show yet, so late frames do not matter. */
  eager?: boolean;
}

export const syncPace = (): BuildPace => ({ sync: true });

export function runSteps<T>(steps: PacedSteps<T>): T {
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}

/** Call `body` over [0, total) in ranges of `size`, pausing between them. */
export function* chunked(
  total: number,
  size: number,
  body: (from: number, to: number) => void,
): PacedSteps {
  for (let from = 0; from < total; from += size) {
    body(from, Math.min(total, from + size));
    yield "chunk";
  }
}

/** Shortest frame interval taken as the page's steady one, 120 Hz. */
const LEAST_FRAME_MS = 8;
const PULSE_BASELINE_FRAMES = 31;
const PULSE_KEPT_FRAMES = 64;

/**
 * The intervals between the frames a page presents. The steady interval is
 * the median of the last frames, which one slow frame cannot move.
 */
export class FramePulse {
  private readonly intervals: number[] = [];
  private frames = 0;

  /** Frames recorded so far; a mark to hand back to `worstSince`. */
  get count(): number {
    return this.frames;
  }

  record(intervalMs: number): void {
    this.frames += 1;
    this.intervals.push(intervalMs);
    if (this.intervals.length > PULSE_KEPT_FRAMES) this.intervals.shift();
  }

  get baselineMs(): number {
    const recent = this.intervals.slice(-PULSE_BASELINE_FRAMES).sort((a, b) => a - b);
    if (recent.length === 0) return 1000 / 60;
    return Math.max(LEAST_FRAME_MS, recent[recent.length >> 1]);
  }

  /** The longest interval among the frames recorded after `mark`; 0 when there are none. */
  worstSince(mark: number): number {
    const fresh = Math.min(this.intervals.length, Math.max(0, this.frames - mark));
    let worst = 0;
    for (let index = this.intervals.length - fresh; index < this.intervals.length; index += 1) {
      worst = Math.max(worst, this.intervals[index]);
    }
    return worst;
  }
}

/** GPU work in one sampling tile, in cell iterations, and how fast it is being raised. */
export interface TilePacing {
  work: number;
  growth: number;
  /** Tiles in a row whose flight saw a late frame. */
  lateTiles: number;
}

export interface TileFlight {
  /** The work the tile carried. */
  work: number;
  /** From its submission until it was back. */
  flightMs: number;
  /** The longest frame interval while it was in flight; 0 when no frame fell in it. */
  worstFrameMs: number;
  /** The page's steady frame interval. */
  baselineMs: number;
}

/**
 * A tile is looked for once a frame, so its flight comes in whole frames: one
 * still out after three of them was too large.
 */
const TILE_SLOW_FRAMES = 3.5;
/** A tile back within two, beside frames on time, leaves room for more. */
const TILE_QUICK_FRAMES = 2.6;
const FRAME_LATE = 1.4;
const FRAME_ON_TIME = 1.25;
const TILE_SHRINK = 0.6;
const TILE_FIRST_GROWTH = 1.5;
const TILE_LATER_GROWTH = 1.15;

export const firstTilePacing = (work: number): TilePacing =>
  ({ work, growth: TILE_FIRST_GROWTH, lateTiles: 0 });

/**
 * Size the next tile from the one that just came back. Only the tile's own
 * cost shrinks it: it was slow to come back, or frames were late while it was
 * in flight for a second tile running. A late frame beside a tile that was
 * back promptly is something else's doing and changes nothing. Tiles grow
 * quickly until the first shrink and edge up afterwards.
 */
export function paceTile(
  pacing: TilePacing,
  flight: TileFlight,
  leastWork: number,
  mostWork: number,
): void {
  const slow = flight.flightMs > TILE_SLOW_FRAMES * flight.baselineMs;
  const late = flight.worstFrameMs > FRAME_LATE * flight.baselineMs;
  pacing.lateTiles = late ? pacing.lateTiles + 1 : 0;
  if (slow || pacing.lateTiles >= 2) {
    pacing.work = Math.max(leastWork, Math.floor(flight.work * TILE_SHRINK));
    pacing.growth = TILE_LATER_GROWTH;
    pacing.lateTiles = 0;
  } else if (
    !late &&
    flight.flightMs < TILE_QUICK_FRAMES * flight.baselineMs &&
    flight.worstFrameMs < FRAME_ON_TIME * flight.baselineMs
  ) {
    pacing.work = Math.min(mostWork, Math.ceil(flight.work * pacing.growth));
  }
}

/** Longest a slice holds the main thread, so a frame that falls due waits no longer. */
const SLICE_MS = 5;
/** Longest wait for a frame before GPU work is looked at anyway. */
const FRAME_WAIT_MS = 34;

/** What a paced run asks of the page; a test drives one by hand. */
export interface PacedClock {
  now(): number;
  requestFrame(run: () => void): number;
  cancelFrame(handle: number): void;
  setTimer(run: () => void, ms: number): number;
  clearTimer(handle: number): void;
  /** Run after the browser has had its turn, without a timer's clamp. */
  queue(run: () => void): void;
}

let pageClock: PacedClock | null = null;
function clockOfPage(): PacedClock {
  if (pageClock) return pageClock;
  const tasks: Array<() => void> = [];
  const channel = new MessageChannel();
  channel.port1.onmessage = () => tasks.shift()?.();
  pageClock = {
    now: () => performance.now(),
    requestFrame: (run) => requestAnimationFrame(run),
    cancelFrame: (handle) => cancelAnimationFrame(handle),
    setTimer: (run, ms) => window.setTimeout(run, ms),
    clearTimer: (handle) => window.clearTimeout(handle),
    queue: (run) => {
      tasks.push(run);
      channel.port2.postMessage(0);
    },
  };
  return pageClock;
}

/**
 * Runs steps in short slices between frames. CPU steps follow one another as
 * fast as the browser hands the thread back; a step waiting on the GPU looks
 * again at the next frame, or after a short time when frames are slow, so a
 * page slowed by something else does not slow the work with it. A step that
 * throws ends the run: nothing more is scheduled and `failed` is told why.
 */
export class PacedRun {
  private handle: number | null = null;
  private timer: number | null = null;
  private ticket = 0;
  private last: number | null = null;
  private watch: number | null = null;
  private ended = false;
  private readonly steps: PacedSteps;
  private readonly pace: BuildPace;
  private readonly isCurrent: () => boolean;
  private readonly failed: (error: unknown) => void;
  private readonly clock: PacedClock;

  constructor(
    steps: PacedSteps,
    pace: BuildPace,
    isCurrent: () => boolean,
    failed: (error: unknown) => void,
    clock: PacedClock = clockOfPage(),
  ) {
    this.steps = steps;
    this.pace = pace;
    this.isCurrent = isCurrent;
    this.failed = failed;
    this.clock = clock;
    pace.frames ??= new FramePulse();
    this.measure();
    this.awaitFrame();
  }

  get running(): boolean {
    return !this.ended;
  }

  /** Drop the remaining steps; their `finally` blocks release what they hold. */
  cancel(): void {
    if (this.ended) return;
    this.end();
    this.steps.return();
  }

  /**
   * Run the remaining steps now; false when there are none. A step that
   * throws ends the run and is reported as it would be from a slice.
   */
  finish(): boolean {
    if (this.ended) return false;
    if (!this.isCurrent()) {
      this.cancel();
      return false;
    }
    this.pace.sync = true;
    this.end();
    try {
      runSteps(this.steps);
    } catch (error) {
      this.failed(error);
    }
    return true;
  }

  private end(): void {
    this.ended = true;
    this.unschedule();
    if (this.watch !== null) this.clock.cancelFrame(this.watch);
    this.watch = null;
  }

  private unschedule(): void {
    this.ticket += 1;
    if (this.handle !== null) this.clock.cancelFrame(this.handle);
    if (this.timer !== null) this.clock.clearTimer(this.timer);
    this.handle = null;
    this.timer = null;
  }

  /** Follow the page's frame interval for as long as the work runs. */
  private measure(): void {
    this.watch = this.clock.requestFrame(() => {
      this.watch = null;
      const now = this.clock.now();
      if (this.last !== null) this.pace.frames?.record(now - this.last);
      this.last = now;
      if (!this.ended) this.measure();
    });
  }

  private awaitFrame(): void {
    this.unschedule();
    this.handle = this.clock.requestFrame(() => this.slice());
    this.timer = this.clock.setTimer(() => this.slice(), FRAME_WAIT_MS);
  }

  private slice(): void {
    this.unschedule();
    if (this.ended) return;
    if (!this.isCurrent()) {
      this.cancel();
      return;
    }
    const start = this.clock.now();
    do {
      let step: IteratorResult<PacedStep, void>;
      try {
        step = this.steps.next();
      } catch (error) {
        this.end();
        this.failed(error);
        return;
      }
      if (step.done) {
        this.end();
        return;
      }
      if (step.value === "frame") {
        this.awaitFrame();
        return;
      }
    } while (this.clock.now() - start < SLICE_MS);
    const ticket = this.ticket;
    this.clock.queue(() => { if (ticket === this.ticket) this.slice(); });
  }
}
