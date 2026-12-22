/** Blends two 0xRRGGBB colours. */
export function mix(from: number, to: number, amount: number): number {
  const channel = (shift: number) => {
    const a = (from >> shift) & 255;
    const b = (to >> shift) & 255;
    return Math.round(a + (b - a) * amount) << shift;
  };
  return channel(16) | channel(8) | channel(0);
}

export const css = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;

/** Repeatable 0..1 noise for a tile or prop, so redrawing a chunk never changes its pattern. */
export function hash(x: number, y: number, salt = 0): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(salt, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));
/** Eases a value towards a target at a rate that doesn't depend on the frame rate. */
export const approach = (value: number, target: number, rate: number, dt: number): number =>
  target + (value - target) * Math.exp(-rate * dt);
