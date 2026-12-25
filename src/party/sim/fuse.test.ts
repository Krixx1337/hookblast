import { vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { createRound, step } from '.';
import { idle, only, room, run, shoot } from './fixtures';
import type { State } from './state';
import { bowl, explode, hit } from './combat';
import { FUSE } from './tuning';
import type { BotId, RoundSetup, WeaponId } from './types';
import { WEAPONS } from './weapons';

const WEAPON_IDS = Object.keys(WEAPONS) as WeaponId[];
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
    expect(round.bomb?.cooldown).toBe(FUSE.lock);
    expect(round.players[0].weapon).toBe('hammer');
    expect(round.players[0].ammo).toBe(Infinity);
  });

  it('locks the bomb for exactly as long as its new carrier cannot attack, so every hit of theirs passes it', () => {
    const round = room([vec(300, 606), vec(385, 606), vec(900, 606)], undefined, 'fuse');
    round.bomb = { holder: 0, fuse: 600, fuseMax: 600, cooldown: 0 };
    run(round, 1, [shoot, idle, idle]);
    expect(round.bomb.holder).toBe(1);
    let ticks = 0;
    for (; round.bomb.holder === 1 && ticks < 200; ticks++) {
      // Still in reach of each other, and leaning on the button.
      Object.assign(round.players[0], { position: vec(300, 606), velocity: vec(0, 0) });
      Object.assign(round.players[1], { position: vec(385, 606), velocity: vec(0, 0) });
      const events = run(round, 1, [idle, { ...shoot, aim: vec(-1, 0) }, idle]);
      if (only(events, 'hit').length) expect(only(events, 'tag')).toMatchObject([{ seat: 0, by: 1 }]);
    }
    expect(ticks).toBe(FUSE.lock);
  });

  it('is not passed on by a touch', () => {
    const round = room([vec(300, 606), vec(329, 606), vec(900, 606)], undefined, 'fuse');
    round.bomb = { holder: 0, fuse: 600, fuseMax: 600, cooldown: 0 };
    expect(only(run(round, 30), 'tag')).toEqual([]);
    expect(round.bomb.holder).toBe(0);
  });

  it('throws whoever gets the bomb as far as the same hit without it', () => {
    const flight = (keeps: boolean) => {
      const round = room([vec(300, 606), vec(385, 606), vec(1500, 606)], undefined, 'fuse');
      round.bomb = { holder: 0, fuse: 600, fuseMax: 600, cooldown: 0 };
      run(round, 1, [shoot]);
      expect(round.bomb.holder).toBe(1);
      if (!keeps) round.bomb.holder = 2;
      return Array.from({ length: 30 }, () => {
        run(round, 1);
        return { ...round.players[1].position };
      });
    };
    expect(flight(true)).toEqual(flight(false));
  });

  it('lets the bomb carrier run no faster than anybody else', () => {
    const speed = (holder: number) => {
      const round = room([vec(300, 606), vec(900, 200), vec(1500, 200)], undefined, 'fuse');
      round.bomb = { holder, fuse: 600, fuseMax: 600, cooldown: 0 };
      run(round, 20, [{ ...idle, move: 1 }]);
      return round.players[0].velocity.x;
    };
    expect(speed(1)).toBeGreaterThan(400);
    expect(speed(0)).toBe(speed(1));
  });

  it('can give nobody but the bomb carrier a swing, until the bomb is theirs', () => {
    const round = room([vec(300, 606), vec(385, 606), vec(900, 606)], undefined, 'fuse');
    Object.assign(round, { rules: { ...round.rules, carrierOnly: true } });
    round.bomb = { holder: 2, fuse: 600, fuseMax: 600, cooldown: 0 };
    const events = run(round, 30, [shoot, idle, idle]);
    expect([...only(events, 'fire'), ...only(events, 'hit')]).toEqual([]);
    expect(round.bomb.holder).toBe(2);

    round.bomb.holder = 0;
    expect(only(run(round, 1, [shoot, idle, idle]), 'hit')).toMatchObject([{ by: 0, seat: 1, weapon: 'hammer' }]);
  });

  it('lets runners hit each other, which passes nothing', () => {
    const round = room([vec(300, 606), vec(385, 606), vec(900, 606)], undefined, 'fuse');
    round.bomb = { holder: 2, fuse: 600, fuseMax: 600, cooldown: 0 };
    const events = run(round, 1, [shoot]);
    expect(only(events, 'hit')).toMatchObject([{ by: 0, seat: 1 }]);
    expect(only(events, 'tag')).toEqual([]);
    expect(round.bomb.holder).toBe(2);
  });

  it('lets nothing a rival does knock the carrier away', () => {
    const round = room([vec(300, 606), vec(385, 606), vec(900, 606)], undefined, 'fuse');
    round.bomb = { holder: 1, fuse: 600, fuseMax: 600, cooldown: 0 };
    for (const weapon of WEAPON_IDS) hit(round, round.players[1], 0, weapon, vec(1, 0), 1);
    explode(round, vec(380, 620), 0, 'grenade');
    // Somebody thrown right into them.
    round.players[2].tumble = 40;
    round.players[2].influences = [{ by: 0, how: 'blast', strength: 900, tick: round.tick }];
    round.players[2].position = vec(415, 606);
    bowl(round, [vec(), vec(), vec(-1500, 0)]);
    expect(round.players[1]).toMatchObject({ velocity: vec(0, 0), wobble: 0 });
    expect(only(round.events, 'hit').filter(({ seat }) => seat === 1)).toEqual([]);
    // Their own blast still moves them.
    explode(round, vec(380, 620), 1, 'grenade');
    expect(round.players[1].velocity.x).toBeGreaterThan(0);
  });

  it('throws as far with a freeze hammer as with any other when that passes the bomb', () => {
    const power = (mod?: 'freeze') => {
      const round = room([vec(300, 606), vec(385, 606), vec(900, 606)], undefined, 'fuse');
      round.bomb = { holder: 0, fuse: 600, fuseMax: 600, cooldown: 0 };
      round.players[0].mod = mod;
      round.players[0].own = { weapon: 'hammer', mod };
      const events = run(round, 1, [shoot]);
      expect(round.bomb.holder).toBe(1);
      expect(only(events, 'freeze')).toEqual([]);
      return only(events, 'hit')[0].power;
    };
    expect(power('freeze')).toBe(power());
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

  it('makes every next fuse shorter, down to a limit', () => {
    const longest = (gone: number) => Math.max(...Array.from({ length: 40 }, (_, seed) => {
      const round = room([0, 1, 2, 3].map(i => vec(300 + i * 250, 606)), undefined, 'fuse');
      round.random = seed * 7919;
      for (const player of round.players.slice(0, gone)) player.out = { tick: 0, place: 4 };
      run(round, 1);
      return round.bomb!.fuseMax;
    }));
    const spread = FUSE.maxFuse - FUSE.minFuse;
    for (const [gone, least] of [FUSE.minFuse, FUSE.minFuse - FUSE.hurry, FUSE.minNextFuse].entries()) {
      expect(longest(gone), `${gone} gone`).toBeLessThan(least + spread);
      expect(longest(gone), `${gone} gone`).toBeGreaterThan(least + spread - 40);
    }
  });

  it('plays deterministically with bots in the enclosed Bounce Box and crowns one survivor', () => {
    const setup: RoundSetup = {
      event: 'fuse', arena: 'ratrace', seed: 7, difficulty: 'normal',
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
