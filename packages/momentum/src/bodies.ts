import type { EnemyDefinition } from './enemies/types';
import { TUNING } from './tuning';
import type { Body, BodyPhase, Vec2, WeaponId } from './types';

export interface SimBody extends Body {
  readonly home: Vec2;
  readonly definition: EnemyDefinition;
  /** Position at the start of the tick, for swept contacts. */
  previous: Vec2;
  grounded: boolean;
  dead: boolean;
  phaseTicks: number;
  cooldownTicks: number;
  /** After a throw: passes through the player until this runs out. */
  ignorePlayerTicks: number;
  /** Weapon that made this body `owned`. Unset when the hook or a slam did. */
  movedBy?: WeaponId;
  /** Left the player's hands and hasn't hit anything hard yet. */
  thrown: boolean;
  /** Turrets: unit vector away from the wall they sit on. */
  readonly normal?: Vec2;
  /** Free numbers for the body's own definition. */
  readonly memory: Record<string, number>;
}

export interface BodySpawn {
  readonly position: Vec2;
  readonly facing: number;
  readonly healthScale: number;
  readonly normal?: Vec2;
}

export function createBody(id: number, definition: EnemyDefinition, spawn: BodySpawn): SimBody {
  const { position, normal } = spawn;
  const health = definition.ammo ? definition.health : Math.round(definition.health * spawn.healthScale);
  return {
    id,
    kind: definition.kind,
    radius: definition.radius,
    mass: definition.mass,
    maxHealth: health,
    health,
    position: { ...position },
    previous: { ...position },
    velocity: { x: 0, y: 0 },
    home: { ...position },
    definition,
    held: false,
    owned: 0,
    phase: 'idle',
    phaseProgress: 0,
    facing: spawn.facing,
    grounded: false,
    dead: false,
    phaseTicks: 0,
    cooldownTicks: 0,
    ignorePlayerTicks: 0,
    thrown: false,
    memory: {},
    ...(normal && { normal: { ...normal }, aim: { ...normal } }),
  };
}

export function enterPhase(body: SimBody, phase: BodyPhase): void {
  body.phase = phase;
  body.phaseTicks = 0;
  body.phaseProgress = 0;
}

/** Light bodies can be reeled in, held and thrown, and die to any slam. */
export const isLight = (body: Body): boolean => body.mass < TUNING.hook.lightMass;

/** Share of a push between the player (mass 1) and a body that the player gets. */
export const playerShare = (mass: number): number => mass / (1 + mass);

/** Damage from two things meeting at this speed. */
export function slamDamage(closing: number): number {
  const { minSpeed, baseSpeed, speedPerDamage } = TUNING.slam;
  return closing >= minSpeed ? (closing - baseSpeed) / speedPerDamage : 0;
}
