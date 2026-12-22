import type { Bolt, LaserState } from './heist-types';
import { DT, TUNING } from './tuning';
import type { Vec2 } from './types';
import { add, direction, distance, length, lerp, scale, sub, sweepCircles } from './vector';
import type { World } from './world';

const { player: PLAYER } = TUNING;

export const HAZARDS = {
  boltRadius: 7,
  boltSeconds: 8,
  mostBolts: 60,
  boltKnock: 420,
  laserWarnSeconds: 0.6,
  /** Half the width that hurts. */
  laserReach: 4,
  laserKnock: 520,
} as const;

interface SimBolt extends Bolt {
  age: number;
}

/** Enemy shots and laser beams. */
export class Hazards {
  bolts: SimBolt[] = [];
  lasers: LaserState[] = [];

  constructor(private readonly world: World) {
    this.stepLasers();
  }

  fire(position: Vec2, velocity: Vec2, bodyId: number): void {
    if (this.bolts.length >= HAZARDS.mostBolts) return;
    this.bolts.push({ id: this.world.takeId(), position: { ...position }, velocity: { ...velocity }, age: 0 });
    this.world.emit({ type: 'bolt-fired', position: { ...position }, bodyId });
  }

  popBolts(centre: Vec2, radius: number): void {
    this.bolts = this.bolts.filter((bolt) => distance(bolt.position, centre) > radius || this.end(bolt));
  }

  stepBolts(): void {
    const { world } = this;
    const { player, control, vitals, mods } = world;
    this.bolts = this.bolts.filter((bolt) => {
      const from = bolt.position;
      const to = add(from, scale(bolt.velocity, DT));
      bolt.age += DT;
      const wall = world.grid.castSegment(from, to)?.fraction ?? Infinity;
      const at = player.alive
        ? sweepCircles(from, to, control.previousPosition, player.position, HAZARDS.boltRadius + PLAYER.halfSize) : undefined;
      if (at !== undefined && at < wall) {
        const batted = mods.slamShield && control.slamsNow;
        if (batted || vitals.hurt('bolt', this.knock(bolt.velocity, HAZARDS.boltKnock))) {
          bolt.position = lerp(from, to, at);
          return this.end(bolt);
        }
      }
      if (wall <= 1 || bolt.age >= HAZARDS.boltSeconds) {
        bolt.position = lerp(from, to, Math.min(1, wall));
        return this.end(bolt);
      }
      bolt.position = to;
      return true;
    });
  }

  stepLasers(): void {
    const { world } = this;
    const { player, control } = world;
    const seconds = world.tick * DT;
    this.lasers = world.level.lasers.map(({ from, to, periodSeconds, onSeconds, offsetSeconds }) => {
      const heading = direction(sub(to, from), { x: 1, y: 0 });
      // Emitters sit on a wall's face, so the beam starts just off it.
      const hit = world.grid.castSegment(add(from, scale(heading, 1)), to);
      const end = hit ? hit.point : { ...to };
      const at = (seconds + offsetSeconds) % periodSeconds;
      const quiet = periodSeconds - onSeconds;
      const phase = at >= quiet ? 'on' : at >= quiet - HAZARDS.laserWarnSeconds ? 'warn' : 'off';
      if (phase === 'on' && player.alive && !(world.mods.slamShield && control.slamsNow)) this.burn(from, end);
      return { from: { ...from }, to: end, phase };
    });
  }

  private burn(from: Vec2, to: Vec2): void {
    const { control, player, vitals } = this.world;
    const reach = PLAYER.halfSize + HAZARDS.laserReach;
    const span = length(sub(to, from));
    // The beam is checked as a row of points no further apart than the player is wide.
    const points = Math.max(1, Math.ceil(span / PLAYER.halfSize));
    for (let index = 0; index <= points; index += 1) {
      const point = lerp(from, to, index / points);
      if (sweepCircles(control.previousPosition, player.position, point, point, reach) === undefined) continue;
      const across = direction({ x: to.y - from.y, y: from.x - to.x }, { x: 0, y: -1 });
      // Back to the side the player came from.
      const side = (control.previousPosition.x - point.x) * across.x + (control.previousPosition.y - point.y) * across.y;
      const away = scale(across, side < 0 ? -1 : 1);
      vitals.hurt('laser', { x: away.x * HAZARDS.laserKnock, y: away.y * HAZARDS.laserKnock - 150 });
      return;
    }
  }

  private knock(velocity: Vec2, speed: number): Vec2 {
    const heading = direction(velocity, { x: 0, y: -1 });
    return { x: heading.x * speed, y: Math.min(heading.y * speed, -speed / 2) };
  }

  /** For filters: always false, so the bolt goes. */
  private end(bolt: SimBolt): false {
    this.world.emit({ type: 'bolt-hit', position: { ...bolt.position } });
    return false;
  }
}
