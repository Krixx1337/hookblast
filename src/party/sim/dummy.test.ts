import { vec } from '@hookblast/physics';
import { expect, it } from 'vitest';
import { FLOOR, idle, only, room, run, shoot } from './fixtures';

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
