import { TEE_PHYSICS_TUNING, type PhysicsTuning } from '@hookblast/physics';

/** Numbers that bots, renderer and sound may also need. This file imports nothing from the game. */

export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;

/** Real Teeworlds. Movement and hook are in `TEE_PHYSICS_TUNING`. */
const TEEWORLDS = {
  move: TEE_PHYSICS_TUNING,
  grenade: { speed: 1000, gravity: 1400, radius: 6, reload: 30 },
  blast: { radius: 135, core: 48, self: 600 },
};

// What Party does differently is whatever stands behind the dots. A round gets its numbers from `physicsAt`, not from here.
/** Movement and hook. */
export const TUNING: Readonly<PhysicsTuning> = { ...TEEWORLDS.move, maxFallSpeed: 1800, maxVelocity: 2400 };
export const GRENADE = { ...TEEWORLDS.grenade, life: 120 };
/**
 * A grenade's blast. Full strength up to `core` from its centre, nothing from `radius` on. `self` is the speed it
 * always adds to yourself, so rocket jumps can be learned. It breaks brittle tiles as near as `bite`: a hole three
 * or four wide and two deep.
 */
export const BLAST = { ...TEEWORLDS.blast, bite: 48 };

/** People, grenades and balloons fall this slowly in low gravity. Balls, crates and timber keep their own pace. */
export const LOW_GRAVITY = { move: { gravity: 500 }, grenade: { gravity: 560 }, balloon: { gravity: 360 } };

/** The size of a body. The same in every mode. */
export const BODY_HALF = TUNING.bodyHalfSize;
export const BODY_RADIUS = BODY_HALF.x;
/** How near the middle of a body a shot has to get, on top of its own size. As in Teeworlds, and about what is on screen. */
export const HURT_RADIUS = 28;

/** Arenas are built from tiles about the size of a body, as in Teeworlds. */
export const TILE = 32;

/** The 3-2-1 before a round. */
export const COUNTDOWN_TICKS = 90;

/** Grenades leave the hand this far ahead of the middle of the body, so a rival right in front doesn't set them off inside the shooter. */
export const MUZZLE = 21;
/** A grenade's blast as balls feel it. Both ball games are tuned to this. */
export const BALL_BLAST = { radius: 150, core: 36 };
/** How hard hits send a ball, next to a hammer's 1. A boomerang and a spear go from the shortest wind-up to the longest. */
export const SWAT = { hammer: 1, slash: 0.75, throw: [0.6, 0.9], laser: 0.7, spear: [0.5, 0.95] } as const;
/** How long a blast stays on screen. */
export const BLAST_TICKS = 16;
/** How long floor shakes before it falls by itself. */
export const CRUMBLE_TICKS = 45;
/** How long an outline shows where broken floor is about to be back. */
export const REGROW_TICKS = 45;
/** Drifting floor fades over this many pixels, all of them past the edge of the map. */
export const DRIFT_FADE = 80;

/**
 * Thrown at `speed` after a tap, up to `fast` after winding up for `windUp` ticks. Heavy, so a tap is a short lob and only a long wind-up gets far.
 * Whoever it hits comes along for `carry` ticks, up to `far`, at least `least` and at most `most` px/s fast, and then keeps `keep` of that.
 * A tap hits `weak` as hard as a full throw. Wound up to `pins` or more, a wall met more squarely than `headOn` pins them for `pin` ticks.
 * It smashes through one layer of breakable tiles from `pins` on, up to `layers` after a full throw, `cut` around where it hits. Each leaves it
 * `keen` of its speed. Flatter than `graze` it just sticks.
 * A miss sticks for `stick`.
 */
export const SPEAR = {
  speed: 600, fast: 1700, windUp: 45, gravity: 1200, radius: 8, reload: 48, life: 180, shots: 3, stick: 90,
  carry: 12, far: 30, weak: 0.65, least: 600, most: 1500, keep: 0.8, pins: 0.5, pin: 33, headOn: 0.7,
  layers: 4, cut: 20, keen: 0.85, graze: 0.35,
};
/** A swing adds `lunge` the way it goes, but only up to `lungeCap` sideways and as much up or down, or running and swinging would stack up. */
export const HAMMER = { reload: 32, range: 135, halfAngle: 1.05, lunge: 250, lungeCap: 600 };
/** Thrown at `slow` for `near` ticks after the shortest wind-up, up to `fast` for `far` ticks after winding up for `windUp`. */
export const BOOMERANG = {
  reload: 38, shots: 3, radius: 22, windUp: 42, slow: 800, fast: 1420,
  /** The range of the lightest and the hardest throw, in ticks at full speed. It slows down early enough to turn round there. */
  near: 25, far: 54,
  /** Radians per second it turns towards the owner's aim. */
  bend: 1.3,
  /**
   * The way back. It keeps its momentum: `turn` px/s² slow it down by itself, and `pull` once it was called or heads home.
   * Then it comes at `back` px/s, or `called`. After `patience` ticks it gives up.
   */
  turn: 3000, pull: 5000, back: 1100, called: 1350, patience: 240, catchRadius: 40,
  /** Ticks one whose owner is gone flies on after it would have turned. */
  coast: 12,
  /** How far from its middle it cuts: as far as its spinning edge looks. `radius` is for two that meet. */
  reach: 31,
  /** How squarely it has to meet a wall to count as a bounce, and to drop on the spot. 1 is head-on. */
  graze: 0.25, headOn: 0.97,
  /** Bounces it survives before it drops. */
  bounces: 2,
  /** Its range after getting knocked away, in ticks like those of a throw, and until it can hit the same player again. */
  knocked: 14, again: 30,
  /** Ticks away from the ball until the next touch counts as another pass. */
  pass: 10,
  /** It cuts through weak tiles this near, keeps `keen` of its speed each time, and is too slow to below `blunt`. */
  cut: 20, keen: 0.92, blunt: 600,
  /** Ticks until there is a new one for a lost one, where it never runs out. */
  fresh: 90,
  /** Ticks on the floor until anybody may take it, how many one player can own, and ticks between two throws with more in hand. */
  stray: 240, most: 3, next: 12,
};
/**
 * A press of up to `tap` ticks swings the boomerang instead of throwing it. The swing takes `lead` ticks to get
 * dangerous, stays it for `ticks`, and then the hand needs `rest`. `reach` is from the middle of the body, `arc` in radians to each side.
 */
export const SLASH = {
  tap: 9, lead: 3, ticks: 5, rest: 20, reach: 74, arc: 1.05, strength: 1.6,
  /** Speed at which two who swing at each other fly apart. */
  apart: 520,
};
/** A swing sends a rival's boomerang back `faster`, between `least` and `most`, for up to `flight` ticks. The next swing is ready after `rest`. */
export const PARRY = { halfAngle: 1.3, faster: 1.25, least: 1200, most: 2000, flight: 54, rest: 8 };
/**
 * Curveballs. Radians the aim turned over the last `window` ticks before letting go: nothing up to `still`, all of
 * it from `full` on. One tick counts for `snap` at most. `spin` is how fast it bends at first, in radians per
 * second, fading out over `lasts` times the way out. From `shows` radians on a hit counts as one by a curve.
 */
export const CURVE = { window: 5, still: 0.3, full: 1, snap: 0.5, spin: 8, lasts: 1.3, shows: 0.4 };
/** Circling the owner: `radius`, caught from `enter` away, radians per second, and ticks until it is caught. After a squeeze it widens by `widen` a tick. */
export const ORBIT = { radius: 80, enter: 90, speed: 17.5, ticks: 120, widen: 6 };
/** `fan` is the angle between the three of a triple. A giant is `size` times as big. A bomb's `blast`, `core`, `self` and `bite` are as in `BLAST`. */
export const POWERS = { fan: 0.24, size: 2, slower: 0.8, blast: 230, core: 36, self: 640, bite: 80, strength: 1.4 };
export const BALLOON = { speed: 1250, gravity: 900, radius: 10, life: 240, reload: 64, blast: 115, core: 36, push: 520 };

/**
 * Speed a hit adds: `base` on a fresh player, plus `gain` per point of wobble already collected. In Teeworlds a level
 * hammer hit is always 538.
 */
export const HITS = {
  grenade: { base: 520, gain: 1350, wobble: 0.15 },
  hammer: { base: 600, gain: 900, wobble: 0.18 },
  boomerang: { base: 460, gain: 1350, wobble: 0.15 },
  laser: { base: 520, gain: 1350, wobble: 0.15 },
  spear: { base: 950, gain: 700, wobble: 0.18 },
};
/** Where rivals have to go in the water. With the usual grenades, seven in ten steer back and the tide decides. */
export const DRY_GRENADE = { base: 830, gain: 2160 };
export const DRY_HAMMER = { base: 780, gain: 1350, wobble: 0.24 };
/** From this share of a full hit on it catches or takes out, where hits do that. Below, a splash only throws. */
export const SOLID = 0.5;
/**
 * Weak steering after a push: a tick for every `per` px/s over `from`, up to `most`, or `grenade` after one of
 * those. That has to be over before the same rival's next grenade, or they could keep somebody helpless.
 */
export const STAGGER = { from: 150, per: 18, most: 48, grenade: 24 };
/** Sideways hits also lift, so ground friction does not eat them. */
export const HIT_LIFT = 0.4;

/**
 * Letting go of a rival. `gain` is the extra speed per point of their wobble: 0 is Teeworlds, where they just keep
 * their speed. `daze` is the share of it that counts as a hit for losing air control. `rest` is how many ticks
 * apart those two have to be, or tapping the hook would stack them up.
 */
export const FLING = { gain: 0.25, daze: 0.5, rest: 45 };
/** Hooking works as in Teeworlds: a hold lasts this long, and then you may hook again right away. */
export const HOLD_TICKS = 72;
/** Before the same player can hook the football again. */
export const HAUL_REST_TICKS = 45;
/** A player thrown this fast into somebody else knocks them flying too. */
export const BOWL = { speed: 560, transfer: 0.95, wobble: 0.12 };
/** Speed a blast or a hammer gives to a rival's shot, which then belongs to whoever sent it back. */
export const DEFLECT_SPEED = 1000;
/** How close the hook head must pass. Teeworlds: body plus two pixels. */
export const HOOK_GRAB_RADIUS = 30;

/**
 * Gravity is the same all through a shot. Whatever speed along the court is over `cruise` fades, `fade` of it a second.
 * A smash that goes down falls `dip` times as hard, like topspin. Everything that goes up shares one gravity, so its arc can be learned.
 * A smash is `sweep` times as fast along the court, and down too when it goes down. That ends rallies, and how it rises stays the same.
 * No touch sends the ball up faster than `rise`, or nearer to the roof than `gap`.
 */
export const VOLLEY = {
  seconds: 45, overtime: 15, points: 3, radius: 36, gravity: 1300, cruise: 1500, fade: 1.5, dip: 1.3, sweep: 1.35, rise: 1350, gap: 8, sting: 1250, smash: 1750, pause: 55,
  /** How far above the net a serve hangs, over the middle. Lower where the roof is in the way. */
  serve: 374,
  /** A serve is thrown up at least this fast, and up to `more` faster. */
  toss: { least: 300, more: 80 },
  /**
   * The ball heats up each time it crosses the net, and is as hot as it gets after `crossings`, until someone misses.
   * Pairs are for a cold and for the hottest ball: `power` is the share of `smash` that hits have, and `pace` how much
   * faster it flies along the same arc from the next touch on. Its fall gets heavier by the square of that.
   */
  heat: { crossings: 4, power: [0.6, 1.2], pace: [1, 1.4] },
  /** Share of its speed the ball keeps off the side walls, the ceiling, the sides of the net, and the top of anything. */
  bounce: { side: 0.85, ceiling: 0.5, net: 0.35, top: 0.8 },
  /**
   * Bodies only play the ball softly, however fast it or they come: power is for weapons. It pops up at `lift`, and goes
   * `way` px/s towards the net, up to `side` more to the side it was met on, and `run` of the player's own speed.
   */
  bump: { lift: 900, way: 220, side: 250, run: 0.3 },
  /** Landing on the ball only nudges it: this fast towards the net and down, with the same `run`. */
  nudge: { x: 250, y: 150 },
  /** Players who hit the curtain above the net faster than `least` keep `back` of it, the other way. */
  curtain: { least: 350, back: 0.7 },
};

/** `bump` is how much of a runner's speed the ball takes on, `lift` tips level blasts and hits up towards the raised goals. `swat` is the speed of a hammer's hit. */
export const FOOTBALL = {
  seconds: 45, golden: 15, goals: 2, radius: 40, gravity: 1150, fastest: 1500, blast: 1050, swat: 1500, lift: 0.35, bump: 1.35, bounce: 0.68,
  haul: 160, haulSpeed: 850, fling: 1.25, celebrate: 100, drop: 50, stuck: 300,
  /** How far above the floor a new ball hangs, over the middle. Lower where the roof is in the way. */
  serve: 692,
  /** The mouths: how far they are from the sides, and how far above the floor the bar and the sill are. `goalOf` has them for a map. */
  goal: { depth: 160, bar: 384, sill: 128 },
  /**
   * The ball blows up this many ticks after a goal and throws everybody within `reach`, at full `push` within `core`.
   * Pairs are for a shot as slow as the first `speed` and as fast as the second.
   */
  bang: { ticks: 14, catch: 0.8, speed: [500, 1300], reach: [190, 430], push: [300, 1350], core: 0.4 },
};

/**
 * For `lock` ticks a new carrier can neither pass the bomb on nor attack, so the last one gets away and no hit is for
 * nothing. After a pass there are at least `mercy` ticks left on it. Every player gone takes `hurry` ticks off the next
 * fuse, down to `minNextFuse`.
 */
export const FUSE = {
  minFuse: 450, maxFuse: 630, minNextFuse: 240, hurry: 150, lock: 45, mercy: 105,
};

/**
 * Paint Fight. `splash` is how far a blast paints, and `lateSplash` in the last `hurry` ticks. `knock` scales
 * hits, and nobody gets wobblier than `wobble`, as falling in can't reset it here. A hit of at least `soak` makes the
 * victim burst in the attacker's colour where they land, as far as `drop`: more than a shot at a wall paints.
 */
export const PAINT = { seconds: 30, hurry: 600, splash: 100, lateSplash: 145, knock: 1.3, wobble: 1, soak: 500, drop: 160, burst: 220, ice: 120 };
/** Nothing hits whoever just came back for this long, or until they attack. */
export const SAFE_TICKS = 60;
/** Splash Count: play on for `golden` seconds at most when level, whoever is hit is gone for `away` ticks, and broken floor is back after `regrow` ticks, or there would be none left to stand on. */
export const SPLASHES = { seconds: 35, golden: 10, regrow: 300, away: 60 };
export const LASER = { reload: 48, reach: 1500, bounces: 1 };
/** For the last `final` seconds nobody is freed any more: whoever catches a catcher takes over everyone they had. */
export const CATCH = { seconds: 45, final: 15, safeTicks: 70, rope: 58 };

/**
 * Being frozen, in ticks and shares. The hit that freezes throws at `push` of its strength, the next one at `smash`,
 * and leaves `left` ticks of ice. Then nothing can freeze them for `safe` ticks. `slide` is how much speed ice keeps per
 * step on the floor, and `glide` in the air.
 */
export const FREEZE = { ticks: 180, safe: 120, push: 0.2, smash: 1.3, left: 20, slide: 0.97, glide: 0.98 };

/** Frost that rises, in px/s, and how many ticks before that it says so. */
export const RISING_FROST = { speed: 30, warning: 180 };
/** Ticks in frost that holds before somebody counts as stuck, so that falling through some doesn't. */
export const STUCK = 45;

/** `calm` is how long Last One Dry waits for its first crate. `lasts` is how long its weapon stays where the usual one is endless, unless the mode says. */
export const CRATE = { calm: 720, lasts: 480, fallSpeed: 210, reelSpeed: 900, radius: 20, reach: 36 };

/**
 * What falls once nothing holds it. It creaks for `creak` ticks first, and falls a bit slower than people do, so
 * they can ride it. Below `smash` px/s it hurts and breaks nothing; `keep` is what each floor it goes through leaves of its speed.
 */
export const TIMBER = { creak: 36, gravity: 1100, fastest: 1000, smash: 200, keep: 0.7 };

/** Nobody flies higher than this: well above the picture. */
export const SKY = -480;

/** Crates past this margin at the sides are lost. */
export const SIDE_MARGIN = 30;
/** Players have no such limit, only water. This is how far off the sides a splash shows and ducks surface. */
export const OFFSTAGE = 420;

/** What the volcano throws: `warn` ticks of notice, then `speed` pixels a tick. Its blast is like `BLAST`. */
export const METEOR = { warn: 78, speed: 24, radius: 135, core: 36, bite: 60 };

/** Recoil impulse (`kick` mod) added opposite aim on fire, per weapon. */
export const KICK = { grenade: 420, hammer: 360, boomerang: 380, laser: 560, spear: 480 } as const;
/** Default conveyor belt surface speed (px/s). */
export const BELT = { speed: 260 };
/** Directional launch pad (`spring`): launch speed for players, balls, and shots. */
export const SPRING = { speed: 1180, ball: 1300, shot: 950, cooldown: 10 };
