import type { Skill } from './skill';

/** A chance that grows with how clever a bot is: `base` for the dullest, plus `tricks` for the smartest. */
export interface Odds { base: number; tricks: number }

export const odds = ({ base, tricks }: Odds, skill: Skill): number => base + skill.tricks * tricks;

/**
 * What every bot does with a boomerang, in numbers. How well it does that is in `skill.ts`, and what each one
 * likes is rolled in `temper.ts`. Try others without editing: `npm run bots -- boomerang --set habits.parry.base=0.2`.
 * Times are in ticks, distances in pixels.
 */
export const HABITS = {
  /** Everyone finds their feet before the first throw. */
  opening: 250,

  /** Answers to one on its way here. A parry is never surer than `parryMost`. */
  parry: { base: 0.1, tricks: 0.8 },
  parryMost: 0.85,
  dodge: { base: 0.45, tricks: 0.8 },

  /** Before slashing somebody in reach: this long, and this share of its reaction. */
  nerve: 3,
  nerveReaction: 0.7,
  /** Going for somebody: with one circling, against an empty hand, and against an armed one. */
  rushSpinning: { base: 0.6, tricks: 0.4 },
  rushEmpty: { base: 0.2, tricks: 0.4 },
  rushArmed: { base: 0.05, tricks: 0.15 },
  /** From how far away, and for how long. */
  rushFrom: 480,
  rushFor: 90,
  rushArmedFrom: 270,
  rushArmedFor: 50,

  /** Keeping its distance, and how much of it: with a blade ready, or without. */
  wary: { base: 0.3, tricks: 0.6 },
  roomReady: 200,
  room: 330,

  /** Closer than this there is no time to wind up, and this often it steps in instead. */
  tight: 240,
  stepIn: 0.6,
  /** Pause after a catch: this, plus this many times what its skill rests. */
  breather: 20,
  breatherRest: 2.4,
  /** Winds up at most this much more than it needs. */
  overwind: 0.3,
  /** Off target by this many times its usual error, and a little more. */
  miss: 1.5,
  missMore: 0.12,

  /** A way round when somebody is behind something, a curve just for show, and cutting something down on them. */
  trick: { base: 0.1, tricks: 0.6 },
  curve: 0.5,
  curveFrom: 300,
  fell: { base: 0.2, tricks: 0.7 },
  /** Steering by where the boomerang is, and calling it back into somebody's back. */
  sly: { base: 0, tricks: 0.6 },

  /** Calling one that is coming back by itself, so that it comes faster. */
  hurry: { base: 0.3, tricks: 0.6 },

  /** Letting it circle with somebody this near, and with somebody a bit further off. */
  circleNear: { base: 0.35, tricks: 0.6 },
  nearWithin: 380,
  circleFar: { base: 0.1, tricks: 0.25 },
  farWithin: 750,

  /** Calling back a dropped one: after its reaction and this, plus up to this. */
  call: 8,
  callMore: 25,
  /** Everybody stops for a moment when somebody goes out. */
  calm: 135,

  /** Going for somebody frozen, from this far away at most, unless this many are nearer. */
  pounce: { base: 0.35, tricks: 0.6 },
  pounceFrom: 460,
  pack: 2,
  /** Bomb Tag: what a crate is worth to whoever runs from the bomb. */
  iceCrate: 4,
  /** What it is worth to stand on the side that sends them into the water. */
  behind: 1.2,

  /** Another that is not about boomerangs: how long anybody with a gun or hammer stays put before other spots start to look better. */
  settled: 100,
};
