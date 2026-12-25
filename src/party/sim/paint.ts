import { distance, type Vec2 } from '@hookblast/physics';
import { sideOf } from './rules';
import { emit, type State } from './state';
import { terrainOf } from './terrain';
import { BODY_RADIUS, PAINT, TILE } from './tuning';
import type { Paint, PaintEdge, Round, RoundEvent, Seat, Size } from './types';

/** Which way each side of a tile faces: up, right, down, left. */
export const FACING: readonly Vec2[] = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }];

/** A number for every tile of a map this size. None outside of it, or they would count as one at the other side. */
function tileAt({ width, height }: Size, col: number, row: number): number | undefined {
  const [cols, rows] = [Math.ceil(width / TILE), Math.ceil(height / TILE)];
  return col >= 0 && row >= 0 && col < cols && row < rows ? row * cols + col : undefined;
}

/** One edge per tile side that faces open air. */
export function bare(round: Round): Paint {
  const { size } = round;
  const solid = new Set<number | undefined>();
  for (const { kind, x, y, width, height } of round.blocks) {
    if (kind === 'anchor' || kind === 'weight') continue;
    for (let row = y / TILE; row < (y + height) / TILE; row++) {
      for (let col = x / TILE; col < (x + width) / TILE; col++) solid.add(tileAt(size, col, row));
    }
  }
  // Past the edge of the map counts as solid: nobody gets there to paint it.
  solid.add(undefined);
  const edges: PaintEdge[] = [];
  for (let row = 0; row < size.height / TILE; row++) {
    for (let col = 0; col < size.width / TILE; col++) {
      if (!solid.has(tileAt(size, col, row))) continue;
      FACING.forEach((way, side) => {
        if (solid.has(tileAt(size, col + way.x, row + way.y))) return;
        edges.push({ x: (col + 0.5 + way.x / 2) * TILE, y: (row + 0.5 + way.y / 2) * TILE, side });
      });
    }
  }
  return { edges, counts: round.players.map(() => 0), soaked: round.players.map(() => undefined) };
}

// Derived from the edges, so it stays out of the round itself.
const maps = new WeakMap<readonly PaintEdge[], Map<number | undefined, number>>();

/** A number for one side of the tile around a point. */
function keyOf(size: Size, x: number, y: number, side: number): number | undefined {
  const tile = tileAt(size, Math.floor(x / TILE), Math.floor(y / TILE));
  return tile === undefined ? undefined : tile * 4 + side;
}

/** The edge on this side of the tile around a point, by index. */
function edgeAt({ size, paint }: Round, x: number, y: number, side: number): number | undefined {
  const { edges } = paint!;
  let map = maps.get(edges);
  if (!map) {
    map = new Map(edges.map((edge, i) => [keyOf(size, edge.x - FACING[edge.side].x, edge.y - FACING[edge.side].y, edge.side), i]));
    maps.set(edges, map);
  }
  return map.get(keyOf(size, x, y, side));
}

const HAIR = { x: 1.5, y: 1.5 };

/** Edges a splash reaches: near enough, facing it, and with nothing solid in between. */
export function splashed(round: Round, at: Vec2, radius: number): number[] {
  const world = terrainOf(round).bodies;
  // A shot goes off right on the surface. From a hair above it, the rest of that surface is in sight.
  const center = [at, ...FACING.map(({ x, y }) => ({ x: at.x + x * 3, y: at.y + y * 3 }))].find(spot => !world.overlapsBox(spot, HAIR)) ?? at;
  const found: number[] = [];
  round.paint!.edges.forEach((edge, i) => {
    if (Math.abs(edge.x - center.x) > radius || Math.abs(edge.y - center.y) > radius || distance(edge, center) > radius) return;
    const way = FACING[edge.side];
    if ((center.x - edge.x) * way.x + (center.y - edge.y) * way.y <= 0) return;
    if (!world.castSegment(center, { x: edge.x + way.x, y: edge.y + way.y })) found.push(i);
  });
  return found;
}

export const splashRadius = (round: Round): number => (hurried(round) ? PAINT.lateSplash : PAINT.splash);

/** The last seconds, when splashes are bigger. */
export const hurried = ({ clock }: Round): boolean => clock !== undefined && clock < PAINT.hurry;

/** What a player touches right now: the tile underfoot, beside them or overhead. */
function touched(round: Round, { x, y }: Vec2, grounded: boolean): number[] {
  const reach = BODY_RADIUS + 3;
  // Hanging over the end of a floor, the foot still on it counts.
  const foot = grounded ? edgeAt(round, x, y + reach, 0) ?? edgeAt(round, x - BODY_RADIUS, y + reach, 0) ?? edgeAt(round, x + BODY_RADIUS, y + reach, 0) : undefined;
  return [foot, edgeAt(round, x - reach, y, 1), edgeAt(round, x, y - reach, 2), edgeAt(round, x + reach, y, 3)].filter(edge => edge !== undefined);
}

function cover(round: State, seat: Seat, edges: readonly number[], position: Vec2, how: Extract<RoundEvent, { type: 'paint' }>['how']): void {
  const paint = round.paint!;
  // Over a partner's paint there is nothing to win.
  const fresh = edges.filter(i => paint.edges[i].owner === undefined || sideOf(round, paint.edges[i].owner!) !== sideOf(round, seat));
  if (!fresh.length) return;
  let stolen = 0;
  for (const i of fresh) {
    const edge = paint.edges[i];
    if (edge.owner !== undefined) {
      paint.counts[edge.owner] -= 1;
      stolen += 1;
    }
    edge.owner = seat;
    paint.counts[seat] += 1;
  }
  emit(round, { type: 'paint', seat, edges: fresh, stolen, position: { ...position }, how });
}

/** Somebody popped, or the ice around them did: far enough to reach a floor or a wall from the air. */
const burst = (round: State, by: Seat, position: Vec2): void => cover(round, by, splashed(round, position, PAINT.burst), position, 'burst');

/** Everything that left a mark this tick. */
export function spread(round: State): void {
  const paint = round.paint!;
  // Painting adds events of its own.
  for (const event of [...round.events]) {
    if (event.type === 'blast') cover(round, event.owner, splashed(round, event.position, splashRadius(round)), event.position, 'blast');
    if (event.type === 'hook' && event.action === 'attach') {
      const { x, y } = event.position;
      const hooked = FACING.map((way, side) => edgeAt(round, x - way.x * 2, y - way.y * 2, side)).filter(edge => edge !== undefined);
      cover(round, event.seat, hooked.slice(0, 1), event.position, 'touch');
    }
    if (event.type === 'smash') burst(round, event.by, event.position);
    if (event.type === 'hit' && event.by !== event.seat && event.power >= PAINT.soak) paint.soaked[event.seat] = { by: event.by, tick: round.tick };
  }
  for (const { seat, position, grounded, out, taken } of round.players) {
    // Whoever is gone touches nothing, and starts again clean.
    if (out || taken) {
      paint.soaked[seat] = undefined;
      if (taken && !out) burst(round, taken.by, position);
      continue;
    }
    const soaked = paint.soaked[seat];
    // The hit itself comes after moving, so right then a victim still looks grounded.
    if (soaked && grounded && round.tick > soaked.tick + 1) {
      paint.soaked[seat] = undefined;
      cover(round, soaked.by, splashed(round, position, PAINT.drop), position, 'drop');
    } else cover(round, seat, touched(round, position, grounded), position, 'touch');
  }
}
