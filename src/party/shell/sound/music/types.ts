import type { Drum } from './drums';

/**
 * How songs are written. A bar is 16 steps.
 * - `chords`: one per bar, or two halves with a space between.
 * - `bass`: `R 3 5 7` are tones of the current chord and `8` is the octave; `2 4 6 t` are a second,
 *   fourth, sixth and tritone up; `<` leads into the next root from below. `-` holds, `.` rests.
 * - `drums`: `X` loud, `x` normal, `,` a ghost.
 * - `comp`: when the chords are played, same letters, `-` holds.
 * - `arp`: which chord tone each step plays, lowest first; `+` in front of a tone is an octave up.
 * - `lead`: notes by name.
 * Patterns shorter than the section repeat.
 */
export interface Section {
  readonly chords: readonly string[];
  readonly bass: readonly string[];
  readonly drums: Readonly<Partial<Record<Drum, readonly string[]>>>;
  readonly comp: readonly string[];
  readonly arp?: readonly string[];
  readonly lead: readonly string[];
}

export type BassSound = 'round' | 'acid';
export type ChordSound = 'keys' | 'stab';
export type LeadSound = 'square' | 'whistle' | 'brass' | 'vibes';
export type ArpSound = 'pluck' | 'glass';

export interface Song {
  readonly bpm: number;
  /** How late every second step is, as a share of a step. */
  readonly swing: number;
  readonly transpose: number;
  /**
   * Sections in order. Capitals have the melody from the start; small letters save it for when
   * things get intense. `~` is a breakdown without the heavy drums.
   */
  readonly form: string;
  readonly sections: Readonly<Record<string, Section>>;
  readonly bass: BassSound;
  readonly chords: ChordSound;
  /** The melody changes hands every time the form comes round. */
  readonly leads: readonly LeadSound[];
  readonly arp: ArpSound;
}
