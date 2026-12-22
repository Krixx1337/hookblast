import { ENEMIES } from '../enemies';
import type { SimBody } from '../bodies';
import type { BodyKind, Vec2 } from '../types';
import { distance } from '../vector';
import type { World } from '../world';

/** Half of what the camera shows, plus a body. */
const VIEW = { x: 940, y: 550 };
const FARTHEST = 2600;

const inView = (point: Vec2, player: Vec2): boolean =>
  Math.abs(point.x - player.x) < VIEW.x && Math.abs(point.y - player.y) < VIEW.y;

/** Brings one body in out of sight, not too far off. Returns undefined when no place is free. */
export function reinforce(world: World, kind: BodyKind): SimBody | undefined {
  const { level, player, bodies, grid, random } = world;
  const { radius } = ENEMIES[kind];
  const free = level.reinforcements.filter((point) => !grid.overlapsBox(point, { x: radius, y: radius })
    && bodies.every((body) => distance(body.position, point) > body.radius + radius + 20));
  const hidden = free.filter((point) => !inView(point, player.position));
  const near = hidden.filter((point) => distance(point, player.position) < FARTHEST);
  // A small arena may be in view everywhere. Then the far half will do.
  const byDistance = [...free].sort((a, b) => distance(b, player.position) - distance(a, player.position));
  const choices = near.length > 0 ? near : hidden.length > 0 ? hidden : byDistance.slice(0, Math.ceil(byDistance.length / 2));
  if (choices.length === 0) return undefined;
  return world.spawn(kind, choices[Math.floor(random.next() * choices.length)]);
}

export const alive = (world: World, kind: BodyKind): number =>
  world.bodies.reduce((count, body) => count + (body.kind === kind && !body.dead ? 1 : 0), 0);
