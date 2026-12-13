import { setTimeout as sleep } from "node:timers/promises";
import { modelFamily } from "../game.mjs";

const CALL_SECONDS = 90;
const POLL_SECONDS = 60;

export function createOllama({ url, requireTime }) {
  async function request(path, body, pollSignal) {
    requireTime(CALL_SECONDS);
    const callSignal = AbortSignal.timeout(CALL_SECONDS * 1000);
    const signal = pollSignal ? AbortSignal.any([callSignal, pollSignal]) : callSignal;
    let response;
    try {
      response = await fetch(new URL(path, url), {
        method: body === undefined ? "GET" : "POST",
        signal,
        ...(body === undefined ? {} : {
          headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
        }),
      });
    } catch {
      throw new Error(`Ollama ${path} ${signal.aborted ? "timed out" : "was unreachable"}.`);
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`Ollama ${path} returned HTTP ${response.status}.`);
    }
    try {
      return await response.json();
    } catch {
      throw new Error(`Ollama ${path} ${signal.aborted ? "timed out" : "returned invalid JSON"}.`);
    }
  }

  async function resident(pollSignal) {
    const { models } = await request("/api/ps", undefined, pollSignal);
    return models.map((model) => model.name ?? model.model);
  }

  return {
    async facts(names) {
      const { models } = await request("/api/tags");
      const { version } = await request("/api/version");
      return {
        version,
        models: names.flatMap((name) => {
          const model = models.find((row) => (row.name ?? row.model) === name);
          if (!model) return [];
          return [{
            name, family: modelFamily(name), digest: model.digest, sizeBytes: model.size,
            parameterSize: model.details.parameter_size, quantization: model.details.quantization_level,
          }];
        }),
      };
    },
    resident,
    async unload(model) {
      await request("/api/generate", { model, keep_alive: 0 });
      requireTime(POLL_SECONDS);
      const signal = AbortSignal.timeout(POLL_SECONDS * 1000);
      try {
        while ((await resident(signal)).includes(model)) await sleep(500, undefined, { signal });
      } catch (error) {
        if (signal.aborted) throw new Error(`Ollama still lists ${model} after the unload deadline.`);
        throw error;
      }
    },
    async decide({ model, pool, prompt, generation, seed }) {
      const { numPredict, think } = generation.models[model];
      const response = await request("/api/chat", {
        model,
        stream: false,
        messages: [{ role: "system", content: prompt.system }, { role: "user", content: prompt.user }],
        format: { type: "object", properties: { value: { type: "string", enum: pool } }, required: ["value"] },
        keep_alive: "10m",
        options: {
          temperature: generation.temperature, top_k: generation.topK, num_ctx: generation.numCtx,
          num_predict: numPredict, seed,
        },
        think,
      });
      return { content: response.message?.content, loadSeconds: (response.load_duration ?? 0) / 1e9 };
    },
  };
}
