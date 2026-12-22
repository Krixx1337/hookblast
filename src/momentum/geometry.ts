import type { Rect, RoomDefinition, Vec2 } from '@hookblast/momentum';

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

/** For drawing only: grows the room's outer shell outwards, so a locked camera never sees its back edge. */
export function extendOutwards(solid: Rect, room: Pick<RoomDefinition, 'width' | 'fallY'>, by: number): Rect {
  const left = solid.x <= 0 ? solid.x - by : solid.x;
  const top = solid.y <= 0 ? solid.y - by : solid.y;
  const right = solid.x + solid.width + (solid.x + solid.width >= room.width ? by : 0);
  const bottom = solid.y + solid.height + (solid.y + solid.height >= room.fallY ? by : 0);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** 1 up to `near`, then falling evenly to 0 at `far`. */
export function fadeOut(distance: number, near: number, far: number): number {
  return Math.max(0, Math.min(1, (far - distance) / (far - near)));
}
