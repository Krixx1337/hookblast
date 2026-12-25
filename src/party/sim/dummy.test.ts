import { vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { hit } from './combat';
import { FLOOR, idle, only, room, run, shoot } from './fixtures';
import type { State } from './state';

const bully = () => {
  const round = room([vec(200, 606), vec(300, 606)], [FLOOR], 'playground');
  round.players[1].driver = { kind: 'dummy' };
  return round;
};

it('a dummy does nothing by itself, whatever it is sent', () => {
  const round = bully();
  const { x } = round.players[1].position;
  const events = run(round, 180, [idle, { ...shoot, move: 1, jump: true, hook: true }]);
  expect(only(events, 'fire')).toEqual([]);
  expect(round.players[1].position.x).toBeCloseTo(x);
  expect(round.players[1].hook.phase).toBe('idle');
});

it('a dummy takes hits like anybody', () => {
  const round = bully();
  const hits = only(run(round, 60, [{ ...shoot, aim: vec(1, -0.05) }]), 'hit').filter(({ seat }) => seat === 1);
  expect(hits[0]).toMatchObject({ by: 0 });
  expect(round.players[1].position.x).toBeGreaterThan(320);
});

describe('a wobbly dummy', () => {
  const wobbly = () => {
    const round = bully();
    round.players.forEach(player => { player.wobble = 1; });
    return round;
  };

  it('is steady again after two seconds of standing still, but people stay wobbly', () => {
    const round = wobbly();
    run(round, 118);
    expect(round.players[1].wobble).toBe(1);
    run(round, 4);
    expect(round.players.map(({ wobble }) => wobble)).toEqual([1, 0]);
  });

  it('starts to wait again after a hit', () => {
    const round = wobbly();
    run(round, 100);
    // Too weak to move it.
    hit(round, round.players[1], 0, 'hammer', vec(0, 1), 0);
    const { wobble } = round.players[1];
    expect(wobble).toBeGreaterThan(1);
    // The hit came between two ticks, so count it in the next one.
    round.players[1].hitAt = round.tick + 1;
    run(round, 100);
    expect(round.players[1].wobble).toBe(wobble);
    run(round, 25);
    expect(round.players[1].wobble).toBe(0);
  });

  it.each([
    ['slides', (round: State) => { round.players[1].velocity.x = 100; }],
    ['is in the air', (round: State) => { round.players[1].position.y = 300; round.players[1].velocity.y = 0; }],
  ])('stays wobbly while it %s', (_, disturb) => {
    const round = wobbly();
    for (let tick = 0; tick < 200; tick++) {
      disturb(round);
      run(round, 1);
    }
    expect(round.players[1].wobble).toBe(1);
  });

  it('stays wobbly while a hook holds it, even right next to the holder', () => {
    const round = wobbly();
    round.players[1].position.x = 230;
    let held = 0;
    for (let tick = 0; tick < 200; tick++) {
      // Hooking again whenever a hold ends.
      run(round, 1, [{ ...idle, hook: round.players[0].hook.phase !== 'retracting' }]);
      if (round.players[1].heldBy === 0) held++;
    }
    expect(held).toBeGreaterThan(150);
    expect(round.players[1].wobble).toBe(1);
  });
});
