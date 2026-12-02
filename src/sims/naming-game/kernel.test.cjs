const test = require("node:test");
const assert = require("node:assert/strict");
const { NamingGameKernel } = require("../../../.test-build/sims/naming-game/kernel.js");
const { NAMING_GAME_REPLAYS } = require("../../../.test-build/sims/naming-game/recordings.generated.js");

test("the last pair in each round reproduces its recorded population metrics", () => {
  const kernel = new NamingGameKernel();
  const metrics = new Float32Array(2);
  for (const replay of NAMING_GAME_REPLAYS) {
    kernel.init(160, 100, { recording: replay.id, roundsPerSecond: 8 });
    // Sample halfway through the last pair's turn, before the next round.
    kernel.step((1 - 1 / replay.population) / 8);
    for (let round = 0; round < replay.rounds; round++) {
      kernel.readMetrics(metrics);
      assert.equal(metrics[0], Math.fround(replay.leadingShare[round]), replay.id);
      assert.equal(metrics[1], replay.distinctNames[round], replay.id);
      kernel.step(1 / 8);
    }
  }
});

test("committed minority starts on two names and a fast step visits every intervening pair", () => {
  const params = { recording: "mixed-four-committed-32" };
  const slow = new NamingGameKernel(), fast = new NamingGameKernel();
  slow.init(160, 100, params);
  fast.init(160, 100, { ...params, roundsPerSecond: 8 });
  const metrics = new Float32Array(2);
  slow.readMetrics(metrics);
  assert.deepEqual(Array.from(metrics), [0.75, 2]);
  for (let i = 0; i < 8; i++) slow.step(0.25);
  fast.step(0.25);
  assert.deepEqual(fast.readState(), slow.readState());
  fast.readMetrics(metrics);
  const reference = new Float32Array(2);
  slow.readMetrics(reference);
  assert.deepEqual(metrics, reference);
});

test("fractional frame times reach the completion boundary on the last step", () => {
  const kernel = new NamingGameKernel();
  for (const hz of [10, 30, 60]) {
    kernel.init(160, 100, { recording: "synthetic-example-8" });
    for (let i = 1; i < 14 * hz; i++) kernel.step(1 / hz);
    assert.equal(kernel.isComplete(), false);
    kernel.step(1 / hz);
    assert.equal(kernel.isComplete(), true);
  }
});
