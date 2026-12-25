import { vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { createRound } from '.';
import { FLOOR, only, room, run, setup, shoot } from './fixtures';
import { draw } from './pools';
import { kitOf, rulesOf, sameKit, type Changes, type Pool } from './rules';
import type { State } from './state';
import type { EventId } from './types';
import { deal } from './weapons';

const BAG: Pool = ['hammer', 'boomerang', { weapon: 'grenade', mod: 'quick' }, 'laser'];
const start = (rules: Changes, event: EventId = 'dry', seed = 1) => createRound({ ...setup(event, 'raft', seed), rules }) as State;
const SEEDS = Array.from({ length: 40 }, (_, i) => i);

describe('drawing from a pool', () => {
  it('goes by weight', () => {
    const round = { random: 1 };
    const pool: Pool = ['hammer', { weapon: 'laser', mod: 'freeze', weight: 0.25 }];
    const rare = Array.from({ length: 4000 }, () => draw(round, pool)).filter(choice => choice !== 'hammer').length / 4000;
    expect(rare).toBeGreaterThan(0.17);
    expect(rare).toBeLessThan(0.23);
  });

  it('takes no random number from a pool of one, so nothing else in the round changes', () => {
    const round = { random: 1 };
    expect(draw(round, ['hammer'])).toBe('hammer');
    expect(round.random).toBe(1);
    for (const deal of ['same', 'each'] as const) expect(start({ loadout: ['laser'], deal }).random).toBe(start({}).random);
  });
});

describe('dealing', () => {
  it('gives everybody the same kit, a different one next time', () => {
    const dealt = SEEDS.map(seed => {
      const { players } = start({ loadout: BAG }, 'dry', seed);
      for (const player of players) expect(player.own).toEqual(players[0].own);
      return players[0].own.weapon;
    });
    expect(new Set(dealt).size).toBe(4);
  });

  it('gives each their own, with no kit twice before all are out', () => {
    for (const seed of SEEDS) {
      const { players } = start({ loadout: BAG, deal: 'each' }, 'dry', seed);
      expect(players.map(({ weapon }) => weapon).sort()).toEqual(['boomerang', 'grenade', 'hammer', 'laser']);
      for (const player of players) expect(sameKit(player, player.own)).toBe(true);
      const two = start({ loadout: ['hammer', 'laser'], deal: 'each' }, 'dry', seed).players.map(({ weapon }) => weapon);
      expect(two.sort()).toEqual(['hammer', 'hammer', 'laser', 'laser']);
    }
  });

  it('gives both teams the same two kits', () => {
    for (const seed of SEEDS) {
      const [a, b, c, d] = start({ loadout: BAG, deal: 'each' }, 'football', seed).players.map(({ own }) => own);
      expect([c, d]).toEqual([a, b]);
      expect(a).not.toEqual(b);
    }
  });
});

describe('a dealt kit', () => {
  const near = [vec(500, 605), vec(900, 605), vec(1300, 605), vec(1700, 605)];
  const bag = (event: EventId, rules: Changes, own: Pool): State => {
    const round = room(near, [FLOOR], event);
    Object.assign(round, { rules: rulesOf({ event, rules }) });
    deal(round);
    round.players.forEach((player, seat) => { Object.assign(player, { own: kitOf(own[seat]) }, kitOf(own[seat])); });
    return round;
  };

  it('comes back after falling in', () => {
    const round = bag('paint', { crates: false }, BAG);
    round.water = 672;
    Object.assign(round.players[2], { weapon: 'laser', mod: undefined, position: vec(1300, 1200) });
    expect(only(run(round, 1), 'splash')).toHaveLength(1);
    expect(round.players[2]).toMatchObject({ weapon: 'grenade', mod: 'quick' });
  });

  it('comes back once a crate kit is used up or wears off', () => {
    for (const endless of [false, true]) {
      const round = bag('dry', { endless, crates: { shots: 1, lasts: 60 } }, ['laser', { weapon: 'hammer', mod: 'big' }, 'grenade', 'grenade']);
      round.crates = [500, 900].map((x, i) => ({ id: 90 + i, weapon: 'grenade', position: vec(x, 605), falling: false }));
      expect(only(run(round, 1), 'pickup')).toHaveLength(2);
      expect(round.players.map(({ weapon }) => weapon)).toEqual(['grenade', 'grenade', 'grenade', 'grenade']);
      run(round, 1, [{ ...shoot, aim: vec(0, -1) }]);
      expect(round.players[0].weapon).toBe('laser');
      run(round, 60);
      expect(round.players[1]).toMatchObject({ weapon: 'hammer', mod: 'big' });
    }
  });

  it('can come with the bomb, and then only a crate arms the others, even with a kit just like their own', () => {
    const round = bag('fuse', { carrierOnly: true, crates: { pool: ['laser'], shots: 1 } }, ['hammer', 'laser', 'grenade', 'grenade']);
    round.bomb = { holder: 0, fuse: 900, fuseMax: 900, cooldown: 0 };
    const fired = () => only(run(round, 1, [undefined, shoot]), 'fire').map(({ seat }) => seat);
    expect(fired()).toEqual([]);
    run(round, 1);
    round.crates = [{ id: 99, weapon: 'laser', position: vec(900, 605), falling: false }];
    run(round, 1);
    expect(fired()).toEqual([1]);
    run(round, 60);
    expect(fired()).toEqual([]);
    round.players[2].position = vec(round.players[0].position.x + 85, 605);
    run(round, 1, [shoot]);
    expect(round.bomb).toMatchObject({ holder: 2 });
    expect(round.players[2]).toMatchObject({ weapon: 'grenade', ammo: Infinity });
  });
});
