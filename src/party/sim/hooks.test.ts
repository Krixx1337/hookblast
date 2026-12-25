import { vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { block, deck } from './arenas/arena';
import { createRound, hookTarget } from '.';
import { FLOOR, idle, only, room, run, setup } from './fixtures';
import { hit } from './combat';
import type { State } from './state';
import { FLING, HOLD_TICKS, TUNING } from './tuning';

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
    expect(wobbly).toBeCloseTo(fresh * (1 + FLING.gain), 0);
    // Noticeable, but still about the throw it was.
    expect(wobbly / fresh).toBeCloseTo(1.25, 1);
  });

  it('ends by itself, and can start again right away', () => {
    const round = room([vec(300, 606), vec(500, 606)]);
    const events = run(round, HOLD_TICKS + 8, [hookRight]);
    expect(only(events, 'fling')).toHaveLength(1);
    expect(round.players[0].hook.phase).toBe('retracting');
    run(round, 1);
    expect(only(run(round, 6, [hookRight]), 'grab')).toHaveLength(1);
  });

  it('adds the extra speed of a throw only once when tapping the hook', () => {
    const round = room([vec(300, 400), vec(420, 400)], [FLOOR]);
    const [, victim] = round.players;
    victim.wobble = 1.5;
    let grabs = 0;
    for (let i = 0; i < 8; i++) grabs += only(run(round, 3, [hookRight, idle]).concat(run(round, 1)), 'grab').length;
    expect(grabs).toBeGreaterThan(2);
    expect(Math.hypot(victim.velocity.x, victim.velocity.y)).toBeLessThan(1500);
  });

  it('lets two players hold each other, and each let go alone', () => {
    const round = room([vec(300, 606), vec(600, 606)]);
    expect(only(run(round, 8, [hookRight, hookLeft]), 'grab')).toHaveLength(2);
    expect(round.players.map(({ holding, heldBy }) => [holding, heldBy])).toEqual([[1, 1], [0, 0]]);
    run(round, 1, [idle, hookLeft]);
    expect(round.players.map(({ holding, heldBy }) => [holding, heldBy])).toEqual([[undefined, 1], [0, undefined]]);
  });

  it('lets several players hold the same rival, until the last one lets go', () => {
    const round = room([vec(500, 606), vec(785, 606), vec(640, 606)]);
    expect(only(run(round, 8, [hookRight, hookLeft]), 'grab')).toHaveLength(2);
    expect(round.players.map(({ holding }) => holding)).toEqual([2, 2, undefined]);
    run(round, 1, [idle, hookLeft]);
    expect(round.players[2].heldBy).toBe(1);
    run(round, 1);
    expect(round.players[2].heldBy).toBeUndefined();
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

  it('works from the first moment of a round', () => {
    const round = createRound(setup('dry', 'raft')) as State;
    run(round, round.startsAt);
    round.players[0].position = vec(700, 200);
    round.players[1].position = vec(850, 200);
    expect(only(run(round, 8, [hookRight]), 'grab')).toHaveLength(1);
  });

  it('does not reach through walls', () => {
    const round = room([vec(300, 606), vec(500, 606)], [FLOOR, block('solid', 400, 500, 30, 120)]);
    expect(only(run(round, 10, [hookRight]), 'grab')).toHaveLength(0);
    expect(round.players[0].hook.phase).toBe('attached');
  });

  it('grabs whoever moves onto its path between two ticks', () => {
    const round = room([vec(300, 300), vec(425, 300)], []);
    const [player, rival] = round.players;
    rival.immuneUntil = Infinity;
    run(round, 1, [hookRight]);
    // The head is now 109 px out, and flies on from there with the rival a little behind it.
    const { x, y } = player.hook.position;
    Object.assign(rival, { position: vec(x - 10, y + 5), velocity: vec(), immuneUntil: 0 });
    expect(only(run(round, 1, [hookRight]), 'grab')).toHaveLength(1);
  });

  it('grabs a rival right in front, but not one behind', () => {
    for (const [aim, grabs] of [[hookRight, 1], [hookLeft, 0]] as const) {
      const round = room([vec(300, 606), vec(329, 606)]);
      expect(only(run(round, 8, [aim]), 'grab')).toHaveLength(grabs);
      const target = hookTarget(room([vec(300, 606), vec(329, 606)]), 0, aim.aim);
      expect(target?.kind === 'player').toBe(!!grabs);
    }
  });

  it('survives any hit on the holder, as in Teeworlds', () => {
    const round = room([vec(300, 606), vec(500, 606), vec(900, 606)]);
    run(round, 8, [hookRight]);
    hit(round, round.players[0], 2, 'grenade', vec(-1, 0), 1);
    run(round, 5, [hookRight]);
    expect(round.players[0]).toMatchObject({ holding: 1, tumble: expect.any(Number) });
    expect(round.players[1].heldBy).toBe(0);
  });

  it('leaves the one on it their full steering', () => {
    const steered = [idle, { ...idle, move: 1 }].map(input => {
      const round = room([vec(300, 400), vec(550, 400)], [FLOOR]);
      run(round, 6, [hookRight]);
      const [, victim] = round.players;
      victim.velocity.x = 0;
      expect(victim).toMatchObject({ heldBy: 0, tumble: 0 });
      run(round, 1, [hookRight, input]);
      return victim.velocity.x;
    });
    expect(steered[1] - steered[0]).toBeGreaterThan(0.95 * TUNING.airControlAcceleration / 60);
  });
});

describe('hooking crates', () => {
  it('reels one in, and lets a rival on the way snatch it', () => {
    for (const taker of [0, 1]) {
      const round = room([vec(300, 606), taker ? vec(450, 570) : vec(900, 606)]);
      round.players[1].immuneUntil = Infinity;
      round.crates = [{ id: 70, weapon: 'hammer', falling: false, position: vec(600, 560) }];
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

it('a direct hit leaves someone on their anchor', () => {
  const round = room([vec(400, 400), vec(900, 606)], [FLOOR, block('solid', 300, 100, 200, 40)]);
  const up = [{ ...idle, aim: vec(0, -1), hook: true }];
  run(round, 20, up);
  expect(round.players[0].hook.phase).toBe('attached');
  hit(round, round.players[0], 1, 'grenade', vec(1, 0), 1);
  run(round, 5, up);
  expect(round.players[0].hook.phase).toBe('attached');
});
