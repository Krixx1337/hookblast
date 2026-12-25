import { MODS } from '../sim/mods';
import { over, problemWith, LEGACY_TWISTS, type Changes, type Pool } from '../sim/rules';
import { CRATE, HITS, SPLASHES } from '../sim/tuning';
import type { EventId, ModId, WeaponId } from '../sim/types';
import type { Fixture, MatchMode, Turns } from './match';
import { lineUp, type Random } from './random';
import { TWISTS } from './words';

export type VariantMode = Exclude<MatchMode, 'quick' | 'playground'>;

/** What a card changes: what everybody holds, what falls from the sky, or how the world works. */
type Axis = 'loadout' | 'crates' | 'world';

interface Card {
  name: string;
  /** For the intro. It has to be true in every mode that deals the card. */
  line: string;
  rules?: Changes;
  twist?: 'bounty';
}

const PLAIN: readonly WeaponId[] = ['grenade', 'hammer', 'boomerang', 'laser'];
/** Every weapon with every modifier that fits it. Not freezing: that needs hits that throw. A new modifier joins by itself. */
const POWERED: Pool = (Object.keys(MODS) as ModId[]).filter((mod) => mod !== 'freeze').flatMap((mod) => MODS[mod].weapons.map((weapon) => ({ weapon, mod })));

/** One card is one change. To add one, write it here and put its name in the decks below. */
const CARDS = {
  loadout: {
    hammers: { ...TWISTS.hammers, rules: LEGACY_TWISTS.hammers },
    'grab-bag': { name: 'Grab Bag', line: 'Random weapons all round!', rules: { loadout: [...PLAIN, ...POWERED], deal: 'each', endless: true } },
    'lucky-dip': { name: 'Lucky Dip', line: 'One powered-up weapon, the same for all!', rules: { loadout: POWERED, endless: true } },
    grenades: { name: 'Grenade Round', line: 'Start with grenades!', rules: { loadout: ['grenade'] } },
    /** The usual crates there hold grenades, which everyone has already. Six swings about fill the time a crate lasts. */
    'volley-grenades': { name: 'Grenade Round', line: 'Start with grenades!', rules: { loadout: ['grenade'], crates: { pool: ['hammer'], shots: 6 } } },
    'quick-grenades': { name: 'Quick Grenades', line: 'Your launcher reloads faster!', rules: { loadout: [{ weapon: 'grenade', mod: 'quick' }] } },
    'freeze-grenades': { name: 'Freeze Grenades', line: 'Every grenade freezes who it hits!', rules: { loadout: [{ weapon: 'grenade', mod: 'freeze' }] } },
    'big-hammer': { name: 'Big Hammers', line: 'Reach farther on every swing!', rules: { loadout: [{ weapon: 'hammer', mod: 'big' }], endless: true } },
    'strong-hammer': { name: 'Strong Hammers', line: 'Lunge farther and hit harder!', rules: { loadout: [{ weapon: 'hammer', mod: 'strong' }], endless: true } },
    'freeze-hammers': { name: 'Freeze Hammers', line: 'Every hammer freezes who it hits!', rules: { loadout: [{ weapon: 'hammer', mod: 'freeze' }], endless: true } },
    ice: { name: 'Ice', line: 'Freeze them, then smash the ice for a big splat!', rules: { loadout: [{ weapon: 'grenade', mod: 'freeze' }] } },
    'quick-bonks': { name: 'Quick Bonks', line: 'Your hammer swings faster!', rules: { physics: { hammer: { reload: 20 } } } },
    'quick-laser': { name: 'Quick Lasers', line: 'Your laser reloads faster!', rules: { loadout: [{ weapon: 'laser', mod: 'quick' }] } },
    'triple-boomerang': { name: 'Triple Boomerangs', line: 'Every throw sends three!', rules: { loadout: [{ weapon: 'boomerang', mod: 'triple' }], endless: true, crates: false } },
    'big-boomerang': { name: 'Giant Boomerangs', line: 'Twice the size on every throw!', rules: { loadout: [{ weapon: 'boomerang', mod: 'big' }], endless: true, crates: false } },
    'bomb-boomerang': { name: 'Bomb Boomerangs', line: 'Every throw goes boom!', rules: { loadout: [{ weapon: 'boomerang', mod: 'bomb' }], endless: true, crates: false } },
  },
  crates: {
    /** The usual crates of the mode, but more of them and faster. */
    crates: { ...TWISTS.crates, rules: LEGACY_TWISTS.crates },
    'power-crates': { name: 'Power Crates', line: 'Every crate holds a powered-up weapon!', rules: { crates: { pool: POWERED, most: 2, first: [120, 60], gap: [210, 90] } } },
    'ice-crates': {
      name: 'Ice Crates', line: 'Each crate gives one freeze grenade!',
      rules: { crates: { pool: [{ weapon: 'grenade', mod: 'freeze' }], shots: 1, most: 1, first: [150, 60], gap: [240, 90], from: -CRATE.radius } },
    },
    'ice-rain': {
      name: 'Ice Rain', line: 'Nonstop crates full of freeze weapons!',
      rules: { crates: { pool: [{ weapon: 'grenade', mod: 'freeze' }, { weapon: 'hammer', mod: 'freeze' }, { weapon: 'laser', mod: 'freeze' }], shots: 2, most: 5, first: [30, 0], gap: [40, 20] } },
    },
    'yank-orbs': { name: 'Yank Orbs', line: 'Crates hold orbs that pull rivals in!', rules: { crates: { pool: ['yank'], shots: 3, most: 2, first: [120, 60], gap: [210, 90] } } },
  },
  world: {
    bounty: { ...TWISTS.bounty, twist: 'bounty' },
    moon: { ...TWISTS.moon, rules: LEGACY_TWISTS.moon },
    heavy: { name: 'Heavy Hits', line: 'Every hit sends rivals farther!', rules: { knock: 1.3 } },
    splat: { name: 'Splat', line: 'One good hit pops them in your colour!', rules: { strike: 'out', away: SPLASHES.away } },
    'long-hooks': { name: 'Long Hooks', line: 'Your hook reaches farther!', rules: { physics: { move: { hookLength: 480 } } } },
    'team-up': { name: 'Team Up', line: 'Two against two! Win as a pair!', rules: { teams: true } },
    'floor-busters': { name: 'Floor Busters', line: 'Grenades break more floor!', rules: { physics: { blast: { bite: 72 } } } },
    'bouncy-lasers': { name: 'Bouncy Lasers', line: 'Lasers bounce three times!', rules: { physics: { laser: { bounces: 3, reach: 2600 } } } },
  },
} satisfies Record<Axis, Record<string, Card>>;

export type CardId = { [A in Axis]: keyof (typeof CARDS)[A] }[Axis];

export const AXIS = Object.fromEntries((Object.keys(CARDS) as Axis[]).flatMap((axis) => Object.keys(CARDS[axis]).map((id) => [id, axis]))) as Record<CardId, Axis>;
export const cardOf = (id: CardId): Card => (CARDS[AXIS[id]] as Record<string, Card>)[id];

/** Holes and ice already get people out here. With the grenades of Last One Dry on top, rounds can be over in seconds. */
const USUAL_GRENADES = { hits: { grenade: HITS.grenade } };
export const CAKE_RULES: Changes = { physics: USUAL_GRENADES };
export const BONK_RULES: Changes = { loadout: [{ weapon: 'hammer', mod: 'freeze' }], endless: true, crates: false, physics: USUAL_GRENADES };
export const BOOMERANG_RULES: Changes = {
  loadout: ['boomerang'], endless: true, strike: 'out',
  crates: {
    pool: [{ weapon: 'boomerang', mod: 'triple' }, { weapon: 'boomerang', mod: 'big' }, { weapon: 'boomerang', mod: 'bomb' }],
    most: 1, first: [480, 120], gap: [600, 240], from: 70,
  },
};

/** One good hit is a splash, and everybody is right back. With hits that only throw, players save themselves too well: 2 or 3 splashes a round, and a tie in four. */
export const SPLASH_RULES: Changes = {
  goal: { counts: 'splashes', seconds: SPLASHES.seconds, golden: SPLASHES.golden, hurry: [10, 3, 2, 1] }, deadly: false, away: SPLASHES.away, regrow: SPLASHES.regrow,
  strike: 'out', crates: { pool: ['hammer', 'boomerang', 'laser'] },
};

/** Which cards a mode deals. A mode that is about one weapon keeps it. No kind may be more than half of a deck, or it comes up twice in a row. */
export const VARIANTS: Readonly<Record<VariantMode, readonly CardId[]>> = {
  dry: ['hammers', 'grab-bag', 'lucky-dip', 'crates', 'power-crates', 'yank-orbs', 'ice-crates', 'bounty', 'moon', 'team-up'],
  // No Lucky Dip: half of those weapons can't break the floor.
  cake: ['quick-grenades', 'grab-bag', 'crates', 'power-crates', 'yank-orbs', 'floor-busters', 'bounty', 'moon'],
  bonk: ['quick-bonks', 'ice-crates', 'power-crates', 'yank-orbs', 'bounty', 'moon', 'heavy'],
  boomerang: ['triple-boomerang', 'big-boomerang', 'bomb-boomerang', 'crates', 'bounty', 'moon', 'long-hooks'],
  splash: ['hammers', 'grab-bag', 'lucky-dip', 'crates', 'power-crates', 'yank-orbs', 'moon', 'long-hooks', 'team-up'],
  volley: ['volley-grenades', 'big-hammer', 'grab-bag', 'lucky-dip', 'crates', 'power-crates', 'moon', 'long-hooks'],
  football: ['hammers', 'freeze-grenades', 'grab-bag', 'lucky-dip', 'crates', 'power-crates', 'yank-orbs', 'moon', 'long-hooks'],
  fuse: ['freeze-hammers', 'strong-hammer', 'lucky-dip', 'crates', 'power-crates', 'moon', 'long-hooks'],
  catch: ['grenades', 'quick-laser', 'lucky-dip', 'crates', 'power-crates', 'moon', 'long-hooks', 'bouncy-lasers'],
  // Three ways to mess with each other, for the owner to compare. The best one becomes the standard, and others come back on top.
  paint: ['splat', 'ice', 'ice-rain'],
};

/** Modes that are dull without a card, so they get one in the first round of a match too. */
export const NEVER_PLAIN: readonly VariantMode[] = ['paint'];

/** The cards of a mode with everything they change, without those that don't go with its rules. */
export function cardsFor(mode: VariantMode, event: EventId, base?: Changes): (Card & { id: CardId })[] {
  return VARIANTS[mode].flatMap((id) => {
    const card = cardOf(id);
    const rules = card.rules ? over(base, card.rules) : base;
    return problemWith(event, rules ?? {}) ? [] : [{ ...card, id, ...(rules && { rules }) }];
  });
}

/** The same kind of change twice in a row is a pity, the same card is worse. */
const alike = (a: CardId, b: CardId): number => (a === b ? 100 : AXIS[a] === AXIS[b] ? 1 : 0);

export function dealVariant(mode: VariantMode, event: EventId, base: Changes | undefined, turns: Turns, next: Random): Pick<Fixture, 'variant' | 'twist' | 'rules'> {
  const cards = cardsFor(mode, event, base);
  const ids = cards.map(({ id }) => id);
  const key = `variant:${mode}` as const;
  // A saved queue may know cards that are gone by now.
  const queue = (turns[key] ?? []).filter((id): id is CardId => ids.includes(id as CardId));
  // Deal one deck ahead to keep the boundary intact across matches and reloads.
  if (queue.length < 2) queue.push(...lineUp(queue, ids, next, alike));
  turns[key] = queue;
  const drawn = queue.shift();
  const card = cards.find(({ id }) => id === drawn);
  if (!card) return {};
  const { name, line, twist, rules } = card;
  return { variant: { name, line }, ...(twist && { twist }), ...(rules && { rules }) };
}
