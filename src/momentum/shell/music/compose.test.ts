import { describe, expect, it } from 'vitest';
import type { ThemeId } from '@hookblast/momentum';
import { Score, STEPS_PER_BAR } from './compose';
import { DRUMS, renderDrum } from './drums';
import { escapeSong, SONGS, type Song } from './songs';
import { bassRoot, midi, parseChord, voicing } from './theory';

const THEMES: readonly ThemeId[] = ['depot', 'foundry', 'cryo', 'reactor', 'warden', 'rush', 'training'];
const ALL: readonly (readonly [string, Song])[] = [
  ...Object.entries(SONGS), ...THEMES.map((theme) => [`escape ${theme}`, escapeSong(theme)] as const),
];

describe('theory', () => {
  it('reads notes and chords', () => {
    expect(midi('A4')).toBe(69);
    expect(midi('Bb3')).toBe(58);
    expect(parseChord('F#m7b5')).toEqual({ root: 6, tones: [0, 3, 6, 10] });
    expect(() => parseChord('Hm')).toThrow();
    expect(() => parseChord('Cwhat')).toThrow();
  });

  it('keeps chords in one octave and the bass low, in any key', () => {
    for (let transpose = -5; transpose <= 5; transpose += 1) {
      const chord = parseChord('A13');
      const notes = voicing(chord, transpose);
      expect(notes[notes.length - 1] - notes[0]).toBeLessThan(12);
      expect(bassRoot(chord, transpose) % 12).toBe((9 + transpose + 12) % 12);
      expect(bassRoot(chord, transpose)).toBeGreaterThanOrEqual(28);
      expect(bassRoot(chord, transpose)).toBeLessThan(40);
    }
  });
});

describe.each(ALL)('%s', (_, song) => {
  it('is written in full bars', () => {
    for (const section of Object.values(song.sections)) {
      for (const line of [...section.bass, ...section.lead, ...section.arp ?? []]) expect(line.split(' '), line).toHaveLength(STEPS_PER_BAR);
      for (const line of [...section.comp, ...Object.values(section.drums).flat()]) expect(line, line).toHaveLength(STEPS_PER_BAR);
      expect(section.lead).toHaveLength(section.chords.length);
    }
  });

  it('plays every step of the form without a bad note or an empty bar', () => {
    const score = new Score(song);
    for (let bar = 0; bar < score.bars; bar += 1) {
      const notes = Array.from({ length: STEPS_PER_BAR }, (_step, step) => score.at(bar * STEPS_PER_BAR + step, 1)).flat();
      expect(notes.filter(({ layer }) => layer === 'bass').length).toBeGreaterThan(0);
      expect(notes.filter(({ layer }) => layer === 'drums').length).toBeGreaterThan(2);
      for (const note of notes) {
        const pitches = 'pitch' in note ? [note.pitch] : 'pitches' in note ? note.pitches : [];
        for (const pitch of pitches) expect(pitch).toSatisfy((value: number) => value >= 26 && value <= 100);
      }
    }
  });

  it('puts long melody notes in the harmony or a step from it', () => {
    // A held note a semitone above a chord tone is the clash everyone hears.
    const score = new Score(song);
    const clashes: string[] = [];
    for (const [name, section] of Object.entries(song.sections)) {
      section.lead.forEach((line, bar) => {
        const row = line.split(' ');
        row.forEach((token, step) => {
          if (token === '.' || token === '-') return;
          let length = 1;
          while (row[step + length] === '-') length += 1;
          if (length < 4) return;
          const halves = section.chords[bar].split(' ');
          const chord = parseChord(halves[step >= 8 && halves.length > 1 ? 1 : 0]);
          const above = (midi(token) - chord.root + 120) % 12;
          const tones = chord.tones.map((tone) => tone % 12);
          if (!tones.includes(above) && tones.includes((above + 11) % 12)) clashes.push(`${name}${bar + 1}: ${token} over ${section.chords[bar]}`);
        });
      });
    }
    expect(score.bars).toBeGreaterThanOrEqual(20);
    expect(clashes).toEqual([]);
  });

  it('saves some melody for when it gets intense', () => {
    const score = new Score(song);
    const leads = (heat: number) => {
      let count = 0;
      for (let step = 0; step < score.bars * STEPS_PER_BAR; step += 1) count += score.at(step, heat).filter(({ layer }) => layer === 'lead').length;
      return count;
    };
    expect(leads(0)).toBeGreaterThan(0);
    expect(leads(1)).toBeGreaterThanOrEqual(leads(0));
  });
});

describe('drum sounds', () => {
  it.each(DRUMS)('%s is audible, never clips, and ends quietly', (drum) => {
    const samples = renderDrum(drum, 44100);
    const peak = samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
    expect(peak).toBeCloseTo(1);
    expect(Math.abs(samples[samples.length - 1])).toBeLessThan(0.08);
  });
});
