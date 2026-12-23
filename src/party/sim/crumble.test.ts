import { vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { createRound } from '.';
import { block, type Place } from './arenas/arena';
import { explode } from './combat';
import { cutOff, layoutsOf } from './explore';
import { FLOOR, idle, only, room, run, setup } from './fixtures';
import { createGeyser } from './hazards/geysers';
import type { State } from './state';
import { crumbleBlocks } from './terrain';
import { CRUMBLE_TICKS } from './tuning';

const row = (count: number, more: Partial<Place> = {}): Place[] =>
  Array.from({ length: count }, (_, i) => ({ ...block('brittle', 200 + i * 32, 400, 32), ...more }));
const middle = vec(200 + 5.5 * 32, 394);
const standing = (round: State) => round.blocks.filter(({ kind, broken }) => kind === 'brittle' && !broken);
const away = [vec(900, 606), vec(1000, 606)];

describe('tough floor', () => {
  it('cracks at the first blast and breaks at the second', () => {
    const round = room(away, [FLOOR, ...row(11, { tough: true })]);
    explode(round, middle, 0, 'grenade');
    const [crack] = only(round.events, 'crack');
    expect(crack).toMatchObject({ by: 0, position: middle });
    expect(crack.blocks.length).toBeGreaterThan(2);
    expect(only(round.events, 'break')).toEqual([]);
    expect(round.blocks.filter(({ cracked }) => cracked).map(({ id }) => id)).toEqual(crack.blocks);
    expect(standing(round)).toHaveLength(11);

    round.events = [];
    explode(round, middle, 1, 'grenade');
    expect(only(round.events, 'crack')).toEqual([]);
    expect(only(round.events, 'break')).toMatchObject([{ blocks: crack.blocks, by: 1 }]);
  });

  it('keeps hooks while it only cracks, and lets go of them when it breaks', () => {
    const round = room([vec(300, 560), vec(1000, 606)], [FLOOR, ...row(11, { tough: true })]);
    run(round, 20, [{ ...idle, hook: true, aim: vec(0, -1) }]);
    const [player] = round.players;
    expect(player.hookedTo).toBeDefined();
    explode(round, vec(player.hook.position.x, 394), 0, 'grenade');
    expect(only(round.events, 'crack')).toHaveLength(1);
    expect(player.hookedTo).toBeDefined();
    explode(round, vec(player.hook.position.x, 394), 0, 'grenade');
    expect(player.hookedTo).toBeUndefined();
  });

  it('drops as a crumb without a second hit', () => {
    // Weak tiles in the middle, a tough pair at the end that loses its hold.
    const round = room(away, [FLOOR, ...row(4).map((place, i) => (i > 1 ? { ...place, tough: true } : place))]);
    explode(round, vec(216, 394), 0, 'grenade');
    expect(standing(round)).toEqual([]);
    expect(only(round.events, 'crack')).toEqual([]);
  });

  it('takes two jets of a geyser as well', () => {
    const round = room(away, [FLOOR, ...row(11, { tough: true })]);
    round.jets = [];
    round.geysers = [createGeyser(round, middle.x, 620, 420)];
    const next = () => {
      const events: ReturnType<typeof run> = [];
      while (!only(events, 'geyser').some(({ phase }) => phase === 'erupting')) events.push(...run(round, 1));
      return events;
    };
    expect(only(next(), 'crack')).toHaveLength(1);
    expect(standing(round)).toHaveLength(11);
    expect(only(next(), 'break')).toHaveLength(1);
  });

  it('grows back whole in the playground', () => {
    const round = room(away, [FLOOR, ...row(11, { tough: true })], 'playground');
    explode(round, middle, 0, 'grenade');
    explode(round, middle, 0, 'grenade');
    crumbleBlocks(round, round.blocks.slice(1, 3));
    expect(standing(round).length).toBeLessThan(11);
    run(round, 400);
    expect(standing(round)).toHaveLength(11);
    expect(standing(round).some(({ cracked, crumbleAt }) => cracked || crumbleAt !== undefined)).toBe(false);
  });
});

describe('crumbling floor', () => {
  it('shakes first, then falls by itself with its crumbs, tough or not', () => {
    const round = room([vec(300, 385), vec(1000, 606)], [FLOOR, ...row(6, { tough: true })]);
    crumbleBlocks(round, round.blocks.slice(3, 6));
    expect(only(round.events, 'crumble')).toMatchObject([{ blocks: [4, 5, 6] }]);
    // Once is enough.
    crumbleBlocks(round, round.blocks.slice(3, 6));
    expect(only(round.events, 'crumble')).toHaveLength(1);

    expect(only(run(round, CRUMBLE_TICKS - 1), 'break')).toEqual([]);
    const [fall] = only(run(round, 1), 'break');
    expect(fall.by).toBeUndefined();
    // The two on the left were a crumb by then.
    expect(standing(round)).toEqual([]);
    run(round, 60);
    expect(round.players[0].position.y).toBeGreaterThan(600);
  });

  it('takes hooks down with it', () => {
    const round = room([vec(300, 560), vec(1000, 606)], [FLOOR, ...row(11)]);
    const hang = [{ ...idle, hook: true, aim: vec(0, -1) }];
    run(round, 20, hang);
    crumbleBlocks(round, round.blocks.slice(1));
    run(round, CRUMBLE_TICKS, hang);
    expect(round.players[0].hookedTo).toBeUndefined();
  });
});

describe('Layer Cake', () => {
  const TOP = 8 * 32;
  const top = (round: State) => round.blocks.filter(({ y, broken }) => y === TOP && !broken).length;

  it('starts everybody at the same height on the top one of four floors, with nothing above', () => {
    for (let seed = 0; seed < 20; seed++) {
      const { players, blocks } = createRound(setup('dry', 'cake', seed));
      expect(new Set(players.map(({ position }) => position.y))).toEqual(new Set([TOP - 15]));
      expect([...new Set(blocks.map(({ y }) => y / 32))]).toEqual([8, 15, 22, 29]);
      expect(blocks.some(({ kind }) => kind === 'anchor')).toBe(false);
    }
  });

  it('has stairs to every floor and back where a slice is missing', () => {
    const layouts = layoutsOf('cake').sort((a, b) => a.blocks.length - b.blocks.length);
    expect(layouts).toHaveLength(3);
    const lost = cutOff(layouts[0], 300).map(({ left, y }) => `${left / 32}, ${y / 32}`);
    expect(lost).toEqual([]);
  }, 30_000);

  it('loses its top floor by itself after a while, always the same way', () => {
    const [a, b] = [1, 2].map(() => createRound(setup('dry', 'cake', 3)) as State);
    const whole = top(a);
    run(a, a.startsAt + 15 * 60);
    expect(top(a)).toBe(whole);
    const events = run(a, 14 * 60);
    expect(only(events, 'crumble').length).toBeGreaterThan(8);
    expect(top(a)).toBe(0);
    run(b, b.startsAt + 29 * 60);
    expect(b.blocks).toEqual(a.blocks);
  });
});
