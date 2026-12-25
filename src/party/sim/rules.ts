import { MODS } from './mods';
import { changed, PARTY, type Physics, type PhysicsChange } from './physics';
import { CATCH, CRATE, DRY_GRENADE, DRY_HAMMER, FREEZE, LOW_GRAVITY, PAINT, TICK_RATE } from './tuning';
import type { EventId, Kit, Player, Round, RoundSetup, Seat, TwistId, WeaponId } from './types';

/**
 * The switches a mode is made of. Shared code asks these and never which mode it is, so a new mode gets every
 * weapon, block and map for free. `goal` says what wins, and `events` runs what a mode brings along: a tide, a bomb, a ball.
 */
export interface Rules {
  goal: Goal;
  /** What players start with, and get back once a crate kit is used up. */
  loadout: Pool;
  /** One kit out of `loadout` for everybody, or one for each. In teams, each player then has a rival with the same one. */
  deal: 'same' | 'each';
  /** Two against two. Partners can't hurt or hook each other, and start on their own side. */
  teams: boolean;
  /** Seats get their starting spots by chance. */
  shuffled: boolean;
  /** Weapons work on rivals. */
  hurt: boolean;
  /** How hard hits throw. 1 is normal. */
  knock: number;
  /** Rivals can be hooked. */
  hook: boolean;
  /** Bodies push each other. */
  bump: boolean;
  /** Thrown players knock others over. */
  bowl: boolean;
  /** Whoever gets hit has an air jump left to come back with. */
  spareJump: boolean;
  /** Everyone, and every shot, stays on their team's half. */
  halves: boolean;
  /** Starting kits never run out, and crate kits wear off over time. */
  endless: boolean;
  /** Only whoever has the bomb may use the usual weapon. */
  carrierOnly: boolean;
  /** What a solid hit does to a rival, whatever the weapon: throws them, catches them (only zCatch knows how), or takes them out. A weak splash always throws. */
  strike: 'throw' | 'catch' | 'out';
  /** Falling in the water puts you out of the round. Otherwise you just start again from your spot. */
  deadly: boolean;
  /** Ticks they are gone before starting again, where that isn't deadly. Right away without. */
  away?: number;
  /** Nothing counts and it never ends. People pick their own weapons, and start over whenever they like. */
  practice: boolean;
  /** Ticks until broken floor grows back. It stays broken without. */
  regrow?: number;
  freeze: FreezeRules;
  crates?: CrateRules;
  /** Now and then the physics change for a while. */
  spells?: SpellRules;
}

/** What wins a round. It ends as soon as only one side is left, and earlier if this says so. The most wins, and those who are level share it. */
export interface Goal {
  /** What each side collects. `nothing`: whoever is left wins. `splashes` are rivals knocked in, `held` those in bubbles. The ball games keep their own score, `goals`. */
  counts: 'nothing' | 'goals' | 'splashes' | 'held' | 'paint';
  /** Time is up after this long. */
  seconds?: number;
  /** A side that has this many has won. */
  points?: number;
  /** Level when time is up? Play on until they aren't, for this many seconds at most. */
  golden?: number;
  /** Seconds before the end that get called out. */
  hurry: readonly number[];
}

/** The numbers are explained at `FREEZE`. Frost on a map uses them too. */
export interface FreezeRules extends Readonly<typeof FREEZE> {
  /** What somebody frozen can still do. */
  keeps: readonly ('move' | 'jump' | 'hook' | 'fire')[];
  /** Ice doesn't melt inside a frost zone: the full time only starts once out of it. A hit still smashes it. */
  hold?: boolean;
  /** Seconds of play before the lowest frost on the map starts to rise, for maps where no tide ends a round. Never at 0. */
  rises?: number;
}

export interface SpellRules {
  change: PhysicsChange;
  /** Ticks to the first warning, and from the end of one to the next, each with up to how many more by chance. */
  first: readonly [number, number];
  gap: readonly [number, number];
  lasts: number;
}

/** Kits to draw from. An entry with weight 2 comes up twice as often as one without a weight. */
export type Pool = readonly (WeaponId | Kit & { weight?: number })[];

export interface CrateRules {
  pool: Pool;
  /** How many lie around at once. */
  most: number;
  /** Ticks to the first one and between two, each with up to how many more by chance. */
  first: readonly [number, number];
  gap: readonly [number, number];
  /** Height they start from. */
  from: number;
  /** How many shots are in one, if not the usual. */
  shots?: number;
  /** Ticks until the kit is gone again. `CRATE.lasts` for endless loadouts or unlimited crate ammo if omitted. */
  lasts?: number;
}

const CRATES: CrateRules = { pool: ['hammer', 'boomerang'], most: 2, first: [150, 90], gap: [330, 180], from: -CRATE.radius };

const BASE: Rules = {
  goal: { counts: 'nothing', hurry: [] },
  teams: false, shuffled: true, hurt: true, knock: 1, hook: true, bump: true, bowl: true, spareJump: false, halves: false,
  loadout: ['grenade'], deal: 'same', endless: false, carrierOnly: false, strike: 'throw', deadly: false, practice: false, crates: CRATES,
  freeze: { ...FREEZE, keeps: [], hold: false, rises: 0 },
};

/** What a mode, variant or recipe turns: switches and physics. Whatever comes later wins. `crates: false` turns them off. */
export type Changes = Partial<Omit<Rules, 'freeze' | 'crates' | 'goal'>> & { goal?: Partial<Goal>; freeze?: Partial<FreezeRules>; crates?: Partial<CrateRules> | false; physics?: PhysicsChange };

/** Changes to physics go together number by number, so a card that changes one weapon leaves the mode's others alone. */
function joined(change: object, more: object): PhysicsChange {
  const result = { ...change } as Record<string, unknown>;
  for (const [key, value] of Object.entries(more)) {
    const old = result[key];
    result[key] = typeof old === 'object' && typeof value === 'object' ? joined(old as object, value) : value;
  }
  return result;
}

/** Both, with `more` on top. The goal, freezing, crates and physics change field by field. */
export const over = (rules: Changes = {}, more: Changes = {}): Changes => {
  const crates = more.crates ? { ...rules.crates || undefined, ...more.crates } : more.crates ?? rules.crates;
  return {
    ...rules, ...more,
    ...((rules.goal || more.goal) && { goal: { ...rules.goal, ...more.goal } }),
    ...((rules.freeze || more.freeze) && { freeze: { ...rules.freeze, ...more.freeze } }),
    ...(crates !== undefined && { crates }),
    ...(rules.physics && more.physics && { physics: joined(rules.physics, more.physics) }),
  };
};

const MODES: Readonly<Record<EventId, Changes>> = {
  dry: { spareJump: true, deadly: true, physics: { hits: { grenade: DRY_GRENADE, hammer: DRY_HAMMER } }, crates: { pool: [...CRATES.pool, { weapon: 'laser', mod: 'freeze', weight: 0.4 }], most: 1, first: [CRATE.calm, 0] } },
  volley: {
    goal: { counts: 'goals' }, teams: true, shuffled: false, hurt: false, hook: false, bump: false, bowl: false, halves: true, loadout: ['hammer'], endless: true,
    crates: { pool: ['grenade'], most: 1, gap: [540, 180], from: 36, lasts: 360 },
  },
  fuse: { loadout: ['hammer'], endless: true, deadly: true, crates: { pool: [{ weapon: 'hammer', mod: 'freeze' }, { weapon: 'laser', mod: 'freeze' }], most: 1, first: [150, 60], gap: [240, 120], shots: 2, lasts: 600 } },
  football: { goal: { counts: 'goals' }, teams: true, shuffled: false, crates: false },
  catch: { goal: { counts: 'held', seconds: CATCH.seconds, hurry: [CATCH.final] }, bowl: false, loadout: ['laser'], endless: true, strike: 'catch', crates: false },
  paint: { goal: { counts: 'paint', seconds: PAINT.seconds, hurry: [10, 3, 2, 1] }, knock: PAINT.knock, freeze: { ticks: PAINT.ice }, crates: false },
  playground: { shuffled: false, practice: true, endless: true, crates: false, regrow: 5 * TICK_RATE },
};

/** Switches behind old twist IDs that can still be replayed. Bounty lives with its event. */
export const LEGACY_TWISTS: Readonly<Record<Exclude<TwistId, 'bounty'>, Changes>> = {
  hammers: { loadout: ['hammer'], endless: true, crates: false },
  crates: { crates: { most: 2, first: [11, 0], gap: [130, 0] } },
  moon: { spells: { change: LOW_GRAVITY, first: [300, 120], gap: [420, 180], lasts: 390 } },
};

type Mix = Pick<RoundSetup, 'event' | 'twist' | 'rules'>;
const layersOf = ({ event, twist, rules }: Mix): Changes[] => [MODES[event], (twist && twist !== 'bounty' ? LEGACY_TWISTS[twist] : undefined) ?? {}, rules ?? {}];

export function rulesOf(mix: Mix): Rules {
  // The changes go together first, so that part of `crates` on top of `false` starts from the usual ones of the event.
  const [usual, ...changes] = layersOf(mix);
  const { physics: _, freeze, crates, goal, ...rules } = over(over(BASE, usual), changes.reduce(over));
  return { ...BASE, ...rules, goal: { ...BASE.goal, ...goal }, freeze: { ...BASE.freeze, ...freeze }, crates: crates ? { ...CRATES, ...crates } : undefined };
}

export const kitOf = (choice: Pool[number]): Kit => typeof choice === 'string' ? { weapon: choice } : { weapon: choice.weapon, ...(choice.mod && { mod: choice.mod }) };

export const weightOf = (choice: Pool[number]): number => typeof choice === 'string' ? 1 : choice.weight ?? 1;

export const sameKit = (a: Kit, b: Kit): boolean => a.weapon === b.weapon && a.mod === b.mod;

export function kitProblem({ weapon, mod }: Kit): string | undefined {
  if (mod === undefined) return;
  if (!Object.hasOwn(MODS, mod)) return `unknown modifier '${mod}'`;
  if (!MODS[mod].weapons.includes(weapon)) return `${mod} does not fit ${weapon}`;
}

export function poolProblem(name: string, pool: Pool): string | undefined {
  if (!pool.length) return `${name} needs at least one weapon`;
  for (const choice of pool) {
    const weight = weightOf(choice);
    if (!Number.isFinite(weight) || weight <= 0) return `${name}: a weight is a number above 0, not ${weight}`;
    const problem = kitProblem(kitOf(choice));
    if (problem) return problem;
  }
}

/** Why these switches can't work together once the event's defaults are in place. */
export function problemWith(event: EventId, rules: Changes): string | undefined {
  const { carrierOnly, crates, deadly, goal, hurt, loadout, practice, strike } = rulesOf({ event, rules });
  const { counts, seconds = 0, points = 0 } = goal;
  if ((counts === 'goals') !== (event === 'football' || event === 'volley')) return 'goals are for the ball games, and nothing else counts there';
  if (counts === 'paint' && event !== 'paint') return 'only Paint Fight has paint to count';
  if (counts === 'held' && event !== 'catch') return 'only zCatch has bubbles to count';
  const getsSmaller = event === 'fuse' || event === 'dry' && deadly;
  if (!practice && counts !== 'goals' && !getsSmaller && !(seconds > 0) && !(points > 0 && counts !== 'nothing')) return 'nobody goes out for good, so the goal needs seconds or points';
  if (event === 'catch' && (strike !== 'catch' || !hurt)) return 'zCatch needs hits that catch';
  if (event !== 'catch' && strike === 'catch') return 'only zCatch can catch players';
  if (event !== 'fuse' && carrierOnly) return 'only Bomb Tag has a carrier';
  if (event === 'fuse' && !hurt) return 'Bomb Tag needs hits to pass the bomb on';

  if (practice && event !== 'playground' && event !== 'football' && event !== 'volley') return 'only the playground and the ball games can be practised';

  const problem = poolProblem('loadout', loadout) ?? (crates && poolProblem('crates.pool', crates.pool));
  if (problem) return problem;
  // The event's default crates can still land solid hits when a mix changes the strike rule.
  const packed = rules.crates && crates && crates.most > 0 ? crates.pool : [];
  for (const { weapon, mod } of [...loadout, ...packed].map(kitOf)) {
    if (mod !== 'freeze') continue;
    if (!hurt) return 'weapons cannot freeze players with hurt off';
    // Only grenade blasts can graze.
    if (strike !== 'throw' && weapon !== 'grenade') return `${weapon} hits are always solid, so they cannot freeze with strike '${strike}'`;
  }
}

/** Teeworlds, then Party, then the mode, the twist and the recipe. */
export const physicsOf = (mix: Mix): Physics => layersOf(mix).reduce((so, { physics }) => (physics ? changed(so, physics) : so), PARTY);

/** Ball games: always two against two, with a score for each team. In other events teams are up to the round's own rules. */
export const isTeamEvent = (event: EventId): boolean => rulesOf({ event }).teams;

/** Whether this player holds something out of a crate, even if it is just like their own. */
export const borrowed = (player: Player): boolean => player.kitUntil !== undefined || !sameKit(player, player.own);

/** Whether this player may use what they hold. Something out of a crate is anybody's. */
export const hasWeapon = ({ rules, bomb, players }: Pick<Round, 'rules' | 'bomb' | 'players'>, seat: Seat): boolean => !rules.carrierOnly || bomb?.holder === seat || borrowed(players[seat]);

/** Partners don't hurt or hook each other. The ball counts as nobody. */
export const mates = ({ rules }: Pick<Round, 'rules'>, a: Seat, b: Seat): boolean => rules.teams && a !== b && a >> 1 === b >> 1;

/** Who plays together, as one number: a pair in teams, otherwise everybody is a side of their own. */
export const sideOf = ({ rules }: Pick<Round, 'rules'>, seat: Seat): number => rules.teams ? seat >> 1 : seat;

/** How many sides these seats belong to. */
export const sidesOf = (round: Pick<Round, 'rules'>, seats: readonly Seat[]): number => new Set(seats.map(seat => sideOf(round, seat))).size;

/** What each seat has of what the goal counts. Partners have it together. */
export function tallyOf(round: Pick<Round, 'rules' | 'players' | 'score' | 'splashes' | 'paint'>): number[] {
  const own = round.players.map(({ seat }) => {
    switch (round.rules.goal.counts) {
      case 'nothing': return 0;
      case 'goals': return seat % 2 ? 0 : round.score[seat >> 1];
      case 'splashes': return round.splashes[seat];
      case 'held': return round.players.filter(({ caught }) => caught?.by === seat).length;
      case 'paint': return round.paint!.counts[seat];
    }
  });
  return own.map((_, seat) => own.reduce((sum, count, other) => sum + (sideOf(round, other) === sideOf(round, seat) ? count : 0), 0));
}

/** Everybody who wins when these did best. A partner wins along, also from the water. Two teams that are level both get nothing. */
export function winnersWith(round: Pick<Round, 'rules' | 'players'>, best: readonly Seat[]): Seat[] {
  if (!round.rules.teams) return [...best];
  return sidesOf(round, best) === 1 ? round.players.map(({ seat }) => seat).filter(seat => sideOf(round, seat) === sideOf(round, best[0])) : [];
}

/** Whether what `by` does to this player counts. */
export const canHurt = (round: Pick<Round, 'rules'>, by: Seat, victim: Seat): boolean => round.rules.hurt && by !== victim && !mates(round, by, victim);
