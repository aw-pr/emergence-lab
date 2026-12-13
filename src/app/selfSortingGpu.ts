import {
  ALGOTYPE_OPTIONS, FROZEN_KIND_OPTIONS, IMMOVABLE, MOVABLE, REPEATED_DISTINCT_VALUES,
  VALUE_OPTIONS, clamp, enumIndex, nextRandomState, numberParam, seedFrom, seedRows,
} from "../sims/self-sorting-cells/model.ts";
import type { SimParams } from "./types.ts";
import { createProgram, mustCreate } from "./webglHelpers.ts";
import * as shaders from "./selfSortingShaders.ts";

type Target = {
  width: number;
  height: number;
  fbo: WebGLFramebuffer;
  texture: WebGLTexture;
  exchanges?: WebGLTexture;
};

export type SelfSortingGpu = ReturnType<typeof createSelfSortingGpu>;

export function createSelfSortingGpu(
  gl: WebGL2RenderingContext, width: number, height: number, params: SimParams,
) {
  if (!gl.getExtension("EXT_color_buffer_float")) throw new Error("Float targets unavailable");
  const programs: WebGLProgram[] = [];
  const textures: WebGLTexture[] = [];
  const framebuffers: WebGLFramebuffer[] = [];
  const vao = mustCreate(gl.createVertexArray(), "sorting vertex array");

  function destroy() {
    gl.deleteVertexArray(vao);
    for (const p of programs) gl.deleteProgram(p);
    for (const t of textures) gl.deleteTexture(t);
    for (const f of framebuffers) gl.deleteFramebuffer(f);
  }

  function restore() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE0);
  }

  function target(format: number, w = width, h = height, markSwaps = false): Target {
    const fbo = mustCreate(gl.createFramebuffer(), "sorting framebuffer");
    framebuffers.push(fbo);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    function attach(internal: number, index: number) {
      const tex = mustCreate(gl.createTexture(), "sorting texture");
      textures.push(tex);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, internal, w, h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + index, gl.TEXTURE_2D, tex, 0);
      return tex;
    }
    const texture = attach(format, 0);
    const exchanges = markSwaps ? attach(gl.R8, 1) : undefined;
    if (markSwaps) gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      throw new Error("Incomplete sorting framebuffer");
    }
    return { fbo, texture, width: w, height: h, exchanges };
  }

  function pass(fragment: string, inputs: string[], vertex = shaders.triangle) {
    const program = createProgram(gl, vertex, fragment);
    programs.push(program);
    gl.useProgram(program);
    const uniform = (name: string) => mustCreate(gl.getUniformLocation(program, name), name);
    inputs.forEach((name, i) => gl.uniform1i(uniform(name), i));
    function begin(out: Target, ...sources: WebGLTexture[]) {
      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.bindFramebuffer(gl.FRAMEBUFFER, out.fbo);
      gl.viewport(0, 0, out.width, out.height);
      for (let i = 0; i < sources.length; i++) {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, sources[i]);
      }
    }
    return { uniform, begin };
  }

  function draw() {
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function download(source: Target, data: Float32Array) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, source.fbo);
    gl.readPixels(0, 0, source.width, source.height, gl.RGBA, gl.FLOAT, data);
    restore();
  }

  try {
    gl.activeTexture(gl.TEXTURE0);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    const choice = enumIndex(params, "algotypes", ALGOTYPE_OPTIONS);
    const rules = ALGOTYPE_OPTIONS[choice];
    const insertion = rules === "all-three" || rules.includes("insertion");
    const selection = rules === "all-three" || rules.includes("selection");
    const repeated = enumIndex(params, "values", VALUE_OPTIONS);
    const kind = enumIndex(params, "frozenKind", FROZEN_KIND_OPTIONS);
    const size = width * height;
    let cells = target(gl.RGBA32F, width, height, true);
    let next = target(gl.RGBA32F, width, height, true);
    const proposals = target(gl.RG32F);
    const claims = selection ? target(gl.R32F) : null;
    const scans = insertion ? [target(gl.R32F), target(gl.R32F)] : null;
    const blocks = target(gl.RGBA32F, Math.ceil(width / shaders.tileSize));
    let history = target(gl.RGBA32F, 2);
    let nextHistory = target(gl.RGBA32F, 2);
    const display = target(gl.R32F);
    const rowData = new Float32Array(height * 8);
    const metrics = new Float32Array(5);
    const emptyClaims = new Float32Array([-1, 0, 0, 0]);
    let complete = false;
    let sampled = false;
    let view = 0;
    let rate = 0.25;

    const scan = scans && pass(shaders.scan, ["cells", "prefix"]);
    const stride = scan?.uniform("stride");
    const propose = pass(shaders.propose, ["cells", "prefix"]);
    const roundKey = propose.uniform("roundKey");
    const probability = propose.uniform("probability");
    gl.uniform1i(propose.uniform("insertion"), Number(insertion));
    const scatter = claims && pass(shaders.claim, ["proposals"], shaders.scatter);
    const gather = pass(shaders.gather, ["cells", "proposals", "claims"]);
    gl.uniform1i(gather.uniform("scattered"), Number(selection));
    const brush = pass(shaders.brush, ["cells"]);
    const impulse = brush.uniform("impulse");
    const tiles = pass(shaders.tiles, ["cells", "prefix", "exchanges"]);
    gl.uniform1i(tiles.uniform("insertion"), Number(insertion));
    const rows = pass(shaders.rows, ["blocks", "history"]);
    const initial = rows.uniform("initial");
    const present = pass(shaders.present, ["cells"]);
    const liveView = present.uniform("view");
    gl.uniform1f(present.uniform("span"), Math.max(1, (repeated ? REPEATED_DISTINCT_VALUES : width) - 1));

    function seed() {
      const values = new Int32Array(size);
      const algotypes = new Uint8Array(size);
      const frozen = new Uint8Array(size);
      const state = seedRows(width, height, seedFrom(params), choice, repeated,
        clamp(numberParam(params, "frozenShare", 0), 0, 0.5), kind,
        values, algotypes, frozen, new Int32Array(width));
      const data = new Float32Array(size * 4);
      for (let i = 0; i < size; i++) {
        data[i * 4] = values[i];
        data[i * 4 + 1] = algotypes[i];
        data[i * 4 + 2] = frozen[i];
      }
      gl.bindTexture(gl.TEXTURE_2D, cells.texture);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.FLOAT, data);
      return state;
    }

    let random = seed();
    let prefix = cells.texture;
    function reduce(first: boolean) {
      prefix = cells.texture;
      if (scan && scans && stride) {
        let index = 0;
        for (let span = 1; span < width; span *= 8) {
          scan.begin(scans[index], cells.texture, prefix);
          gl.uniform1i(stride, span);
          draw();
          prefix = scans[index].texture;
          index ^= 1;
        }
      }
      tiles.begin(blocks, cells.texture, prefix, cells.exchanges!);
      draw();
      rows.begin(nextHistory, blocks.texture, history.texture);
      gl.uniform1i(initial, Number(first));
      draw();
      [history, nextHistory] = [nextHistory, history];
      sampled = false;
    }

    function advance(steps: number) {
      const rounds = Math.ceil(rate);
      for (let i = 0; i < steps * rounds; i++) {
        propose.begin(proposals, cells.texture, prefix);
        random = nextRandomState(random);
        gl.uniform1ui(roundKey, random);
        gl.uniform1f(probability, rate / rounds);
        draw();
        if (scatter && claims) {
          scatter.begin(claims, proposals.texture);
          gl.clearBufferfv(gl.COLOR, 0, emptyClaims);
          gl.drawArrays(gl.POINTS, 0, size);
        }
        gather.begin(next, cells.texture, proposals.texture, claims?.texture ?? proposals.texture);
        draw();
        [cells, next] = [next, cells];
        reduce(false);
      }
      restore();
    }

    function applyImpulse(x: number, y: number, radius: number, strength: number) {
      const r = radius * Math.min(strength, 1);
      if (!(strength > 0 && r >= 0 && Math.max(Math.abs(x), Math.abs(y), r) <= 1e9)) return;
      brush.begin(next, cells.texture);
      gl.uniform4f(impulse, x, y, r * r, kind ? IMMOVABLE : MOVABLE);
      draw();
      [cells, next] = [next, cells];
      reduce(false);
      restore();
    }

    function setLive(name: SimParams[string], activations: number) {
      view = name === "frozen" ? 2 : name === "algotype" ? 1 : 0;
      rate = Number.isFinite(activations) ? clamp(activations, 0.05, 4) : 0.25;
    }

    function bindForPresentation() {
      present.begin(display, cells.texture);
      gl.uniform1i(liveView, view);
      draw();
      restore();
      gl.bindTexture(gl.TEXTURE_2D, display.texture);
      return true;
    }

    // The chart and auto-cycle share one compact read, even at multiple steps per frame.
    function sample() {
      if (sampled) return;
      download(history, rowData);
      let sorted = height, same = 0, broken = 0, swaps = 0, sum = 0, count = 0;
      complete = true;
      for (let i = 0; i < rowData.length; i += 8) {
        sorted += rowData[i];
        same += rowData[i + 1];
        const damage = rowData[i + 2];
        if (damage < 0) complete = false;
        broken += damage < 0 ? -1 - damage : damage;
        swaps += rowData[i + 3];
        const fall = rowData[i + 4], rise = rowData[i + 5];
        sum += rowData[i + 6];
        count += rowData[i + 7];
        if (fall > 0 && rise > 0) {
          sum += (rise - fall) / fall;
          count++;
        }
      }
      metrics[0] = sorted / size;
      metrics[1] = width === 1 ? 1 : same / ((width - 1) * height);
      metrics[2] = count ? sum / count : 0;
      metrics[3] = broken / size;
      metrics[4] = swaps / height;
      sampled = true;
    }

    function readMetrics(out: Float32Array) {
      sample();
      out.set(metrics);
    }

    function isComplete() {
      sample();
      return complete;
    }

    // Full-grid downloads are confined to explicit diagnostic snapshots.
    function read() {
      sample();
      const data = new Float32Array(size * 4);
      const values = new Int32Array(size);
      const algotypes = new Uint8Array(size);
      const frozen = new Uint8Array(size);
      const state = new Float32Array(size);
      download(cells, data);
      for (let i = 0; i < size; i++) {
        values[i] = data[i * 4];
        algotypes[i] = data[i * 4 + 1];
        frozen[i] = data[i * 4 + 2];
      }
      bindForPresentation();
      download(display, data);
      for (let i = 0; i < size; i++) state[i] = data[i * 4];
      return { values, algotypes, frozen, state, metrics: metrics.slice(), complete };
    }

    setLive(params.view, numberParam(params, "activationsPerCell", 0.25));
    reduce(true);
    if (gl.getError() !== gl.NO_ERROR) throw new Error("Sorting GPU setup failed");
    return { advance, applyImpulse, setLive, bindForPresentation, readMetrics, isComplete, read, destroy };
  } catch (error) {
    destroy();
    throw error;
  } finally {
    restore();
  }
}
