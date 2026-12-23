import { distance, vec } from '@hookblast/physics';
import { expect, it } from 'vitest';
import { aimAt, coast, floorBelow, floorUnder, hookTarget, traceShot } from '.';
import { anchor, block, deck } from './arenas/arena';
import { FLOOR, idle, only, room, run, shoot } from './fixtures';

const places = [FLOOR, block('bumper', 800, 300, 40, 320), ...deck(300, 300, 96)];

it.each([vec(1, -0.2), vec(1, -1), vec(-0.4, -1), vec(0.3, 1)])('traces a grenade to where the real one goes off (aim %j)', aim => {
  const round = room([vec(500, 500), vec(700, 606)], places);
  const before = structuredClone(round);
  const trace = traceShot(round, 0, aim);
  expect(round).toEqual(before);
  // Everyone else stands still, as the trace assumes.
  const events = [...run(round, 1, [{ ...shoot, aim }]), ...run(round, trace.ticks - 1)];
  const [blast] = only(events, 'blast');
  expect(only(events, 'blast')).toHaveLength(1);
  expect(distance(blast.position, trace.position)).toBeLessThan(0.001);
});

it('aims a grenade so that it lands on the target, up or down', () => {
  for (const target of [vec(700, 606), vec(620, 200), vec(100, 420)]) {
    const round = room([vec(400, 450), target], []);
    const trace = traceShot(round, 0, aimAt(round, vec(400, 450), target)!);
    expect(trace.hits).toBe(1);
  }
  expect(aimAt(room([vec(400, 450)]), vec(0, 600), vec(1200, -900))).toBeUndefined();
});

it.each([vec(1, 0), vec(0.05, -1), vec(-1, -1)])('names what a hook really catches (aim %j)', aim => {
  const round = room([vec(400, 606), vec(600, 606)], [FLOOR, anchor(420, 300), ...deck(150, 400, 96)]);
  const target = hookTarget(round, 0, aim);
  run(round, 9, [{ ...idle, hook: true, aim }]);
  const [player] = round.players;
  if (target?.kind === 'player') expect(player.holding).toBe(target.seat);
  else expect(player.hookedTo).toBe(target?.block.id);
  expect(target).toBeDefined();
});

it('finds the floor below, but not broken floor or water', () => {
  const round = room([vec(330, 200), vec(900, 606)], places);
  expect(floorUnder(round, vec(330, 200))).toMatchObject({ y: 300, gap: 86 });
  for (const piece of round.blocks.slice(2)) piece.broken = true;
  expect(floorUnder(round, vec(330, 200))?.y).toBe(620);
  round.water = 600;
  expect(floorBelow(round, vec(330, 200))).toBe(false);
});

it('keeps easy bots’ short and long misjudgments of airborne targets', () => {
  const round = room([vec(300, 100), vec(900, 606)]);
  const target = { position: vec(300, 100), velocity: vec(120, 0) };
  expect(coast(round, target, 30, -0.5).x).toBeCloseTo(270);
  expect(coast(round, target, 100, 3).x).toBeCloseTo(900);
});

it('coasts like a body in free fall', () => {
  const round = room([vec(300, 100), vec(900, 606)]);
  const guess = coast(round, round.players[0], 30);
  run(round, 30);
  expect(distance(guess, round.players[0].position)).toBeLessThan(8);
});
