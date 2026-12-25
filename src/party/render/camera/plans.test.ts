import { describe, expect, it } from 'vitest';
import { rulesOf } from '../../sim/rules';
import type { EventId, Player, Round } from '../../sim/types';
import { cameraFor, crowdOf, DEFAULTS, shotFor, soloOf } from './plans';
import { paneFor } from './view';

const round = (event: EventId, players: string[] = []) => ({
  setup: { event }, rules: rulesOf({ event }),
  // `human`, `bot` or `dummy`, with a minus once they are out.
  players: players.map((who, seat) => ({ seat, driver: { kind: who.replace('-', '') }, ...(who.startsWith('-') && { out: { tick: 1, place: 4 } }) }) as unknown as Player),
}) as Round;

describe('the plan', () => {
  it('opens up to the sides wherever falling in is the end', () => {
    expect(cameraFor(round('dry')).sides && cameraFor(round('fuse')).sides).toBe(true);
    expect(cameraFor(round('paint')).sides).toBe(false);
  });

  it('takes changes from a map, and from the console on top', () => {
    expect(cameraFor(round('dry'), { room: 100, ball: true }, { room: 50 })).toEqual({ ...DEFAULTS, sides: true, room: 50, ball: true });
  });

  it('shows a whole map as long as that is close enough, whatever its shape and the window', () => {
    const shared = (width: number, height: number, window = paneFor(1920, 1080)) => shotFor(DEFAULTS, false, { width, height }, window);
    expect([shared(1920, 1080), shared(960, 540), shared(2560, 1440), shared(2592, 1080), shared(1000, 1500)]).toEqual(['map', 'map', 'map', 'group', 'group']);
    expect(shared(2592, 1080, paneFor(2560, 1080))).toBe('map');
    expect(shotFor(DEFAULTS, true, { width: 9000, height: 9000 }, paneFor(1920, 1080))).toBe('follow');
    expect(shotFor({ ...DEFAULTS, shared: 'group' }, false, { width: 1920, height: 1080 }, paneFor(1920, 1080))).toBe('group');
  });
});

describe('who it is about', () => {
  const seats = (event: EventId, ...players: string[]) => crowdOf(round(event, players)).map(({ seat }) => seat);

  it('is one person until they are out, and never one of several', () => {
    expect(soloOf(round('dry', ['bot', 'human']))?.seat).toBe(1);
    for (const players of [['bot', '-human'], ['human', 'human'], ['human', '-human'], ['bot', 'bot']]) expect(soloOf(round('dry', players))).toBeUndefined();
  });

  it('is the people still in, then the bots that are left, then whoever there was', () => {
    expect(seats('dry', 'human', '-human', 'human', 'bot')).toEqual([0, 2]);
    expect(seats('dry', '-human', 'bot', '-bot', 'bot')).toEqual([1, 3]);
    expect(seats('dry', '-human', '-bot', '-bot')).toEqual([0]);
    expect(seats('dry', 'bot', '-bot')).toEqual([0]);
  });

  it('is never a dummy', () => {
    expect(seats('playground', 'human', 'dummy')).toEqual([0]);
    expect(seats('playground', '-human', 'dummy')).toEqual([0]);
  });
});
