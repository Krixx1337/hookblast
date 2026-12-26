import { ARENAS } from '../sim';
import { isGone } from '../sim/queries';
import { SEATS, type ArenaId, type EventId, type Round, type Seat, type TwistId } from '../sim/types';
import { isTeamEvent, rulesOf, tallyOf, type Changes } from '../sim/rules';
import { lineUp, random, shuffled, type Random } from './random';
import {
  BLOCKER_RULES, BONK_RULES, BOOMERANG_RULES, CAKE_RULES, dealVariant, DUOS_RULES, JOUST_RULES, KICKER_RULES, MAYHEM_RULES, METEOR_RULES, MOON_RULES, PAINT_RULES, RICOCHET_RULES, SPLASH_RULES, VORTEX_RULES, type VariantMode,
} from './variants';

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
  cake: { event: 'dry', arenas: ['cake', 'cupcakes'], rules: CAKE_RULES },
  bonk: { event: 'dry', rules: BONK_RULES },
  boomerang: { event: 'dry', arenas: ['grove', 'pagoda'], rules: BOOMERANG_RULES },
  splash: { event: 'dry', rules: SPLASH_RULES },
  paint: { event: 'paint', rules: PAINT_RULES },
  joust: { event: 'dry', arenas: ['towers', 'bumper', 'swing', 'raft', 'factory'], rules: JOUST_RULES },
  ricochet: { event: 'dry', arenas: ['range', 'prism', 'bumper'], rules: RICOCHET_RULES },
  moon: { event: 'dry', arenas: ['towers', 'swing', 'geyser', 'volcano'], rules: MOON_RULES },
  duos: { event: 'dry', arenas: ['raft', 'towers', 'bumper', 'icebox', 'factory'], rules: DUOS_RULES },
  mayhem: { event: 'dry', arenas: ['raft', 'bumper', 'geyser', 'volcano', 'river', 'factory'], rules: MAYHEM_RULES },
  meteor: { event: 'dry', arenas: ['volcano'], rules: METEOR_RULES },
  kicker: { event: 'dry', arenas: ['moonpool', 'towers', 'swing', 'raft', 'factory'], rules: KICKER_RULES },
  vortex: { event: 'dry', arenas: ['raft', 'bumper', 'geyser', 'icebox', 'moonpool'], rules: VORTEX_RULES },
  blocker: { event: 'dry', arenas: ['blocker', 'lanterns', 'coldstore'], rules: BLOCKER_RULES },
} satisfies Record<string, Recipe>;

export type MixId = keyof typeof RECIPES;
export type MatchMode = 'quick' | MixId | EventId;

/** What Quick Play deals. Every one comes up before any comes back. */
export const MODES: readonly VariantMode[] = [
  'dry', 'cake', 'bonk', 'boomerang', 'splash', 'joust', 'ricochet', 'moon', 'duos', 'mayhem', 'meteor', 'kicker', 'vortex', 'blocker',
  'volley', 'football', 'fuse', 'catch', 'paint',
];

/** Gameplay family of each mode, so Quick Play never deals two of the same kind in a row. */
export const FAMILY: Readonly<Record<VariantMode, 'knockout' | 'duel' | 'score' | 'teams' | 'tag'>> = {
  dry: 'knockout', cake: 'knockout', meteor: 'knockout', moon: 'knockout',
  bonk: 'duel', boomerang: 'duel', joust: 'duel', kicker: 'duel', vortex: 'duel', blocker: 'duel',
  splash: 'score', ricochet: 'score', mayhem: 'score', paint: 'score',
  volley: 'teams', football: 'teams', duos: 'teams',
  fuse: 'tag', catch: 'tag',
};

/** Maps made for something else that an event is fun on too. */
const GUESTS: Partial<Record<EventId, readonly ArenaId[]>> = { fuse: ['bumper', 'swing', 'towers', 'grove', 'pagoda', 'factory'] };

/** What comes up next: modes under `quick`, maps under their mode, variants under `variant:<mode>`. */
export type Turns = Partial<Record<MatchMode | `variant:${VariantMode}`, string[]>>;

const isMix = (mode: MatchMode): mode is MixId => mode in RECIPES;
const recipeOf = (mode: MatchMode): Recipe | undefined => (isMix(mode) ? RECIPES[mode] : undefined);

export const POINTS_TO_WIN = 4;
/** Whoever tries the game for the first time gets to a podium, and a rematch, sooner. */
const FIRST_MATCH = 3;

/** `played` counts matches alone. Nobody counts those on a couch, so they are never the first. */
export const targetFor = (people: number, played: number): number => (people === 1 && played === 0 ? FIRST_MATCH : POINTS_TO_WIN);

export interface Fixture {
  event: EventId;
  arena: ArenaId;
  seed: number;
  /** Who sits where: contestant by seat. */
  seats: readonly Contestant[];
  /** The tied contestants playing for the match, in a decider. */
  decider?: readonly Contestant[];
  /** Bounty changes scoring. Other twist IDs can still be used by dev replays. */
  twist?: TwistId;
  /** The name and explanation of a change dealt for this round. */
  variant?: { name: string; line: string };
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

/** What the playground can be: a bit of everything, or the real thing with a ball and nobody keeping score. */
export type Yard = 'playground' | 'football' | 'volley';
const BALL_GAME: Changes = { practice: true, endless: true, crates: false };
export const YARDS: Readonly<Record<Yard, Pick<Fixture, 'event' | 'arena' | 'rules'>>> = {
  playground: { event: 'playground', arena: 'playground' },
  football: { event: 'football', arena: 'pitch', rules: BALL_GAME },
  volley: { event: 'volley', arena: 'court', rules: BALL_GAME },
};

export interface Match {
  readonly mode: MatchMode;
  /** How many points win it. */
  readonly target: number;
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

export function createMatch(mode: MatchMode, seed: number, opening?: ArenaId, turns: Turns = {}, vary = true, target = POINTS_TO_WIN): Match {
  const next = random(seed);
  // Changing a variant deck doesn't reroll maps, seats or round seeds.
  const nextVariant = random(~seed);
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
  // Pairs for a card that makes teams. On a generator of its own, so it moves nothing else about.
  const paired = volleySeats(random(seed ^ 0x5eed));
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
    return best < target ? [] : points.flatMap((value, id) => (value === best ? [id] : []));
  };

  return {
    mode, target, points, fixtures,
    get champion() { return champion; },
    next() {
      const tied = mode === 'playground' ? [] : leaders();
      const isDecider = tied.length > 1;
      const played = isDecider && !isMix(mode) ? 'dry' : deal();
      const recipe = recipeOf(played);
      const event = recipe?.event ?? played as EventId;
      const dealt = vary && !isDecider && fixtures.length > 0 && played !== 'playground'
        ? dealVariant(played, event, recipe?.rules, turns, nextVariant)
        : undefined;
      const arena = arenaFor(played);
      const roundSeed = Math.floor(next() * 0x7fffffff);
      // Takes its turn also when a card makes pairs, or the seats of all later rounds would move.
      const usual = seating[event]();
      const teams = !isTeamEvent(event) && rulesOf({ event, rules: dealt?.rules ?? recipe?.rules }).teams;
      const fixture: Fixture = {
        event, arena, seed: roundSeed, seats: teams ? paired() : usual,
        ...(isDecider && { decider: tied }),
        ...(isMix(played) && { mix: played }),
        ...(recipe?.rules && { rules: recipe.rules }),
        ...dealt,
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
  // Where nobody goes out, who did better decides between those who didn't win.
  const tally = tallyOf(round);
  return {
    winners: round.winners,
    lasted: round.players.map((player) => (round.winners.includes(player.seat) ? Infinity : isGone(player) ? player.out!.tick : round.tick + tally[player.seat])),
    ...(bounty !== undefined && { bounty }),
  };
}

/** A recipe without maps of its own plays on those of its event. */
function arenasOf(mode: MatchMode): readonly ArenaId[] {
  const recipe = recipeOf(mode);
  const of = recipe?.event ?? mode as EventId;
  return recipe?.arenas ?? [...ARENAS.filter(({ event, alone }) => event === of && !alone).map(({ id }) => id), ...GUESTS[of] ?? []];
}

/** Too much of the same in a row: two knockouts, two duels, two score chases, two team games, or two tag rounds. */
function alike(a: VariantMode, b: VariantMode): boolean {
  return FAMILY[a] === FAMILY[b];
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

/** A new partner every time, on alternating sides. */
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
