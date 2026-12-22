import { isLight, playerShare, slamDamage, type SimBody } from './bodies';
import { FIXED } from './enemies/types';
import { PLAYER_BOX } from './control';
import { TUNING } from './tuning';
import type { Vec2 } from './types';
import { add, direction, distance, dot, length, lerp, scale, sub, sweepCircles } from './vector';
import type { World } from './world';

const { player: PLAYER, slam: SLAM, bodies: BODIES } = TUNING;
const UP: Vec2 = { x: 0, y: -1 };

/** What happens when things run into each other. */
export class Contacts {
  constructor(private readonly world: World) {}

  /** `wasSlamming`: speed at the start of the tick counts too, since a wall may just have taken it. */
  player(wasSlamming: boolean): void {
    const { world } = this;
    const { player, motion, control } = world;
    const start = control.previousPosition;
    const slamming = wasSlamming || control.slamsNow;
    for (const body of world.bodies) {
      if (body.dead || body.held || body.ignorePlayerTicks > 0) continue;
      const light = isLight(body);
      if (player.hook.bodyId === body.id && motion.liftable(body)) continue;
      const reach = PLAYER.halfSize + body.radius;
      const at = sweepCircles(start, player.position, body.previous, body.position, reach + (slamming ? SLAM.padding : 0));
      if (at === undefined) continue;
      const contactPlayer = lerp(start, player.position, at);
      const contactBody = lerp(body.previous, body.position, at);
      const normal = direction(sub(contactBody, contactPlayer), direction(player.velocity, UP));
      const relative = sub(player.velocity, body.velocity);
      const approach = dot(relative, normal);
      const closing = approach > 0 ? length(relative) : 0;
      const damage = this.slam(closing);

      const beaten = !world.mods.slamShield && (body.definition.unstoppable?.(body, normal) ?? false);
      if (slamming && !beaten && (light || damage > 0)) {
        const speed = length(player.velocity);
        const dealt = light ? Math.max(body.health, damage) : damage;
        motion.claim(body);
        world.emit({ type: 'impact', position: contactBody, bodyId: body.id, speed: closing, damage: dealt });
        if (world.kills.damage(body, dealt, 'slam', speed)) {
          player.velocity = scale(player.velocity, SLAM.killKeep);
          // Crates are ammo, so smashing one is no reward.
          if (!body.definition.ammo) {
            world.arsenal.reloadAll();
            world.emit({ type: 'weapons-reloaded', position: { ...player.position } });
          }
          continue;
        }
        this.placePlayer(contactPlayer);
        const into = dot(player.velocity, normal);
        const bounced = into > 0 ? sub(player.velocity, scale(normal, 2 * into)) : player.velocity;
        player.velocity = scale(bounced, SLAM.bounceKeep);
        control.airJumpLift = 0;
        motion.shove(body, scale(normal, approach * playerShare(body.mass)));
        body.definition.slammed?.(body, world.enemyContext);
        continue;
      }

      const thrownByPlayer = light && body.owned > 0;
      if (!thrownByPlayer && !(slamming && world.mods.slamShield) && body.definition.touched?.(body, world.enemyContext)) continue;
      if (body.dead || approach <= 0 || thrownByPlayer) continue;
      if (light) {
        // Light bodies never cost the player speed; they just get out of the way.
        const along = dot(body.velocity, normal);
        const wanted = Math.min(SLAM.shoveSpeed, dot(player.velocity, normal));
        if (wanted > along) body.velocity = add(body.velocity, scale(normal, wanted - along));
        continue;
      }
      this.placePlayer(contactPlayer);
      player.velocity = sub(player.velocity, scale(normal, approach * playerShare(body.mass)));
      motion.shove(body, scale(normal, approach * playerShare(body.mass)));
      const overlap = reach - distance(player.position, body.position);
      if (overlap > 0) player.position = motion.nudge(player.position, scale(normal, -overlap), PLAYER.halfSize);
    }
  }

  bodies(): void {
    const { bodies } = this.world;
    for (let first = 0; first < bodies.length; first += 1) {
      const a = bodies[first];
      if (a.dead || a.held) continue;
      const aLeft = Math.min(a.previous.x, a.position.x) - a.radius;
      const aRight = Math.max(a.previous.x, a.position.x) + a.radius;
      const aTop = Math.min(a.previous.y, a.position.y) - a.radius;
      const aBottom = Math.max(a.previous.y, a.position.y) + a.radius;
      for (let second = first + 1; second < bodies.length && !a.dead; second += 1) {
        const b = bodies[second];
        if (b.dead || b.held || (a.mass >= FIXED && b.mass >= FIXED)) continue;
        // Most pairs are nowhere near each other.
        if (Math.min(b.previous.x, b.position.x) - b.radius > aRight + 1
          || Math.max(b.previous.x, b.position.x) + b.radius < aLeft - 1
          || Math.min(b.previous.y, b.position.y) - b.radius > aBottom + 1
          || Math.max(b.previous.y, b.position.y) + b.radius < aTop - 1) continue;
        this.meet(a, b);
      }
    }
  }

  private meet(a: SimBody, b: SimBody): void {
    const { world } = this;
    const { motion, kills } = world;
    const at = sweepCircles(a.previous, a.position, b.previous, b.position, a.radius + b.radius);
    if (at === undefined) return;
    const normal = direction(
      sub(lerp(b.previous, b.position, at), lerp(a.previous, a.position, at)), { x: 1, y: 0 },
    );
    const relative = sub(a.velocity, b.velocity);
    const approach = dot(relative, normal);
    if (approach > 0) {
      const closing = length(relative);
      this.shareOwnership(a, b, normal);
      if (at > 0) {
        // Stop fast bodies at the contact instead of letting them pass through.
        this.placeBody(a, at);
        this.placeBody(b, at);
      }
      const push = approach * (1 + BODIES.bodyBounce) / (a.mass + b.mass);
      a.velocity = sub(a.velocity, scale(normal, push * b.mass));
      b.velocity = add(b.velocity, scale(normal, push * a.mass));
      motion.goOff(a, closing);
      motion.goOff(b, closing);
      kills.impact(a, closing, 'throw');
      kills.impact(b, closing, 'throw');
    }
    const overlap = a.radius + b.radius - distance(a.position, b.position);
    if (overlap > 0) {
      const apart = direction(sub(b.position, a.position), { x: 1, y: 0 });
      const share = b.mass / (a.mass + b.mass);
      if (a.mass < FIXED) a.position = motion.nudge(a.position, scale(apart, -overlap * share), a.radius);
      if (b.mass < FIXED) b.position = motion.nudge(b.position, scale(apart, overlap * (1 - share)), b.radius);
    }
  }

  /** Whatever a projectile hits shares its remaining time, so knock-on kills count for whoever moved the projectile. */
  private shareOwnership(a: SimBody, b: SimBody, normal: Vec2): void {
    const [from, to] = dot(a.velocity, normal) >= -dot(b.velocity, normal) ? [a, b] : [b, a];
    if (from.owned <= 0) return;
    const { owned } = to;
    this.world.motion.claim(to, from.movedBy);
    to.owned = Math.max(owned, from.owned);
  }

  /** Damage of a slam by the player, with relics. */
  slam(closing: number): number {
    const { slamThreshold, slamDamage: factor } = this.world.mods;
    // A lower threshold shifts the whole scale, so slams just past it still count.
    return slamDamage(closing + SLAM.playerSpeed * Math.max(0, 1 - slamThreshold)) * factor;
  }

  /** Contact points are interpolated, so near corners they may be inside a solid. */
  private placePlayer(position: Vec2): void {
    if (!this.world.grid.overlapsBox(position, PLAYER_BOX)) this.world.player.position = position;
  }

  private placeBody(body: SimBody, at: number): void {
    if (body.mass >= FIXED) return;
    const position = lerp(body.previous, body.position, at);
    if (!this.world.grid.overlapsBox(position, { x: body.radius, y: body.radius })) body.position = position;
  }
}
