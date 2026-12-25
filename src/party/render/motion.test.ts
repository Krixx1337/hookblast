import { createCharacterState, type Vec2 } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { room } from '../sim/fixtures';
import { DT } from '../sim/tuning';
import type { Ball, Player } from '../sim/types';
import { BallView } from './ball';
import { apart, fakeCanvas, shapeOf, sunk } from './fakeCanvas';
import { Feelings } from './feelings';
import { Gummy } from './gummy';
import { HEART, MOTION, motionFor, Stretch } from './motion';
import { SEAT_LOOKS } from './style';

const towards = (degrees: number, speed: number): Vec2 => ({ x: Math.cos(degrees * Math.PI / 180) * speed, y: Math.sin(degrees * Math.PI / 180) * speed });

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
  function fly(velocity: Vec2, { launched = false, aim = 1, frames = 40, extra = {} as Partial<Player>, look = SEAT_LOOKS[0], each = (_: Gummy) => {} } = {}) {
    const round = room([{ x: 600, y: 300 }]);
    const player: Player = Object.assign(round.players[0], createCharacterState({ x: 600, y: 300 }), { velocity, aim: { x: aim, y: 0 }, grounded: false }, extra);
    const feelings = new Feelings(0);
    feelings.launched = launched;
    const gummy = new Gummy(look, undefined);
    const shapes = Array.from({ length: frames }, () => {
      gummy.update(player, round, feelings, player.position, DT, false, MOTION);
      each(gummy);
      return shapeOf(gummy['body'], 0.68 * 1.5);
    });
    return { gummy, player, round, feelings, shapes, last: shapes.at(-1)!, spin: gummy['spin'] };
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

  it('stays the right way up, wherever it flies', () => {
    for (const degrees of [0, 90, 180, -90, 135]) {
      const { gummy } = fly(towards(degrees, 1500));
      const [head, feet] = [-20, 10].map(y => gummy['spinner'].toGlobal({ x: 0, y }));
      expect(feet.y - head.y, `${degrees}°`).toBeGreaterThan(10);
      expect(Math.abs(feet.x - head.x)).toBeLessThan((feet.y - head.y) * 0.75);
    }
  });

  it('stands on the floor however it is stretched, also in the frame of the blow', () => {
    const standing = (velocity: Vec2, extra: Partial<Player> = {}) => {
      const shot = fly({ x: 0, y: 0 }, { extra: { grounded: true } });
      Object.assign(shot.player, { velocity }, extra);
      for (let i = 0; i < 40; i++) {
        shot.gummy.update(shot.player, shot.round, shot.feelings, shot.player.position, DT, false, MOTION);
        expect(Math.abs(sunk(shot.gummy)), `${velocity.x} ${i}`).toBeLessThan(1);
      }
      return shot;
    };
    for (const speed of [800, 1100, 1500, -1500]) standing({ x: speed, y: 0 });
    for (const x of [600, 800]) standing({ x: 0, y: 0 }, { hook: { ...createCharacterState({ x: 600, y: 300 }).hook, phase: 'attached', position: { x, y: 100 } } });
    for (const blow of [(gummy: Gummy) => gummy.hit(900, { x: 1, y: 0 }), (gummy: Gummy) => gummy.hit(900, { x: 1, y: -1 }), (gummy: Gummy) => gummy.splat({ x: 1, y: 0 }, MOTION.splat.most)]) {
      const { gummy, player, round, feelings } = standing({ x: 0, y: 0 });
      blow(gummy);
      // Held by the freeze, and the blow may have lifted them already.
      for (const grounded of [true, false]) for (let i = 0; i < 5; i++) {
        gummy.update(Object.assign(player, { grounded }), round, feelings, player.position, 0, true, MOTION);
        expect(gummy['flight'].scale.x).toBeGreaterThan(1.3);
        expect(Math.abs(sunk(gummy))).toBeLessThan(1);
      }
    }
  });

  it('gets on and off the floor without a jump in the picture', () => {
    const { gummy, player, round, feelings } = fly({ x: 1500, y: 0 }, { extra: { grounded: true } });
    let last = sunk(gummy);
    let most = 0;
    for (let i = 0; i < 60; i++) {
      gummy.update(Object.assign(player, { grounded: i >= 30 }), round, feelings, player.position, DT, false, MOTION);
      const now = sunk(gummy);
      expect(Math.abs(now - last), `${i}`).toBeLessThan(2);
      most = Math.max(most, Math.abs(now));
      last = now;
    }
    // In the air it still thins towards its middle.
    expect(most).toBeGreaterThan(4);
    expect(Math.abs(last)).toBeLessThan(1);
  });

  it('only moves back a little by stretching', () => {
    const middle = ({ gummy }: ReturnType<typeof fly>) => gummy['spinner'].toGlobal({ x: 0, y: HEART });
    const [still, quick] = [fly({ x: 1, y: 0 }), fly({ x: 1600, y: 0 })].map(middle);
    expect(quick.x).toBeLessThan(still.x - 3);
    expect(quick.x).toBeGreaterThan(still.x - 14);
  });
});

describe('body language', () => {
  fakeCanvas();
  const setOff = (velocity: Vec2, aim: number, spin: number, grounded = false) => {
    const round = room([{ x: 600, y: 300 }]);
    const player = Object.assign(round.players[0], { velocity, aim: { x: aim, y: 0 }, grounded });
    const gummy = new Gummy(SEAT_LOOKS[2], undefined);
    gummy['spin'] = spin;
    // The hit that throws them: no flailing until it stops hurting.
    const feelings = new Feelings(0);
    if (spin) feelings.react({ type: 'hit', seat: 0, by: 1, power: 900, wobble: 0.3, weapon: 'grenade' });
    gummy.update(player, round, feelings, player.position, 0, false, MOTION);
    return gummy;
  };

  it('feet and ears stream behind, turned over or not, whichever way they look', () => {
    for (const degrees of [0, 180, -90, -45, -135]) for (const aim of [1, -1]) for (const spin of [0, 0.8, 2.5, 4]) {
      const [quick, still] = [setOff(towards(degrees, 1100), aim, spin), setOff({ x: 0, y: 0 }, aim, spin)];
      // Between the two there is only the turn of the body, not how it stretches.
      const middle = (gummy: Gummy) => {
        const [a, b] = gummy['feet'].map(({ front }) => front.position);
        const local = { x: (a.x + b.x) / 2 * aim, y: (a.y + b.y) / 2 };
        return { x: local.x * Math.cos(spin) - local.y * Math.sin(spin), y: local.x * Math.sin(spin) + local.y * Math.cos(spin) };
      };
      const [to, from] = [middle(quick), middle(still)];
      const back = towards(degrees + 180, 1);
      expect((to.x - from.x) * back.x + (to.y - from.y) * back.y, `${degrees}° ${aim} ${spin}`).toBeGreaterThan(1.5);
    }
    // Straight ears lean away from where they go.
    for (const aim of [1, -1]) {
      const ears = setOff({ x: 1100, y: 0 }, aim, 0)['dangles'].slice(1);
      for (const { front } of ears) expect(front.rotation * aim).toBeLessThan(-0.2);
    }
  });

  it('feet never hide under the body, so it shows that there is no jump left', () => {
    for (let degrees = 0; degrees < 360; degrees += 15) for (const speed of [300, 1100, 2400]) {
      for (const { front } of setOff(towards(degrees, speed), 1, 0)['feet']) expect(front.y, `${degrees}° ${speed}`).toBeGreaterThan(9);
    }
  });

  it('arms reach out as fast at any frame rate, and not at all while time stands still', () => {
    const lengthAfter = (frames: number, dt: number) => {
      const round = room([{ x: 600, y: 300 }]);
      const [player] = round.players;
      Object.assign(player.hook, { phase: 'flying', position: { x: 700, y: 200 } });
      const gummy = new Gummy(SEAT_LOOKS[0], undefined);
      for (let i = 0; i < frames; i++) gummy.update(player, round, new Feelings(0), player.position, dt, false, MOTION);
      return gummy['armLength'];
    };
    expect(lengthAfter(4, 1 / 60)).toBeCloseTo(lengthAfter(16, 1 / 240), 5);
    expect(lengthAfter(4, 1 / 60)).toBeGreaterThan(1.9);
    expect(lengthAfter(100, 0)).toBe(1);
  });

  it('they enjoy being quick through the air, until they are not, or until something matters more', () => {
    const feelings = new Feelings(0);
    const round = room([{ x: 600, y: 300 }]);
    const [player] = round.players;
    const at = (speed: number, grounded = false) => {
      Object.assign(player, { velocity: { x: speed, y: 0 }, grounded });
      feelings.advance(player, 999);
      return feelings.mood(player, round);
    };
    expect([at(800), at(950), at(800), at(650), at(800)]).toEqual(['ready', 'whee', 'whee', 'ready', 'ready']);
    expect(at(1200, true)).toBe('ready');
    expect(at(1200)).toBe('whee');
    feelings.react({ type: 'fire', seat: 0, weapon: 'grenade', position: player.position, aim: player.aim });
    expect(at(1200)).toBe('shout');
    feelings.react({ type: 'hit', seat: 0, by: 1, power: 900, wobble: 0.3, weapon: 'grenade' });
    expect(at(1200)).toBe('ouch');
    for (let i = 0; i < 20; i++) at(1200);
    expect(at(1200)).toBe('panic');
  });
});

describe('the ball', () => {
  it('looks as it did before players got this', () => {
    for (const speed of [0, 700, 900, 1500, 2200, 4000]) for (const degrees of [0, 70, 200]) {
      const velocity = towards(degrees, speed);
      const round = room([{ x: 300, y: 300 }], undefined, 'football');
      const ball: Ball = round.ball = { position: { x: 600, y: 300 }, velocity, radius: 30, spin: 0, servedAt: 0 };
      const view = new BallView('football');
      view.update(ball, round, ball.position, 0, DT, MOTION);
      const long = 0.2 * Math.min(1, Math.max(0, (Math.hypot(velocity.x, velocity.y) - 800) / 1400));
      expect(view.view.scale.x).toBeCloseTo(1 + long, 10);
      expect(view.view.scale.y).toBeCloseTo(1 - long * 0.7, 10);
      expect(view.view.rotation).toBeCloseTo(Math.atan2(velocity.y, velocity.x), 10);
    }
  });
});
