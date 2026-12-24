import { FillGradient } from 'pixi.js';
import type { BotId } from '../sim/types';

export const INK = 0x2a1c4a;
export const WHITE = 0xffffff;
/** Volley sides. */
export const TEAMS = [0x2f7bff, 0xff4557] as const;
/** Anything a hook can hang on wears this ring. */
export const HOOKABLE = 0xffd42e;

/** One silhouette each: ears and tail, round with a leaf, tall floppy ears, twisted wrapper ends. */
export type CharacterId = 'cat' | 'blob' | 'bunny' | 'candy';

export interface SeatLook {
  character: CharacterId;
  color: number;
  shade: number;
  name: string;
  /** Marks a human: 'YOU', 'P2'. */
  tag?: string;
}

export const CHARACTERS: Record<CharacterId, { bot: BotId; name: string; color: number; shade: number }> = {
  cat: { bot: 'pip', name: 'Pip', color: 0xff3f95, shade: 0xcf1467 },
  blob: { bot: 'zest', name: 'Zest', color: 0x9ae82c, shade: 0x55ae0c },
  bunny: { bot: 'mochi', name: 'Mochi', color: 0xb27aff, shade: 0x7a3fd8 },
  candy: { bot: 'taffy', name: 'Taffy', color: 0xffd829, shade: 0xf0930c },
};

function look(character: CharacterId): SeatLook {
  const { name, color, shade } = CHARACTERS[character];
  return { character, name, color, shade };
}

export const SEAT_LOOKS: readonly SeatLook[] = [look('cat'), look('blob'), look('bunny'), look('candy')];

export function mix(a: number, b: number, t: number): number {
  const channel = (shift: number) => {
    const from = (a >> shift) & 255;
    return Math.round(from + (((b >> shift) & 255) - from) * t) << shift;
  };
  return channel(16) | channel(8) | channel(0);
}

export const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

const gradients = new Map<string, FillGradient>();

/** Top to bottom. Each gradient is a small texture, so equal ones are shared. */
export function gradient(...colors: (number | string)[]): FillGradient {
  const key = colors.join();
  let fill = gradients.get(key);
  if (!fill) {
    fill = new FillGradient({ colorStops: colors.map((color, i) => ({ color, offset: i / (colors.length - 1) })) });
    gradients.set(key, fill);
  }
  return fill;
}
