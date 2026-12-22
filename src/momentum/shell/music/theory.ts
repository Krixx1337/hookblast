const LETTERS: Readonly<Record<string, number>> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

const QUALITIES: Readonly<Record<string, readonly number[]>> = {
  '': [0, 4, 7], m: [0, 3, 7], '5': [0, 7, 12], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], '6/9': [0, 4, 7, 9, 14],
  m9: [0, 3, 7, 10, 14], '9': [0, 4, 7, 10, 14], maj9: [0, 4, 7, 11, 14], '13': [0, 4, 10, 14, 21], add9: [0, 4, 7, 14],
  '7#9': [0, 4, 10, 15], '7b9': [0, 4, 7, 10, 13], m7b5: [0, 3, 6, 10], sus: [0, 5, 7, 10],
};

export interface Chord {
  /** Pitch class of the root, 0..11. */
  readonly root: number;
  /** Semitones above the root. */
  readonly tones: readonly number[];
}

function pitchClass(name: string): { value: number; length: number } {
  const letter = LETTERS[name[0]];
  if (letter === undefined) throw new Error(`Not a note: ${name}`);
  const accidental = name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0;
  return { value: (letter + accidental + 12) % 12, length: accidental === 0 ? 1 : 2 };
}

/** `C4` is 60. */
export function midi(note: string): number {
  const { value, length } = pitchClass(note);
  const octave = Number(note.slice(length));
  // Cb and B# don't appear in any song, so the octave never needs a correction.
  if (!Number.isInteger(octave)) throw new Error(`Not a note: ${note}`);
  return value + 12 * (octave + 1);
}

export function parseChord(name: string): Chord {
  const { value, length } = pitchClass(name);
  const tones = QUALITIES[name.slice(length)];
  if (!tones) throw new Error(`Not a chord: ${name}`);
  return { root: value, tones };
}

export const frequency = (note: number): number => 440 * 2 ** ((note - 69) / 12);

/** Every tone in the octave around `centre`. Neighbouring chords then move by small steps without any effort. */
export function voicing(chord: Chord, transpose: number, centre = 62): number[] {
  // The bass has the root; leaving it out of big chords keeps them clear.
  const tones = chord.tones.length > 4 ? chord.tones.slice(1) : chord.tones;
  const low = centre - 6;
  const notes = tones.map((tone) => low + ((((chord.root + tone + transpose - low) % 12) + 12) % 12));
  return [...new Set(notes)].sort((a, b) => a - b);
}

const BASS_LOW = 28;
/** The root between E1 and D#2: low enough to be a bass, high enough for a laptop. */
export const bassRoot = (chord: Chord, transpose: number): number => BASS_LOW + ((((chord.root + transpose - BASS_LOW) % 12) + 12) % 12);
