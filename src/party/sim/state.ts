import { createCharacterState, vec, type Vec2 } from '@hookblast/physics';
import type { Driver, ModId, Player, Round, RoundEvent, Seat, Shot, Team, Trick, WeaponId } from './types';

/** Something a rival did that could end up knocking this player out. */
export interface Influence {
  by: Seat;
  how: 'blast' | 'hook' | 'floor';
  strength: number;
  tick: number;
}

/** A player with the bookkeeping only the simulation needs. */
export interface Body extends Player {
  coyote: number;
  jumpBuffer: number;
  /** Ticks of weak air control left after being hit or flung. */
  tumble: number;
  /** The block this player's hook is stuck in. */
  hookedTo?: number;
  /** The crate this player's hook is pulling in. */
  reeling?: number;
  /** Since when this player's hook has the ball, and when it may take the football again. */
  hauling?: number;
  haulAgainAt?: number;
  grabbedAt: number;
  /** Cannot be hooked before this tick, just after coming back in. */
  immuneUntil: number;
  /** When a rival's hook last let go of them. */
  flungAt?: number;
  /** Hit where one hit is enough, and the move that did it: out, as soon as the event looks. */
  taken?: { by: Seat; how: 'cut' | 'burst'; trick?: Trick };
  /** Something heavy came down on them, cut loose by this player if anyone. Out, as soon as the event looks. */
  crushedBy?: Seat | 'nobody';
  /** The fire button. `spent` is held down, but has to come up before it does anything. */
  trigger: 'up' | 'down' | 'spent';
  /** Tick the button went down, or the wind-up began if that was later. A short press is a slash, or takes a circling boomerang back in hand. */
  woundAt?: number;
  /** How far the aim turned in each of the last few ticks, with a boomerang in play. */
  turns?: number[];
  /** A slash that is still going: which way, and who it hit already. */
  swing?: { aim: Vec2; struck: Seat[]; /** It has hit the ball. */ batted?: boolean };
  influences: Influence[];
  /** Ticks spent standing on something. */
  footing: number;
  /** Falling towards the water because of someone else. */
  danger: boolean;
}

/** A weight on a rope. Hits add spin; it settles back to its natural swing. */
export interface Pendulum {
  block: number;
  length: number;
  angle: number;
  spin: number;
  swing: number;
  pushedBy?: { by: Seat; tick: number };
}

/** Everything that came loose together and falls as one piece. */
export interface Timber {
  /** The number of its first block, for events. */
  load: number;
  /** Its blocks, and the height each one hung at. */
  blocks: { id: number; home: number }[];
  speed: number;
  /** What is left of its own bamboo under it, by id. That gives way when it falls. */
  stumps: number[];
  /** Whoever broke the last stem. */
  by?: Seat;
  /** It has reached the water. */
  wet?: boolean;
}

/** A Round as the simulation sees it. Plain data, so a clone plays on exactly like the original. */
export interface State extends Round {
  players: Body[];
  /** Solid hits of this step, where they catch. The event judges them once all are in. */
  strikes: { by: Seat; victim: Seat }[];
  random: number;
  nextId: number;
  /** Where everyone starts, by seat. */
  spawns: Vec2[];
  /** Where falling in puts people back, on a big map. */
  returns: Vec2[];
  /** By seat: since when a dummy has been far away from everybody. */
  astray?: (number | undefined)[];
  /** By seat: since when a dummy has been standing still. */
  still?: (number | undefined)[];
  nextCrate: number;
  /** Tick of the next warning that physics will change. */
  nextSpell?: number;
  /** Where crates may fall, as x. */
  crateSpots: number[];
  lastCrate?: WeaponId;
  pendulums: Pendulum[];
  /** Loads that lost their last stem, also long after they are gone: the playground puts them back. */
  timbers?: Timber[];
  /** When each geyser entered its phase, and when it leaves. */
  jets: { from: number; until: number }[];
  /** Tick a broken block grows back, where the rules let it. */
  regrow: { block: number; at: number }[];
  /** Volley: this rally, and where players stood before this tick. */
  rally: {
    touches: number; last?: Seat;
    /** Which half the ball is on, how often it changed that, and how fast it flies since the last touch. */
    half?: Team; crossed: number; pace: number;
    stillAt: Vec2; stillTicks: number; overtime: number; starts: Vec2[];
  };
  pitch?: Pitch;
  /** Ticks played on because they were level when time was up. */
  golden?: number;
  /** Practice: everybody starts over in the next step. */
  again?: boolean;
}

/** What a football round keeps track of. */
export interface Pitch {
  /** Where players stood before this tick. */
  starts: Vec2[];
  /** Each team's last touch. */
  touches: [Touch?, Touch?];
  stillAt: Vec2;
  stillTicks: number;
  /** Ticks of golden goal played. */
  golden: number;
  /** After a goal: when everyone goes back to their places. */
  kickoffAt?: number;
  /** Who scored last. */
  cheering?: Team;
}

export interface Touch { seat: Seat; tick: number }

/** Everyone starts out looking towards the middle of the map. */
export function createBody({ size }: Pick<Round, 'size'>, seat: Seat, driver: Driver, position: Vec2): Body {
  return {
    ...createCharacterState(position), seat, driver, aim: vec(position.x < size.width / 2 ? 1 : -1, 0),
    wobble: 0, own: { weapon: 'grenade' }, weapon: 'grenade', ammo: Infinity, cooldown: 0, reload: 0, hitAt: -Infinity,
    coyote: 0, jumpBuffer: 0, tumble: 0, grabbedAt: 0, immuneUntil: 0, trigger: 'up', influences: [], footing: 0, danger: false,
  };
}

export function emit(round: State, event: RoundEvent): void {
  round.events.push(event);
}

/** Seats 0 and 1 play left, 2 and 3 right. */
export const teamOf = (seat: Seat): Team => seat < 2 ? 0 : 1;

export const alive = (round: State): Body[] => round.players.filter(player => !player.out && !player.caught);

/** The next number in [0, 1) from the round's own generator (mulberry32). */
export function random(round: { random: number }): number {
  round.random = (round.random + 0x6d2b79f5) | 0;
  let t = Math.imul(round.random ^ (round.random >>> 15), 1 | round.random);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function addShot(round: State, kind: Shot['kind'], owner: Seat, position: Vec2, velocity: Vec2, mod?: ModId): void {
  round.shots.push({ id: round.nextId++, kind, owner, position: { ...position }, velocity, age: 0, ...(mod && { mod }) });
}
