import { distance, type Vec2 } from '@hookblast/physics';
import { emit, type State } from './state';
import { terrainOf } from './terrain';
import { BODY_RADIUS, PAINT, TILE } from './tuning';
import { HEIGHT, WIDTH, type Paint, type PaintEdge, type Round, type RoundEvent, type Seat } from './types';

/** Which way each side of a tile faces: up, right, down, left. */
export const FACING: readonly Vec2[] = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }];

const COLS = WIDTH / TILE;
const ROWS = Math.ceil(HEIGHT / TILE);

/** One edge per tile side that faces open air. */
export function bare(round: Round): Paint {
  const solid = new Set<number>();
  for (const { x, y, width, height } of round.blocks) {
    for (let row = y / TILE; row < (y + height) / TILE; row++) {
      for (let col = x / TILE; col < (x + width) / TILE; col++) solid.add(row * COLS + col);
    }
  }
  const edges: PaintEdge[] = [];
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      if (!solid.has(row * COLS + col)) continue;
      FACING.forEach((way, side) => {
        const [c, r] = [col + way.x, row + way.y];
        if (c < 0 || r < 0 || c >= COLS || r >= ROWS || solid.has(r * COLS + c)) return;
        edges.push({ x: (col + 0.5 + way.x / 2) * TILE, y: (row + 0.5 + way.y / 2) * TILE, side });
      });
    }
  }
  return { edges, counts: round.players.map(() => 0), soaked: round.players.map(() => undefined) };
}

// Derived from the edges, so it stays out of the round itself.
const maps = new WeakMap<readonly PaintEdge[], Map<number, number>>();
const keyOf = (x: number, y: number, side: number): number => (Math.floor(y / TILE) * COLS + Math.floor(x / TILE)) * 4 + side;

/** The edge on this side of the tile around a point, by index. */
function edgeAt({ edges }: Paint, x: number, y: number, side: number): number | undefined {
  let map = maps.get(edges);
  if (!map) {
    map = new Map(edges.map((edge, i) => [keyOf(edge.x - FACING[edge.side].x, edge.y - FACING[edge.side].y, edge.side), i]));
    maps.set(edges, map);
  }
  return map.get(keyOf(x, y, side));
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
export const hurried = ({ clock }: Round): boolean => clock !== undefined && clock <= PAINT.hurry;

/** What a player touches right now: the tile underfoot, beside them or overhead. */
function touched(paint: Paint, { x, y }: Vec2, grounded: boolean): number[] {
  const reach = BODY_RADIUS + 3;
  // Hanging over the end of a floor, the foot still on it counts.
  const foot = grounded ? edgeAt(paint, x, y + reach, 0) ?? edgeAt(paint, x - BODY_RADIUS, y + reach, 0) ?? edgeAt(paint, x + BODY_RADIUS, y + reach, 0) : undefined;
  return [foot, edgeAt(paint, x - reach, y, 1), edgeAt(paint, x, y - reach, 2), edgeAt(paint, x + reach, y, 3)].filter(edge => edge !== undefined);
}

function cover(round: State, seat: Seat, edges: readonly number[], position: Vec2, how: Extract<RoundEvent, { type: 'paint' }>['how']): void {
  const paint = round.paint!;
  const fresh = edges.filter(i => paint.edges[i].owner !== seat);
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

/** Everything that left a mark this tick. */
export function spread(round: State): void {
  const paint = round.paint!;
  // Painting adds events of its own.
  for (const event of [...round.events]) {
    if (event.type === 'blast') cover(round, event.owner, splashed(round, event.position, splashRadius(round)), event.position, 'blast');
    if (event.type === 'swap') for (const spot of [event.from, event.to]) cover(round, event.seat, splashed(round, spot, splashRadius(round)), spot, 'blast');
    if (event.type === 'hook' && event.action === 'attach') {
      const { x, y } = event.position;
      const hooked = FACING.map((way, side) => edgeAt(paint, x - way.x * 2, y - way.y * 2, side)).filter(edge => edge !== undefined);
      cover(round, event.seat, hooked.slice(0, 1), event.position, 'touch');
    }
    if (event.type === 'hit' && event.by !== event.seat && event.power >= PAINT.soak) paint.soaked[event.seat] = { by: event.by, tick: round.tick };
  }
  for (const { seat, position, grounded } of round.players) {
    const soaked = paint.soaked[seat];
    // The hit itself comes after moving, so right then a victim still looks grounded.
    if (soaked && grounded && round.tick > soaked.tick + 1) {
      paint.soaked[seat] = undefined;
      cover(round, soaked.by, splashed(round, position, PAINT.drop), position, 'drop');
    } else cover(round, seat, touched(paint, position, grounded), position, 'touch');
  }
}
