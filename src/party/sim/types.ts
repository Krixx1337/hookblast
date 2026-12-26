import type { CharacterState, Rect, Vec2 } from '@hookblast/physics';
import type { Physics, PhysicsChange } from './physics';
import type { Changes, Rules } from './rules';

/**
 * What the simulation, bots, renderer, shell and sound share. Positions are world pixels from the top left
 * of a map as big as `round.size`, durations are 60 Hz ticks. How much of it is on screen is up to
 * `render/camera`. Only the simulation writes a Round; everyone else reads.
 */

/** How big a map is. */
export interface Size { width: number; height: number }
export const SEATS = 4;

export type EventId = 'dry' | 'volley' | 'fuse' | 'football' | 'catch' | 'paint' | 'playground';
export type ArenaId =
  | 'raft' | 'bumper' | 'river' | 'geyser' | 'swing' | 'volcano' | 'icebox' | 'towers'
  | 'moonpool' | 'factory'
  | 'cake' | 'cupcakes' | 'grove' | 'pagoda'
  | 'blocker' | 'lanterns' | 'coldstore'
  | 'court' | 'atoll' | 'ratrace' | 'pitch' | 'pinpitch' | 'range' | 'prism' | 'canvas' | 'gallery'
  | 'playground';
export type WeaponId = 'grenade' | 'hammer' | 'boomerang' | 'laser' | 'spear';
export type ModId = 'freeze' | 'strong' | 'big' | 'quick' | 'triple' | 'bomb' | 'kick' | 'bounce' | 'pull';
export type Kit = { weapon: WeaponId; mod?: ModId };
export type TwistId = 'bounty' | 'hammers' | 'crates' | 'moon';
/** The move behind a knockout, for the callout. */
export type Trick = 'slash' | 'parry' | 'bank' | 'curve' | 'back' | 'orbit';
export type BotId = 'pip' | 'zest' | 'mochi' | 'taffy';
export type Difficulty = 'easy' | 'normal' | 'hard';
/** An index into Round.players, 0–3. */
export type Seat = number;

export interface Input {
  /** −1 to 1. */
  move: number;
  aim: Vec2;
  jump: boolean;
  fire: boolean;
  hook: boolean;
}

/** Who sits where. Humans send inputs, bots think for themselves, and a dummy just takes it. `temper` is what a bot rolled for this match, see `bots/temper.ts`. */
export type Driver = { kind: 'human' } | { kind: 'dummy' } | { kind: 'bot'; bot: BotId; temper?: number };

export interface RoundSetup {
  event: EventId;
  arena: ArenaId;
  seed: number;
  /** One per seat. The playground may have fewer. */
  drivers: readonly Driver[];
  difficulty: Difficulty;
  /** Switches to turn and physics to change, on top of what the event and twist say. */
  rules?: Changes;
  /** Match points per seat, so bots know who is winning. */
  standings?: readonly number[];
  /** Optional round twist modifier. */
  twist?: TwistId;
}

export interface Player extends CharacterState, Kit {
  seat: Seat;
  driver: Driver;
  /** The kit they were dealt. Crate kits come and go, this one stays theirs for the round. */
  own: Kit;
  /** Tick when a crate kit expires. */
  kitUntil?: number;
  aim: Vec2;
  /** 0 when fresh, 1 when any hit sends you flying. May pass 1. */
  wobble: number;
  /** Shots left. Infinity for a weapon that never runs out. */
  ammo: number;
  cooldown: number;
  /** The cooldown the last shot started from. */
  reload: number;
  /** 0 to 1 while winding up a throw, of a boomerang or a spear. */
  charge?: number;
  /** Boomerangs in hand. 0 while the only one is out there; more than 1 with a stolen one. Undefined with any other weapon. */
  hand?: number;
  /** Tick of the last slash. */
  slashAt?: number;
  /** Who this player's hook holds, and who holds this player. */
  holding?: Seat;
  heldBy?: Seat;
  /** Tick of the last enemy hit taken. */
  hitAt: number;
  /**
   * Set once out of the round. The player then rides a duck at `position`, on the waterline. With `back` it is only for a
   * moment: nobody sees them until that tick, when they start again at `spot`. `by` is whoever got them.
   */
  out?: { tick: number; place: number; back?: number; spot?: Vec2; by?: Seat };
  /** zCatch: a bubble trailing behind whoever caught them, until that one is caught. Not `out`. */
  caught?: { by: Seat; tick: number };
  /** Where hits catch or take out: nothing hits them until this tick, just after coming back, or until they attack. */
  safeUntil?: number;
  /** Frozen solid, by a rival or by frost. `smashed` once a hit broke it: the last bit melts on the way. */
  ice?: { from: number; until: number; by?: Seat; smashed?: boolean };
  /** Too warm to freeze again until this tick. */
  warmUntil?: number;
}

/** `anchor` and `weight` can be hooked. Nobody can stand on an anchor for long: it is small or out of the way. */
export type BlockKind = 'solid' | 'brittle' | 'anchor' | 'bumper' | 'raft' | 'weight' | 'net' | 'belt' | 'spring';

/** Floor that drifts off the map and comes back on the other side. Every block of one raft has the same `raft`. */
export interface Drift {
  raft: number;
  /** How far this block is from the left end of the raft, and how long all of it is. */
  at: number;
  length: number;
  /** How far it jumps back once it is `past` the edge of the map. */
  lap: number;
  past: number;
  /** Speed gained every second, until it has gained `most`. */
  rush?: { gain: number; most: number };
}

export interface Block extends Rect {
  /** Stable for the whole round. */
  id: number;
  kind: BlockKind;
  /** Broken blocks disappear for collision but stay in the list: brittle ones, and any load once it has landed. */
  broken: boolean;
  /** Tough brittle blocks take two hits. `cracked` once they had the first. */
  tough?: boolean;
  cracked?: boolean;
  /** It shakes, and falls by itself on this tick. */
  crumbleAt?: number;
  /** Whose spear made it shake. */
  loosenedBy?: Seat;
  /** Movement this second, for blocks that move. */
  velocity?: Vec2;
  /** Needs a `velocity` along x. Not for stems and loads. */
  drift?: Drift;
  /** Broken, but about to be floor again on this tick, or once nobody is in the way. Shown as an outline until then. */
  growAt?: number;
  /** Where a weight hangs from. */
  pivot?: Vec2;
  /** Holds up whatever has the same number as `load`. Once the last stem of a number is broken, its load comes down. */
  stem?: number;
  load?: number;
  /** Coming down, after `creaksUntil`. Whoever is under it is crushed. */
  creaksUntil?: number;
  falling?: boolean;
  /** Conveyor belt (`belt`): surface speed along x in px/s (positive = right, negative = left). */
  beltSpeed?: number;
  /** Launch pad (`spring`): unit vector pointing the launch direction. */
  springDir?: Vec2;
}

export interface Shot {
  id: number;
  kind: 'grenade' | 'balloon' | 'boomerang' | 'spear';
  owner: Seat;
  position: Vec2;
  velocity: Vec2;
  age: number;
  /** Still in the hand: it has the way to the muzzle ahead of it. */
  fresh?: boolean;
  /** Boomerangs and spears: how hard it was thrown, 0 to 1. */
  charge?: number;
  /** Boomerangs: on the way back to the owner. */
  returning?: boolean;
  /** Boomerangs: lying on the floor, waiting to be called or picked up. Hurts nobody. Spears: stuck in something, and harmless. */
  resting?: boolean;
  /** Spears: whoever is on it, and since when. */
  carrying?: { seat: Seat; since: number };
  /** Spears: how many layers of tiles it went through. */
  smashed?: number;
  /** Spears: which way it points, once it hit something. */
  pointing?: Vec2;
  /** Spears: which way the wall or floor it hit faces. */
  wall?: Vec2;
  /** Spears: the block it is stuck to, and where on it. */
  stuckTo?: { block: number; x: number; y: number };
  /** Boomerangs: on the floor for so long that anybody may take it. The owner can still call it. */
  stray?: boolean;
  /** Boomerangs: whoever parried it last. Until it is back in a hand it cuts for them, its owner included. */
  sentBy?: Seat;
  /** Boomerangs: an extra one of a triple. It is gone once it stops or gets back. */
  extra?: boolean;
  /** Boomerangs: circling its owner, who holds the button. */
  orbiting?: boolean;
  /** Boomerangs: how hard it bends by itself, −1 to 1. Positive is clockwise on screen. */
  curve?: number;
  /** Remaining terrain ricochets for `bounce`-modded grenades and spears. */
  bounces?: number;
  mod?: ModId;
}

export interface Crate extends Kit {
  id: number;
  position: Vec2;
  /** Hanging from its parachute, or resting. */
  falling: boolean;
}

export interface Meteor {
  id: number;
  x: number;
  y: number;
  /** Ticks of warning telegraph before the meteor falls. */
  warn: number;
}

export interface Geyser {
  id: number;
  x: number;
  /** Where the jet starts, and how high it reaches when erupting. */
  y: number;
  width: number;
  height: number;
  phase: 'idle' | 'warning' | 'erupting';
  /** 0 to 1 through the current phase. */
  progress: number;
}

/** A circle that changes physics at any point inside it. */
export interface PhysicsArea extends Vec2 {
  id: number;
  radius: number;
  change: PhysicsChange;
}

/** Freezing air. Bodies, shots and hooks pass through it, and whoever touches it turns to ice. */
export interface Frost extends Rect {
  id: number;
}

export interface Ball {
  position: Vec2;
  velocity: Vec2;
  radius: number;
  /** Radians, for looks only. */
  spin: number;
  /** Frozen until this tick, before a serve. */
  servedAt: number;
  /** Volley: the last touch was a smash. */
  smashed?: boolean;
  /** Volley: that smash went down, so it falls harder. */
  dips?: boolean;
  /** Football: it is in the net and blows up at tick `at`. `force` is how hard it was shot, 0 to 1. */
  fuse?: { at: number; force: number; team: Team };
}

export interface Bomb {
  /** Seat currently carrying the ticking bomb. */
  holder: Seat;
  /** Ticks remaining until detonation. */
  fuse: number;
  /** Starting fuse length for visual urgency ratio. */
  fuseMax: number;
  /** Ticks before the bomb can be passed on. Its carrier can't attack for as long. */
  cooldown: number;
}

/** One side of a tile that faces open air, given by its middle. `side` is where it faces: 0 up, 1 right, 2 down, 3 left. */
export interface PaintEdge {
  x: number;
  y: number;
  side: number;
  owner?: Seat;
}

/** Paint Fight: every paintable edge, and how many each seat owns. */
export interface Paint {
  edges: PaintEdge[];
  counts: number[];
  /** By seat: whose colour drips off a player who was hit hard, until they land. */
  soaked: ({ by: Seat; tick: number } | undefined)[];
}

/** Things that happened during the last step. The renderer, sound, rumble and HUD react to these. */
export type RoundEvent =
  | { type: 'jump'; seat: Seat; air: boolean }
  | { type: 'land'; seat: Seat; speed: number }
  | ({ type: 'fire'; seat: Seat; position: Vec2; aim: Vec2; /** Boomerangs and spears: how hard, 0 to 1. */ charge?: number } & Kit)
  /** A swing with the boomerang in hand. */
  | { type: 'slash'; seat: Seat; position: Vec2; aim: Vec2 }
  /** What became of a thrown boomerang. `clash` is two of them meeting, `parry` a slash that sent one back (`seat` slashed), `orbit` and `fling` the start and end of circling, `stray` when anybody may take it, `steal` when a rival did. */
  | { type: 'boomerang'; seat: Seat; action: 'catch' | 'pickup' | 'recall' | 'bounce' | 'drop' | 'clash' | 'lost' | 'parry' | 'orbit' | 'fling' | 'stray' | 'steal'; position: Vec2 }
  | { type: 'hook'; seat: Seat; action: 'launch' | 'attach' | 'release' | 'miss'; position: Vec2 }
  | { type: 'grab'; seat: Seat; victim: Seat }
  /** A held player was let go or slipped out. `speed` is how fast they left. */
  | { type: 'fling'; seat: Seat; victim: Seat; speed: number }
  | { type: 'blast'; position: Vec2; radius: number; weapon: WeaponId | 'balloon'; owner: Seat }
  /** `by` equals `seat` when blasting yourself. `power` is the speed added. `body` is a thrown player. */
  | { type: 'hit'; seat: Seat; by: Seat; power: number; wobble: number; weapon: WeaponId | 'balloon' | 'body' }
  /** `by` is whoever's shot broke them; nobody for a geyser. */
  | { type: 'break'; blocks: readonly number[]; position: Vec2; by?: Seat }
  /** Tough blocks took their first hit and still stand. */
  | { type: 'crack'; blocks: readonly number[]; position: Vec2; by?: Seat }
  /** Blocks started to shake. A `break` by nobody follows when they fall. */
  | { type: 'crumble'; blocks: readonly number[] }
  /** Broken blocks are about to grow back. */
  | { type: 'regrow'; blocks: readonly number[] }
  /** A load lost its last stem, starts to fall, or hits something. */
  | { type: 'timber'; load: number; phase: 'creak' | 'fall' | 'land'; blocks: readonly number[]; position: Vec2; by?: Seat }
  | { type: 'bounce'; block: number; position: Vec2; strength: number }
  | { type: 'geyser'; id: number; phase: 'warning' | 'erupting' }
  | { type: 'crate'; id: number; action: 'drop' | 'land' | 'lost'; position: Vec2 }
  | ({ type: 'pickup'; seat: Seat } & Kit)
  /** Out of the round. Where one hit is enough, `cut` is a boomerang and `burst` any other weapon, and `crush` is something heavy: those can happen high and dry. `by` is who gets the credit; `how` is for the callout. */
  | { type: 'splash'; seat: Seat; by?: Seat; how: 'blast' | 'hook' | 'floor' | 'slip' | 'tide' | 'cut' | 'burst' | 'crush'; trick?: Trick; position: Vec2 }
  /** Fell towards the water after a hit and got back to safety. */
  | { type: 'save'; seat: Seat }
  | { type: 'tide'; phase: 'warning' | 'rising'; frost?: true }
  /** Somebody touched the ball, with a weapon or their body or hook. `heat` is how hot a rally had made it, 0 to 1. */
  | { type: 'touch'; seat: Seat; position: Vec2; power: number; smash: boolean; weapon?: WeaponId; heat?: number }
  /** Bomb Tag: `seat` has the bomb now. `by` is who passed it on; nobody for a new one. */
  | { type: 'tag'; seat: Seat; by?: Seat; position: Vec2 }
  | { type: 'ball-bounce'; position: Vec2; power: number }
  | { type: 'serve'; team: Team }
  /** `own` is who put it in their own net, in football. */
  | { type: 'point'; team: Team; seat?: Seat; own?: Seat; position: Vec2 }
  /** The football blew up after a goal, for the `team` that scored. The harder the shot, the more `force`, 0 to 1. */
  | { type: 'bang'; team: Team; position: Vec2; force: number; thrown: readonly { seat: Seat; power: number }[] }
  /** Edges that changed colour, by index, and how many of them were somebody else's. */
  | { type: 'paint'; seat: Seat; edges: readonly number[]; stolen: number; position: Vec2; how: 'blast' | 'touch' | 'drop' | 'burst' }
  /** The physics are about to change, do, and are about to change back. */
  | { type: 'spell'; phase: 'warning' | 'start' | 'fading' }
  /** Time is running out. At 0 seconds it is up, but they are level and play on. */
  | { type: 'hurry'; seconds: number }
  /** A laser shot: start, bounce, end. */
  | { type: 'beam'; seat: Seat; points: readonly Vec2[]; hit?: Seat }
  | { type: 'caught'; seat: Seat; by: Seat; position: Vec2 }
  /** Their spear got stuck in something, with `victim` pinned there or nobody on it. */
  | { type: 'lodge'; seat: Seat; victim?: Seat; position: Vec2; /** How hard it was thrown, 0 to 1. */ charge: number }
  | { type: 'freed'; seat: Seat; position: Vec2 }
  /** Turned to ice, by a rival or by frost. */
  | { type: 'freeze'; seat: Seat; by?: Seat; position: Vec2 }
  /** Somebody frozen got hit. The `hit` comes on its own. */
  | { type: 'smash'; seat: Seat; by: Seat; position: Vec2 }
  | { type: 'thaw'; seat: Seat; position: Vec2 }
  | { type: 'over' };

/** Seats 0 and 1 play left, 2 and 3 right. */
export type Team = 0 | 1;

export interface Round {
  readonly setup: RoundSetup;
  readonly rules: Rules;
  /** What the arena says. Any size is fine, so nothing may count on one. */
  readonly size: Readonly<Size>;
  /** Left and right of the map have changed places this round. */
  mirrored?: boolean;
  /** The usual numbers of this round. Ask `physicsAt` for those that count somewhere. */
  readonly physics: Physics;
  /** What changes them everywhere, from one tick until another. Announced before it starts. */
  spell?: { change: PhysicsChange; from: number; until: number };
  tick: number;
  /** Nobody can act until this tick: time for the 3-2-1. */
  startsAt: number;
  players: Player[];
  blocks: Block[];
  shots: Shot[];
  crates: Crate[];
  geysers: Geyser[];
  areas: PhysicsArea[];
  frost: Frost[];
  /** Volcano world: telegraphed magma meteors that smash craters in the floor. */
  meteors?: Meteor[];
  /** Surface height. Touching it is out. Undefined where there is no water, as in volley. */
  water?: number;
  ball?: Ball;
  /** Bomb Tag: the live hot-potato bomb carried by one player. */
  bomb?: Bomb;
  /** Paint Fight: who owns what. */
  paint?: Paint;
  /** Points in the ball games. */
  score: [number, number];
  /** By seat: rivals they knocked in. */
  splashes: number[];
  /** Ticks left. At 0 with the round still going, whoever gets ahead wins. */
  clock?: number;
  /** Everything from the last step. Replaced every step. */
  events: RoundEvent[];
  /** The result is final. Stepping on keeps the world moving for the last knockout, but changes no result. */
  over: boolean;
  /** Seats that win the round. Several on a tie or a volley win; empty in a drawn volley. */
  winners: Seat[];
  /** Bounty twist: seat wearing the golden crown (worth +1 bonus point if knocked out). */
  crown?: Seat;
}

/**
 * The simulation's whole surface:
 *   createRound(setup: RoundSetup): Round
 *   step(round: Round, inputs: readonly (Input | undefined)[]): void   // by seat; ignored for bots
 * Bots plug in through:
 *   think(round: Round, seat: Seat): Input                             // in ../bots
 */
