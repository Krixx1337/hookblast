import { vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { createRound, step } from '.';
import { idle, only, room, run, shoot } from './fixtures';
import type { State } from './state';
import { FUSE } from './tuning';
import type { BotId, RoundSetup } from './types';

const BOTS: BotId[] = ['pip', 'zest', 'mochi', 'taffy'];

describe('Bomb Tag (fuse)', () => {
  it('passes the bomb on a hammer bonk', () => {
    const round = room([vec(300, 606), vec(385, 606), vec(700, 606)], undefined, 'fuse');
    round.bomb = { holder: 0, fuse: 300, fuseMax: 300, cooldown: 0 };
    expect(round.players.every(player => player.weapon === 'hammer' && player.ammo === Infinity)).toBe(true);

    run(round, 1, [shoot, idle, idle]);
    expect(round.bomb?.holder).toBe(1);
    expect(only(round.events, 'tag')).toMatchObject([{ seat: 1, by: 0 }]);
    expect(only(round.events, 'touch')).toEqual([]);
    expect(round.bomb?.cooldown).toBe(FUSE.passCooldown);
    expect(round.players[0].weapon).toBe('hammer');
    expect(round.players[0].ammo).toBe(Infinity);
  });

  it('gives nobody but the bomb carrier a swing, until the bomb is theirs', () => {
    const round = room([vec(300, 606), vec(385, 606), vec(900, 606)], undefined, 'fuse');
    round.bomb = { holder: 2, fuse: 600, fuseMax: 600, cooldown: 0 };
    const events = run(round, 30, [shoot, idle, idle]);
    expect([...only(events, 'fire'), ...only(events, 'hit')]).toEqual([]);
    expect(round.bomb.holder).toBe(2);

    round.bomb.holder = 0;
    expect(only(run(round, 1, [shoot, idle, idle]), 'hit')).toMatchObject([{ by: 0, seat: 1, weapon: 'hammer' }]);
  });

  it('detonates when the fuse reaches 0, eliminates the holder, and hands a new bomb to a survivor', () => {
    const round = room([vec(300, 606), vec(600, 606), vec(900, 606)], undefined, 'fuse');
    round.bomb = { holder: 0, fuse: 2, fuseMax: 300, cooldown: 0 };
    const events = run(round, 3);
    expect(only(events, 'blast').length).toBeGreaterThanOrEqual(1);
    expect(round.players[0].out).toBeDefined();
    expect(round.over).toBe(false);
    expect(round.bomb).toBeDefined();
    expect(round.bomb!.holder).not.toBe(0);
  });

  it('plays deterministically with bots in the enclosed Bounce Box and crowns one survivor', () => {
    const setup: RoundSetup = {
      event: 'fuse', arena: 'dome', seed: 7, difficulty: 'normal',
      drivers: BOTS.map(bot => ({ kind: 'bot', bot })),
    };
    const a = createRound(setup) as State;
    const b = createRound(setup) as State;
    while (!a.over && a.tick < 4500) {
      step(a, []);
      step(b, []);
    }
    expect(a.over).toBe(true);
    expect(a.winners.length).toBeLessThanOrEqual(1);
    expect(b).toEqual(a);
  });
});
