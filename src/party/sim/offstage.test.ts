import { vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { block } from './arenas/arena';
import { influence } from './combat';
import { idle, only, ROOM, room, run } from './fixtures';
import { OFFSTAGE } from './tuning';
import type { EventId } from './types';

const DECK = block('solid', 160, 400, ROOM.width - 320, 64);
const off = (x: number, y = 300, event: EventId = 'dry') => Object.assign(room([vec(x, y), vec(900, 386)], [DECK], event), { water: 672 });

describe.each(['dry', 'fuse'] as const)('off the sides in %s', event => {
  it('only the water knocks you out, however far out you are', () => {
    for (const x of [-60, -700, ROOM.width + 60, ROOM.width + 700]) {
      const round = off(x, 300, event);
      expect(only(run(round, 15), 'splash')).toEqual([]);
      const [splash] = only(run(round, 120), 'splash');
      expect(splash).toMatchObject({ seat: 0 });
      expect(splash.position.y).toBeGreaterThan(round.water! - 20);
      expect(splash.position.x).toBe(Math.max(-OFFSTAGE, Math.min(ROOM.width + OFFSTAGE, x)));
    }
  });

  it('a hook brings you back', () => {
    const round = off(-100, 380, event);
    const back = { ...idle, move: 1, hook: true, aim: vec(260, 40) };
    run(round, 16, [back]);
    run(round, 60, [{ ...idle, move: 1, jump: true }]);
    expect(round.players[0].out).toBeUndefined();
    expect(round.players[0].position.x).toBeGreaterThan(160);
    expect(round.players[0].grounded).toBe(true);
  });

  it('the current brings a winner back into view, without a jump', () => {
    const round = off(-300, 300, event);
    const [winner, loser] = round.players;
    loser.position = vec(900, round.water! + 40);
    run(round, 1);
    expect(round).toMatchObject({ over: true, winners: [0] });
    for (let tick = 0; tick < 120; tick++) {
      const { x } = winner.position;
      run(round, 1);
      expect(Math.abs(winner.position.x - x)).toBeLessThan(20);
    }
    expect(winner.position.x).toBeGreaterThan(0);
  });

  it('a hit from a rival gives the air jump back, your own does not', () => {
    const round = off(-100);
    const [player] = round.players;
    player.airJumpsUsed = 1;
    influence(round, player, 0, 'blast', 500);
    expect(player.airJumpsUsed).toBe(1);
    influence(round, player, 1, 'blast', 500);
    expect(player.airJumpsUsed).toBe(0);
  });
});
