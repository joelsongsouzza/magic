import { DEFAULT_AI_DIFFICULTY, type SelectableAiDifficulty } from "../../constants/ai";
import { DECK_FORMAT_RULES, DEFAULT_DECK_FORMAT, ENEMY_DECK, type EnemyFormatRules } from "../config/campaignConfig";
import { generateBooster, type BoosterCard } from "./boosters";
import { baseKey } from "./cardKey";
import { emptyBasics, suggestBasics, type BasicLandName, type DeckFormat } from "./deck";
import { groupsOf } from "./editionGroups";
import { enemyRoles } from "./enemyRoles";
import type { LimitedSetPool, Rarity } from "./limitedPool";
import { rarityTier } from "./rarity";
import { pickOne, shuffle, type RngResult, type RngState } from "./rng";

/** The five colors, in WUBRG order. */
export type ColorLetter = "W" | "U" | "B" | "R" | "G";
const COLOR_ORDER: readonly ColorLetter[] = ["W", "U", "B", "R", "G"];
const COLOR_TO_BASIC: Readonly<Record<ColorLetter, BasicLandName>> = {
  W: "Plains",
  U: "Island",
  B: "Swamp",
  R: "Mountain",
  G: "Forest",
};

/** What the enemy builder needs to know about a card, looked up by name. */
export interface EnemyCardFacts {
  manaCost: string;
  typeLine: string;
  /** `null` for non-creatures and for `*` power. */
  power: number | null;
  toughness: number | null;
  keywords: readonly string[];
  oracleText?: string;
}

/** `null` when the card has no data; such cards never enter an enemy deck. */
export type EnemyFactsLookup = (cardName: string) => EnemyCardFacts | null;

export interface EnemyDeckCard {
  /** Printing key (`SET:number`, never foil). */
  key: string;
  name: string;
  rarity: Rarity;
}

export interface EnemyDeck {
  /** The edition of the deck; for Limited Expanded the editions of its group joined by `+`. */
  setCode: string;
  /** The two colors of the deck, in WUBRG order; the UI composes the display name from them. */
  colors: readonly [ColorLetter, ColorLetter];
  /** The spells (up to the format's `spells`). */
  cards: EnemyDeckCard[];
  /** Basic lands that complete the deck to the format's `deckSize` cards. */
  basics: Record<BasicLandName, number>;
}

/** Mana value of a cost string such as `{2}{W}{W}`; `X` counts as zero. */
export function manaValueOf(manaCost: string): number {
  let total = 0;
  for (const [, inner] of manaCost.matchAll(/\{([^}]+)\}/g)) {
    if (/^\d+$/.test(inner)) {
      total += Number(inner);
    } else if (/^[XYZ]$/.test(inner)) {
      continue;
    } else {
      const generic = inner.split("/").filter((part) => /^\d+$/.test(part)).map(Number);
      total += generic.length > 0 ? Math.max(...generic) : 1;
    }
  }
  return total;
}

function colorsOf(manaCost: string): Set<ColorLetter> {
  const found = new Set<ColorLetter>();
  for (const [, inner] of manaCost.matchAll(/\{([^}]+)\}/g)) {
    for (const part of inner.split("/")) {
      if ((COLOR_ORDER as readonly string[]).includes(part)) found.add(part as ColorLetter);
    }
  }
  return found;
}

const isCreature = (facts: EnemyCardFacts) => /\bCreature\b/.test(facts.typeLine);
const isLand = (facts: EnemyCardFacts) => /\bLand\b/.test(facts.typeLine);

/** Rarity is a prior. Interaction and efficient bodies can outrank unsupported rares. */
export function scoreEnemyCard(rarity: Rarity, facts: EnemyCardFacts, roles = enemyRoles(facts.oracleText)): number {
  const mv = manaValueOf(facts.manaCost);
  let score = ENEMY_DECK.rarityScore[rarityTier(rarity)];
  if (isCreature(facts) && facts.power !== null && facts.toughness !== null) {
    const perMana = (facts.power + facts.toughness) / Math.max(mv, 1);
    score += Math.min(perMana, ENEMY_DECK.statsPerManaCap) * ENEMY_DECK.statsPerManaWeight;
  }
  const wanted = ENEMY_DECK.keywords as readonly string[];
  score += facts.keywords.filter((keyword) => wanted.includes(keyword)).length * ENEMY_DECK.keywordBonus;
  score -= Math.max(0, mv - (ENEMY_DECK.expensiveFrom - 1)) * ENEMY_DECK.expensivePenalty;
  for (const role of Object.keys(roles) as (keyof typeof roles)[]) {
    if (roles[role]) score += ENEMY_DECK.roleBonus[role];
  }
  return score;
}

interface Candidate {
  card: BoosterCard;
  mv: number;
  colors: Set<ColorLetter>;
  creature: boolean;
  roles: ReturnType<typeof enemyRoles>;
  score: number;
}

function colorPairs(): Array<readonly [ColorLetter, ColorLetter]> {
  return COLOR_ORDER.flatMap((first, i) => COLOR_ORDER.slice(i + 1).map((second) => [first, second] as const));
}

/** Eligible cards of a pair, best first (the input order breaks ties, so it is already shuffled). */
function eligibleFor(pair: readonly ColorLetter[], candidates: readonly Candidate[]): Candidate[] {
  return candidates
    .filter((candidate) => [...candidate.colors].every((color) => pair.includes(color)))
    .sort((a, b) => b.score - a.score);
}

function targetsFor(format: DeckFormat, difficulty: SelectableAiDifficulty) {
  const rules = ENEMY_DECK.formats[format];
  const profile = ENEMY_DECK.profiles[difficulty];
  const scale = (n: number) => Math.round(n * rules.deckSize / ENEMY_DECK.formats.limited.deckSize);
  return {
    ...rules,
    boosters: scale(profile.boosters),
    early: scale(profile.early),
    removal: scale(profile.removal),
    support: scale(ENEMY_DECK.supportTarget),
    threats: scale(ENEMY_DECK.threatTarget),
  };
}

type Targets = ReturnType<typeof targetsFor>;
const earlyBody = (c: Candidate) => c.creature && c.mv > 0 && c.mv <= ENEMY_DECK.earlyMax;
const support = (c: Candidate) => c.roles.advantage || c.roles.tokens;
const threat = (c: Candidate) => c.creature && (c.mv >= ENEMY_DECK.expensiveFrom || c.roles.tokens);

/** Reserve curve slots before filling by quality. A creature can satisfy several roles. */
function composeSpells(eligible: readonly Candidate[], rules: Targets): Candidate[] {
  const chosen = new Set<Candidate>();
  let expensive = 0;
  function take(matches: (c: Candidate) => boolean, target: number) {
    let missing = target - [...chosen].filter(matches).length;
    for (const c of eligible) {
      if (missing <= 0 || chosen.size === rules.spells) break;
      if (chosen.has(c) || !matches(c)) continue;
      const costly = c.mv >= ENEMY_DECK.expensiveFrom;
      if (costly && expensive >= rules.expensiveCap) continue;
      chosen.add(c);
      if (costly) expensive++;
      missing--;
    }
  }
  take(earlyBody, rules.early);
  take((c) => c.creature && c.mv === 3, rules.threes);
  take((c) => c.creature && c.mv === 4, rules.fours);
  take((c) => c.creature, rules.creatureTarget);
  take((c) => c.roles.removal, rules.removal);
  take(support, rules.support);
  if ([...chosen].some((c) => c.roles.tokens)) take((c) => c.roles.teamPump, 1);
  take((c) => !c.creature, rules.spells - rules.creatureTarget);
  take(() => true, rules.spells);
  return [...chosen];
}

/** Score the actual list, including the source split for early plays. */
function evaluate(spells: Candidate[], basics: EnemyDeck["basics"], rules: Targets) {
  const count = (matches: (c: Candidate) => boolean) => spells.filter(matches).length;
  const creatures = count((c) => c.creature);
  const early = count(earlyBody);
  const playable = spells.length === rules.spells && creatures >= rules.minCreatures && early >= rules.minEarly;
  const curve = Math.min(early, rules.early)
    + Math.min(count((c) => c.creature && c.mv === 3), rules.threes)
    + Math.min(count((c) => c.creature && c.mv === 4), rules.fours);
  const interaction = spells.reduce((n, c) => n + (c.roles.removal ? 1 : c.roles.interaction ? ENEMY_DECK.secondaryInteractionWeight : 0), 0);
  const tokenPairs = Math.min(count((c) => c.roles.tokens), count((c) => c.roles.teamPump));
  const quality = spells.reduce((n, c) => n + c.score, 0) + tokenPairs * ENEMY_DECK.tokenSynergyBonus;
  const sources = (rules.deckSize - rules.spells) / 2;
  const mana = spells.filter(earlyBody).reduce((sum, c) =>
    sum + Math.min(1, ...[...c.colors].map((color) => basics[COLOR_TO_BASIC[color]] / sources)), 0);
  const w = ENEMY_DECK.qualityWeights;
  const ratio = (n: number, target: number) => Math.max(0, Math.min(1, n / target));
  const score = w.cards * ratio(quality, rules.spells * ENEMY_DECK.qualityPerCard)
    + w.curve * ratio(curve, rules.early + rules.threes + rules.fours)
    + w.interaction * ratio(interaction, rules.removal)
    + w.creatures * ratio(creatures, rules.creatureTarget)
    + w.support * ratio(count(support), rules.support)
    + w.mana * ratio(mana, Math.max(early, 1))
    + w.threats * ratio(count(threat), rules.threats);
  return { playable, score };
}

/** Basic lands that bring `spells` spells up to the deck size, split by the colored mana the spells use. */
function basicsFor(
  spells: readonly Candidate[],
  facts: ReadonlyMap<string, EnemyCardFacts>,
  colors: readonly ColorLetter[],
  rules: EnemyFormatRules,
): Record<BasicLandName, number> {
  const need = rules.deckSize - spells.length;
  const grouped = new Map<string, { manaCost: string; isLand: boolean; copies: number }>();
  for (const { card } of spells) {
    const entry = grouped.get(card.name);
    if (entry) entry.copies += 1;
    else grouped.set(card.name, { manaCost: facts.get(card.name)?.manaCost ?? "", isLand: false, copies: 1 });
  }
  const basics = suggestBasics([...grouped.values()], rules.deckSize);
  const names = Object.keys(basics) as BasicLandName[];
  const have = names.reduce((total, name) => total + basics[name], 0);
  const missing = need - have;
  if (missing <= 0) return basics;
  if (have === 0) {
    // Colorless spells: split evenly between the two colors of the deck.
    const [first, second] = colors.map((color) => COLOR_TO_BASIC[color]);
    const half = Math.floor(missing / 2);
    const result = emptyBasics();
    result[first] = missing - half;
    result[second] = half;
    return result;
  }
  const largest = names.reduce((best, name) => (basics[name] > basics[best] ? name : best));
  return { ...basics, [largest]: basics[largest] + missing };
}

interface EvaluatedDeck {
  deck: EnemyDeck;
  playable: boolean;
  score: number;
}

/** Open one independent sealed pool and compare all ten completed lists. */
function buildCandidate(
  state: RngState,
  pools: readonly LimitedSetPool[],
  lookup: EnemyFactsLookup,
  rules: Targets,
): RngResult<EvaluatedDeck> {
  let current = state;
  const opened: BoosterCard[] = [];
  for (let n = 0; n < rules.boosters; n += 1) {
    const booster = generateBooster(current, pools[n % pools.length]);
    current = booster.state;
    opened.push(...booster.value);
  }

  const basicNames = new Set(pools.flatMap((pool) => pool.basic_lands));
  const facts = new Map<string, EnemyCardFacts>();
  const candidates: Candidate[] = [];
  for (const card of opened) {
    if (basicNames.has(card.name)) continue;
    const found = lookup(card.name);
    if (!found || isLand(found)) continue;
    facts.set(card.name, found);
    const roles = enemyRoles(found.oracleText);
    candidates.push({
      card,
      mv: manaValueOf(found.manaCost),
      colors: colorsOf(found.manaCost),
      creature: isCreature(found),
      roles,
      score: scoreEnemyCard(card.rarity, found, roles),
    });
  }

  // Shuffle first so equal scores do not always resolve in collation order.
  const shuffled = shuffle(current, candidates);
  current = shuffled.state;

  let best: EvaluatedDeck | undefined;
  for (const pair of colorPairs()) {
    const spells = composeSpells(eligibleFor(pair, shuffled.value), rules);
    const basics = basicsFor(spells, facts, pair, rules);
    const { playable, score } = evaluate(spells, basics, rules);
    if (best?.playable && !playable) continue;
    if (best?.playable === playable && best.score >= score) continue;
    best = {
      playable, score,
      deck: {
        setCode: pools.map((pool) => pool.code).join("+"),
        colors: pair,
        cards: spells.map(({ card }) => ({ key: baseKey(card.key), name: card.name, rarity: card.rarity })),
        basics,
      },
    };
  }
  if (!best) throw new Error("No color pairs configured");
  return { value: best, state: current };
}

/** Single-pool preview. Unlike drawEnemyDeck this can return a partial list for small pools. */
export function buildEnemyDeck(
  state: RngState,
  pools: readonly LimitedSetPool[],
  lookup: EnemyFactsLookup,
  format: DeckFormat = DEFAULT_DECK_FORMAT,
  difficulty: SelectableAiDifficulty = DEFAULT_AI_DIFFICULTY,
): RngResult<EnemyDeck> {
  const built = buildCandidate(state, pools, lookup, targetsFor(format, difficulty));
  return { value: built.value.deck, state: built.state };
}

/** Keep the strongest playable candidate. Retry invalid pools within a fixed budget.
 * The quality goal is soft: sparse editions and older catalogs must remain playable. */
export function drawEnemyDeck(
  seed: number,
  editionCodes: readonly string[],
  pools: Readonly<Record<string, LimitedSetPool>>,
  lookup: EnemyFactsLookup,
  format: DeckFormat = DEFAULT_DECK_FORMAT,
  difficulty: SelectableAiDifficulty = DEFAULT_AI_DIFFICULTY,
): EnemyDeck | null {
  const usable = editionCodes.filter((code) => pools[code]);
  const choices: (readonly string[])[] =
    DECK_FORMAT_RULES[format].scope === "group" ? groupsOf(usable).map((group) => group.editions) : usable.map((code) => [code]);
  if (!choices.length) return null;
  const rules = targetsFor(format, difficulty);
  const profile = ENEMY_DECK.profiles[difficulty];
  let state: RngState = seed;
  let best: EvaluatedDeck | null = null;
  let valid = 0;
  // Legacy catalogs cannot earn the points for text-based roles.
  let hasText = false;
  const readFacts: EnemyFactsLookup = (name) => {
    const facts = lookup(name);
    if (facts?.oracleText) hasText = true;
    return facts;
  };
  for (let n = 0; n < profile.candidates + ENEMY_DECK.retries; n++) {
    const pick = pickOne(state, choices);
    const built = buildCandidate(pick.state, pick.value.map((code) => pools[code]), readFacts, rules);
    state = built.state;
    if (!built.value.playable) continue;
    valid++;
    if (!best || built.value.score > best.score) best = built.value;
    if (valid >= profile.candidates && (!hasText || best.score >= profile.quality)) break;
  }
  return best?.deck ?? null;
}
