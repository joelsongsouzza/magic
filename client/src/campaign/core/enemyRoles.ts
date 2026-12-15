/** Heuristics for printed Limited card text. Older catalogs can omit it entirely. */
export function enemyRoles(oracleText = "") {
  const text = oracleText.toLowerCase().replace(/\([^)]*\)/g, "").trim();
  // Blink, recursion and graveyard hate don't answer a creature on the board.
  const targetedRemoval = /(?:destroy|exile) (?:up to (?:one|two) )?target [^.\n]*(?:creature|permanent|planeswalker)/.test(text)
    && !/return (?:it|that card) to the battlefield|target [^.\n]*you control|target [^.\n]*card (?:in|from)|until end of turn/.test(text);
  const removal = targetedRemoval
    || /deals? (?:[2-9]|\d{2,}|x) damage to (?:any target|target (?:attacking |blocking )?(?:creature|planeswalker))/.test(text)
    || /target creature gets -\w+\/-[2-9x]|enchanted creature (?:can't|cannot) attack or block|destroy all creatures/.test(text);
  const interaction = /counter target [^.\n]*spell|return target [^.\n]*(?:creature|permanent)[^.\n]*to its owner's hand|fights? (?:another )?target/.test(text);
  const advantage = /draw (?:two|three|four|x) cards|draw a card/.test(text);
  const tokens = /create [^.\n]*creature tokens?/.test(text);
  const trick = /target creature (?:you control )?(?:gets \+|gains (?:indestructible|hexproof))/.test(text);
  const teamPump = /creatures you control get \+/.test(text);
  const narrow = /^(?:whenever a player casts a \w+ spell, you may gain 1 life|you gain \w+ life|you have no maximum hand size)\.?$|prevent the next [^.\n]*source of your choice/.test(text);
  return { removal, interaction, advantage, tokens, trick, teamPump, narrow };
}
