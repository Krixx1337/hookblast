import { ARENAS } from '../sim';
import { SEATS, type ArenaId, type EventId, type Round, type Seat, type TwistId } from '../sim/types';
import type { Rules } from '../sim/rules';
import { random, shuffled, type Random } from './random';

/** Someone in the match, 0–3. Unlike a seat, it stays theirs all match. */
export type Contestant = number;

interface Recipe {
  event: EventId;
  /** Only these maps, whatever they were made for. */
  arenas?: readonly ArenaId[];
  rules?: Partial<Rules>;
}

/** Modes mixed from what is already there: how to win, on which maps, with which switches turned. */
const RECIPES = {
  cake: { event: 'dry', arenas: ['cake'] },
  boomerang: { event: 'dry', arenas: ['grove'], rules: { weapon: 'boomerang', endless: true, oneHit: true, crates: undefined } },
} satisfies Record<string, Recipe>;

export type MixId = keyof typeof RECIPES;
export type MatchMode = 'quick' | MixId | EventId;

const isMix = (mode: MatchMode): mode is MixId => mode in RECIPES;
const recipeOf = (mode: MatchMode): Recipe | undefined => (isMix(mode) ? RECIPES[mode] : undefined);

export const POINTS_TO_WIN = 5;
/** Share of Quick Play rounds with a twist, after the first. */
const TWIST_ODDS = 0.2;

export interface Fixture {
  event: EventId;
  arena: ArenaId;
  seed: number;
  /** Who sits where: contestant by seat. */
  seats: readonly Contestant[];
  /** The tied contestants playing for the match, in a decider. */
  decider?: readonly Contestant[];
  /** Optional round twist modifier. */
  twist?: TwistId;
  /** The recipe this round came from, for its own name and goal. */
  mix?: MixId;
  rules?: Partial<Rules>;
}

/** What a finished round means for the match. `lasted` is by seat; more is better. */
export interface Outcome {
  winners: readonly Seat[];
  lasted: readonly number[];
  /** Seat that knocked out the crowned player in a Bounty round. */
  bounty?: Seat;
}

export interface Match {
  readonly mode: MatchMode;
  readonly points: number[];
  /** Everything played so far, the current round last. */
  readonly fixtures: readonly Fixture[];
  readonly champion?: Contestant;
  next(): Fixture;
  /** Returns who gained a point. */
  finish(outcome: Outcome): Contestant[];
}

/** Every pair of partners, each shown by its left team. */
const TEAMS: readonly (readonly [Contestant, Contestant])[] = [[0, 1], [0, 2], [0, 3]];

export function createMatch(mode: MatchMode, seed: number, opening?: ArenaId): Match {
  const next = random(seed);
  const points = Array.from({ length: SEATS }, () => 0);
  const fixtures: Fixture[] = [];
  const recipe = recipeOf(mode);
  const events = eventOrder(mode, next);
  const arenas: Record<EventId, () => ArenaId> = {
    dry: arenaOrder('dry', next, opening),
    volley: arenaOrder('volley', next),
    fuse: arenaOrder('fuse', next),
    football: arenaOrder('football', next),
    catch: arenaOrder('catch', next),
    paint: arenaOrder('paint', next),
    playground: arenaOrder('playground', next),
  };
  const seating: Record<EventId, () => Contestant[]> = {
    dry: drySeats(next),
    volley: volleySeats(next),
    fuse: drySeats(next),
    football: volleySeats(next),
    catch: drySeats(next),
    paint: drySeats(next),
    playground: () => [0, 1, 2, 3],
  };
  const mixed = recipe?.arenas && takeTurns(recipe.arenas, next);
  let champion: Contestant | undefined;

  const leaders = (): Contestant[] => {
    const best = Math.max(...points);
    return best < POINTS_TO_WIN ? [] : points.flatMap((value, id) => (value === best ? [id] : []));
  };

  return {
    mode, points, fixtures,
    get champion() { return champion; },
    next() {
      const tied = mode === 'playground' ? [] : leaders();
      const isDecider = tied.length > 1;
      const event = isDecider ? 'dry' : events();
      const twist = mode === 'quick' && !isDecider && fixtures.length >= 1 && next() < TWIST_ODDS ? pickTwist(event, next) : undefined;
      const fixture: Fixture = {
        event, arena: mixed ? mixed() : arenas[event](), seed: Math.floor(next() * 0x7fffffff), seats: seating[event](),
        ...(isDecider && { decider: tied }),
        ...(twist && { twist }),
        ...(isMix(mode) && { mix: mode }),
        ...(recipe?.rules && { rules: recipe.rules }),
      };
      fixtures.push(fixture);
      return fixture;
    },
    finish({ winners, lasted, bounty }) {
      const fixture = fixtures[fixtures.length - 1];
      if (!fixture || fixture.event === 'playground') return [];
      let gained = winners.map((seat) => fixture.seats[seat]);
      if (fixture.decider) {
        // Someone else may win the round. The match goes to whichever tied player stayed dry longest.
        const time = (id: Contestant) => lasted[fixture.seats.indexOf(id)];
        const longest = Math.max(...fixture.decider.map(time));
        gained = fixture.decider.filter((id) => time(id) === longest);
      }
      for (const id of gained) points[id] += 1;
      if (bounty !== undefined && !fixture.decider) {
        const hunter = fixture.seats[bounty];
        if (hunter !== undefined) {
          points[hunter] += 1;
          if (!gained.includes(hunter)) gained = [...gained, hunter];
        }
      }
      const best = leaders();
      if (best.length === 1) champion = best[0];
      return gained;
    },
  };
}

export function outcomeOf(round: Round, bounty?: Seat): Outcome {
  return {
    winners: round.winners,
    lasted: round.players.map(({ out, seat }) => (round.winners.includes(seat) ? Infinity : out?.tick ?? round.tick)),
    ...(bounty !== undefined && { bounty }),
  };
}

const DRY_TWISTS: readonly TwistId[] = ['bounty', 'hammers', 'crates'];

function pickTwist(event: EventId, next: Random): TwistId | undefined {
  if (event === 'dry') return DRY_TWISTS[Math.floor(next() * DRY_TWISTS.length)];
  if (event === 'volley') return 'unstable';
  return undefined;
}

/** Two dry rounds for every pair of team events, opening randomly and never putting two team events in a row. */
function eventOrder(mode: MatchMode, next: Random): () => EventId {
  if (mode !== 'quick') return () => recipeOf(mode)?.event ?? mode as EventId;
  let queue: EventId[] = [];
  let last: EventId | undefined;
  return () => {
    if (queue.length === 0) {
      const [a, b]: [EventId, EventId] = next() < 0.5 ? ['volley', 'fuse'] : ['fuse', 'volley'];
      if (last === undefined) {
        const roll = next();
        queue = roll < 1 / 3 ? ['dry', a, 'dry', b] : roll < 2 / 3 ? [a, 'dry', b, 'dry'] : [b, 'dry', a, 'dry'];
      } else {
        queue = last === 'dry' ? [a, 'dry', b, 'dry'] : ['dry', a, 'dry', b];
      }
    }
    last = queue.shift()!;
    return last;
  };
}

const arenaOrder = (event: EventId, next: Random, opening?: ArenaId): (() => ArenaId) =>
  takeTurns(ARENAS.filter((arena) => arena.event === event && !arena.alone).map(({ id }) => id), next, opening);

/** Every arena once before any comes back, and never the same one twice in a row. */
function takeTurns(arenas: readonly ArenaId[], next: Random, opening?: ArenaId): () => ArenaId {
  let queue: ArenaId[] = [];
  let last: ArenaId | undefined;
  return () => {
    if (queue.length === 0) {
      queue = shuffled(arenas, next);
      const first = last === undefined && opening ? opening : undefined;
      if (first) queue = [first, ...queue.filter((arena) => arena !== first)];
      else if (queue.length > 1 && queue[0] === last) queue.push(queue.shift()!);
    }
    last = queue.shift()!;
    return last;
  };
}

/** Everyone gets every starting spot equally often. */
function drySeats(next: Random): () => Contestant[] {
  const order = shuffled([0, 1, 2, 3], next);
  return () => {
    const seats = [...order];
    order.push(order.shift()!);
    return seats;
  };
}

/** A new partner every volley, on alternating sides. */
function volleySeats(next: Random): () => Contestant[] {
  let queue: (readonly [Contestant, Contestant])[] = [];
  let flipped = next() < 0.5;
  return () => {
    if (queue.length === 0) queue = shuffled(TEAMS, next);
    const team = queue.shift()!;
    const rivals = [0, 1, 2, 3].filter((id) => !team.includes(id));
    flipped = !flipped;
    return flipped ? [...rivals, ...team] : [...team, ...rivals];
  };
}
