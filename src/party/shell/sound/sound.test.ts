import { describe, expect, it } from 'vitest';
import { Score, STEPS_PER_BAR } from '../../../momentum/shell/music/compose';
import * as songs from './songs';
import { render, SOUNDS } from './synth';

describe.each(Object.entries(songs))('%s', (_, song) => {
  it('is written in full bars', () => {
    for (const { chords, bass, lead, arp = [], comp, drums } of Object.values(song.sections)) {
      for (const line of [...bass, ...lead, ...arp]) expect(line.split(' '), line).toHaveLength(STEPS_PER_BAR);
      for (const line of [...comp, ...Object.values(drums).flat()]) expect(line, line).toHaveLength(STEPS_PER_BAR);
      expect(lead).toHaveLength(chords.length);
    }
  });

  it('plays its whole form in a range that sounds good', () => {
    const score = new Score(song);
    expect(score.bars).toBeGreaterThanOrEqual(20);
    for (let step = 0; step < score.bars * STEPS_PER_BAR; step += 1) {
      for (const note of score.at(step, 1)) {
        const pitches = 'pitch' in note ? [note.pitch] : 'pitches' in note ? note.pitches : [];
        for (const pitch of pitches) expect(pitch).toSatisfy((value: number) => value >= 26 && value <= 100);
      }
    }
  });
});

it.each(SOUNDS)('%s is loud enough, has no clicks, and is made of real numbers', (sound) => {
  const samples = render(sound);
  const energy = Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
  expect(energy).toBeGreaterThan(0.03);
  expect(samples.reduce((peak, value) => Math.max(peak, Math.abs(value)), 0)).toBeCloseTo(1);
  expect(Math.abs(samples[samples.length - 1])).toBeLessThan(0.01);
});
