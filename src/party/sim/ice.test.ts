import { vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { block } from './arenas/arena';
import { hit } from './combat';
import { FLOOR, idle, only, room, run, shoot } from './fixtures';
import { freeze } from './ice';
import { rulesOf, type Changes } from './rules';
import type { State } from './state';
import { FREEZE } from './tuning';
import type { EventId, ModId } from './types';
import { deal } from './weapons';

const close = [{ x: 900, y: 605 }, { x: 960, y: 605 }, { x: 100, y: 605 }, { x: 1800, y: 605 }];
function icy(rules: Changes = {}, event: EventId = 'dry', spots = close): State {
  const round = room(spots, [FLOOR], event);
  return Object.assign(round, { rules: rulesOf({ event, rules: { loadout: [{ weapon: 'hammer', mod: 'freeze' }], endless: true, ...rules } }) });
}
const armed = (round: State): State => {
  deal(round);
  return round;
};

describe('freezing', () => {
  it('stops everything but aiming, and melts by itself', () => {
    const round = armed(icy());
    const [first, victim] = round.players;
    expect(only(run(round, 1, [shoot]), 'freeze')).toMatchObject([{ seat: 1, by: 0 }]);
    const all = { move: 1, jump: true, hook: true, fire: true, aim: vec(0, -1) };
    const events = run(round, FREEZE.ticks - 1, [idle, all]);
    expect(events.filter(event => 'seat' in event && event.seat === 1 && ['jump', 'fire', 'hook', 'thaw'].includes(event.type))).toEqual([]);
    expect(victim.aim).toEqual(vec(0, -1));
    expect(first.ice).toBeUndefined();
    const after = run(round, 2, [idle, all]);
    expect(only(after, 'thaw')).toHaveLength(1);
    expect(only(after, 'jump')).toHaveLength(1);
  });

  it('pushes less than a normal hit, and the next hit throws harder and takes the ice', () => {
    const power = (frozen: boolean, mod?: ModId) => {
      const round = icy();
      if (frozen) freeze(round, round.players[1], 0);
      hit(round, round.players[1], 0, 'hammer', vec(1, 0), 1, { mod });
      return { power: only(round.events, 'hit')[0].power, ice: round.players[1].ice, round };
    };
    const normal = power(false).power;
    expect(power(false, 'freeze').power).toBeCloseTo(normal * FREEZE.push);
    const smashed = power(true, 'freeze');
    expect(smashed.power).toBeCloseTo(normal * FREEZE.smash);
    expect(smashed.ice).toMatchObject({ smashed: true, until: smashed.round.tick + FREEZE.left });
    // Only the first hit gets the bonus, and none of them makes it last longer.
    const { until } = smashed.ice!;
    smashed.round.events = [];
    smashed.round.players[1].wobble = 0;
    hit(smashed.round, smashed.round.players[1], 0, 'hammer', vec(1, 0), 1);
    expect(only(smashed.round.events, 'hit')[0].power).toBeCloseTo(normal);
    expect(smashed.round.players[1].ice!.until).toBe(until);
  });

  it('cannot happen again right away, however often they get hit', () => {
    const round = armed(icy());
    let frozen = 0;
    const ticks = 1200;
    for (let i = 0; i < ticks; i++) {
      // Three hammers on one player, who never gets away.
      Object.assign(round.players[1], { position: vec(960, 605), velocity: vec(), wobble: 0 });
      Object.assign(round.players[0], { position: vec(900, 605), velocity: vec() });
      Object.assign(round.players[2], { position: vec(1020, 605), velocity: vec() });
      run(round, 1, [shoot, idle, { ...shoot, aim: vec(-1, 0) }]);
      if (round.players[1].ice) frozen++;
    }
    expect(frozen / ticks).toBeLessThan(FREEZE.ticks / (FREEZE.ticks + FREEZE.safe) + 0.05);
    expect(frozen).toBeGreaterThan(0);
  });

  it('is fair when two hit each other in the same tick', () => {
    const round = armed(icy());
    run(round, 1, [shoot, { ...shoot, aim: vec(-1, 0) }]);
    expect(round.players.map(({ ice }) => !!ice)).toEqual([true, true, false, false]);
  });

  it('slides, where a normal body stops', () => {
    const far = (frozen: boolean) => {
      const round = icy({}, 'dry', [{ x: 300, y: 605 }, { x: 900, y: 605 }]);
      const [, player] = round.players;
      player.velocity.x = 400;
      if (frozen) freeze(round, player, 0);
      run(round, 40);
      return player.position.x - 900;
    };
    expect(far(false)).toBeLessThan(40);
    expect(far(true)).toBeGreaterThan(120);
  });

  it('lets go of ropes and rivals, and does not throw a wound-up boomerang', () => {
    const round = armed(icy({ loadout: ['boomerang'] }));
    const [player] = round.players;
    Object.assign(player, { weapon: 'boomerang', hand: 1, ammo: 3 });
    run(round, 30, [{ ...shoot, hook: true }]);
    expect(player.charge).toBeGreaterThan(0);
    freeze(round, player, 1);
    expect(player.holding).toBeUndefined();
    expect(only(run(round, FREEZE.ticks, [shoot]), 'fire')).toEqual([]);
    expect(player.hand).toBe(1);
  });

  it('can leave some things possible', () => {
    const round = icy({ freeze: { keeps: ['jump'] } });
    freeze(round, round.players[1], 0);
    const events = run(round, 10, [idle, { ...shoot, jump: true }]);
    expect(only(events, 'jump')).toHaveLength(1);
    expect(only(events, 'fire')).toHaveLength(0);
  });

  it('comes from a freeze laser except when its hit catches', () => {
    for (const event of ['dry', 'fuse', 'football', 'paint', 'catch'] as const) {
      const round = room(close, [FLOOR], event);
      // Seats 0 and 1 are partners in football.
      const by = event === 'football' ? 2 : 0;
      Object.assign(round.players[by], { position: vec(900, 605), weapon: 'laser', mod: 'freeze', ammo: 2, kitUntil: Infinity });
      if (by) round.players[0].position = vec(100, 605);
      const inputs = Array.from({ length: 4 }, (_, seat) => (seat === by ? shoot : idle));
      if (event === 'fuse') round.bomb = { holder: 3, fuse: 500, fuseMax: 500, cooldown: 0 };
      expect(only(run(round, 1, inputs), 'freeze').map(({ seat }) => seat), event).toEqual(event === 'catch' ? [] : [1]);
    }
  });
});

describe('frost', () => {
  const zone = { id: 90, x: 900, y: 400, width: 128, height: 64 };

  it('freezes whoever falls through it, and only them', () => {
    const round = icy({}, 'dry', [{ x: 960, y: 300 }, { x: 300, y: 605 }]);
    round.frost = [zone];
    const events = run(round, 60);
    expect(only(events, 'freeze').map(({ seat, by }) => [seat, by])).toEqual([[0, undefined]]);
    // Nothing to stand on.
    expect(round.players[0].position.y).toBeGreaterThan(500);
  });

  it('gives time to walk out of it', () => {
    const round = icy({}, 'dry', [{ x: 960, y: 605 }, { x: 300, y: 605 }]);
    round.frost = [{ ...zone, y: 560 }];
    const events = run(round, FREEZE.ticks + 100, [{ ...idle, move: 1 }]);
    expect(only(events, 'freeze')).toHaveLength(1);
    expect(round.players[0].position.x).toBeGreaterThan(1100);
  });

  it('stops neither shots nor hooks', () => {
    const round = room([{ x: 960, y: 605 }, { x: 300, y: 605 }], [FLOOR, block('solid', 900, 300, 128)]);
    round.frost = [zone];
    expect(only(run(round, 20, [{ ...idle, aim: vec(0, -1), hook: true }]), 'hook').some(({ action }) => action === 'attach')).toBe(true);
  });

  it('holds a player frozen while inside frost when freeze.hold is true', () => {
    const round = icy({ freeze: { hold: true } }, 'dry', [{ x: 960, y: 605 }, { x: 300, y: 605 }]);
    round.frost = [{ ...zone, y: 560 }];
    const events = run(round, FREEZE.ticks + 300, [{ ...idle, move: 1 }]);
    expect(only(events, 'freeze')).toHaveLength(1);
    expect(only(events, 'thaw')).toHaveLength(0);
    expect(round.players[0].ice).toBeDefined();
    // Never closer to melting than when it froze, so it shows no cracks.
    expect(round.players[0].ice!.until - round.tick).toBeGreaterThanOrEqual(FREEZE.ticks - 1);
  });

  it('melts in the full time once pushed out of frost, or at once when smashed, even with freeze.hold', () => {
    // Pushed out of frost
    const pushed = icy({ freeze: { hold: true } }, 'dry', [{ x: 960, y: 605 }, { x: 300, y: 605 }]);
    pushed.frost = [{ ...zone, y: 560 }];
    run(pushed, FREEZE.ticks + 50);
    expect(pushed.players[0].ice).toBeDefined();
    pushed.players[0].position = vec(1200, 605);
    expect(only(run(pushed, FREEZE.ticks - 2), 'thaw')).toHaveLength(0);
    expect(only(run(pushed, 4), 'thaw')).toHaveLength(1);
    expect(pushed.players[0].ice).toBeUndefined();

    // Smashed while still inside frost
    const smashed = icy({ freeze: { hold: true } }, 'dry', [{ x: 960, y: 605 }, { x: 300, y: 605 }]);
    smashed.frost = [{ ...zone, y: 560 }];
    run(smashed, FREEZE.ticks + 50);
    expect(smashed.players[0].ice).toBeDefined();
    hit(smashed, smashed.players[0], 1, 'hammer', vec(1, 0), 1);
    expect(smashed.players[0].ice?.smashed).toBe(true);
    // Keep them inside frost to prove smashed ice still thaws
    smashed.players[0].velocity = vec();
    const smashEvents = run(smashed, FREEZE.left + 2);
    expect(only(smashEvents, 'thaw')).toHaveLength(1);
    expect(smashed.players[0].ice).toBeUndefined();
  });

  it('thaws after freeze.ticks inside frost by default (hold: false)', () => {
    const round = icy({}, 'dry', [{ x: 960, y: 605 }, { x: 300, y: 605 }]);
    expect(round.rules.freeze.hold).toBe(false);
    round.frost = [{ ...zone, y: 560 }];
    const events = run(round, FREEZE.ticks + 2);
    expect(only(events, 'freeze')).toHaveLength(1);
    expect(only(events, 'thaw')).toHaveLength(1);
    expect(round.players[0].ice).toBeUndefined();
  });

  it('raises only the lowest frost, after saying so, until it covers the map', () => {
    const round = icy({ freeze: { rises: 5 } });
    const [high, low] = [{ id: 98, x: 0, y: 100, width: 64, height: 32 }, { id: 99, x: 0, y: 900, width: 64, height: 96 }];
    round.frost = [{ ...high }, { ...low }];
    const before = run(round, round.startsAt + 5 * 60 - round.tick);
    expect(only(before, 'tide')).toMatchObject([{ phase: 'warning', frost: true }, { phase: 'rising', frost: true }]);
    expect(round.frost).toEqual([high, low]);
    run(round, 60);
    expect(round.frost[0]).toEqual(high);
    expect(round.frost[1].y).toBeCloseTo(low.y - 30);
    expect(round.frost[1].y + round.frost[1].height).toBeCloseTo(996);
  });

  it('takes over the frost it rises into instead of overlapping it', () => {
    const round = icy({ freeze: { rises: 1 } });
    round.frost = [{ id: 97, x: 64, y: 860, width: 64, height: 40 }, { id: 98, x: 500, y: 860, width: 64, height: 40 }, { id: 99, x: 0, y: 900, width: 200, height: 96 }];
    run(round, round.startsAt + 60 - round.tick + 40);
    expect(round.frost[0].y + round.frost[0].height).toBeCloseTo(round.frost[2].y);
    expect(round.frost[1].height).toBe(40);
    run(round, 60);
    expect(round.frost.map(({ id }) => id)).toEqual([98, 99]);
  });

  it('ends the round once every rival is stuck in frost when freeze.hold is on', () => {
    const round = icy({ freeze: { hold: true } }, 'dry', [{ x: 300, y: 605 }, { x: 960, y: 605 }]);
    round.frost = [{ ...zone, y: 560 }];
    run(round, 60);
    expect(round.over).toBe(true);
    expect(round.winners).toEqual([0]);
  });
});

it('the bomb is too hot for ice', () => {
  const round = icy({}, 'fuse');
  round.bomb = { holder: 1, fuse: 500, fuseMax: 500, cooldown: 75 };
  freeze(round, round.players[1], 0);
  expect(round.players[1].ice).toBeUndefined();
  freeze(round, round.players[2], 0);
  round.bomb.holder = 2;
  expect(only(run(round, 1), 'thaw')).toHaveLength(1);
});

describe('the ice crate in Bomb Tag', () => {
  function tag() {
    const round = room([{ x: 300, y: 605 }, { x: 900, y: 605 }, { x: 1300, y: 605 }, { x: 1700, y: 605 }], [FLOOR], 'fuse');
    for (const player of round.players) player.weapon = 'hammer';
    round.bomb = { holder: 0, fuse: 900, fuseMax: 900, cooldown: 0 };
    return round;
  }

  it('is for runners only, holds two shots, and then the hammer is back', () => {
    const round = tag();
    round.crates = [{ id: 70, weapon: 'laser', mod: 'freeze', position: { x: 300, y: 600 }, falling: false }];
    expect(only(run(round, 5), 'pickup')).toEqual([]);
    round.crates[0].position.x = 900;
    expect(only(run(round, 1), 'pickup')).toMatchObject([{ seat: 1, weapon: 'laser', mod: 'freeze' }]);
    expect(round.players[1].ammo).toBe(2);
    round.players[1].ammo = 1;
    expect(only(run(round, 1, [idle, shoot]), 'freeze')).toMatchObject([{ seat: 2, by: 1 }]);
    expect(round.players[1].weapon).toBe('hammer');
  });

  it('can hold a freeze hammer, which freezes runners but not the carrier', () => {
    expect(rulesOf({ event: 'fuse' }).crates!.pool).toContainEqual({ weapon: 'hammer', mod: 'freeze' });
    for (const holder of [0, 3]) {
      const round = tag();
      round.bomb!.holder = holder;
      round.players[0].position = vec(985, 605);
      Object.assign(round.players[1], { weapon: 'hammer', mod: 'freeze', ammo: 2, kitUntil: 5000 });
      const events = run(round, 1, [idle, shoot]);
      expect(only(events, 'freeze').map(({ seat }) => seat)).toEqual(holder === 0 ? [] : [0]);
      expect(only(events, 'hit')).toHaveLength(holder === 0 ? 0 : 1);
    }
  });

  it('is gone the moment they get the bomb, as passing it on takes a hammer', () => {
    const round = tag();
    Object.assign(round.players[1], { position: vec(340, 605), weapon: 'laser', mod: 'freeze', ammo: 1, kitUntil: 5000 });
    freeze(round, round.players[1], 2);
    run(round, 2, [shoot]);
    expect(round.bomb?.holder).toBe(1);
    expect(round.players[1]).toMatchObject({ weapon: 'hammer', ammo: Infinity, ice: undefined });
  });
});
