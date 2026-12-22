import type { Rect, Vec2 } from '@hookblast/momentum';

/** Distance along a unit ray to the nearest solid, or `range` if it hits nothing. */
export function raySolids(origin: Readonly<Vec2>, dx: number, dy: number, range: number, solids: readonly Rect[]): number {
  let nearest = range;
  for (const solid of solids) {
    let enter = 0;
    let exit = nearest;
    for (const [start, delta, low, high] of [
      [origin.x, dx, solid.x, solid.x + solid.width],
      [origin.y, dy, solid.y, solid.y + solid.height],
    ]) {
      if (Math.abs(delta) < 1e-9) {
        if (start <= low || start >= high) exit = -1;
        continue;
      }
      const a = (low - start) / delta;
      const b = (high - start) / delta;
      enter = Math.max(enter, Math.min(a, b));
      exit = Math.min(exit, Math.max(a, b));
    }
    if (enter < exit) nearest = Math.min(nearest, enter);
  }
  return nearest;
}

/** Distance along a unit ray to a circle, or Infinity. */
export function rayCircle(origin: Readonly<Vec2>, dx: number, dy: number, center: Readonly<Vec2>, radius: number): number {
  const x = center.x - origin.x;
  const y = center.y - origin.y;
  const along = x * dx + y * dy;
  const missSquared = x * x + y * y - along * along;
  if (missSquared > radius * radius) return Infinity;
  const distance = along - Math.sqrt(radius * radius - missSquared);
  return along <= 0 ? Infinity : Math.max(0, distance);
}

export interface EdgePoint { x: number; y: number; angle: number }

/** Where an off-screen point meets the screen's inset border, or undefined if it's on screen. */
export function edgePoint(x: number, y: number, width: number, height: number, inset: number): EdgePoint | undefined {
  if (x >= 0 && x <= width && y >= 0 && y <= height) return undefined;
  const dx = x - width / 2;
  const dy = y - height / 2;
  const fit = Math.min(
    dx === 0 ? Infinity : (width / 2 - inset) / Math.abs(dx),
    dy === 0 ? Infinity : (height / 2 - inset) / Math.abs(dy),
  );
  return { x: width / 2 + dx * fit, y: height / 2 + dy * fit, angle: Math.atan2(dy, dx) };
}
