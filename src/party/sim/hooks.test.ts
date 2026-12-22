import { vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { block, deck } from './arenas/arena';
import { createRound } from '.';
import { FLOOR, idle, only, room, run, setup } from './fixtures';
import { hit } from './combat';
import type { State } from './state';
import { FLING_GAIN, GRAB_GRACE_TICKS, HOLD_TICKS, HOOK_IMMUNITY_TICKS, HOOK_LOCK_TICKS } from './tuning';

const hookRight = { ...idle, hook: true };
const hookLeft = { ...idle, hook: true, aim: vec(-1, 0) };

describe('hooking rivals', () => {
  it('grabs the first one, pulls both together, and keeps their speed on release', () => {
    const round = room([vec(300, 400), vec(600, 400), vec(700, 400)], [FLOOR]);
    const events = run(round, 12, [hookRight]);
    expect(only(events, 'grab')).toEqual([{ type: 'grab', seat: 0, victim: 1 }]);
    const [hooker, victim] = round.players;
    expect(victim.heldBy).toBe(0);
    expect(victim.velocity.x).toBeLessThan(-300);
    expect(hooker.velocity.x).toBeGreaterThan(20);
    expect(hooker.velocity.x).toBeLessThan(-victim.velocity.x);
    const speed = victim.velocity.x;
    const [fling] = only(run(round, 1), 'fling');
    expect(fling).toMatchObject({ seat: 0, victim: 1 });
    expect(fling.speed).toBeGreaterThan(300);
    expect(victim.velocity.x).toBeCloseTo(speed, -2);
    expect(victim).toMatchObject({ heldBy: undefined });
    expect(hooker).toMatchObject({ holding: undefined });
  });

  it('throws a wobbly rival harder', () => {
    const [fresh, wobbly] = [0, 1].map(wobble => {
      const round = room([vec(300, 400), vec(600, 400)], [FLOOR]);
      round.players[1].wobble = wobble;
      run(round, 12, [hookRight]);
      return only(run(round, 1), 'fling')[0].speed;
    });
    expect(wobbly).toBeCloseTo(fresh * (1 + FLING_GAIN), 0);
  });

  it('ends by itself, then leaves the victim alone for a moment', () => {
    const round = room([vec(300, 606), vec(500, 606)]);
    const events = run(round, HOLD_TICKS + 8, [hookRight]);
    expect(only(events, 'fling')).toHaveLength(1);
    expect(round.players[0].hook.phase).toBe('retracting');
    run(round, 1);
    expect(only(run(round, HOOK_IMMUNITY_TICKS - 12, [hookRight]), 'grab')).toHaveLength(0);
    run(round, 14);
    expect(only(run(round, 10, [hookRight]), 'grab')).toHaveLength(1);
  });

  it('lets two players hold each other, and each let go alone', () => {
    const round = room([vec(300, 606), vec(600, 606)]);
    expect(only(run(round, 8, [hookRight, hookLeft]), 'grab')).toHaveLength(2);
    expect(round.players.map(({ holding, heldBy }) => [holding, heldBy])).toEqual([[1, 1], [0, 0]]);
    run(round, 1, [idle, hookLeft]);
    expect(round.players.map(({ holding, heldBy }) => [holding, heldBy])).toEqual([[undefined, 1], [0, undefined]]);
  });

  it('gives a rival to the closer of two hooks, whatever the seats', () => {
    for (const [near, away] of [[0, 1], [1, 0]]) {
      const spots = [vec(0, 0), vec(0, 0), vec(640, 606)];
      spots[near] = vec(500, 606);
      spots[away] = vec(785, 606);
      const inputs = [idle, idle];
      inputs[near] = hookRight;
      inputs[away] = hookLeft;
      const round = room(spots);
      run(round, 8, inputs);
      expect(round.players[2].heldBy).toBe(near);
    }
  });

  it('frees everyone when the victim or the holder goes under, and credits the hook', () => {
    for (const falls of [0, 1]) {
      const round = room([vec(300, 606), vec(500, 606), vec(900, 606)]);
      run(round, 8, [hookRight]);
      expect(round.players[1].heldBy).toBe(0);
      round.players[falls].position.y = 690;
      const [splash] = only(run(round, 1, [hookRight]), 'splash');
      expect(splash.by).toBe(falls ? 0 : undefined);
      if (falls) expect(splash.how).toBe('hook');
      expect(round.players.every(({ holding, heldBy }) => holding === undefined && heldBy === undefined)).toBe(true);
      expect(round.players[0].hook.phase).not.toBe('attached');
    }
  });

  it('cannot happen in the first second of a round', () => {
    const round = createRound(setup('dry', 'raft')) as State;
    run(round, round.startsAt - 1);
    round.players[0].position = vec(700, 200);
    round.players[1].position = vec(850, 200);
    expect(only(run(round, 8, [hookRight]), 'grab')).toHaveLength(0);
    run(round, GRAB_GRACE_TICKS);
    round.players[0].position = vec(700, 200);
    round.players[1].position = vec(850, 200);
    expect(only(run(round, 8, [hookRight]), 'grab')).toHaveLength(1);
  });

  it('does not reach through walls', () => {
    const round = room([vec(300, 606), vec(500, 606)], [FLOOR, block('solid', 400, 500, 30, 120)]);
    expect(only(run(round, 10, [hookRight]), 'grab')).toHaveLength(0);
    expect(round.players[0].hook.phase).toBe('attached');
  });

  it('is shaken off by a strong hit on the holder', () => {
    const round = room([vec(300, 606), vec(500, 606), vec(120, 606)]);
    round.players[0].wobble = 0.5;
    run(round, 8, [hookRight]);
    expect(round.players[1].heldBy).toBe(0);
    run(round, 14, [hookRight, idle, { ...idle, fire: true, aim: vec(1, -0.05) }]);
    expect(round.players[1].heldBy).toBeUndefined();
  });
});

describe('hooking crates', () => {
  it('reels one in, and lets a rival on the way snatch it', () => {
    for (const taker of [0, 1]) {
      const round = room([vec(300, 606), taker ? vec(450, 570) : vec(900, 606)]);
      round.players[1].immuneUntil = Infinity;
      round.crates = [{ id: 70, weapon: 'scatter', falling: false, position: vec(600, 560) }];
      const events = run(round, 40, [{ ...idle, hook: true, aim: vec(300, -46) }]);
      expect(only(events, 'pickup')).toMatchObject([{ seat: taker }]);
      expect(round.players[0].reeling).toBeUndefined();
      expect(round.players[0].hook.phase).toBe('retracting');
    }
  });
});

describe('hooks in blocks', () => {
  it('come loose when the block breaks', () => {
    const round = room([vec(300, 606), vec(900, 606)], [FLOOR, ...deck(276, 300, 48)]);
    run(round, 8, [{ ...idle, hook: true, aim: vec(0, -1) }]);
    expect(round.players[0].hook.phase).toBe('attached');
    round.shots.push({ id: 99, kind: 'grenade', owner: 1, position: vec(300, 250), velocity: vec(0, 900), age: 0 });
    run(round, 5, [{ ...idle, hook: true, aim: vec(0, -1) }]);
    expect(round.blocks[1].broken).toBe(true);
    expect(round.players[0].hook.phase).toBe('retracting');
  });

  it('travel with a moving block, which also carries riders', () => {
    const raft = { ...block('raft', 200, 400, 200), velocity: vec(60, 0) };
    const round = room([vec(300, 386), vec(320, 606)], [FLOOR, raft]);
    run(round, 60, [idle, { ...idle, hook: true, aim: vec(0, -1) }]);
    expect(round.players[0].position.x).toBeCloseTo(360, 0);
    expect(round.players[1].hook.position.x).toBeCloseTo(320 + 57, -1);
    expect(round.players[1].position.x).toBeGreaterThan(340);
  });
});

describe('moving blocks', () => {
  it('push a player aside, and lift them out when there is nowhere to go', () => {
    const raft = { ...block('raft', 200, 590, 200), velocity: vec(120, 0) };
    const round = room([vec(420, 606), vec(900, 606)], [FLOOR, raft, block('solid', 460, 500, 40, 120)]);
    for (let i = 0; i < 120; i++) {
      run(round, 1);
      const { x, y } = round.players[0].position;
      for (const { x: left, y: top, width, height } of round.blocks) {
        expect(x + 14 > left + 1e-6 && x - 14 < left + width - 1e-6 && y + 14 > top + 1e-6 && y - 14 < top + height - 1e-6).toBe(false);
      }
    }
    expect(round.players[0].position.y).toBeLessThan(590);
  });
});

it('a direct hit knocks someone off an anchor, and they cannot grab it again at once', () => {
  const round = room([vec(400, 400), vec(900, 606)], [FLOOR, block('solid', 300, 100, 200, 40)]);
  const up = [{ ...idle, aim: vec(0, -1), hook: true }];
  run(round, 20, up);
  expect(round.players[0].hook.phase).toBe('attached');
  hit(round, round.players[0], 1, 'grenade', vec(1, 0), 1);
  run(round, 1);
  const launches = () => only(run(round, 1, up), 'hook').filter(({ action }) => action === 'launch').length;
  for (let i = 0; i < HOOK_LOCK_TICKS - 2; i++) expect(launches()).toBe(0);
  let later = 0;
  for (let i = 0; i < 6; i++) later += launches();
  expect(later).toBe(1);
});
