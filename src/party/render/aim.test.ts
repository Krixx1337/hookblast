import { expect, it } from 'vitest';
import type { Round } from '../sim/types';
import { aimedNow, withinSight } from './aim';

const sight = { left: 0, top: 0, right: 1000, bottom: 500, scale: 1 };

it('pulls a crosshair back into the picture along the line of the shot', () => {
  expect(withinSight({ x: 500, y: 250 }, { x: 200, y: 100 }, sight)).toEqual({ x: 700, y: 350 });
  const { x, y } = withinSight({ x: 900, y: 250 }, { x: 400, y: -100 }, sight);
  expect(x).toBeCloseTo(980);
  expect(y).toBeCloseTo(230);
});

it('draws a mouse player aiming at the crosshair, and leaves the simulation and everyone else alone', () => {
  const player = (seat: number) => ({ seat, position: { x: 100, y: 100 }, aim: { x: 1, y: 0 } });
  const round = { players: [player(0), player(1), player(2)] } as unknown as Round;
  const drawn = aimedNow(round, [{ x: 0, y: -50, fromPlayer: true }, undefined, { x: 40, y: 100 }]);
  expect(drawn.players.map(({ aim }) => aim)).toEqual([{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: -1, y: 0 }]);
  expect(round.players[0].aim).toEqual({ x: 1, y: 0 });
  expect(aimedNow(round, undefined)).toBe(round);
});
