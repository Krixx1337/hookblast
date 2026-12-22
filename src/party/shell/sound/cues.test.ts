import { describe, expect, it } from 'vitest';
import { WIDTH, type Round, type RoundEvent } from '../../sim/types';
import { cuesFor, makeRoom } from './cues';

const round = (events: RoundEvent[] = []) => ({
  events, geysers: [{ id: 0, x: 200, y: 600 }], players: [0, 1, 2, 3].map((seat) => ({ seat, position: { x: 100 + seat * 350, y: 300 } })),
}) as unknown as Round;
const listeners = { human: [true, false, false, false], voice: [1, 0.75, 1.3, 1] };
const cues = (event: RoundEvent) => cuesFor(event, round(), listeners);

const at = { x: 640, y: 300 };
const hit = (seat: number, by: number, power: number): RoundEvent => ({ type: 'hit', seat, by, power, wobble: 0.4, weapon: 'grenade' });

describe('cues', () => {
  it('plays what happens to a person louder than bots among themselves', () => {
    expect(cues(hit(0, 1, 800))[0].volume).toBeGreaterThan(cues(hit(2, 1, 800))[0].volume);
  });

  it('makes harder hits louder and deeper', () => {
    const [soft, hard] = [cues(hit(0, 1, 300))[0], cues(hit(0, 1, 1000))[0]];
    expect(hard.volume).toBeGreaterThan(soft.volume);
    expect(hard.rate).toBeLessThan(soft.rate);
  });

  it('pans by place', () => {
    const splash = (x: number) => cues({ type: 'splash', seat: 1, how: 'slip', position: { x, y: 650 } })[0].pan;
    expect(splash(60)).toBeLessThan(-0.4);
    expect(splash(WIDTH / 2)).toBeCloseTo(0);
    expect(splash(WIDTH * 0.95)).toBeGreaterThan(0.4);
  });

  it('ranks a splash above blasts, and blasts above jumps', () => {
    const top = (event: RoundEvent) => cues(event)[0].priority;
    const splash = top({ type: 'splash', seat: 1, how: 'slip', position: at });
    const blast = top({ type: 'blast', position: at, radius: 90, weapon: 'grenade', owner: 1 });
    expect(splash).toBeGreaterThan(blast);
    expect(blast).toBeGreaterThan(top({ type: 'jump', seat: 1, air: false }));
  });
});

it('drops the least important sound, and never a more important one', () => {
  const jump = { priority: 0, volume: 0.2 };
  const boom = { priority: 2, volume: 0.1 };
  const splash = { priority: 4, volume: 0.9 };
  expect(makeRoom([splash, boom, jump], 2)).toBe(jump);
  expect(makeRoom([splash, boom], 2)).toBe(boom);
  expect(makeRoom([splash], 2)).toBeUndefined();
});
