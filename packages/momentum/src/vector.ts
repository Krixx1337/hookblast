import type { Vec2 } from './types';

// Uses only operations IEEE 754 defines exactly, so every browser engine agrees.

export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (a: Vec2, amount: number): Vec2 => ({ x: a.x * amount, y: a.y * amount });
export const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y;
export const length = (a: Vec2): number => Math.sqrt(a.x * a.x + a.y * a.y);
export const distance = (a: Vec2, b: Vec2): number => length(sub(a, b));
export const lerp = (a: Vec2, b: Vec2, amount: number): Vec2 => add(a, scale(sub(b, a), amount));

/** Speed along a heading, or 0 when moving against it. */
export const forwardSpeed = (velocity: Vec2, heading: Vec2): number => Math.max(0, dot(velocity, heading));

export function direction(a: Vec2, fallback: Vec2): Vec2 {
  const size = length(a);
  return size > 1e-6 && Number.isFinite(size) ? scale(a, 1 / size) : { ...fallback };
}

export function clampLength(a: Vec2, maximum: number): Vec2 {
  const size = length(a);
  return size > maximum ? scale(a, maximum / size) : a;
}

/** Fraction 0..1 at which two moving circles first touch, or undefined if they don't this tick. */
export function sweepCircles(aFrom: Vec2, aTo: Vec2, bFrom: Vec2, bTo: Vec2, radius: number): number | undefined {
  const start = sub(aFrom, bFrom);
  const move = sub(sub(aTo, aFrom), sub(bTo, bFrom));
  const c = dot(start, start) - radius * radius;
  if (c <= 0) return 0;
  const a = dot(move, move);
  if (a < 1e-9) return undefined;
  const b = dot(start, move);
  const discriminant = b * b - a * c;
  if (b >= 0 || discriminant < 0) return undefined;
  const fraction = (-b - Math.sqrt(discriminant)) / a;
  return fraction <= 1 ? fraction : undefined;
}
