import { CliError, createProvider, invocationClock, numberOption, parseChoice, parseCli, readJson, reportError } from "./cli.mjs";
import { decisionInput } from "./game.mjs";

async function replay() {
  const values = parseCli({ recording: { type: "string" }, round: { type: "string" }, agent: { type: "string" } });
  const recording = readJson(values.recording, "--recording");
  const round = numberOption(values.round, "round", 0, recording.rounds.length - 1, true);
  const agent = numberOption(values.agent, "agent", 0, recording.agents.length - 1, true);
  const { model, committed } = recording.agents[agent];
  const interaction = recording.rounds[round].interactions.find((entry) => entry.agents.includes(agent));
  const side = interaction.agents.indexOf(agent);
  const recorded = interaction.choices[side];
  let replayed = recording.config.committed?.name;

  if (!committed) {
    const provider = createProvider(values, invocationClock(values.provider, Infinity));
    const pool = interaction.pools[side];
    const response = await provider.decide(decisionInput(recording, round, agent, pool, 1));
    const { value, error } = parseChoice(response.content, pool);
    if (error) throw new CliError(1, `Replay of round ${round}, agent ${agent} (${model}): ${error}.`);
    replayed = value;
  }

  console.log(JSON.stringify({ round, agent, model, recorded, replayed, attempts: committed ? 0 : 1 }));
}

try {
  await replay();
} catch (error) {
  reportError(error);
}
