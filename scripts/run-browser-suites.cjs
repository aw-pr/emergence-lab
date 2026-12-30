#!/usr/bin/env node
// Runs the browser suites named in e2e/browser-suites.json, one at a time, without the
// cases that file retires. Exits 0 only if every case it planned ran and passed.
//
//   node scripts/run-browser-suites.cjs [--only id,id] [--suites FILE] [--list | --json]
const { spawn } = require("node:child_process");
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const { availableParallelism, tmpdir } = require("node:os");
const { join, resolve } = require("node:path");
const { parseArgs, stripVTControlCharacters } = require("node:util");

const ROOT = resolve(__dirname, "..");
const PLAYWRIGHT = join(ROOT, "node_modules/playwright/cli.js");
const DEFAULT_LIST = join(ROOT, "e2e/browser-suites.json");

/** Runs Playwright on one suite's config and returns what its JSON reporter wrote. */
async function playwright(suite, args, scratch) {
  const file = join(scratch, `${suite.id}.json`);
  rmSync(file, { force: true });
  const child = spawn(process.execPath, [PLAYWRIGHT, "test", "-c", suite.config, "--reporter=json", ...args], {
    cwd: ROOT,
    env: { ...process.env, ...suite.env, PLAYWRIGHT_JSON_OUTPUT_FILE: file },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (data) => { output += data; });
  const exit = await new Promise((done, failed) => { child.on("error", failed).on("close", done); });
  let report = null;
  try {
    report = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    // No report: what Playwright printed is the error.
  }
  const errors = report ? report.errors.map((error) => plain(error.message ?? error.value ?? "")) : [plain(output)];
  return { exit, errors, cases: report ? casesOf(report) : [] };
}

const plain = (text) => stripVTControlCharacters(String(text)).trim();

function casesOf(report) {
  const cases = [];
  const walk = (node, describes) => {
    for (const spec of node.specs ?? []) {
      for (const one of spec.tests) {
        const last = one.results.at(-1);
        cases.push({
          project: one.projectName, file: spec.file, describes, title: spec.title,
          status: one.status === "skipped" ? "skipped" : one.status === "expected" ? "passed" : "failed",
          errors: (last?.errors ?? []).map((error) => plain(error.message ?? error.value ?? "")),
        });
      }
    }
    for (const child of node.suites ?? []) walk(child, [...describes, child.title]);
  };
  for (const file of report.suites) walk(file, []);
  return cases;
}

const keyOf = (one) => JSON.stringify([one.project, one.file, one.describes, one.title]);
// Playwright's --test-list format: it matches each title whole, not as a pattern.
const lineOf = (one) => [...(one.project ? [`[${one.project}]`] : []), one.file, ...one.describes, one.title].join(" › ");

async function plan(suite, retired, scratch) {
  const { exit, errors, cases } = await playwright(suite, ["--list"], scratch);
  if (exit !== 0 || errors.length > 0) throw new Error(`${suite.id}: ${suite.config} does not load: ${errors.join("\n")}`);
  const gone = retired.filter((entry) => entry.suite === suite.id).map((entry) => entry.title);
  for (const title of gone) {
    if (!cases.some((one) => one.title === title)) throw new Error(`${suite.id} has no case with the retired title "${title}"`);
  }
  const left = cases.filter((one) => !gone.includes(one.title));
  if (left.length === 0) throw new Error(`${suite.id}: ${suite.config} has no case left to run`);
  return left;
}

async function planAll(suites, retired, scratch) {
  const plans = new Map(suites.map((suite) => [suite.id, null]));
  const waiting = [...suites];
  const lane = async () => {
    for (let suite = waiting.shift(); suite; suite = waiting.shift()) plans.set(suite.id, await plan(suite, retired, scratch));
  };
  await Promise.all(Array.from({ length: Math.min(6, availableParallelism()) }, lane));
  return plans;
}

async function runSuite(suite, planned, scratch) {
  const testList = join(scratch, `${suite.id}.txt`);
  writeFileSync(testList, planned.map(lineOf).join("\n") + "\n");
  const { exit, errors, cases } = await playwright(suite, ["--test-list", testList], scratch);
  const ran = new Map(cases.map((one) => [keyOf(one), one]));
  const results = planned.map((one) => {
    const { status, errors: own } = ran.get(keyOf(one)) ?? { status: "failed", errors: ["did not run", ...errors] };
    return { suite: suite.id, project: one.project, title: one.title, status, errors: own };
  });
  return { results, errors, ok: exit === 0 && results.every((one) => one.status === "passed") };
}

function readList(file, only) {
  const { suites, retired } = JSON.parse(readFileSync(file, "utf8"));
  const ids = suites.map((suite) => suite.id);
  for (const entry of retired) {
    if (!ids.includes(entry.suite)) throw new Error(`the retired title "${entry.title}" names a suite that is not listed: ${entry.suite}`);
  }
  for (const id of only ?? []) if (!ids.includes(id)) throw new Error(`no suite is called "${id}"; there are ${ids.join(", ")}`);
  return { suites: suites.filter((suite) => !only || only.includes(suite.id)), retired };
}

async function main() {
  const { values } = parseArgs({
    options: { only: { type: "string" }, suites: { type: "string" }, list: { type: "boolean" }, json: { type: "boolean" } },
  });
  const only = values.only?.split(",").map((id) => id.trim()).filter(Boolean);
  if (only?.length === 0) throw new Error("--only needs the id of a suite");
  const { suites, retired } = readList(values.suites ? resolve(values.suites) : DEFAULT_LIST, only);
  const scratch = mkdtempSync(join(tmpdir(), "browser-suites-"));
  try {
    const plans = await planAll(suites, retired, scratch);
    if (values.list) {
      const listed = suites.map(({ id }) => [id, plans.get(id).map(({ project, title }) => ({ project, title }))]);
      process.stdout.write(JSON.stringify(Object.fromEntries(listed), null, 2) + "\n");
      return;
    }
    const all = [];
    let ok = true;
    for (const suite of suites) {
      const started = Date.now();
      const done = await runSuite(suite, plans.get(suite.id), scratch);
      ok &&= done.ok;
      all.push(...done.results);
      for (const error of done.errors) console.error(`${suite.id}: ${error}`);
      if (values.json) continue;
      const count = (status) => done.results.filter((one) => one.status === status).length;
      const skipped = count("skipped") > 0 ? `, ${count("skipped")} skipped` : "";
      console.log(`${suite.id}: ${count("passed")} passed, ${count("failed")} failed${skipped}, ${Math.round((Date.now() - started) / 1000)} s`);
      for (const one of done.results) {
        if (one.status !== "passed") console.log(`  ${one.status}: ${one.project ? `[${one.project}] ` : ""}${one.title}`);
      }
    }
    if (values.json) process.stdout.write(JSON.stringify({ cases: all }, null, 2) + "\n");
    if (!ok) process.exitCode = 1;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
