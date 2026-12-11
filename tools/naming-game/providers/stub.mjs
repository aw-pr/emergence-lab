import { appendFileSync } from "node:fs";
import { createHash } from "node:crypto";

export function createStub({ requireTime, advance, initiallyResident }) {
  const resident = new Set(initiallyResident);
  const decisionSeconds = Number(process.env.NAMING_STUB_DECISION_SECONDS ?? 0);
  if (!Number.isFinite(decisionSeconds) || decisionSeconds < 0) {
    throw new Error("NAMING_STUB_DECISION_SECONDS must be a finite non-negative number.");
  }
  const trace = process.env.NAMING_STUB_TRACE;
  return {
    async facts(names) {
      return {
        version: "stub",
        models: names.filter((name) => name.startsWith("stub:")).map((name) => ({
          name, family: "stub", digest: createHash("sha256").update(name).digest("hex"),
          sizeBytes: Number(name.match(/-([1-9]\d*)gb$/)?.[1] ?? 1) * 1e9,
          parameterSize: "stub", quantization: "stub",
        })),
      };
    },
    async resident() { return [...resident]; },
    async unload(model) { resident.delete(model); },
    async decide({ round, agent, model, pool, memory, prompt, seed }) {
      requireTime(decisionSeconds);
      advance(decisionSeconds);
      resident.add(model);
      if (trace) appendFileSync(trace, `${JSON.stringify({ round, agent, model, ...prompt })}\n`);

      const coin = seed / 2 ** 31;
      const last = memory.at(-1);
      const value = last === undefined ? pool[Math.floor(coin * pool.length)] :
        last.payoff < 0 && coin < 0.5 ? last.partner : last.own;
      return { content: JSON.stringify({ value }), loadSeconds: 0 };
    },
  };
}
