import { LEGACY_TWISTS, over, problemWith, rulesOf, type Changes } from '../sim/rules';
import type { EventId } from '../sim/types';
import type { Fixture, MatchMode, Turns } from './match';
import type { Random } from './random';
import { TWISTS } from './words';

export type VariantMode = Exclude<MatchMode, 'quick' | 'playground'>;

interface Ingredient {
  id: string;
  name: string;
  line: string;
  /** Weight affects where it comes up in a fresh deck. */
  weight: number;
  rules?: Changes;
  twist?: 'bounty';
}

const bounty: Ingredient = { id: 'bounty', ...TWISTS.bounty, weight: 1, twist: 'bounty' };
const hammers: Ingredient = { id: 'hammers', ...TWISTS.hammers, weight: 1, rules: LEGACY_TWISTS.hammers };
const moon: Ingredient = { id: 'moon', ...TWISTS.moon, weight: 2, rules: LEGACY_TWISTS.moon };
const rain: Ingredient = { id: 'crates', ...TWISTS.crates, weight: 1, rules: LEGACY_TWISTS.crates };
const oneHit: Ingredient = {
  id: 'one-hit', name: 'One-Hit Boomerangs', line: 'One clean boomerang hit knocks you out!', weight: 1,
  rules: { weapon: 'boomerang', endless: true, strike: 'out', crates: undefined },
};
const grenades: Ingredient = {
  id: 'grenades', name: 'Grenade Round', line: 'Start with grenades!', weight: 1,
  rules: { weapon: 'grenade' },
};
const heavy: Ingredient = {
  id: 'heavy', name: 'Heavy Hits', line: 'Every bonk sends rivals farther!', weight: 1,
  rules: { knock: 1.3 },
};
const longHooks: Ingredient = {
  id: 'long-hooks', name: 'Long Hooks', line: 'Your hook reaches farther!', weight: 1,
  rules: { physics: { move: { hookLength: 480 } } },
};
const floorBusters: Ingredient = {
  id: 'floor-busters', name: 'Floor Busters', line: 'Grenades break more floor!', weight: 1,
  rules: { physics: { blast: { bite: 72 } } },
};

export const BONK_RULES = over(hammers.rules, { mod: 'freeze' });
export const BOOMERANG_RULES = over(oneHit.rules, {
  crates: {
    weapons: [{ weapon: 'boomerang', mod: 'triple' }, { weapon: 'boomerang', mod: 'big' }, { weapon: 'boomerang', mod: 'bomb' }],
    most: 1, first: [480, 120], gap: [600, 240], from: 70,
  },
});

/** When the usual crates are part of the mode, speed up the drops and keep their contents. */
function rainOn(event: EventId, rules?: Changes): Ingredient {
  const crates = rulesOf({ event, rules }).crates!;
  const { first, gap } = LEGACY_TWISTS.crates.crates!;
  return { ...rain, rules: { crates: { ...crates, first, gap } } };
}

export const VARIANTS: Readonly<Record<VariantMode, readonly Ingredient[]>> = {
  dry: [bounty, hammers, rainOn('dry'), moon, oneHit],
  cake: [rainOn('dry'), moon, floorBusters],
  bonk: [heavy, moon, longHooks],
  boomerang: [rainOn('dry', BOOMERANG_RULES), moon, longHooks],
  volley: [grenades, rainOn('volley'), moon],
  football: [hammers, moon, longHooks],
  fuse: [rainOn('fuse'), moon, longHooks],
  catch: [grenades, moon, longHooks],
  paint: [hammers, moon, longHooks],
};

/** Keep the boundary between two decks from dealing the same card twice in a row. */
function shuffledDeck(cards: readonly Ingredient[], next: Random, previous?: string): string[] {
  const left = [...cards];
  const order: string[] = [];
  while (left.length > 0) {
    const choices = left.length > 1 ? left.filter(({ id }) => id !== previous) : left;
    let ticket = next() * choices.reduce((sum, { weight }) => sum + weight, 0);
    const card = choices.find(({ weight }) => (ticket -= weight) < 0)!;
    left.splice(left.indexOf(card), 1);
    order.push(card.id);
    previous = card.id;
  }
  return order;
}

export function dealVariant(mode: VariantMode, event: EventId, base: Changes | undefined, turns: Turns, next: Random): Pick<Fixture, 'variant' | 'twist' | 'rules'> {
  const cards = VARIANTS[mode].flatMap((card) => {
    const rules = card.rules ? over(base, card.rules) : base;
    return problemWith(event, rules ?? {}) ? [] : [{ ...card, rules }];
  });
  const key = `variant:${mode}` as const;
  const queue = (turns[key] ?? []).filter((id) => cards.some((card) => card.id === id));
  // Deal one deck ahead to keep the boundary intact across matches and reloads.
  if (queue.length < 2) queue.push(...shuffledDeck(cards, next, queue[0]));
  turns[key] = queue;
  const drawn = queue.shift();
  const card = cards.find(({ id }) => id === drawn);
  if (!card) return {};
  const { name, line, twist, rules } = card;
  return { variant: { name, line }, ...(twist && { twist }), ...(rules && { rules }) };
}
