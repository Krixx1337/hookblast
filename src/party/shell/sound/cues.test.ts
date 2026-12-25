import { describe, expect, it } from 'vitest';
import { ROOM } from '../../sim/fixtures';
import { madeOf } from '../../render/materials';
import type { Block, Round, RoundEvent } from '../../sim/types';
import { cuesFor, makeRoom, passing, Whirrs, type Listeners } from './cues';

const round = (events: RoundEvent[] = []) => ({
  events, size: ROOM, blocks: [{ id: 7, x: 1700, y: 400 }], geysers: [{ id: 0, x: 200, y: 600 }], players: [0, 1, 2, 3].map((seat) => ({ seat, position: { x: 100 + seat * 350, y: 300 } })),
}) as unknown as Round;
const plain = { light: 0, main: 0, dark: 0, edge: 0 };
const madeWith = (brittleSkin: 'foam' | 'crate' | 'crystal') => (block: Block) => madeOf({ ...block, kind: 'brittle' }, { brittle: [plain, plain], brittleSkin }).breaks;
const listeners: Listeners = { breaks: madeWith('foam'), human: [true, false, false, false], voice: [1, 0.75, 1.3, 1], sight: { left: 0, right: 1920 } };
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

  it('makes a bowled-over gummy sound like nothing else', () => {
    const [body] = cues({ type: 'hit', seat: 0, by: 1, power: 500, wobble: 0.4, weapon: 'body' });
    expect(body.sound).toBe('strike');
    expect([200, 500, 1000].map((power) => cues(hit(0, 1, power))[0].sound)).not.toContain('strike');
  });

  it('tells a crack from a break, and rattles once for a whole crumbling floor', () => {
    const [crack] = cues({ type: 'crack', blocks: [7], position: at, by: 0 });
    const [broken] = cues({ type: 'break', blocks: [7], position: at, by: 0 });
    expect(crack.sound).not.toBe(broken.sound);
    const rattle = cues({ type: 'crumble', blocks: [7, 8, 9, 10, 11, 12] });
    expect(rattle).toHaveLength(1);
    expect(rattle[0].pan).toBeGreaterThan(0.4);
    expect(rattle[0].gap).toBeGreaterThan(0.2);
    const [fallen] = cues({ type: 'break', blocks: [7], position: at });
    expect(fallen.volume).toBeLessThan(broken.volume);
  });

  it('breaks foam with a crunch, and other materials with a sound of their own that nobody takes for a smashed gummy', () => {
    const broken = (skin: Parameters<typeof madeWith>[0]) => cuesFor({ type: 'break', blocks: [7, 8, 9, 10, 11, 12, 13, 14], position: at, by: 0 }, round(), { ...listeners, breaks: madeWith(skin) });
    expect(broken('foam')).toMatchObject([{ sound: 'crunch', volume: 0.55, rate: expect.closeTo(0.8), gap: 0.05 }]);
    const [smashed] = cues({ type: 'smash', seat: 0, by: 1, position: at });
    const heard = (['foam', 'crate', 'crystal'] as const).map((skin) => broken(skin)[0].sound);
    expect(new Set([...heard, 'crack', smashed.sound]).size).toBe(5);
  });

  it('never takes a falling bell for two boomerangs, as one would silence the other', () => {
    const { sound } = madeOf({ kind: 'brittle', x: 0, width: 32, load: 1 }, { brittle: [plain, plain], brittleSkin: 'foam', loadSkin: 'bell' }).breaks;
    expect(cues({ type: 'boomerang', seat: 0, action: 'clash', position: at }).map((cue) => cue.sound)).not.toContain(sound);
  });

  it('pops once, softly, for all the floor about to grow back', () => {
    const pop = cues({ type: 'regrow', blocks: [7, 8, 9] });
    expect(pop).toHaveLength(1);
    expect(pop[0].volume).toBeLessThan(cues({ type: 'break', blocks: [7], position: at, by: 0 })[0].volume);
  });

  it('puts you in the middle while the screen follows you, wherever you are', () => {
    const jump = (sight: { left: number; right: number }) => cuesFor({ type: 'jump', seat: 0, air: false }, round(), { ...listeners, sight })[0].pan;
    // The person stands at 100.
    expect(jump({ left: -860, right: 1060 })).toBeCloseTo(0);
    expect(jump({ left: 0, right: 1920 })).toBeLessThan(-0.5);
    expect(jump({ left: 1000, right: 2920 })).toBe(-0.65);
  });

  it('pans by place', () => {
    const splash = (x: number) => cues({ type: 'splash', seat: 1, how: 'slip', position: { x, y: 650 } })[0].pan;
    expect(splash(60)).toBeLessThan(-0.4);
    expect(splash(960)).toBeCloseTo(0);
    expect(splash(1824)).toBeGreaterThan(0.4);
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

describe('boomerangs', () => {
  it('sound different for everything that can happen to one', () => {
    const actions = ['catch', 'pickup', 'recall', 'bounce', 'drop', 'clash', 'lost', 'parry', 'orbit', 'fling', 'stray', 'steal'] as const;
    const heard = actions.map((action) => cues({ type: 'boomerang', seat: 0, action, position: at }));
    expect(heard.every((list) => list.length > 0)).toBe(true);
    expect(new Set(heard.map(([{ sound, rate }]) => `${sound} ${rate}`)).size).toBe(actions.length);
  });

  it('are louder and deeper with a full wind-up', () => {
    const fire = (charge: number) => cues({ type: 'fire', seat: 0, weapon: 'boomerang', position: at, aim: { x: 1, y: 0 }, charge })[0];
    expect(fire(1).volume).toBeGreaterThan(fire(0.1).volume);
    expect(fire(1).rate).toBeLessThan(fire(0.1).rate);
  });

  it('slice right away and plop later', () => {
    const cut = cues({ type: 'splash', seat: 0, by: 1, how: 'cut', position: at });
    expect(cut[0]).toMatchObject({ sound: 'slice', delay: 0 });
    expect(cut.find(({ sound }) => sound === 'plop')!.delay).toBeGreaterThan(0.4);
    expect(cut.some(({ sound }) => sound === 'splash')).toBe(false);
  });

  it('pop where one hit is enough, and never splash up there', () => {
    const burst = cues({ type: 'splash', seat: 0, by: 1, how: 'burst', position: at }).map(({ sound }) => sound);
    expect(burst[0]).toBe('pop');
    expect(burst).not.toContain('splash');
  });

  it('whirr higher and higher around whoever holds on, and start low again', () => {
    const whirrs = new Whirrs();
    const spin = (orbiting: boolean, ticks: number) => Array.from({ length: ticks }, () => whirrs.listen({ ...round(), shots: [{ id: 3, kind: 'boomerang', owner: 0, position: at, orbiting }] } as unknown as Round, listeners)).flat();
    const rates = spin(true, 90).map(({ rate }) => rate);
    expect(rates.length).toBeGreaterThan(5);
    expect(rates.every((rate, index) => !index || rate > rates[index - 1])).toBe(true);
    expect(spin(false, 5)).toEqual([]);
    expect(spin(true, 1)[0].rate).toBe(rates[0]);
  });

  it('warn whoever threw one that was sent back, and not whoever sent it', () => {
    const near = (extra: object) => passing({ ...round(), shots: [{ kind: 'boomerang', position: { x: 180, y: 300 }, ...extra }] } as unknown as Round, listeners);
    expect(near({ owner: 0, sentBy: 1 })).toHaveLength(1);
    expect(near({ owner: 1, sentBy: 0 })).toEqual([]);
  });

  it('creak, whoosh and crash as a load comes down, and squash without a splash', () => {
    const timber = (phase: 'creak' | 'fall' | 'land') => cues({ type: 'timber', load: 1, phase, blocks: [7], position: at })[0].sound;
    expect(new Set([timber('creak'), timber('fall'), timber('land')]).size).toBe(3);
    const crushed = cues({ type: 'splash', seat: 0, how: 'crush', position: at }).map(({ sound }) => sound);
    expect(crushed[0]).toBe('splat');
    expect(crushed).not.toContain('splash');
  });

  it('are heard flying past a person: rivals only, near only, and never from the floor', () => {
    // The person stands at 100, 300.
    const near = (x: number, extra = {}) => passing({ ...round(), shots: [{ kind: 'boomerang', owner: 1, position: { x, y: 300 }, ...extra }] } as unknown as Round, listeners);
    expect(near(180)).toHaveLength(1);
    expect(near(120)[0].volume).toBeGreaterThan(near(280)[0].volume);
    expect(near(900)).toEqual([]);
    expect(near(180, { owner: 0 })).toEqual([]);
    expect(near(180, { resting: true })).toEqual([]);
    expect(near(180, { kind: 'grenade' })).toEqual([]);
  });
});
