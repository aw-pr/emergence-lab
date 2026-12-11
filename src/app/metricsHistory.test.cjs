const assert = require("node:assert/strict");
const test = require("node:test");

const {
  AUTOSCALE_PADDING,
  HISTORY_CAPACITY,
  MetricsHistory,
  chartOpening,
  historyOnReinit,
  linePoints,
  sampledMetricSchema,
  verticalScale,
} = require("../../.test-build/app/metricsHistory.js");

function close(actual, expected) {
  assert.equal(actual.length, expected.length);
  actual.forEach((value, index) => {
    assert.ok(Math.abs(value - expected[index]) <= 1e-12, `${index}: ${value} is not ${expected[index]}`);
  });
}

function filled(capacity, pushes) {
  const history = new MetricsHistory(1, capacity);
  for (let n = 0; n < pushes; n += 1) history.push([n]);
  return history;
}

const param = (key, live) => ({ key, label: key, type: "number", default: 1, ...(live ? { live } : {}) });
const LIVE = [param("rate", true), param("size")];
const NONE = [param("rate"), param("size")];
const PREV = { rate: 1, size: 2, seed: 5 };
const reinit = (schema, change, gridChanged = false) =>
  historyOnReinit(schema, PREV, { ...PREV, ...change }, gridChanged);

test("reinit: a live-only change keeps the history", () => {
  assert.equal(reinit(LIVE, { rate: 3 }), "keep");
});

test("reinit: a change to a parameter without the flag clears", () => {
  assert.equal(reinit(LIVE, { size: 4 }), "clear");
});

test("reinit: a mixed change clears", () => {
  assert.equal(reinit(LIVE, { rate: 3, size: 4 }), "clear");
});

test("reinit: a grid change clears", () => {
  assert.equal(reinit(LIVE, { rate: 3 }, true), "clear");
});

test("reinit: a seed change clears, because the seed has no descriptor", () => {
  assert.equal(reinit(LIVE, { seed: 6 }), "clear");
});

test("reinit: a schema with no live parameter clears, changed or not", () => {
  assert.equal(reinit(NONE, { rate: 3 }), "clear");
  assert.equal(reinit(NONE, {}), "clear");
});

test("reinit: an unchanged parameter set with a live schema keeps", () => {
  assert.equal(reinit(LIVE, {}), "keep");
});

test("reinit: a key present on one side only counts as changed", () => {
  assert.equal(historyOnReinit(LIVE, { rate: 1 }, { rate: 1, size: 2 }, false), "clear");
  assert.equal(historyOnReinit(LIVE, { size: 2 }, { rate: 1, size: 2 }, false), "keep");
});

test("capacity is exported as 512 and is the default", () => {
  assert.equal(HISTORY_CAPACITY, 512);
  assert.equal(new MetricsHistory(1).capacity, 512);
  assert.equal(new MetricsHistory(1, 4).capacity, 4);
});

test("no merge up to capacity", () => {
  const history = filled(8, 8);
  assert.equal(history.count, 8);
  assert.equal(history.stride, 1);
  assert.deepEqual(history.times(), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(history.values(), [[0, 1, 2, 3, 4, 5, 6, 7]]);

  const whole = filled(512, 512);
  assert.equal(whole.stride, 1);
  assert.equal(whole.times().length, 512);
  assert.equal(whole.times()[511], 511);
  assert.equal(whole.values()[0][511], 511);
});

test("the first merge pairs neighbours and doubles the stride", () => {
  const history = filled(8, 9);
  assert.equal(history.count, 9);
  assert.equal(history.stride, 2);
  assert.deepEqual(history.times(), [0, 2, 4, 6, 8]);
  assert.deepEqual(history.values(), [[0.5, 2.5, 4.5, 6.5, 8]]);

  const whole = new MetricsHistory(2);
  for (let n = 0; n <= 512; n += 1) whole.push([n, -2 * n]);
  assert.equal(whole.count, 513);
  assert.equal(whole.stride, 2);
  assert.equal(whole.times().length, 257);
  assert.equal(whole.times()[256], 512);
  assert.equal(whole.values()[0][0], 0.5);
  assert.equal(whole.values()[0][256], 512);
  assert.equal(whole.values()[1][0], -1);
});

test("several merges keep the start of the run, with times and means", () => {
  const history = new MetricsHistory(2);
  for (let n = 0; n < 5000; n += 1) history.push([n, -2 * n]);
  const times = history.times();
  const values = history.values();
  assert.equal(history.count, 5000);
  assert.equal(history.stride, 16);
  assert.equal(times.length, 313);
  assert.deepEqual([times[0], times[1], times[2], times[312]], [0, 16, 32, 4992]);
  assert.equal(values[0][0], 7.5);
  assert.equal(values[1][0], -15);
  assert.equal(values[0][1], 23.5);
  assert.equal(values[0][312], 4995.5);
  assert.equal(values[1][312], -9991);
  assert.deepEqual(history.latest(), [4999, -9998]);
});

test("a partly filled newest point is the mean of what it has received", () => {
  const ten = filled(4, 10);
  assert.equal(ten.stride, 4);
  assert.deepEqual(ten.times(), [0, 4, 8]);
  assert.deepEqual(ten.values(), [[1.5, 5.5, 8.5]]);

  const eleven = filled(4, 11);
  assert.deepEqual(eleven.times(), [0, 4, 8]);
  assert.deepEqual(eleven.values(), [[1.5, 5.5, 9]]);
});

test("a smaller even capacity merges at its own size", () => {
  const history = filled(4, 4);
  assert.deepEqual([history.stride, history.times()], [1, [0, 1, 2, 3]]);
  history.push([4]);
  assert.deepEqual([history.stride, history.times()], [2, [0, 2, 4]]);
  assert.deepEqual(history.values(), [[0.5, 2.5, 4]]);
  for (let n = 5; n < 16; n += 1) history.push([n]);
  assert.deepEqual([history.count, history.stride, history.times()], [16, 4, [0, 4, 8, 12]]);
  assert.deepEqual(history.values(), [[1.5, 5.5, 9.5, 13.5]]);
  history.push([16]);
  assert.deepEqual([history.count, history.stride, history.times()], [17, 8, [0, 8, 16]]);
  assert.deepEqual(history.values(), [[3.5, 11.5, 16]]);
});

test("clear empties the history and resets the stride", () => {
  const history = new MetricsHistory(2, 4);
  for (let n = 0; n < 10; n += 1) history.push([n, 1]);
  history.clear();
  assert.equal(history.count, 0);
  assert.equal(history.stride, 1);
  assert.deepEqual(history.times(), []);
  assert.deepEqual(history.values(), [[], []]);
  assert.equal(history.latest(), null);
  history.push([7, 8]);
  assert.deepEqual([history.count, history.stride, history.times()], [1, 1, [0]]);
  assert.deepEqual(history.values(), [[7], [8]]);
  assert.deepEqual(history.latest(), [7, 8]);
});

test("a sample with any non-finite value is discarded whole and not numbered", () => {
  const history = new MetricsHistory(2, 4);
  for (let n = 0; n < 10; n += 1) history.push([n, 0]);
  history.push([1, Number.NaN]);
  history.push([Number.POSITIVE_INFINITY, 0]);
  history.push([Number.NEGATIVE_INFINITY, 0]);
  history.push([5]);
  assert.equal(history.count, 10);
  assert.equal(history.stride, 4);
  assert.deepEqual(history.times(), [0, 4, 8]);
  assert.deepEqual(history.values(), [[1.5, 5.5, 8.5], [0, 0, 0]]);
  assert.deepEqual(history.latest(), [9, 0]);
});

test("latest is the raw reading, not the newest point's mean, and copies the sample", () => {
  const history = new MetricsHistory(2, 4);
  const sample = new Float32Array(2);
  for (let n = 0; n < 6; n += 1) {
    sample[0] = n;
    sample[1] = -n;
    history.push(sample);
  }
  sample[0] = 99;
  assert.deepEqual(history.latest(), [5, -5]);
  assert.deepEqual(history.values(), [[0.5, 2.5, 4.5], [-0.5, -2.5, -4.5]]);
});

test("times, values and latest return fresh arrays", () => {
  const history = filled(4, 3);
  const times = history.times();
  const values = history.values();
  const latest = history.latest();
  times[0] = 50;
  values[0][0] = 50;
  latest[0] = 50;
  assert.notEqual(history.times(), times);
  assert.notEqual(history.values()[0], values[0]);
  assert.deepEqual(history.times(), [0, 1, 2]);
  assert.deepEqual(history.values(), [[0, 1, 2]]);
  assert.deepEqual(history.latest(), [2]);
});

test("the chart opens by the featured rule", () => {
  const metric = (featured) => ({ key: "a", label: "A", ...(featured === undefined ? {} : { featured }) });
  assert.equal(chartOpening(undefined), "none");
  assert.equal(chartOpening(null), "none");
  assert.equal(chartOpening([]), "none");
  assert.equal(chartOpening([metric(), metric(false)]), "collapsed");
  assert.equal(chartOpening([metric(false), metric(true)]), "expanded");
});

test("a kernel is charted only with readMetrics and a non-empty schema", () => {
  const schema = [{ key: "a", label: "A" }];
  const readMetrics = () => {};
  assert.equal(sampledMetricSchema({ metricSchema: schema, readMetrics }), schema);
  assert.equal(sampledMetricSchema({ metricSchema: schema }), null);
  assert.equal(sampledMetricSchema({ readMetrics }), null);
  assert.equal(sampledMetricSchema({ metricSchema: [], readMetrics }), null);
  assert.equal(sampledMetricSchema({}), null);
});

test("a fixed range maps its bounds to the plot edges and clamps outside them", () => {
  const height = verticalScale([0.2, 0.3], [-1, 1]);
  assert.equal(height(-1), 0);
  assert.equal(height(1), 1);
  assert.equal(height(0), 0.5);
  assert.equal(height(0.5), 0.75);
  assert.equal(height(3), 1);
  assert.equal(height(-7), 0);
});

test("autoscale spans the values in view less the padding", () => {
  assert.equal(AUTOSCALE_PADDING, 0.05);
  const height = verticalScale([2, 6, 4]);
  close([height(2), height(4), height(6)], [0.05, 0.5, 0.95]);
});

test("autoscale draws a constant series at mid-height", () => {
  const height = verticalScale([-3.5, -3.5, -3.5]);
  assert.equal(height(-3.5), 0.5);
  assert.equal(verticalScale([4])(4), 0.5);
});

test("line layout runs from time 0 at the left edge to the newest point at the right", () => {
  const before = filled(8, 6);
  close(linePoints(before.times(), before.values()[0], [0, 10]), [
    0, 1, 0.2, 0.9, 0.4, 0.8, 0.6, 0.7, 0.8, 0.6, 1, 0.5,
  ]);

  const after = filled(8, 12);
  assert.deepEqual(after.times(), [0, 2, 4, 6, 8, 10]);
  close(linePoints(after.times(), after.values()[0], [0, 20]), [
    0, 0.975, 0.2, 0.875, 0.4, 0.775, 0.6, 0.675, 0.8, 0.575, 1, 0.475,
  ]);

  const partial = filled(4, 6);
  assert.deepEqual(partial.times(), [0, 2, 4]);
  close(linePoints(partial.times(), partial.values()[0], [0, 10]), [0, 0.95, 0.5, 0.75, 1, 0.55]);
});

test("an autoscaled line touches the padded top and bottom", () => {
  close(linePoints([0, 1, 2], [2, 6, 4]), [0, 0.95, 0.5, 0.05, 1, 0.5]);
});

test("an empty history has no line and a lone point sits at the left edge", () => {
  const empty = new MetricsHistory(1);
  assert.deepEqual(linePoints(empty.times(), empty.values()[0]), []);
  const lone = filled(8, 1);
  assert.deepEqual(linePoints(lone.times(), lone.values()[0]), [0, 0.5]);
  assert.deepEqual(linePoints(lone.times(), lone.values()[0], [-1, 1]), [0, 0.5]);
  assert.deepEqual(linePoints([0], [1], [-1, 1]), [0, 0]);
});
