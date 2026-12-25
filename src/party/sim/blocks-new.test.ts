import { dot, normalizeOrZero, vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { createRound, step } from './index';
import { belt, spring } from './arenas/grid';
import { rollBall, wallsOf } from './beachball';
import { floorUnder } from './queries';
import type { State } from './state';
import { refreshTerrain } from './terrain';
import { BELT, BODY_RADIUS, DT, SPRING, TILE } from './tuning';
import type { Input } from './types';

const IDLE: Input = { move: 0, aim: { x: 1, y: 0 }, jump: false, fire: false, hook: false };

function testRound(): State {
  const round = createRound({
    event: 'dry', arena: 'raft', seed: 1, difficulty: 'normal',
    drivers: [{ kind: 'human' }, { kind: 'dummy' }],
    rules: { crates: false, endless: true },
  }) as State;
  round.startsAt = 0;
  round.blocks = [];
  round.geysers = [];
  round.areas = [];
  round.frost = [];
  return round;
}

describe('belt conveyor block', () => {
  it('carries a standing player in the beltSpeed direction without moving the block itself', () => {
    const round = testRound();
    const beltBlock = { ...belt(4, 15, 16, 300), id: 1, broken: false };
    round.blocks = [beltBlock];
    refreshTerrain(round);
    const startX = beltBlock.x + 120;
    const player = round.players[0];
    player.position = { x: startX, y: beltBlock.y - BODY_RADIUS };
    player.velocity = vec();
    player.grounded = true;
    round.players[1].position = { x: 9999, y: 100 };

    const ticks = 30;
    for (let i = 0; i < ticks; i++) step(round, [IDLE, IDLE]);

    expect(beltBlock.x).toBe(4 * TILE);
    expect(player.position.x - startX).toBeCloseTo(300 * DT * ticks, 0);
  });

  it('carries a standing player left when beltSpeed is negative', () => {
    const round = testRound();
    const beltBlock = { ...belt(4, 15, 16, -BELT.speed), id: 1, broken: false };
    round.blocks = [beltBlock];
    refreshTerrain(round);
    const startX = beltBlock.x + 300;
    const player = round.players[0];
    player.position = { x: startX, y: beltBlock.y - BODY_RADIUS };
    player.velocity = vec();
    player.grounded = true;
    round.players[1].position = { x: 9999, y: 100 };

    const ticks = 20;
    for (let i = 0; i < ticks; i++) step(round, [IDLE, IDLE]);

    expect(player.position.x).toBeLessThan(startX - 50);
    expect(startX - player.position.x).toBeCloseTo(BELT.speed * DT * ticks, 0);
  });

  it('carries a rolling football horizontally along the belt', () => {
    const round = testRound();
    const beltBlock = { ...belt(4, 15, 20, 260), id: 1, broken: false };
    round.blocks = [beltBlock];
    const ball = { position: { x: beltBlock.x + 100, y: beltBlock.y - 40 }, velocity: vec() };
    const walls = wallsOf(round);
    const startX = ball.position.x;

    for (let i = 0; i < 30; i++) rollBall(ball, walls);

    expect(ball.position.x).toBeGreaterThan(startX + 80);
  });

  it('is recognized as floor by floorUnder', () => {
    const round = testRound();
    const beltBlock = { ...belt(4, 15, 10), id: 1, broken: false };
    round.blocks = [beltBlock];
    expect(floorUnder(round, { x: beltBlock.x + 64, y: beltBlock.y - 60 })?.block.kind).toBe('belt');
  });
});

describe('spring launch pad block', () => {
  it('launches a touching player straight up by default and emits bounce', () => {
    const round = testRound();
    const pad = { ...spring(10, 15, 3, 1), id: 1, broken: false };
    round.blocks = [pad];
    refreshTerrain(round);
    const player = round.players[0];
    player.position = { x: pad.x + pad.width / 2, y: pad.y - BODY_RADIUS };
    player.velocity = vec();
    player.airJumpsUsed = 1;
    round.players[1].position = { x: 9999, y: 100 };

    step(round, [IDLE, IDLE]);

    expect(player.velocity.y).toBeLessThan(-SPRING.speed * 0.9);
    expect(player.airJumpsUsed).toBe(0);
    expect(round.events.some(e => e.type === 'bounce' && e.block === pad.id)).toBe(true);
  });

  it('launches a touching player along a diagonal springDir', () => {
    const round = testRound();
    const dir = normalizeOrZero({ x: 1, y: -1 });
    const pad = { ...spring(10, 15, 3, 1, { x: 1, y: -1 }), id: 1, broken: false };
    round.blocks = [pad];
    refreshTerrain(round);
    const player = round.players[0];
    player.position = { x: pad.x + pad.width / 2, y: pad.y - BODY_RADIUS };
    player.velocity = vec();
    round.players[1].position = { x: 9999, y: 100 };

    step(round, [IDLE, IDLE]);

    expect(dot(player.velocity, dir)).toBeGreaterThan(SPRING.speed * 0.9);
    expect(player.velocity.x).toBeGreaterThan(SPRING.speed * 0.6);
    expect(player.velocity.y).toBeLessThan(-SPRING.speed * 0.6);
  });

  it('launches a ball touching the spring along springDir at SPRING.ball', () => {
    const round = testRound();
    const dir = normalizeOrZero({ x: 0, y: -1 });
    const pad = { ...spring(10, 15, 4, 1, dir), id: 1, broken: false };
    round.blocks = [pad];
    refreshTerrain(round);
    round.players[0].position = { x: 9999, y: 100 };
    round.players[1].position = { x: 9999, y: 100 };
    round.ball = {
      position: { x: pad.x + pad.width / 2, y: pad.y - 36 },
      velocity: vec(),
      radius: 36,
      spin: 0,
      servedAt: 0,
    };

    step(round, [IDLE, IDLE]);

    expect(dot(round.ball.velocity, dir)).toBeGreaterThan(SPRING.ball * 0.9);
    expect(round.events.some(e => e.type === 'bounce' && e.block === pad.id)).toBe(true);
  });
});
