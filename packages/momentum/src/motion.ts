import { isLight, playerShare, slamDamage, type SimBody } from './bodies';
import { DEMOLITION } from './demolition';
import { FIXED } from './enemies/types';
import { TILE, type Tile } from './heist-types';
import { applyGravity } from './movement';
import { DT, TUNING } from './tuning';
import type { Vec2, WeaponId } from './types';
import { add, clampLength, direction, dot, length, scale, sub } from './vector';
import type { World } from './world';

const { bodies: BODIES, slam: SLAM } = TUNING;

export const HOMING = {
  reach: 520,
  /** Turns by up to about 5 degrees a tick: this much of the speed goes sideways. */
  turn: 0.09,
  /** Cosine of the widest angle it reacts to. */
  minCos: 0.35,
} as const;

export const EXPLOSIVE_THROW = {
  radius: 140, fullRadius: 55, bodyImpulse: 800, bodyDamage: 55, tileDamage: 60, playerImpulse: 0,
} as const;

/** How bodies move, and whose they are. */
export class Motion {
  constructor(private readonly world: World) {}

  /** The hook can drag, hold and throw it. */
  liftable(body: SimBody): boolean {
    return isLight(body) || (this.world.mods.heavyHands && body.kind === 'bruiser');
  }

  /** Share of a hook's pull that goes to the player. */
  hookShare(body: SimBody): number {
    return playerShare(this.liftable(body) ? Math.min(body.mass, 0.8) : body.mass);
  }

  /** Makes a body the player's projectile, and remembers the weapon if one did it. */
  claim(body: SimBody, weapon?: WeaponId): void {
    body.owned = SLAM.ownedSeconds;
    if (weapon) body.movedBy = weapon;
    else delete body.movedBy;
  }

  push(body: SimBody, impulse: Vec2, weapon?: WeaponId): void {
    this.shove(body, impulse);
    this.claim(body, weapon);
  }

  /** Pushes without making it the player's. */
  shove(body: SimBody, impulse: Vec2): void {
    body.velocity = clampLength(add(body.velocity, scale(impulse, 1 / body.mass)), BODIES.maxSpeed);
  }

  /** Everything except drifting along with the hook happens here. */
  step(body: SimBody): void {
    if (body.dead || body.held) return;
    const { world } = this;
    const { definition } = body;
    const hooked = world.player.hook.bodyId === body.id;
    if (body.owned > 0) body.owned = Math.max(0, body.owned - DT);
    if (body.owned <= 0) {
      delete body.movedBy;
      body.thrown = false;
    }
    if (body.ignorePlayerTicks > 0) body.ignorePlayerTicks -= 1;
    if (!definition.floats) body.velocity.y = applyGravity(body.velocity.y, BODIES.gravity, BODIES.maxFallSpeed);
    if (!hooked || !this.liftable(body)) definition.step(body, world.enemyContext);
    if (body.dead) return;
    if (body.mass >= FIXED) {
      body.velocity = { x: 0, y: 0 };
      return;
    }
    if (body.thrown && world.mods.homingThrows) this.home(body);
    body.velocity = clampLength(body.velocity, BODIES.maxSpeed);
    this.smash(body);

    const box = { x: body.radius, y: body.radius };
    const before = body.velocity;
    const moved = world.grid.moveBox(body.position, before, box, DT);
    body.position = moved.position;
    body.velocity = moved.velocity;
    if (moved.hitX) body.velocity.x = this.bounce(before.x);
    if (moved.hitY) body.velocity.y = this.bounce(before.y);
    body.grounded = world.grid.isGrounded(body.position, box);
    if (moved.hitX) this.feel(body, { x: -Math.sign(before.x), y: 0 }, before);
    if (moved.hitY) this.feel(body, { x: 0, y: -Math.sign(before.y) }, before);

    const closing = Math.max(moved.hitX ? Math.abs(before.x) : 0, moved.hitY ? Math.abs(before.y) : 0);
    // A body being reeled in scrapes round corners without breaking.
    if (!hooked && closing > 0) {
      this.goOff(body, closing);
      world.kills.impact(body, closing, 'terrain');
    }
    if (moved.hitX && !body.dead) definition.hitWall?.(body, world.enemyContext);
  }

  /** Explosive throws go off on the first hard hit. */
  goOff(body: SimBody, closing: number): void {
    const { world } = this;
    if (!world.mods.explosiveThrows || !body.thrown || slamDamage(closing) <= 0) return;
    body.thrown = false;
    world.blasts.later({
      ...EXPLOSIVE_THROW, position: { ...body.position },
      radius: EXPLOSIVE_THROW.radius * world.mods.blastRadius,
      fullRadius: EXPLOSIVE_THROW.fullRadius * world.mods.blastRadius,
      relic: 'explosive-throw', depth: world.blasts.depth + 1,
    }, 1);
  }

  /** Moves a box by an offset, stopping at solids. */
  nudge(position: Vec2, offset: Vec2, halfSize: number): Vec2 {
    return this.world.grid.moveBox(position, scale(offset, 1 / DT), { x: halfSize, y: halfSize }, DT).position;
  }

  private smash(body: SimBody): void {
    const charging = body.definition.smashes?.(body) ?? false;
    const speed = length(body.velocity);
    const projectile = body.owned > 0 && speed >= BODIES.smashSpeed;
    if (!charging && !projectile) return;
    const power = charging ? Infinity : DEMOLITION.brittleHealth + slamDamage(speed);
    const broke = this.world.demolition.ram(body.position, body.velocity, body.radius, { power, margin: DEMOLITION.margin });
    if (broke && !charging) body.velocity = scale(body.velocity, BODIES.smashKeep);
  }

  /** Spikes and bouncers. */
  private feel(body: SimBody, normal: Vec2, before: Vec2): void {
    const { world } = this;
    const tile = touchedTile(world, body.position, body.radius, normal);
    if (tile === TILE.bouncer) {
      const speed = Math.max(BODIES.bouncerSpeed, Math.abs(dot(before, normal)));
      if (normal.x !== 0) body.velocity.x = normal.x * speed;
      else body.velocity.y = normal.y * speed;
    } else if (tile === TILE.spikes && body.owned > 0) {
      world.kills.damage(body, BODIES.spikeDamage, 'terrain', length(before));
    }
  }

  private home(body: SimBody): void {
    const speed = length(body.velocity);
    if (speed < 1) return;
    const heading = scale(body.velocity, 1 / speed);
    let best: Vec2 | undefined;
    let nearest: number = HOMING.reach;
    for (const other of this.world.bodies) {
      if (other === body || other.dead || other.held || other.definition.ammo) continue;
      const offset = sub(other.position, body.position);
      const reach = length(offset);
      if (reach < 1 || reach >= nearest || dot(offset, heading) < reach * HOMING.minCos) continue;
      if (this.world.grid.castSegment(body.position, other.position)) continue;
      nearest = reach;
      best = scale(offset, 1 / reach);
    }
    if (!best) return;
    const sideways = sub(best, scale(heading, dot(best, heading)));
    // Falling would drag it off again, so the pull of gravity this tick is taken out too.
    const lifted = body.definition.floats ? 0 : BODIES.gravity * DT / speed;
    const turned = add(heading, add(clampLength(sideways, HOMING.turn), { x: 0, y: -lifted }));
    body.velocity = scale(direction(turned, heading), speed);
  }

  private bounce(speed: number): number {
    return Math.abs(speed) < BODIES.restSpeed ? 0 : -speed * BODIES.terrainBounce;
  }
}

/** The tile a box rests against on the side opposite `normal`: the one nearest its middle. */
export function touchedTile(world: World, position: Vec2, halfSize: number, normal: Vec2): Tile {
  const probe = sub(position, scale(normal, 1.5));
  const { grid } = world;
  let found: Tile = TILE.empty;
  let nearest = Infinity;
  for (const index of grid.overlapping(probe, { x: halfSize, y: halfSize })) {
    const offset = sub(grid.centre(index), position);
    const along = Math.abs(normal.x !== 0 ? offset.y : offset.x);
    if (along >= nearest) continue;
    nearest = along;
    found = grid.tiles[index] as Tile;
  }
  return found;
}

