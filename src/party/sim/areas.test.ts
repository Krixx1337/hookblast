import { distance, vec } from '@hookblast/physics';
import { expect, it } from 'vitest';
import { ARENAS, aimAt, coast, createRound, traceShot } from '.';
import { mirror } from './arenas/arena';
import { room, run, setup, shoot } from './fixtures';
import { PARTY, physicsAt } from './physics';
import { DT, LOW_GRAVITY, TILE } from './tuning';

const WITH_AREAS = new Set(['playground', 'moonpool', 'pinpitch', 'atoll', 'gallery']);

it('builds the bubble in the playground and mirrors areas along with the layout', () => {
  for (const { id } of ARENAS) {
    const round = createRound(setup('playground', id));
    if (!WITH_AREAS.has(id)) expect(round.areas).toEqual([]);
    else if (id === 'playground') {
      expect(round.areas).toEqual([{ id: expect.any(Number), x: 157 * 32, y: 32 * 32, radius: 210, change: LOW_GRAVITY }]);
      const { id: areaId, ...area } = round.areas[0];
      expect(round.blocks.some(({ id }) => id === areaId)).toBe(false);
      expect(mirror({ blocks: [], spawns: [], areas: [area] }, { cols: 60 }).areas).toEqual([{ ...area, x: 60 * TILE - area.x }]);
    } else {
      for (const area of round.areas) {
        expect(round.blocks.some(({ id }) => id === area.id)).toBe(false);
      }
    }
  }
});

it('layers round, spell and local changes without changing the base', () => {
  const round = createRound({ ...setup('dry', 'raft'), rules: { physics: { grenade: { reload: 47 } } } });
  round.areas = [
    { id: 1, x: 100, y: 100, radius: 60, change: { move: { gravity: 300 } } },
    { id: 2, x: 200, y: 100, radius: 60, change: { move: { gravity: 700 }, blast: { self: 211 } } },
  ];
  round.spell = { change: { move: { gravity: 900 }, grenade: { gravity: 990 } }, from: 30, until: 40 };
  round.tick = 30;
  const mixed = physicsAt(round, vec(150, 100));
  expect(mixed).toMatchObject({ move: { gravity: 700 }, grenade: { gravity: 990, reload: 47 }, blast: { self: 211 } });
  expect(physicsAt(round, vec(150, 105))).toBe(mixed);
  expect(physicsAt(round, vec(100, 160)).move.gravity).toBe(300);
  expect(physicsAt(round, vec(101, 160)).move.gravity).toBe(900);
  round.tick = 40;
  expect(physicsAt(round, vec(100, 160)).grenade.gravity).toBe(PARTY.grenade.gravity);
  expect(physicsAt(round, vec(0, 0))).toBe(round.physics);
  expect(round.physics.move.gravity).toBe(PARTY.move.gravity);
});

it('changes gravity on the tick after a player crosses the rim', () => {
  const round = room([vec(500, 198), vec(900, 198)], []);
  round.areas = [{ id: round.nextId++, x: 500, y: 300, radius: 100, change: LOW_GRAVITY }];
  const [player] = round.players;
  player.velocity.y = 180;
  run(round, 1);
  expect(player.position.y).toBeGreaterThan(200);
  expect(player.velocity.y).toBeCloseTo(180 + PARTY.move.gravity * DT);
  const crossed = player.velocity.y;
  run(round, 1);
  expect(player.velocity.y).toBeCloseTo(crossed + LOW_GRAVITY.move.gravity * DT);
});

it('predicts a falling player who enters and leaves the area', () => {
  const round = room([vec(500, 150), vec(900, 606)]);
  const [player] = round.players;
  player.velocity.y = 550;
  const usual = coast(round, player, 30);
  round.areas = [{ id: round.nextId++, x: 500, y: 300, radius: 100, change: LOW_GRAVITY }];
  const guess = coast(round, player, 30);
  expect(guess.y).toBeGreaterThan(400);
  expect(guess.y).toBeLessThan(usual.y - 20);
  run(round, 30);
  expect(distance(guess, player.position)).toBeLessThan(8);
});

it('adjusts grenade aim when they spend part of the flight inside the area', () => {
  const from = vec(300, 280);
  const target = vec(900, 280);
  const round = room([from, target], []);
  const usual = aimAt(round, from, target)!;
  expect(traceShot(round, 0, usual).hits).toBe(1);
  round.areas = [{ id: round.nextId++, x: 610, y: 245, radius: 190, change: LOW_GRAVITY }];
  expect(traceShot(round, 0, usual).hits).toBeUndefined();
  expect(traceShot(round, 0, aimAt(round, from, target)!).hits).toBe(1);
});

it('aims a grenade in a straight line in a zero-gravity area', () => {
  const from = vec(300, 280);
  const target = vec(500, 220);
  const round = room([from, target], []);
  round.areas = [{ id: round.nextId++, x: 400, y: 250, radius: 150, change: { grenade: { gravity: 0 } } }];
  expect(traceShot(round, 0, aimAt(round, from, target)!).hits).toBe(1);
});

it('traces a shot on the firing tick, through a spell ending and across the rim', () => {
  const round = room([vec(500, 300), vec(1500, 300)], []);
  round.areas = [{ id: round.nextId++, x: 570, y: 300, radius: 25, change: LOW_GRAVITY }];
  round.spell = { change: { grenade: { gravity: 0 } }, from: round.tick + 1, until: round.tick + 2 };
  const trace = traceShot({ ...round, tick: round.tick + 1 }, 0, shoot.aim, 'grenade', 9);
  for (let tick = 1; tick <= trace.ticks; tick++) {
    run(round, 1, tick === 1 ? [shoot] : []);
    expect(distance(round.shots[0].position, trace.path[tick])).toBeLessThan(1e-8);
  }
});

it.each(['start', 'end'])('leads a falling player through a spell about to %s', phase => {
  const round = room([vec(500, 150), vec(900, 606)]);
  const tick = round.tick + 1;
  const starts = phase === 'start';
  round.spell = { change: LOW_GRAVITY, from: starts ? tick + 5 : tick, until: starts ? tick + 60 : tick + 5 };
  const [player] = round.players;
  const view = { ...round, tick };
  const fixed = { ...view, spell: starts ? undefined : { ...round.spell, until: tick + 60 } };
  const guess = coast(view, player, 30);
  expect(distance(guess, coast(fixed, player, 30))).toBeGreaterThan(30);
  run(round, 30);
  expect(distance(guess, player.position)).toBeLessThan(8);
});

it.each(['start', 'end'])('adjusts grenade aim when a spell will %s mid-flight', phase => {
  const from = vec(300, 280);
  const target = vec(900, 280);
  const round = room([from, target], []);
  const { tick } = round;
  const starts = phase === 'start';
  round.spell = { change: LOW_GRAVITY, from: starts ? tick + 5 : tick, until: starts ? tick + 150 : tick + 5 };
  const fixed = { ...round, spell: starts ? undefined : { ...round.spell, until: tick + 150 } };
  expect(traceShot(round, 0, aimAt(fixed, from, target)!).hits).toBeUndefined();
  expect(traceShot(round, 0, aimAt(round, from, target)!).hits).toBe(1);
});

it('uses the shot radius on the tick a spell makes it larger', () => {
  const round = room([vec(500, 300), vec(615, 360)], []);
  expect(traceShot(round, 0, shoot.aim).hits).toBeUndefined();
  round.spell = { change: { grenade: { radius: 45 } }, from: round.tick + 3, until: round.tick + 5 };
  expect(traceShot(round, 0, shoot.aim)).toMatchObject({ hits: 1, ticks: 4 });
});

it('traces past the launch lifetime when it increases in flight', () => {
  const round = room([vec(500, 300), vec(900, 400)], []);
  round.spell = { change: { grenade: { life: 4 } }, from: round.tick, until: round.tick + 2 };
  const short = traceShot(round, 0, shoot.aim, 'grenade', 4);
  expect(short.ticks).toBe(4);
  expect(short.hits).toBeUndefined();
  const trace = traceShot(round, 0, shoot.aim);
  expect(trace.hits).toBe(1);
  expect(trace.ticks).toBeGreaterThan(4);
});

it('bounds predictions when a requested time or shot life is infinite', () => {
  const round = room([vec(500, 300), vec(900, 600)], []);
  round.areas = [{ id: round.nextId++, x: 500, y: 300, radius: 100, change: LOW_GRAVITY }];
  round.spell = { change: { grenade: { life: Infinity, gravity: 0 } }, from: round.tick, until: Infinity };
  round.water = undefined;
  const [player] = round.players;
  expect(coast(round, player, Infinity)).toEqual(coast(round, player, 240));
  expect(traceShot(round, 0, shoot.aim).ticks).toBe(240);
});
