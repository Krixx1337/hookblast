import { vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { createRound, step } from '.';
import { idle, only, run, setup, shoot } from './fixtures';
import type { State } from './state';
import { FUSE, VOLLEY } from './tuning';
import { WIDTH, type RoundSetup } from './types';

const LANDED = 960 - VOLLEY.radius;

function rally(seed = 1): State {
  const round = createRound(setup('fuse', 'court', seed)) as State;
  round.tick = round.startsAt;
  round.ball!.servedAt = 0;
  return round;
}

function botMatch(seed: number): State {
  const config: RoundSetup = {
    event: 'fuse',
    arena: 'court',
    seed,
    difficulty: 'normal',
    drivers: [
      { kind: 'bot', bot: 'pip' },
      { kind: 'bot', bot: 'zest' },
      { kind: 'bot', bot: 'mochi' },
      { kind: 'bot', bot: 'taffy' },
    ],
  };
  return createRound(config) as State;
}

describe('Fuse Crew', () => {
  it('bounces off the floor without ending the point', () => {
    const round = rally();
    round.ball!.position = vec(400, LANDED - 2);
    round.ball!.velocity = vec(120, 320);
    const fuseBefore = round.ball!.fuse!;
    const events = run(round, 2);
    expect(only(events, 'point')).toHaveLength(0);
    expect(only(events, 'ball-bounce').length).toBeGreaterThanOrEqual(1);
    expect(round.ball!.velocity.y).toBeLessThan(0);
    expect(round.score).toEqual([0, 0]);
    expect(round.ball!.fuse).toBe(fuseBefore - 2);
  });

  it('explodes when fuse reaches 0 and awards a point to the opposite team', () => {
    const round = rally();
    round.ball!.position = vec(400, 500);
    round.ball!.velocity = vec(0, 0);
    round.ball!.fuse = 2;
    const events = run(round, 2);
    expect(only(events, 'blast')).toMatchObject([{ radius: 220, weapon: 'grenade' }]);
    expect(only(events, 'point')).toMatchObject([{ team: 1 }]);
    expect(only(events, 'serve')).toMatchObject([{ team: 0 }]);
    expect(round.score).toEqual([0, 1]);
    expect(round.ball!.fuse).toBeGreaterThanOrEqual(FUSE.minFuse);
    expect(round.ball!.fuse).toBeLessThan(FUSE.maxFuse);

    // Now detonate on the right side to score for left team 0.
    round.ball!.servedAt = 0;
    round.ball!.position = vec(1500, 500);
    round.ball!.velocity = vec(0, 0);
    round.ball!.fuse = 1;
    const rightEvents = run(round, 1);
    expect(only(rightEvents, 'point')).toMatchObject([{ team: 0 }]);
    expect(round.score).toEqual([1, 1]);
  });

  it('finishes cleanly at 3 points and keeps epilogue moving without re-scoring', () => {
    const round = rally();
    round.score = [2, 0];
    round.ball!.position = vec(1500, 600);
    round.ball!.velocity = vec(0, 0);
    round.ball!.fuse = 1;
    const finishEvents = run(round, 1);
    expect(only(finishEvents, 'blast')).toHaveLength(1);
    expect(only(finishEvents, 'point')).toMatchObject([{ team: 0 }]);
    expect(only(finishEvents, 'over')).toHaveLength(1);
    expect(round).toMatchObject({ over: true, score: [3, 0], winners: [0, 1] });

    // Step through epilogue: ball keeps moving, players stay on their side, no extra scoring.
    round.players[0].position = vec(900, 800);
    round.players[0].velocity = vec(900, 0);
    const afterEvents = run(round, 60, [{ ...shoot, move: 1 }, idle, idle, idle]);
    expect(afterEvents.filter(({ type }) => ['point', 'over', 'serve'].includes(type))).toEqual([]);
    expect(round.players[0].position.x).toBeLessThanOrEqual(WIDTH / 2);
    expect(round).toMatchObject({ over: true, score: [3, 0], winners: [0, 1] });
  });

  it('plays deterministically with bots and reaches a clean finish', () => {
    const a = botMatch(42);
    const b = botMatch(42);
    let touches = 0;
    for (let i = 0; i < 4800 && !a.over; i++) {
      step(a, []);
      step(b, []);
      touches += only(a.events, 'touch').length;
    }
    expect(a.over).toBe(true);
    expect(b.over).toBe(true);
    expect(a.score).toEqual(b.score);
    expect(a.winners).toEqual(b.winners);
    expect(a.ball?.position).toEqual(b.ball?.position);
    expect(a.ball?.fuse).toEqual(b.ball?.fuse);
    expect(a.players.map(p => p.position)).toEqual(b.players.map(p => p.position));
    expect(touches).toBeGreaterThan(0);
    expect(Math.max(a.score[0], a.score[1])).toBeLessThanOrEqual(FUSE.points);
  });
});
