import type { BodyKind, PlayerInput, PlayerState, Rect, RoomEvent, RoomWorld, Vec2, WeaponId } from './types';

/** Contract for the heist game. Units: px, seconds, y down. Changed only by the orchestrator. */

export const TILE_SIZE = 32;

/** Values stored in `LevelDefinition.tiles` and `HeistWorld.tiles`. */
export const TILE = { empty: 0, steel: 1, brittle: 2, safe: 3, tnt: 4, spikes: 5, bouncer: 6 } as const;
export type Tile = (typeof TILE)[keyof typeof TILE];

/** Characters for handmade levels. */
export const TILE_CHARS: Readonly<Record<string, Tile>> = {
  '.': TILE.empty, '#': TILE.steel, b: TILE.brittle, $: TILE.safe, t: TILE.tnt, '^': TILE.spikes, o: TILE.bouncer,
};

export type ThemeId = 'depot' | 'foundry' | 'cryo' | 'reactor' | 'warden' | 'rush' | 'training';
export type LevelKind = 'vault' | 'boss' | 'rush' | 'training';

export type PickupKind = 'gem' | 'heart' | 'weapon';

export interface PickupSpawn {
  readonly kind: PickupKind;
  readonly position: Vec2;
  /** Weapon pickups only. */
  readonly weapon?: WeaponId;
}

export interface EnemySpawn {
  readonly kind: BodyKind;
  readonly position: Vec2;
  /** Turrets: unit vector away from the wall they sit on. */
  readonly normal?: Vec2;
}

/** A beam that switches on and off. Hurts while on; `warnSeconds` before that it glows. */
export interface LaserDefinition {
  readonly from: Vec2;
  readonly to: Vec2;
  readonly periodSeconds: number;
  readonly onSeconds: number;
  readonly offsetSeconds: number;
}

/** Training only: text shown while the player is inside `area`. `{jump}` style tokens are key names. */
export interface Hint {
  readonly area: Rect;
  readonly text: string;
}

export interface LevelDefinition {
  readonly kind: LevelKind;
  readonly name: string;
  readonly theme: ThemeId;
  /** Tiles. */
  readonly columns: number;
  readonly rows: number;
  /** Row by row. Never changed; the world copies it. Outside the grid counts as steel. */
  readonly tiles: Uint8Array;
  readonly playerSpawn: Vec2;
  /** Vaults and training: reach it with the core to win. Opens for the boss once the warden is dead. */
  readonly exit?: Rect;
  readonly core?: Vec2;
  readonly enemies: readonly EnemySpawn[];
  /** Where late arrivals (hunters, rush enemies, boss adds) may appear. */
  readonly reinforcements: readonly Vec2[];
  readonly pickups: readonly PickupSpawn[];
  readonly lasers: readonly LaserDefinition[];
  readonly hints: readonly Hint[];
  /** Grade A time for break-in plus escape. The alarm starts at 60% of it. */
  readonly parSeconds: number;
}

/** Everything relics, heat and loadout can change. The simulation reads this and nothing else. */
export interface Mods {
  // Player
  airJumps: number;
  hookRange: number;
  slamDamage: number;
  /** Multiplies the speed needed to slam. */
  slamThreshold: number;
  /** Touching enemies, bolts and beams can't hurt while slamming. */
  slamShield: boolean;
  /** Hitting terrain faster than the slam speed sets off a blast that doesn't hurt or slow you. */
  meteor: boolean;
  /** Slamming through breakable tiles costs no speed and breaks a wider hole. */
  wreckingBall: boolean;
  /** Bruisers can be reeled in, held and thrown like light bodies. */
  heavyHands: boolean;
  /** Thrown bodies curve towards the nearest enemy. */
  homingThrows: boolean;
  /** Thrown bodies explode on their first hard hit. */
  explosiveThrows: boolean;
  // Weapons
  /** Multiplies reload time. */
  reloadTime: number;
  blastRadius: number;
  weaponDamage: number;
  /** Multiplies the push every weapon gives the player. */
  recoil: number;
  /** Extra grenades, fanned out. Only the middle one gives the player its push. */
  extraShells: number;
  /** Extra bounces for grenades; each contact explodes, though only the first blast pushes the player. */
  shellBounces: number;
  /** Small secondary blasts around every grenade explosion. */
  clusterBlasts: number;
  vortexRadius: number;
  /** Every shot is repeated 0.35 s later from where it was fired, without recoil. */
  echo: boolean;
  // Kills
  /** Bodies killed by the player explode. */
  volatile: boolean;
  /** Kills arc to this many nearby enemies. */
  chainLightning: number;
  /** Heals a heart every this many kills in one level. 0 is off. */
  killsPerHeart: number;
  // Survival and loot
  /** Hits that would end the run leave one heart instead, this many times per level. */
  secondWinds: number;
  loot: number;
  /** Pulls gems and hearts from this far away. */
  magnetRange: number;
  // Heat
  enemyHealth: number;
  /** Multiplies windups, aim time and fuses. Below 1 is harder. */
  enemyReaction: number;
  collapseSpeed: number;
  /** Multiplies how many hunters arrive. */
  hunters: number;
}

export const DEFAULT_MODS: Readonly<Mods> = {
  airJumps: 1, hookRange: 1, slamDamage: 1, slamThreshold: 1, slamShield: false, meteor: false, wreckingBall: false,
  heavyHands: false, homingThrows: false, explosiveThrows: false,
  reloadTime: 1, blastRadius: 1, weaponDamage: 1, recoil: 1, extraShells: 0, shellBounces: 0, clusterBlasts: 0,
  vortexRadius: 1, echo: false,
  volatile: false, chainLightning: 0, killsPerHeart: 0,
  secondWinds: 0, loot: 1, magnetRange: 60,
  enemyHealth: 1, enemyReaction: 1, collapseSpeed: 1, hunters: 1,
};

export interface WorldOptions {
  readonly seed: number;
  readonly mods: Readonly<Mods>;
  /** Owned weapons in slot order; the first is in hand. */
  readonly weapons: readonly WeaponId[];
  readonly health: number;
  readonly maxHealth: number;
}

/** Things relics do that deserve to be seen. */
export type RelicEffect = 'meteor' | 'echo' | 'lightning' | 'volatile' | 'cluster' | 'second-wind' | 'leech' | 'explosive-throw';
export type HurtCause = 'contact' | 'charge' | 'bolt' | 'laser' | 'spikes' | 'collapse' | 'explosion';

export type HeistEvent =
  | RoomEvent
  /** `tiles` are indices into `HeistWorld.tiles`, `was` what they were. `direction` is where debris flies. */
  | { type: 'tiles-broken'; position: Vec2; tiles: readonly number[]; was: readonly Tile[]; direction: Vec2; cause: 'hit' | 'tnt' | 'collapse' }
  | { type: 'tnt-lit'; position: Vec2; tile: number }
  | { type: 'bounce'; position: Vec2; normal: Vec2 }
  | { type: 'hurt'; position: Vec2; cause: HurtCause; health: number }
  | { type: 'heal'; position: Vec2; health: number }
  | { type: 'pickup'; position: Vec2; kind: PickupKind; weapon?: WeaponId }
  /** Loot gained, from anything. Already multiplied. */
  | { type: 'loot'; position: Vec2; amount: number }
  | { type: 'core-grabbed'; position: Vec2 }
  | { type: 'alarm'; position: Vec2 }
  | { type: 'exit-open'; position: Vec2 }
  | { type: 'finished'; position: Vec2; outcome: Outcome }
  | { type: 'aim-lock' | 'popper-armed'; position: Vec2; bodyId: number }
  | { type: 'bolt-fired'; position: Vec2; bodyId: number }
  | { type: 'bolt-hit'; position: Vec2 }
  | { type: 'boss-phase'; position: Vec2; phase: number }
  | { type: 'blink'; position: Vec2; to: Vec2 }
  | { type: 'time-bonus'; position: Vec2; seconds: number }
  /** `to` is set for effects that connect two points. */
  | { type: 'relic'; effect: RelicEffect; position: Vec2; to?: Vec2 };

export type Outcome = 'escaped' | 'died' | 'time-up';
export type HeistPhase = 'break-in' | 'escape' | 'boss' | 'rush' | 'finished';

export interface Bolt {
  readonly id: number;
  position: Vec2;
  velocity: Vec2;
}

export interface Pickup extends PickupSpawn {
  readonly id: number;
  /** Moves while the magnet pulls it. */
  position: Vec2;
}

export interface LaserState {
  readonly from: Vec2;
  /** Where the beam stops now; walls in its way may break. */
  readonly to: Vec2;
  readonly phase: 'off' | 'warn' | 'on';
}

export interface Collapse {
  /** Reach of the collapse, in px along open paths from the core. */
  readonly front: number;
  /** The front is this far behind the player, in the same measure. Negative means caught. */
  readonly gap: number;
}

export interface HeistState {
  phase: HeistPhase;
  outcome?: Outcome;
  /** Seconds since the first input. */
  time: number;
  /** Seconds in the current phase. */
  phaseTime: number;
  health: number;
  maxHealth: number;
  /** Seconds left during which nothing hurts the player. */
  invulnerable: number;
  loot: number;
  gemsFound: number;
  hasCore: boolean;
  overdrive: boolean;
  /** 0..1; hunters arrive at 1. */
  alarm: number;
  collapse?: Collapse;
  exitOpen: boolean;
  /** Boss only. */
  boss?: { bodyId: number; health: number; maxHealth: number; phase: number };
  /** Rush only. */
  timeLeft?: number;
  /** Times hurt. */
  hits: number;
}

export interface HeistWorld extends Omit<RoomWorld, 'step' | 'room'> {
  readonly level: LevelDefinition;
  readonly player: Readonly<PlayerState>;
  /** Owned weapons in slot order. */
  readonly weapons: readonly WeaponId[];
  /** Live tiles. Changes are also reported as `tiles-broken`. */
  readonly tiles: Readonly<Uint8Array>;
  /**
   * Px along open paths from the core to each tile, for drawing the collapse. Walls count as costly
   * paths, so every tile has a value. Present once the core is grabbed.
   */
  readonly coreDistance?: Readonly<Float32Array>;
  readonly pickups: readonly Readonly<Pickup>[];
  readonly bolts: readonly Readonly<Bolt>[];
  readonly lasers: readonly LaserState[];
  readonly state: Readonly<HeistState>;
  /** Unit vector along the open route to the current goal, from the player's position. */
  readonly guide: Readonly<Vec2>;
  step(input: PlayerInput): HeistEvent[];
}

// Runs

export type GameMode = 'heist' | 'daily' | 'rush' | 'training';
export type Grade = 'S' | 'A' | 'B' | 'C';
export type Rarity = 'common' | 'rare' | 'legendary';
export type RelicId = string;

export interface Relic {
  readonly id: RelicId;
  readonly name: string;
  /** One short sentence on what changes. */
  readonly text: string;
  readonly rarity: Rarity;
  /** Offered only when the player owns this weapon. */
  readonly needs?: WeaponId;
  apply(mods: Mods): void;
}

export interface LevelResult {
  readonly name: string;
  readonly kind: LevelKind;
  readonly outcome: Outcome;
  readonly seconds: number;
  readonly parSeconds: number;
  readonly loot: number;
  readonly bonus: number;
  readonly kills: number;
  readonly bestChain: number;
  readonly topSpeed: number;
  readonly hits: number;
  readonly grade: Grade;
}

export interface RunOptions {
  readonly mode: GameMode;
  readonly seed: number;
  readonly heat: number;
  readonly startWeapon: WeaponId;
  /** Relics unlocked in the profile. */
  readonly relicPool: readonly RelicId[];
}

export interface Draft {
  readonly offers: readonly Relic[];
  readonly rerollCost: number;
  /** Undefined at full hearts or once bought. */
  readonly healCost?: number;
}

export type RunPhase = 'level' | 'draft' | 'won' | 'lost';

/** One run from start to finish. Owns the current world; the app only steps it and picks relics. */
export interface HeistRun {
  readonly options: RunOptions;
  readonly phase: RunPhase;
  readonly world: HeistWorld;
  /** 0-based. */
  readonly levelIndex: number;
  readonly levelCount: number;
  readonly relics: readonly Relic[];
  readonly results: readonly LevelResult[];
  /** Spendable. */
  readonly wallet: number;
  /** Everything earned; spending never lowers it. */
  readonly score: number;
  readonly draft?: Draft;
  /** Steps the world. When a level finishes, `phase` moves on by itself. */
  step(input: PlayerInput): HeistEvent[];
  reroll(): boolean;
  heal(): boolean;
  /** Takes an offer, or undefined to skip for loot, and starts the next level. */
  choose(relic: RelicId | undefined): void;
}
