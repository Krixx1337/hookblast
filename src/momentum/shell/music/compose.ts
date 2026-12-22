import type { Drum } from './drums';
import type { Section, Song } from './songs';
import { bassRoot, midi, parseChord, voicing, type Chord } from './theory';

export const STEPS_PER_BAR = 16;

export type Layer = 'drums' | 'perc' | 'bass' | 'chords' | 'arp' | 'lead';
export const LAYERS: readonly Layer[] = ['drums', 'perc', 'bass', 'chords', 'arp', 'lead'];

/** Loudness is 0..1 within the layer. */
export type Note =
  | { layer: 'drums' | 'perc'; drum: Drum; loudness: number }
  | { layer: 'bass' | 'arp' | 'lead'; pitch: number; steps: number; loudness: number }
  | { layer: 'chords'; pitches: readonly number[]; steps: number; loudness: number };

const LOUD: Readonly<Record<string, number>> = { X: 1, x: 0.75, ',': 0.28 };
/** The pattern that keeps going when things are calm. The rest arrives with the trouble. */
const PERCUSSION: ReadonlySet<Drum> = new Set(['openHat', 'shaker', 'clank', 'rim', 'ride', 'tom']);
const HEAVY: ReadonlySet<Drum> = new Set(['kick', 'snare', 'clap', 'tom']);

const cycle = <T>(list: readonly T[], index: number): T => list[index % list.length];
const cells = (bar: string): string[] => bar.split(' ');

/** How many steps the note starting at `step` lasts: itself and the `-` after it, within the bar. */
function held(bar: readonly string[] | string, step: number): number {
  let length = 1;
  while (step + length < STEPS_PER_BAR && bar[step + length] === '-') length += 1;
  return length;
}

interface Part {
  readonly section: Section;
  readonly bars: number;
  readonly melody: boolean;
  readonly breakdown: boolean;
}

/** One song, ready to be read step by step. The same step always gives the same notes. */
export class Score {
  private readonly parts: readonly Part[];
  /** Bars until the form repeats. */
  readonly bars: number;

  constructor(readonly song: Song) {
    this.parts = song.form.split(' ').map((entry) => {
      const letter = entry[0];
      const section = song.sections[letter.toLowerCase()];
      return { section, bars: section.chords.length, melody: letter !== letter.toLowerCase(), breakdown: entry.endsWith('~') };
    });
    this.bars = this.parts.reduce((sum, { bars }) => sum + bars, 0);
  }

  /** `heat` 0..1 is how intense things are: from about halfway the melody plays everywhere. */
  at(step: number, heat: number): Note[] {
    const bar = Math.floor(step / STEPS_PER_BAR);
    const beat = step % STEPS_PER_BAR;
    const { part, index, first } = this.partAt(bar);
    const { section } = part;
    const chord = this.chordAt(section, index, beat);
    const last = index === part.bars - 1;
    const breakdown = part.breakdown && heat < 0.7;
    const notes: Note[] = [];
    this.drums(notes, part, index, beat, last, breakdown);
    if (first && beat === 0 && step > 0) notes.push({ layer: 'drums', drum: 'crash', loudness: 0.5 });
    this.bass(notes, section, index, beat, chord, bar);
    this.comp(notes, section, index, beat, chord);
    this.arp(notes, section, index, beat, chord);
    if (part.melody || heat > 0.55) this.lead(notes, section, index, beat);
    return notes;
  }

  /** Which of the song's lead sounds plays at this step. */
  leadIndex(step: number): number {
    return Math.floor(step / STEPS_PER_BAR / this.bars) % this.song.leads.length;
  }

  private partAt(bar: number): { part: Part; index: number; first: boolean } {
    let index = bar % this.bars;
    for (const part of this.parts) {
      if (index < part.bars) return { part, index, first: index === 0 };
      index -= part.bars;
    }
    throw new Error('The form has no bars');
  }

  private chordAt(section: Section, index: number, beat: number): Chord {
    const halves = cells(cycle(section.chords, index));
    return parseChord(halves[beat >= STEPS_PER_BAR / 2 && halves.length > 1 ? 1 : 0]);
  }

  private drums(notes: Note[], part: Part, index: number, beat: number, last: boolean, breakdown: boolean): void {
    // The last beat of a section announces the next one.
    const fill = last && beat >= 12;
    for (const [drum, bars] of Object.entries(part.section.drums) as [Drum, readonly string[]][]) {
      const loudness = LOUD[cycle(bars, index)[beat]];
      if (loudness === undefined || (breakdown && HEAVY.has(drum)) || (fill && drum === 'snare')) continue;
      notes.push({ layer: PERCUSSION.has(drum) ? 'perc' : 'drums', drum, loudness });
    }
    if (!fill) return;
    notes.push({ layer: 'drums', drum: part.bars > 4 || breakdown ? 'snare' : 'tom', loudness: 0.45 + (beat - 12) * 0.14 });
  }

  private bass(notes: Note[], section: Section, index: number, beat: number, chord: Chord, bar: number): void {
    const line = cells(cycle(section.bass, index));
    const token = line[beat];
    if (token === '.' || token === '-') return;
    const { transpose } = this.song;
    const root = bassRoot(chord, transpose);
    const third = chord.tones.find((tone) => tone === 3 || tone === 4) ?? 7;
    const fifth = chord.tones.find((tone) => tone >= 6 && tone <= 8) ?? 7;
    const seventh = chord.tones.find((tone) => tone === 10 || tone === 11) ?? 12;
    const above: Record<string, number> = { R: 0, 2: 2, 3: third, 4: 5, t: 6, 5: fifth, 6: 9, 7: seventh, 8: 12 };
    let pitch = root + above[token];
    if (token === '<') {
      const next = this.partAt(bar + 1);
      pitch = bassRoot(this.chordAt(next.part.section, next.index, 0), transpose) - 1;
    }
    notes.push({ layer: 'bass', pitch, steps: held(line, beat), loudness: token === 'R' && beat === 0 ? 1 : 0.8 });
  }

  private comp(notes: Note[], section: Section, index: number, beat: number, chord: Chord): void {
    const line = cycle(section.comp, index);
    const loudness = LOUD[line[beat]];
    if (loudness === undefined) return;
    notes.push({ layer: 'chords', pitches: voicing(chord, this.song.transpose), steps: held(line, beat), loudness });
  }

  private arp(notes: Note[], section: Section, index: number, beat: number, chord: Chord): void {
    if (!section.arp) return;
    const token = cells(cycle(section.arp, index))[beat];
    if (token === '.') return;
    const tones = voicing(chord, this.song.transpose, 74);
    const up = token.startsWith('+');
    const tone = Number(up ? token.slice(1) : token);
    // Chords have three to five tones; the ones past the top start over an octave higher.
    const pitch = tones[tone % tones.length] + 12 * (Math.floor(tone / tones.length) + (up ? 1 : 0));
    notes.push({ layer: 'arp', pitch, steps: 1, loudness: beat % 4 === 0 ? 0.9 : 0.65 });
  }

  private lead(notes: Note[], section: Section, index: number, beat: number): void {
    const line = cells(cycle(section.lead, index));
    const token = line[beat];
    if (token === '.' || token === '-') return;
    notes.push({ layer: 'lead', pitch: midi(token) + this.song.transpose, steps: held(line, beat), loudness: beat % 4 === 0 ? 1 : 0.85 });
  }
}
