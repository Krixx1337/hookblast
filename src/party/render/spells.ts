import type { Round } from '../sim/types';

/** Everything that makes you light has this colour. */
export const LIGHT = 0x9a6bff;

/** How a spell shows: what it says, its colour, and where its bubbles go. */
interface SpellLook {
  warning: string;
  start: string;
  fading: string;
  color: number;
  /** Which way the bubbles drift while it is on. They turn around as it fades. */
  way: { x: number; y: number };
}

const LOOKS = {
  light: { warning: 'Getting lighter...', start: 'LOW GRAVITY!', fading: 'Heavy again...', color: LIGHT, way: { x: 0, y: -1 } },
  heavy: { warning: 'Getting heavier...', start: 'HEAVY GRAVITY!', fading: 'Lighter again...', color: 0xff7a3d, way: { x: 0, y: 1 } },
  fast: { warning: 'Speeding up...', start: 'SUPER SPEED!', fading: 'Slowing down...', color: 0x2fd6c3, way: { x: 1, y: 0 } },
  other: { warning: 'Something changes...', start: 'NEW PHYSICS!', fading: 'Back to normal...', color: 0xffdf3d, way: { x: 0, y: -1 } },
} satisfies Record<string, SpellLook>;

export type SpellKind = keyof typeof LOOKS;

/** What the spell of this round does to people, whichever card or recipe it comes from. */
export function spellKind({ spell, physics }: Pick<Round, 'spell' | 'physics'>): SpellKind {
  const { gravity = physics.move.gravity, groundControlSpeed = physics.move.groundControlSpeed } = spell?.change.move ?? {};
  if (gravity !== physics.move.gravity) return gravity < physics.move.gravity ? 'light' : 'heavy';
  return groundControlSpeed > physics.move.groundControlSpeed ? 'fast' : 'other';
}

export const spellLook = (round: Pick<Round, 'spell' | 'physics'>): SpellLook => LOOKS[spellKind(round)];
