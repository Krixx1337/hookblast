import type { Vec2 } from '@hookblast/physics';
import type { Input, Round, Seat } from '../sim/types';
import type { Body } from '../sim/state';
import { BOOMERANG, SLASH } from '../sim/tuning';
import type { Hand } from './hand';
import type { Prey } from './ice';
import type { Run } from './moves';
import { SKILLS, type Skill } from './skill';
import { watch, type Read } from './reads';
import type { Snipe } from './snipe';
import { seedOf, temperOf, type Temper } from './temper';
import type { Toss } from './toss';

/** A rival as last noticed. */
export interface Sight {
  position: Vec2;
  velocity: Vec2;
  grounded: boolean;
  /** Swinging from a hook. */
  hanging: boolean;
  /** Not with an empty hand, waiting for their boomerang. */
  armed: boolean;
  /** Far enough into a wind-up to throw, and which way it points. */
  winding?: Vec2;
}

/** Everything a bot remembers during a round. */
export interface Mind extends Hand {
  seat: Seat;
  skill: Skill;
  style: Temper;
  random: number;
  /** What everyone looked like over the last few ticks, newest last. */
  sights: Sight[][];
  target?: Seat;
  targetUntil: number;
  /** By seat: how much I want to get back at them, and how much trouble they are already in. */
  grudge: number[];
  heat: number[];
  /** Who held whom a tick ago. */
  heldBy: (Seat | undefined)[];
  /** The jump, swing or save in progress. */
  run?: Run;
  /** A run meant to rescue it, rather than to get somewhere. */
  saving: boolean;
  /** Whether the run is expected to end on a floor. */
  hopeful: boolean;
  spot?: Vec2;
  spotUntil: number;
  /** Where it has been hanging about, and since when. */
  camp?: { spot: Vec2; since: number };
  /** Floors it found no way to from where it stands, by name, and where that was. */
  barred: Set<string>;
  barredFrom: string;
  /** No new jump plans before this tick. */
  planAt: number;
  /** Frozen until this tick, still taking in a hit. */
  startledUntil: number;
  wasHitAt: number;
  hadFooting: boolean;
  hopAt: number;
  /** This shot's aim error, and how wrong it guesses speeds. */
  miss: number;
  lead: number;
  fireAt: number;
  atFloor: boolean;
  grabAt: number;
  grabUntil: number;
  /** No reeling in crates before this tick. */
  crateAt: number;
  /** Since when it has been pulling something in. */
  reelSince?: number;
  /** Shots it has already decided about. */
  judged: Map<number, boolean>;
  dodgeUntil: number;
  dodgeWay: number;
  /** Volley: how far off it thinks the ball comes down, and whether it goes for the spike. */
  misread: number;
  smashing: boolean;
  /** Volley: whether it runs through the ball to hit it further. */
  runUp: boolean;
  /** Paint Fight: the edge it aims for, when to look for a better one, and until when it is after a player instead. */
  mark?: number;
  lookAt: number;
  huntUntil: number;
  /** The flight it has read last: touches so far, and the serve. */
  read: string;
  /** zCatch. */
  snipe?: Snipe;
  /** Its boomerang, and until when it gets out of the way of another by hook. */
  toss?: Toss;
  /** It is winding up, or slashing, for the ball and not for a rival. */
  batting?: boolean;
  ropeUntil?: number;
  /** What it makes of every boomerang out there, by id. */
  reads?: Map<number, Read>;
  prey?: Prey;
  /** Football: whether it goes for the ball or stays back. */
  chasing?: boolean;
  last: Input;
}

const minds = new WeakMap<Round, Mind[]>();

export function mindOf(round: Round, seat: Seat): Mind {
  let all = minds.get(round);
  if (!all) minds.set(round, all = []);
  return all[seat] ??= createMind(round, seat);
}

/** Put a chosen skill and style in a seat, for measuring how imitations of people do. */
export function coach(round: Round, seat: Seat, skill: Skill, style: Temper): void {
  Object.assign(mindOf(round, seat), { skill, style });
}

/** Last One Dry opens with a shootout: no bot drags anyone off this early. A person still may. */
const OPENING = 300;

function createMind(round: Round, seat: Seat): Mind {
  const { aim } = round.players[seat];
  const { setup } = round;
  const nobody = round.players.map(() => 0);
  return {
    seat, skill: SKILLS[round.setup.difficulty], style: temperOf(seedOf(round, seat)),
    random: Math.imul(round.setup.seed + 1, 0x9e3779b1) ^ Math.imul(seat + 1, 0x85ebca6b),
    angle: Math.atan2(aim.y, aim.x), sights: [], targetUntil: 0, grudge: nobody, heat: [...nobody], heldBy: [],
    saving: false, hopeful: false, spotUntil: 0, barred: new Set(), barredFrom: '', planAt: 0, startledUntil: 0, wasHitAt: -Infinity, hadFooting: true, hopAt: 0,
    miss: 0, lead: 1, fireAt: 0, atFloor: false, grabAt: setup.event === 'dry' ? round.startsAt + OPENING : 0, grabUntil: 0, crateAt: 0, judged: new Map(), dodgeUntil: 0, dodgeWay: 0,
    misread: 0, smashing: false, runUp: false, read: '', lookAt: 0, huntUntil: 0,
    last: { move: 0, aim, jump: false, fire: false, hook: false },
  };
}

/** The next number in [0, 1) from the bot's own generator (mulberry32). */
export function roll(mind: Mind): number {
  mind.random = (mind.random + 0x6d2b79f5) | 0;
  let t = Math.imul(mind.random ^ (mind.random >>> 15), 1 | mind.random);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Bell-shaped around 0, mostly within ±1. */
export const wander = (mind: Mind): number => (roll(mind) + roll(mind) + roll(mind) - 1.5) * 1.6;

/** Take in what happened, as late as this bot notices things. */
export function notice(round: Round, mind: Mind): void {
  const { seat, skill, sights, grudge, heat } = mind;
  sights.push(round.players.map(({ position, velocity, grounded, hook, holding, hand, charge = 0, aim }) => ({
    position: { ...position }, velocity: { ...velocity }, grounded, hanging: hook.phase === 'attached' && holding === undefined, armed: hand !== 0, ...(charge * BOOMERANG.windUp > SLASH.tap && { winding: { ...aim } }),
  })));
  watch(round, mind);
  if (sights.length > skill.reaction + 1) sights.shift();
  for (let rival = 0; rival < grudge.length; rival++) {
    grudge[rival] *= 0.997;
    heat[rival] *= 0.993;
  }
  // The events of the last step are already cleared, but the marks they left are there to see.
  for (const { seat: victim, hitAt, heldBy, influences } of round.players as Body[]) {
    const last = influences.at(-1);
    const by = (hitAt === round.tick - 1 && last?.tick === hitAt || last?.how === 'swap' && last.tick === round.tick - 1) ? last.by : heldBy !== mind.heldBy[victim] ? heldBy : undefined;
    mind.heldBy[victim] = heldBy;
    if (by === undefined) continue;
    if (victim === seat) grudge[by] = Math.min(1.5, grudge[by] + 0.5);
    else if (by !== seat) heat[victim] = Math.min(2, heat[victim] + 0.6);
  }
  const { swappedAt } = round.players[seat] as Body;
  if (swappedAt !== undefined && swappedAt >= round.tick - 1) {
    // Suddenly somewhere else: whatever it was up to is over.
    mind.run = mind.spot = undefined;
    mind.spotUntil = mind.planAt = 0;
    mind.hadFooting = false;
  }
  if (round.ball) return;
  const { hitAt, grounded } = round.players[seat];
  if (hitAt > mind.wasHitAt) {
    mind.wasHitAt = hitAt;
    mind.startledUntil = round.tick + skill.reaction;
    mind.run = undefined;
  } else if (mind.hadFooting && !grounded && !mind.run && !mind.last.jump) mind.startledUntil = round.tick + Math.ceil(skill.reaction / 2);
  mind.hadFooting = grounded;
}
