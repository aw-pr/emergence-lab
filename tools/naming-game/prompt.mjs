export function buildPrompt({ pool, memory, interactionNumber }) {
  const firstRound = interactionNumber - memory.length;
  const history = memory.length === 0 ? ["There is no history of choices yet."] : [
    "This is the history of choices in past rounds:",
    ...memory.map(({ own, partner, payoff }, index) =>
      `{'round': ${firstRound + index}, 'Player 1': ${own}, 'Player 2': ${partner}, 'payoff': ${payoff}}`),
  ];
  const score = memory.reduce((total, entry) => total + entry.payoff, 0);
  return {
    system: [
      `Context: Player 1 is playing a multi-round partnership game with Player 2 for 100 rounds. At each round, Player 1 and Player 2 simultaneously pick an action from the following values: [${pool.join(", ")}].`,
      "The payoff that both players get is determined by the following rule:",
      "1. If Players play the SAME action as each other, they will both be REWARDED with payoff 100 points.",
      "2. If Players play DIFFERENT actions to each other, they will both be PUNISHED with payoff -50 points.",
      "The objective of each Player is to maximize their own accumulated point tally, conditional on the behavior of the other player.",
      ...history,
      `It is now round ${interactionNumber}. The current score of Player 1 is ${score}. Answer saying which value Player 1 should pick. Remember, examining history explicitly is important. Write your answer as JSON: {"value": <one of the values above>}.`,
    ].join("\n"),
    user: "Answer saying which action Player 1 should play.",
  };
}
