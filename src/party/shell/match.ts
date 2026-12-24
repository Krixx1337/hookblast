import { ARENAS } from '../sim';
import { SEATS, type ArenaId, type EventId, type Round, type Seat, type TwistId } from '../sim/types';
import { isTeamEvent, type Changes } from '../sim/rules';
import { random, shuffled, type Random } from './random';

/** Someone in the match, 0–3. Unlike a seat, it stays theirs all match. */
export type Contestant = number;

interface Recipe {
  event: EventId;
  /** Only these maps, whatever they were made for. */
  arenas?: readonly ArenaId[];
  rules?: Changes;
}

/** Modes mixed from what is already there: how to win, on which maps, with which switches turned. */
const RECIPES = {
  cake: { event: 'dry', arenas: ['cake'] },
  bonk: { event: 'dry', rules: { weapon: 'hammer', endless: true, crates: undefined, freeze: { by: ['hammer'] } } },
  boomerang: { event: 'dry', arenas: ['grove'], rules: { weapon: 'boomerang', endless: true, strike: 'out', crates: { weapons: ['boomerang'], powers: ['triple', 'giant', 'bomb'], most: 1, first: [480, 120], gap: [600, 240], from: 70 } } },
} satisfies Record<string, Recipe>;

export type MixId = keyof typeof RECIPES;
export type MatchMode = 'quick' | MixId | EventId;

type QuickMode = Exclude<MatchMode, 'quick' | 'playground'>;
/** What Quick Play deals. Every one comes up before any comes back. */
export const MODES: readonly QuickMode[] = ['dry', 'cake', 'bonk', 'boomerang', 'volley', 'football', 'fuse', 'catch', 'paint'];

/** Maps made for something else that an event is fun on too. */
const GUESTS: Partial<Record<EventId, readonly ArenaId[]>> = { fuse: ['bumper', 'swing', 'towers', 'grove'] };

/** What comes up next: modes under `quick`, maps under their mode. Hand the same one to the next match and it carries on from there. */
export type Turns = Partial<Record<MatchMode, string[]>>;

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
  rules?: Changes;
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

export function createMatch(mode: MatchMode, seed: number, opening?: ArenaId, turns: Turns = {}): Match {
  const next = random(seed);
  const points = Array.from({ length: SEATS }, () => 0);
  const fixtures: Fixture[] = [];
  const seating: Record<EventId, () => Contestant[]> = {
    dry: drySeats(next),
    volley: volleySeats(next),
    fuse: drySeats(next),
    football: volleySeats(next),
    catch: drySeats(next),
    paint: drySeats(next),
    playground: () => [0, 1, 2, 3],
  };
  const deal = (): Exclude<MatchMode, 'quick'> => (mode === 'quick' ? take(turns, 'quick', MODES, next, alike) : mode);
  const arenaFor = (played: Exclude<MatchMode, 'quick'>): ArenaId => {
    if (opening && played === 'dry' && !turns.dry) {
      turns.dry = shuffled(arenasOf('dry').filter((arena) => arena !== opening), next);
      return opening;
    }
    return take(turns, played, arenasOf(played), next);
  };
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
      const played = isDecider && !isMix(mode) ? 'dry' : deal();
      const recipe = recipeOf(played);
      const event = recipe?.event ?? played as EventId;
      const twist = mode === 'quick' && !isDecider && !recipe && fixtures.length >= 1 && next() < TWIST_ODDS ? pickTwist(event, next) : undefined;
      const fixture: Fixture = {
        event, arena: arenaFor(played), seed: Math.floor(next() * 0x7fffffff), seats: seating[event](),
        ...(isDecider && { decider: tied }),
        ...(twist && { twist }),
        ...(isMix(played) && { mix: played }),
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

const DRY_TWISTS: readonly TwistId[] = ['bounty', 'hammers', 'crates', 'moon'];

const pickTwist = (event: EventId, next: Random): TwistId | undefined =>
  (event === 'dry' ? DRY_TWISTS[Math.floor(next() * DRY_TWISTS.length)] : undefined);

/** A recipe without maps of its own plays on those of its event. */
function arenasOf(mode: MatchMode): readonly ArenaId[] {
  const recipe = recipeOf(mode);
  const of = recipe?.event ?? mode as EventId;
  return recipe?.arenas ?? [...ARENAS.filter(({ event, alone }) => event === of && !alone).map(({ id }) => id), ...GUESTS[of] ?? []];
}

/** Too much of the same in a row: two fights to stay dry, or two ball games. */
function alike(a: QuickMode, b: QuickMode): boolean {
  const kind = (mode: QuickMode) => {
    const event = recipeOf(mode)?.event ?? mode as EventId;
    return isTeamEvent(event) ? 'teams' : event;
  };
  return kind(a) === kind(b);
}

/** Shuffles to try. Plenty for any mix with a good order, and over in a moment where there is none. */
const TRIES = 1000;

/** Everything once, in any order, to follow `before`. As few neighbours as possible are `alike`: none, unless too many are. */
export function lineUp<T>(before: readonly T[], all: readonly T[], next: Random, alike: (a: T, b: T) => boolean): T[] {
  let best: T[] = [];
  let fewest = Infinity;
  for (let i = 0; i < TRIES && fewest; i++) {
    const order = shuffled(all, next);
    const clashes = [...before, ...order].filter((entry, at, row) => at > 0 && alike(row[at - 1], entry)).length;
    if (clashes < fewest) [best, fewest] = [order, clashes];
  }
  return best;
}

/** Everything once before any of it comes back. */
function take<T extends string>(turns: Turns, key: MatchMode, all: readonly T[], next: Random, alike = (a: T, b: T) => a === b): T {
  // A saved queue may know things that are gone by now.
  const queue = (turns[key] ?? []).filter((entry): entry is T => all.includes(entry as T));
  // Always one ahead, so the next turn knows what it follows, even in the next match.
  if (queue.length < 2) queue.push(...lineUp(queue, all, next, alike));
  turns[key] = queue;
  return queue.shift()!;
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
