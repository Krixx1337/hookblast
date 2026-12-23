import { vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { block } from './arenas/arena';
import { influence } from './combat';
import { idle, only, room, run } from './fixtures';
import { OFFSTAGE } from './tuning';
import { WIDTH } from './types';

const DECK = block('solid', 160, 400, WIDTH - 320, 64);
const off = (x: number, y = 300) => room([vec(x, y), vec(900, 386)], [DECK]);

describe('off the sides in Last One Dry', () => {
  it('only the water knocks you out, however far out you are', () => {
    for (const x of [-60, -700, WIDTH + 60, WIDTH + 700]) {
      const round = off(x);
      expect(only(run(round, 15), 'splash')).toEqual([]);
      const [splash] = only(run(round, 120), 'splash');
      expect(splash).toMatchObject({ seat: 0 });
      expect(splash.position.y).toBeGreaterThan(round.water! - 20);
      expect(splash.position.x).toBe(Math.max(-OFFSTAGE, Math.min(WIDTH + OFFSTAGE, x)));
    }
  });

  it('a hook brings you back', () => {
    const round = off(-100, 380);
    const back = { ...idle, move: 1, hook: true, aim: vec(260, 40) };
    run(round, 16, [back]);
    run(round, 60, [{ ...idle, move: 1, jump: true }]);
    expect(round.players[0].out).toBeUndefined();
    expect(round.players[0].position.x).toBeGreaterThan(160);
    expect(round.players[0].grounded).toBe(true);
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
