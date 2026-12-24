import { describe, expect, it } from 'vitest';
import { DRUMS, renderDrum } from './drums';
import { bassRoot, midi, parseChord, voicing } from './theory';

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

describe('drum sounds', () => {
  it.each(DRUMS)('%s is audible, never clips, and ends quietly', (drum) => {
    const samples = renderDrum(drum, 44100);
    const peak = samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
    expect(peak).toBeCloseTo(1);
    expect(Math.abs(samples[samples.length - 1])).toBeLessThan(0.08);
  });
});
