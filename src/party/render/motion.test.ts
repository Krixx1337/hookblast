import { createCharacterState, type Vec2 } from '@hookblast/physics';
import type { Container } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { room } from '../sim/fixtures';
import type { Ball, Player } from '../sim/types';
import { BallView } from './ball';
import { fakeCanvas } from './fakeCanvas';
import { Feelings } from './feelings';
import { Gummy } from './gummy';
import { HEART, MOTION, motionFor, Stretch } from './motion';
import { SEAT_LOOKS } from './style';

const DT = 1 / 60;
const towards = (degrees: number, speed: number): Vec2 => ({ x: Math.cos(degrees * Math.PI / 180) * speed, y: Math.sin(degrees * Math.PI / 180) * speed });
/** Between two axes, 0 to 90 degrees. */
const apart = (a: number, b: number) => Math.abs(((a - b) % 180 + 270) % 180 - 90);

/** The long axis of a round thing drawn in here, in degrees, and how long and thin it gets. */
function shapeOf(view: Container, scale = 1) {
  const { a, b, c, d } = view.getGlobalTransform(undefined, false);
  const angle = Math.atan2(2 * (a * b + c * d), a * a + c * c - b * b - d * d) / 2;
  const mean = (a * a + b * b + c * c + d * d) / 2;
  const off = Math.hypot((a * a + c * c - b * b - d * d) / 2, a * b + c * d);
  return { axis: angle * 180 / Math.PI, long: Math.sqrt(mean + off) / scale, thin: Math.sqrt(Math.max(0, mean - off)) / scale };
}

describe('a body that stretches', () => {
  const settle = (stretch: Stretch, way: Vec2, much: number, steps = 60, dt = DT) => {
    let pose = stretch.advance(way, much, dt);
    for (let i = 1; i < steps; i++) pose = stretch.advance(way, much, dt);
    return pose;
  };
  /** How far the edge of a round body reaches this way, seen from its middle. */
  const reach = ({ angle, long, thin, shift }: Readonly<ReturnType<Stretch['advance']>>, degrees: number, girth = 30) => {
    const turn = degrees * Math.PI / 180 - angle;
    return shift.x * Math.cos(degrees * Math.PI / 180) + shift.y * Math.sin(degrees * Math.PI / 180) + girth * Math.hypot(Math.cos(turn) * long, Math.sin(turn) * thin);
  };

  it('grows backwards: nobody seems to reach further ahead', () => {
    for (const degrees of [0, 45, 90, 200]) {
      const pose = settle(new Stretch(), towards(degrees, 900), 0.4);
      expect(reach(pose, degrees)).toBeCloseTo(30, 1);
      expect(reach(pose, degrees + 180)).toBeGreaterThan(50);
      expect(pose.long * pose.thin).toBeCloseTo(1);
    }
  });

  it('snaps past where it settles, and never gets silly', () => {
    const stretch = new Stretch();
    const longs = Array.from({ length: 60 }, () => stretch.advance({ x: 1, y: 0 }, 0.4, DT).long);
    expect(Math.max(...longs)).toBeGreaterThan(1.42);
    expect(Math.max(...longs)).toBeLessThan(1.5);
    expect(longs.at(-1)).toBeCloseTo(1.4, 2);
    for (const dt of [1e-4, DT, 0.4, 30]) {
      const pose = settle(new Stretch(), towards(30, 1e7), 1e6, 200, dt);
      expect(pose.long).toBeLessThanOrEqual(1.6);
      expect(pose.thin).toBeGreaterThan(0.6);
    }
  });

  it('holds still while time does, and is round and finite without any speed', () => {
    const stretch = new Stretch();
    settle(stretch, { x: 900, y: 0 }, 0.4, 5);
    const before = structuredClone(stretch.advance({ x: 900, y: 0 }, 0.4, 0));
    expect(stretch.advance({ x: 0, y: -900 }, 0.2, 0)).toEqual(before);
    const still = settle(new Stretch(), { x: 0, y: 0 }, 0.4);
    expect(still).toMatchObject({ long: 1, thin: 1, shift: { x: 0, y: 0 } });
    expect(Object.values(still).flat()).not.toContain(NaN);
  });

  it('does not swing round when somebody turns back', () => {
    const stretch = new Stretch();
    settle(stretch, { x: 900, y: 1 }, 0.3);
    for (let speed = 900; speed >= -900; speed -= 60) {
      const { angle, long } = stretch.advance({ x: speed, y: 1 }, 0.3 * Math.max(0, Math.abs(speed) - 500) / 400, DT);
      if (long > 1.03) expect(apart(angle * 180 / Math.PI, 0), `at ${speed}`).toBeLessThan(5);
    }
  });

  it('flattens at once, keeps the pressed side in place, and does not add up', () => {
    const stretch = new Stretch();
    for (let i = 0; i < 4; i++) stretch.press({ x: 0, y: -1 }, 0.4);
    const pose = stretch.advance({ x: 0, y: 0 }, 0, 0);
    expect(apart(pose.angle * 180 / Math.PI, 0)).toBeLessThan(0.01);
    expect(pose.long).toBeCloseTo(1.4);
    expect(reach(pose, -90)).toBeCloseTo(30);
    expect(reach(pose, 90)).toBeLessThan(20);
  });
});

it('changes only the numbers it is told to', () => {
  expect(motionFor()).toEqual(MOTION);
  const { stretch, ...rest } = motionFor({ stretch: { most: 0.5 } });
  expect(stretch).toEqual({ ...MOTION.stretch, most: 0.5 });
  expect({ ...rest, stretch: MOTION.stretch }).toEqual(MOTION);
});

describe('a gummy', () => {
  fakeCanvas();
  function fly(velocity: Vec2, { launched = false, aim = 1, frames = 40, extra = {} as Partial<Player> } = {}) {
    const round = room([{ x: 600, y: 300 }]);
    const player: Player = Object.assign(round.players[0], createCharacterState({ x: 600, y: 300 }), { velocity, aim: { x: aim, y: 0 }, grounded: false }, extra);
    const feelings = new Feelings(0);
    feelings.launched = launched;
    const gummy = new Gummy(SEAT_LOOKS[0], undefined);
    const shapes = Array.from({ length: frames }, () => {
      gummy.update(player, round, feelings, player.position, DT, false, MOTION);
      return shapeOf(gummy['body'], 0.68 * 1.5);
    });
    return { gummy, shapes, last: shapes.at(-1)!, spin: gummy['spin'] };
  }

  it('is long along its flight, while it tumbles and whichever way it looks', () => {
    for (const degrees of [0, 60, -90, 135]) for (const launched of [false, true]) for (const aim of [1, -1]) {
      const { shapes, spin } = fly(towards(degrees, 1500), { launched, aim, frames: 90 });
      if (launched) expect(Math.abs(spin)).toBeGreaterThan(6);
      for (const { axis, long, thin } of shapes.slice(30)) {
        expect(apart(axis, degrees), `${degrees}° ${launched} ${aim}`).toBeLessThan(5);
        expect(long / thin).toBeGreaterThan(1.6);
      }
    }
  });

  it('keeps its shape while running, on a duck and in ice, and everything it holds keeps it always', () => {
    const { long, thin } = fly({ x: 500, y: 0 }, { extra: { grounded: true } }).last;
    expect(long / thin).toBeLessThan(1.06);
    for (const extra of [{ out: { tick: 1, place: 4 } }, { ice: { from: 0, until: 9e9 } }] as Partial<Player>[]) {
      const { last } = fly({ x: 2000, y: 0 }, { extra });
      expect(last.long / last.thin).toBeLessThan(1.06);
    }
    const { gummy } = fly({ x: 2000, y: 0 });
    for (const piece of [gummy['gun'], gummy['ice'].view, gummy['bombWrap'], gummy['duckHead']]) {
      const { long, thin } = shapeOf(piece);
      expect(long / thin).toBeCloseTo(1);
    }
  });

  it('only moves back a little by stretching', () => {
    const middle = ({ gummy }: ReturnType<typeof fly>) => gummy['spinner'].toGlobal({ x: 0, y: HEART });
    const [still, quick] = [fly({ x: 1, y: 0 }), fly({ x: 1600, y: 0 })].map(middle);
    expect(quick.x).toBeLessThan(still.x - 3);
    expect(quick.x).toBeGreaterThan(still.x - 14);
  });
});

describe('the ball', () => {
  it('looks as it did before players got this', () => {
    for (const speed of [0, 700, 900, 1500, 2200, 4000]) for (const degrees of [0, 70, 200]) {
      const velocity = towards(degrees, speed);
      const round = room([{ x: 300, y: 300 }], undefined, 'football');
      const ball: Ball = round.ball = { position: { x: 600, y: 300 }, velocity, radius: 30, spin: 0, servedAt: 0 };
      const view = new BallView();
      view.update(ball, round, ball.position, 0, DT, MOTION);
      const long = 0.2 * Math.min(1, Math.max(0, (Math.hypot(velocity.x, velocity.y) - 800) / 1400));
      expect(view.view.scale.x).toBeCloseTo(1 + long, 10);
      expect(view.view.scale.y).toBeCloseTo(1 - long * 0.7, 10);
      expect(view.view.rotation).toBeCloseTo(Math.atan2(velocity.y, velocity.x), 10);
    }
  });
});
