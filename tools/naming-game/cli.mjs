import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { createOllama } from "./providers/ollama.mjs";
import { createStub } from "./providers/stub.mjs";

export class CliError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export class DeadlineError extends CliError {
  constructor() {
    super(3, "Invocation deadline would be exceeded by the next operation.");
  }
}

export function parseCli(extraOptions) {
  try {
    const { values } = parseArgs({ options: {
      provider: { type: "string", default: "ollama" },
      "ollama-url": { type: "string", default: "http://127.0.0.1:11434" },
      ...extraOptions,
    } });
    if (!["ollama", "stub"].includes(values.provider)) throw new Error("Use --provider ollama|stub.");
    const url = new URL(values["ollama-url"]);
    if (!["http:", "https:"].includes(url.protocol)) throw new Error("Use an HTTP(S) Ollama URL.");
    return values;
  } catch (error) {
    throw new CliError(2, error.message);
  }
}

export function numberOption(value, flag, minimum, maximum = Infinity, integer = false) {
  const number = Number(value);
  if (typeof value !== "string" || value.trim() === "" || !Number.isFinite(number) ||
      (integer && !Number.isSafeInteger(number)) || number < minimum || number > maximum) {
    throw new CliError(2, `Invalid --${flag}.`);
  }
  return number;
}

export function readJson(path, label = "input") {
  if (!path) throw new CliError(2, `Pass a path for ${label}.`);
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    throw new CliError(2, `Unable to read valid JSON for ${label}.`);
  }
}

export function invocationClock(provider, deadline) {
  const start = performance.now();
  let virtual = 0;
  const elapsed = () => provider === "stub" ? virtual : (performance.now() - start) / 1000;
  return {
    elapsed,
    advance(seconds) { virtual += seconds; },
    requireTime(bound) {
      if (elapsed() + bound > deadline) throw new DeadlineError();
    },
  };
}

export function createProvider(values, clock, initiallyResident = []) {
  return values.provider === "stub" ? createStub({ ...clock, initiallyResident }) :
    createOllama({ url: values["ollama-url"], requireTime: clock.requireTime });
}

export function parseChoice(content, pool) {
  if (typeof content !== "string" || !content.trim()) return { error: "empty answer" };
  let value;
  try {
    value = JSON.parse(content)?.value;
  } catch {
    return { error: "invalid JSON answer" };
  }
  return pool.includes(value) ? { value } : { error: "answer outside presented pool" };
}

export function reportError(error) {
  console.error(error.message);
  process.exitCode = error instanceof CliError ? error.code : 1;
}
