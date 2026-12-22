import type { Rect, Vec2 } from '@hookblast/physics';

export type { Rect, Vec2 };

/** Simulation contract for the momentum room. Units: px, seconds, y down. */
/** Add a weapon by adding its id here and one definition file. Order is slot order. */
export type WeaponId = 'grenade' | 'shotgun' | 'gatling' | 'vortex' | 'blink';

export interface PlayerInput {
  /** -1..1 */
  moveX: number;
  /** Any non-zero vector; the simulation normalises it. */
  aim: Vec2;
  jump: boolean;
  fire: boolean;
  hook: boolean;
  /** True for controller input: enables hook aim assist. */
  aimAssist: boolean;
  /** Weapon to switch to this tick, if any. Switching is instant. */
  selectWeapon?: WeaponId;
}

export type BodyKind = 'drone' | 'bruiser' | 'crate' | 'popper' | 'turret' | 'hunter' | 'warden';
/** Windup covers every telegraph: a charge, a turret's aim, a popper's fuse. */
export type BodyPhase = 'idle' | 'windup' | 'charge' | 'stunned';

export interface Body {
  readonly id: number;
  readonly kind: BodyKind;
  readonly radius: number;
  readonly mass: number;
  readonly maxHealth: number;
  position: Vec2;
  velocity: Vec2;
  health: number;
  held: boolean;
  /** Seconds left as the player's projectile (thrown or blasted). 0 means neutral or hostile. */
  owned: number;
  /** Crates and drones stay 'idle'. */
  phase: BodyPhase;
  /** 0..1 progress through the current phase, for telegraphs. */
  phaseProgress: number;
  /** Charge direction: -1 or 1. */
  facing: number;
  /** Turrets: where they point. Unit vector. */
  aim?: Vec2;
}

export type HookPhase = 'idle' | 'flying' | 'attached' | 'holding' | 'retracting';

export interface Hook {
  phase: HookPhase;
  position: Vec2;
  /** Body the hook is attached to or holding. */
  bodyId?: number;
}

/** Where a hook would land: a terrain point, or a body's centre with its id. */
export interface HookTarget {
  position: Vec2;
  bodyId?: number;
}

export interface PlayerState {
  position: Vec2;
  velocity: Vec2;
  aim: Vec2;
  grounded: boolean;
  weapon: WeaponId;
  /** 0..1 per weapon; 1 is ready. Every weapon reloads on its own, in hand or not. */
  reload: Record<WeaponId, number>;
  hook: Hook;
  /** Fast enough that touching a drone kills it. Drives the glow. */
  slamming: boolean;
  /** Seconds since last real ground contact. */
  airTime: number;
  alive: boolean;
}

export interface Shell {
  readonly id: number;
  readonly weapon: WeaponId;
  position: Vec2;
  velocity: Vec2;
}

/** An open vortex, pulling everything in range until it pops. */
export interface Vortex {
  readonly id: number;
  readonly position: Vec2;
  readonly radius: number;
  /** 0..1; pops at 1. */
  progress: number;
}

export interface RoomStats {
  /** Kills since the chain last broke. */
  chain: number;
  bestChain: number;
  kills: number;
  topSpeed: number;
  longestAirTime: number;
}

export type KillSource = 'slam' | 'throw' | 'terrain' | 'blast' | 'shot' | 'lightning' | 'collapse';

export type RoomEvent =
  | { type: 'jump' | 'air-jump' | 'land' | 'respawn' | 'weapons-reloaded'; position: Vec2 }
  | { type: 'fire'; position: Vec2; weapon: WeaponId; direction: Vec2 }
  | { type: 'weapon-switch'; position: Vec2; weapon: WeaponId }
  /** One per pellet or bullet; `to` is where it stopped. */
  | { type: 'trace'; position: Vec2; to: Vec2; weapon: WeaponId; bodyId?: number }
  | { type: 'vortex-open' | 'vortex-pop'; position: Vec2; radius: number }
  | { type: 'hook-launch' | 'hook-miss' | 'hook-release'; position: Vec2 }
  | { type: 'hook-attach' | 'catch'; position: Vec2; bodyId?: number }
  | { type: 'throw'; position: Vec2; bodyId: number; direction: Vec2 }
  | { type: 'explosion'; position: Vec2; radius: number }
  | { type: 'impact'; position: Vec2; bodyId: number; speed: number; damage: number }
  | { type: 'kill'; position: Vec2; bodyId: number; kind: BodyKind; source: KillSource; speed: number; chain: number; /** Weapon that caused it, directly or by moving the body. Unset for plain slams and throws. */ weapon?: WeaponId }
  | { type: 'player-hit'; position: Vec2; bodyId: number }
  | { type: 'fell'; position: Vec2 }
  | { type: 'chain-lost'; position: Vec2; chain: number }
  | { type: 'windup' | 'body-spawn'; position: Vec2; bodyId: number };

export interface RoomDefinition {
  readonly name: string;
  readonly width: number;
  readonly height: number;
  /** Falling below this respawns the player. */
  readonly fallY: number;
  readonly solids: readonly Rect[];
  readonly playerSpawn: Vec2;
  readonly droneSpawns: readonly Vec2[];
  readonly bruiserSpawns: readonly Vec2[];
  readonly crateSpawns: readonly Vec2[];
}

/** Implemented by `World`. Presentation reads it and never writes to it. */
export interface RoomWorld {
  readonly room: RoomDefinition;
  readonly tick: number;
  readonly player: Readonly<PlayerState>;
  readonly bodies: readonly Readonly<Body>[];
  readonly shells: readonly Readonly<Shell>[];
  readonly vortices: readonly Readonly<Vortex>[];
  readonly stats: Readonly<RoomStats>;
  /**
   * What a hook launched right now would hit, or undefined for a miss. Changes nothing.
   * Bodies are treated as standing still.
   */
  previewHook(aim: Vec2, aimAssist: boolean): HookTarget | undefined;
  /** Advances exactly one fixed 1/60s tick and returns that tick's events. */
  step(input: PlayerInput): RoomEvent[];
}
