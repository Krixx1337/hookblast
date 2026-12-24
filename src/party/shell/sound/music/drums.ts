/** Drum sounds, computed once per audio context. Plain maths, so they can be tested without a browser. */

export const DRUMS = ['kick', 'snare', 'clap', 'hat', 'openHat', 'rim', 'shaker', 'tom', 'crash', 'ride'] as const;
export type Drum = (typeof DRUMS)[number];

const TAU = Math.PI * 2;
const fall = (t: number, speed: number) => Math.exp(-t * speed);

interface Recipe {
  seconds: number;
  /** One sample at time `t`. `noise` is white, `bright` is the same noise without its lows. */
  at(t: number, noise: number, bright: number): number;
}

const metal = (t: number, partials: readonly number[]) =>
  partials.reduce((sum, partial) => sum + Math.sign(Math.sin(TAU * partial * t)), 0) / partials.length;

const RECIPES: Readonly<Record<Drum, Recipe>> = {
  kick: {
    seconds: 0.42,
    // The phase is the integral of a pitch that drops from about 190 to 47 Hz.
    at: (t, noise) => Math.tanh(1.9 * fall(t, 7.5) * Math.sin(TAU * (47 * t + (145 / 32) * (1 - fall(t, 32)))) + 0.35 * noise * fall(t, 260)),
  },
  snare: {
    seconds: 0.3,
    at: (t, noise, bright) => Math.tanh(
      0.85 * fall(t, 26) * (Math.sin(TAU * 188 * t) + 0.5 * Math.sin(TAU * 331 * t)) + (0.55 * bright + 0.3 * noise) * fall(t, 17)),
  },
  clap: {
    seconds: 0.26,
    at: (t, _, bright) => 0.9 * bright * (t < 0.03 ? fall(t % 0.01, 260) : fall(t - 0.03, 22)),
  },
  hat: { seconds: 0.09, at: (t, _, bright) => (0.6 * bright + 0.3 * metal(t, [5170, 6890, 8230, 9410])) * fall(t, 62) },
  openHat: { seconds: 0.36, at: (t, _, bright) => (0.6 * bright + 0.3 * metal(t, [5170, 6890, 8230, 9410])) * fall(t, 10) },
  rim: { seconds: 0.09, at: (t, noise) => (0.7 * Math.sin(TAU * 1720 * t) + 0.5 * Math.sin(TAU * 510 * t) + 0.15 * noise) * fall(t, 85) },
  shaker: { seconds: 0.12, at: (t, _, bright) => 0.8 * bright * Math.min(1, t * 60) * fall(t, 34) },
  tom: { seconds: 0.4, at: (t, noise) => Math.tanh(1.4 * fall(t, 9) * Math.sin(TAU * (92 * t + 3 * (1 - fall(t, 22)))) + 0.12 * noise * fall(t, 60)) },
  crash: { seconds: 1.8, at: (t, _, bright) => (0.62 * bright + 0.16 * metal(t, [3170, 4310, 5870, 7450])) * fall(t, 2.6) },
  ride: { seconds: 0.5, at: (t, _, bright) => (0.4 * metal(t, [2930, 4370, 5210, 7130]) + 0.2 * bright) * fall(t, 9) },
};

export function renderDrum(drum: Drum, sampleRate: number): Float32Array<ArrayBuffer> {
  const { seconds, at } = RECIPES[drum];
  const samples = new Float32Array(Math.ceil(seconds * sampleRate));
  // Keep the original noise seeds for the two cymbals after removing the clank.
  const noiseIndex = DRUMS.indexOf(drum) + (drum === 'crash' || drum === 'ride' ? 1 : 0);
  let seed = 0x9e37 + noiseIndex * 7919;
  let slow = 0;
  let previous = 0;
  for (let index = 0; index < samples.length; index += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    const noise = seed / 0x80000000;
    slow += (noise - slow) * 0.45;
    const high = noise - slow;
    const bright = high - previous * 0.5;
    previous = high;
    // The last 40 ms fade out, so no sound ends in a click.
    samples[index] = at(index / sampleRate, noise, bright) * Math.min(1, (samples.length - 1 - index) / (sampleRate * 0.04));
  }
  // All equally loud, so the mix only depends on the levels in band.ts.
  const peak = samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
  return samples.map((value) => value / peak);
}
