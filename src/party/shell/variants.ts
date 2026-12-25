import { MODS } from '../sim/mods';
import { over, problemWith, LEGACY_TWISTS, type Changes, type Pool } from '../sim/rules';
import { CRATE, HITS, LOW_GRAVITY, SPLASHES } from '../sim/tuning';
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
    ice: { name: 'Ice', line: 'Freeze them, then smash the ice for a big splat!', rules: { strike: 'throw', loadout: [{ weapon: 'grenade', mod: 'freeze' }] } },
    'quick-bonks': { name: 'Quick Bonks', line: 'Your hammer swings faster!', rules: { physics: { hammer: { reload: 20 } } } },
    'quick-laser': { name: 'Quick Lasers', line: 'Your laser reloads faster!', rules: { loadout: [{ weapon: 'laser', mod: 'quick' }] } },
    'triple-boomerang': { name: 'Triple Boomerangs', line: 'Every throw sends three!', rules: { loadout: [{ weapon: 'boomerang', mod: 'triple' }], endless: true, crates: false } },
    'big-boomerang': { name: 'Giant Boomerangs', line: 'Twice the size on every throw!', rules: { loadout: [{ weapon: 'boomerang', mod: 'big' }], endless: true, crates: false } },
    'bomb-boomerang': { name: 'Bomb Boomerangs', line: 'Every throw goes boom!', rules: { loadout: [{ weapon: 'boomerang', mod: 'bomb' }], endless: true, crates: false } },
    'spear-round': { name: 'Spear Round', line: 'Everyone starts with endless spears! Hold to throw harder!', rules: { loadout: ['spear'], endless: true } },
    'freeze-lasers': { name: 'Freeze Lasers', line: 'Every laser beam freezes who it hits!', rules: { loadout: [{ weapon: 'laser', mod: 'freeze' }], endless: true } },
    'freeze-boomerangs': { name: 'Frost Boomerangs', line: 'Every boomerang freezes who it hits!', rules: { loadout: [{ weapon: 'boomerang', mod: 'freeze' }], endless: true } },
    'straight-rockets': { name: 'Straight Rockets', line: 'Zero-gravity grenades that fly straight and fast!', rules: { loadout: ['grenade'], physics: { grenade: { gravity: 0, speed: 1450 } } } },
    'turbo-hammers': { name: 'Turbo Hammers', line: 'Your hammer swings way faster!', rules: { loadout: ['hammer'], endless: true, physics: { hammer: { reload: 14 } } } },
    'kick-lasers': { name: 'Jetpack Lasers', line: 'Every laser shot blasts you backward!', rules: { loadout: [{ weapon: 'laser', mod: 'kick' }], endless: true } },
    'bounce-grenades': { name: 'Ricochet Nades', line: 'Grenades bounce off walls before blowing up!', rules: { loadout: [{ weapon: 'grenade', mod: 'bounce' }] } },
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
      rules: { strike: 'throw', crates: { pool: [{ weapon: 'grenade', mod: 'freeze' }, { weapon: 'hammer', mod: 'freeze' }, { weapon: 'laser', mod: 'freeze' }], shots: 2, most: 5, first: [30, 0], gap: [40, 20] } },
    },
    spears: { name: 'Spears', line: 'Crates hold spears! Hold to throw harder!', rules: { crates: { pool: ['spear'], shots: 3, most: 2, first: [120, 60], gap: [210, 90] } } },
    'boomerang-crates': {
      name: 'Boomerang Crates', line: 'Crates drop powered-up boomerangs!',
      rules: { crates: { pool: [{ weapon: 'boomerang', mod: 'triple' }, { weapon: 'boomerang', mod: 'big' }, { weapon: 'boomerang', mod: 'bomb' }, { weapon: 'boomerang', mod: 'bounce' }], most: 2, first: [120, 60], gap: [210, 90] } },
    },
    'jackpot-crates': {
      name: 'Jackpot Crates', line: 'Fast crates packed with wild weapons!',
      rules: { crates: { pool: POWERED, most: 3, first: [60, 30], gap: [120, 60] } },
    },
    'giant-hammer-crates': {
      name: 'Giant Hammer Crates', line: 'Crates hold giant and super-strong hammers!',
      rules: { crates: { pool: [{ weapon: 'hammer', mod: 'big' }, { weapon: 'hammer', mod: 'strong' }], most: 2, first: [120, 60], gap: [210, 90] } },
    },
    'frost-crates': {
      name: 'Frost Crates', line: 'Crates hold freeze lasers and freeze hammers!',
      rules: { crates: { pool: [{ weapon: 'laser', mod: 'freeze' }, { weapon: 'hammer', mod: 'freeze' }], shots: 2, most: 2, first: [120, 60], gap: [210, 90] } },
    },
    'vortex-crates': {
      name: 'Vortex Crates', line: 'Crates drop inward-pulling vortex weapons!',
      rules: { crates: { pool: [{ weapon: 'grenade', mod: 'pull' }, { weapon: 'hammer', mod: 'pull' }, { weapon: 'laser', mod: 'pull' }, { weapon: 'boomerang', mod: 'pull' }], most: 2, first: [120, 60], gap: [210, 90] } },
    },
  },
  world: {
    bounty: { ...TWISTS.bounty, twist: 'bounty' },
    moon: { ...TWISTS.moon, rules: LEGACY_TWISTS.moon },
    heavy: { name: 'Heavy Hits', line: 'Every hit sends rivals farther!', rules: { knock: 1.3 } },
    'long-hooks': { name: 'Long Hooks', line: 'Your hook reaches farther!', rules: { physics: { move: { hookLength: 480 } } } },
    'team-up': { name: 'Team Up', line: 'Two against two! Win as a pair!', rules: { teams: true } },
    'floor-busters': { name: 'Floor Busters', line: 'Grenades break more floor!', rules: { physics: { blast: { bite: 72 } } } },
    'bouncy-lasers': { name: 'Bouncy Lasers', line: 'Lasers bounce three times!', rules: { physics: { laser: { bounces: 3, reach: 2600 } } } },
    'turbo-surge': {
      name: 'Turbo Surge', line: 'Super speed comes and goes!',
      rules: { spells: { change: { move: { groundControlSpeed: 800, airControlSpeed: 420, groundControlAcceleration: 3200 } }, first: [240, 120], gap: [360, 180], lasts: 360 } },
    },
    'heavy-planet': {
      name: 'Heavy Planet', line: 'Extra-heavy gravity comes and goes!',
      rules: { spells: { change: { move: { gravity: 2300 }, grenade: { gravity: 2200 } }, first: [240, 120], gap: [360, 180], lasts: 360 } },
    },
    'no-hooks': { name: 'No Hooks', line: 'Hooks are off — jump and blast to get around!', rules: { hook: false } },
    'triple-jump': { name: 'Triple Jump', line: 'Three air jumps for everyone!', rules: { physics: { move: { allowedAirJumps: 3 } } } },
    'mega-blasts': { name: 'Mega Blasts', line: 'Huge explosions and super rocket jumps!', rules: { physics: { blast: { radius: 200, core: 72, self: 820 } } } },
    'no-safety-net': { name: 'No Safety Net', line: 'No extra air jump after getting hit!', rules: { spareJump: false } },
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

/** One good hit pops a rival in the attacker's colour. Pushing people about was boring: painting a wall paid better. */
export const PAINT_RULES: Changes = { strike: 'out', away: SPLASHES.away };

export const JOUST_RULES: Changes = {
  loadout: ['spear'], endless: true, spareJump: false,
  crates: { pool: [{ weapon: 'hammer', mod: 'strong' }, { weapon: 'laser', mod: 'freeze' }, { weapon: 'spear', mod: 'bounce' }], most: 1, first: [300, 120], gap: [360, 150] },
};

export const RICOCHET_RULES: Changes = {
  goal: { counts: 'splashes', points: 8, seconds: 40, golden: 10, hurry: [10, 3, 2, 1] }, deadly: false, away: 45, regrow: 300, strike: 'out',
  loadout: ['laser'], endless: true, crates: false,
  physics: { laser: { bounces: 3, reach: 2600, reload: 32 } },
};

export const MOON_RULES: Changes = {
  deadly: true, spareJump: false, knock: 1.4,
  physics: { ...LOW_GRAVITY, move: { ...LOW_GRAVITY.move, hookLength: 480 }, blast: { self: 820 } },
};

export const DUOS_RULES: Changes = {
  teams: true, deadly: true, bowl: true,
  crates: { pool: ['hammer', 'boomerang', 'spear', { weapon: 'laser', mod: 'freeze' }], most: 2, first: [180, 60], gap: [300, 120] },
};

export const MAYHEM_RULES: Changes = {
  goal: { counts: 'splashes', seconds: 40, golden: 10, hurry: [10, 3, 2, 1] }, deadly: false, away: 50, regrow: 240,
  loadout: [...PLAIN, ...POWERED], deal: 'each', endless: true,
  crates: { pool: [...POWERED, 'spear'], most: 3, first: [60, 30], gap: [120, 60], lasts: 300 },
};

export const METEOR_RULES: Changes = {
  loadout: ['hammer'], endless: true, spareJump: false,
  crates: { pool: ['spear', 'boomerang', { weapon: 'hammer', mod: 'strong' }], most: 1, first: [240, 60], gap: [300, 120] },
};

export const KICKER_RULES: Changes = {
  loadout: [{ weapon: 'laser', mod: 'kick' }, { weapon: 'spear', mod: 'kick' }], deal: 'each', endless: true, spareJump: false,
  crates: { pool: [{ weapon: 'grenade', mod: 'kick' }, { weapon: 'boomerang', mod: 'kick' }, { weapon: 'hammer', mod: 'kick' }], most: 2, first: [240, 90], gap: [300, 120] },
};

export const VORTEX_RULES: Changes = {
  loadout: [{ weapon: 'grenade', mod: 'pull' }], endless: true,
  crates: { pool: [{ weapon: 'hammer', mod: 'pull' }, { weapon: 'laser', mod: 'pull' }, { weapon: 'boomerang', mod: 'pull' }], most: 2, first: [240, 90], gap: [300, 120] },
};

/** Frost puts people out here, not water. So it rises in place of the tide, and time is up once it has reached every floor. */
export const BLOCKER_RULES: Changes = {
  // The frost is close on every side, so a hit is a push and not a launch.
  loadout: ['hammer'], endless: true, crates: false, deadly: false, knock: 0.4, goal: { seconds: 45 },
  freeze: { hold: true, ticks: 180, safe: 60, rises: 28 },
};

/** Which cards a mode deals. A mode that is about one weapon keeps it. No kind may be more than half of a deck, or it comes up twice in a row. */
export const VARIANTS: Readonly<Record<VariantMode, readonly CardId[]>> = {
  dry: ['hammers', 'grab-bag', 'lucky-dip', 'spear-round', 'bounce-grenades', 'kick-lasers', 'crates', 'power-crates', 'spears', 'ice-crates', 'vortex-crates', 'bounty', 'moon', 'team-up', 'turbo-surge', 'mega-blasts', 'no-safety-net'],
  // No Lucky Dip: half of those weapons can't break the floor.
  cake: ['quick-grenades', 'grab-bag', 'straight-rockets', 'bounce-grenades', 'crates', 'power-crates', 'spears', 'jackpot-crates', 'floor-busters', 'bounty', 'moon', 'mega-blasts', 'no-safety-net'],
  bonk: ['quick-bonks', 'freeze-lasers', 'freeze-boomerangs', 'strong-hammer', 'ice-crates', 'power-crates', 'spears', 'frost-crates', 'bounty', 'moon', 'heavy', 'turbo-surge', 'no-safety-net'],
  boomerang: ['triple-boomerang', 'big-boomerang', 'bomb-boomerang', 'spear-round', 'crates', 'boomerang-crates', 'jackpot-crates', 'vortex-crates', 'bounty', 'moon', 'long-hooks', 'turbo-surge', 'triple-jump'],
  splash: ['hammers', 'grab-bag', 'lucky-dip', 'spear-round', 'kick-lasers', 'crates', 'power-crates', 'spears', 'jackpot-crates', 'vortex-crates', 'moon', 'long-hooks', 'team-up', 'turbo-surge', 'mega-blasts'],
  volley: ['volley-grenades', 'big-hammer', 'turbo-hammers', 'grab-bag', 'crates', 'power-crates', 'giant-hammer-crates', 'boomerang-crates', 'moon', 'long-hooks', 'turbo-surge', 'heavy-planet', 'triple-jump'],
  football: ['hammers', 'freeze-grenades', 'grab-bag', 'lucky-dip', 'straight-rockets', 'crates', 'power-crates', 'spears', 'vortex-crates', 'moon', 'long-hooks', 'turbo-surge', 'mega-blasts', 'triple-jump'],
  fuse: ['freeze-hammers', 'strong-hammer', 'turbo-hammers', 'lucky-dip', 'crates', 'power-crates', 'giant-hammer-crates', 'frost-crates', 'moon', 'long-hooks', 'turbo-surge', 'heavy-planet', 'triple-jump'],
  catch: ['grenades', 'quick-laser', 'kick-lasers', 'lucky-dip', 'crates', 'power-crates', 'jackpot-crates', 'vortex-crates', 'moon', 'long-hooks', 'bouncy-lasers', 'turbo-surge', 'triple-jump'],
  // With ice, hits throw instead of popping, or nobody would ever freeze.
  paint: ['ice', 'quick-grenades', 'straight-rockets', 'bounce-grenades', 'ice-rain', 'power-crates', 'jackpot-crates', 'vortex-crates', 'moon', 'long-hooks', 'team-up', 'turbo-surge', 'mega-blasts'],
  joust: ['freeze-lasers', 'kick-lasers', 'grab-bag', 'lucky-dip', 'crates', 'power-crates', 'frost-crates', 'giant-hammer-crates', 'bounty', 'moon', 'long-hooks', 'turbo-surge'],
  ricochet: ['quick-laser', 'kick-lasers', 'lucky-dip', 'power-crates', 'jackpot-crates', 'vortex-crates', 'moon', 'long-hooks', 'turbo-surge', 'no-hooks'],
  moon: ['straight-rockets', 'bounce-grenades', 'spear-round', 'kick-lasers', 'crates', 'power-crates', 'vortex-crates', 'jackpot-crates', 'bounty', 'heavy-planet', 'turbo-surge', 'no-hooks'],
  duos: ['hammers', 'spear-round', 'freeze-lasers', 'grab-bag', 'crates', 'power-crates', 'frost-crates', 'vortex-crates', 'moon', 'heavy', 'mega-blasts', 'no-safety-net'],
  mayhem: ['spear-round', 'freeze-lasers', 'kick-lasers', 'turbo-hammers', 'jackpot-crates', 'frost-crates', 'vortex-crates', 'boomerang-crates', 'moon', 'heavy', 'turbo-surge', 'triple-jump'],
  meteor: ['big-hammer', 'strong-hammer', 'turbo-hammers', 'freeze-hammers', 'crates', 'power-crates', 'giant-hammer-crates', 'vortex-crates', 'bounty', 'moon', 'heavy-planet', 'triple-jump'],
  kicker: ['kick-lasers', 'bounce-grenades', 'straight-rockets', 'lucky-dip', 'crates', 'power-crates', 'jackpot-crates', 'vortex-crates', 'bounty', 'moon', 'no-hooks', 'triple-jump'],
  vortex: ['bounce-grenades', 'straight-rockets', 'freeze-boomerangs', 'grab-bag', 'crates', 'power-crates', 'vortex-crates', 'frost-crates', 'bounty', 'moon', 'mega-blasts', 'no-safety-net'],
  blocker: ['strong-hammer', 'big-hammer', 'turbo-hammers', 'freeze-hammers', 'crates', 'giant-hammer-crates', 'frost-crates', 'vortex-crates', 'long-hooks', 'triple-jump', 'no-safety-net', 'turbo-surge'],
};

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
