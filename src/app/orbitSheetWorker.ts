/**
 * The hybrid sheet build in a background worker. Every worker samples its
 * share of the coarse rows. The first one leads: it takes the others' rows,
 * builds the sheets and posts them, then finds the band and cloud sites and
 * posts those. While it works it says so, so a silent worker is a dead one.
 */
import {
  createSheetBuild,
  sheetRowsTransfer,
  sheetScansTransfer,
  sheetStageMessage,
  type SheetBuild,
  type SheetRows,
  type SheetWorkerReply,
  type SheetWorkerRequest,
} from "./orbitSheets.ts";

const scope = globalThis as unknown as {
  onmessage: ((event: MessageEvent<SheetWorkerRequest>) => void) | null;
  postMessage(message: SheetWorkerReply, transfer?: Transferable[]): void;
};

/** Longest stretch of work between two signs of life. */
const BEAT_MS = 250;

let build: SheetBuild | null = null;
let owed = 0;
const parts: SheetRows[] = [];
let lastBeat = 0;

function beat(): void {
  const now = performance.now();
  if (now - lastBeat < BEAT_MS) return;
  lastBeat = now;
  scope.postMessage({ kind: "alive" });
}

function lead(): void {
  if (!build || parts.length < owed) return;
  const leading = build;
  build = null;
  leading.adoptRows(parts);
  let stage = leading.runSheets(BEAT_MS);
  while (!stage) {
    beat();
    stage = leading.runSheets(BEAT_MS);
  }
  const message = sheetStageMessage(stage);
  scope.postMessage({ kind: "sheets", stage: message.stage }, message.transfer);
  let scans = leading.runScans(BEAT_MS);
  while (!scans) {
    beat();
    scans = leading.runScans(BEAT_MS);
  }
  scope.postMessage({ kind: "scans", scans }, sheetScansTransfer(scans));
}

scope.onmessage = ({ data }) => {
  if (data.kind === "rows") {
    parts.push(data.rows);
    lead();
    return;
  }
  const { job, index, count } = data;
  const mine = createSheetBuild(job);
  mine.sampleRows(index, count, beat);
  if (index > 0) {
    const rows = mine.packRows(index, count);
    scope.postMessage({ kind: "rows", rows }, sheetRowsTransfer(rows));
    return;
  }
  build = mine;
  owed = count - 1;
  lead();
};
