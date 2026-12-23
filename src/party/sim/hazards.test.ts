import { vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { createRound } from '.';
import { block, deck } from './arenas/arena';
import { FLOOR, idle, only, room, run, setup, shoot } from './fixtures';
import { createGeyser } from './hazards/geysers';
import { weightRect } from './hazards/weights';
import { flyShot } from './shots';
import type { State } from './state';
import { BOOMERANG, SCATTER, VORTEX, CRATE } from './tuning';
import { equip } from './weapons';

describe('bumpers', () => {
  it('throw a player back who is flying into them, however hard they steer', () => {
    const round = room([vec(400, 500), vec(900, 606)], [FLOOR, block('bumper', 520, 300, 40, 320)]);
    round.players[0].velocity = vec(700, -200);
    const events = run(round, 14, [{ ...idle, move: 1 }]);
    expect(only(events, 'bounce')).toHaveLength(1);
    expect(round.players[0].velocity.x).toBeLessThan(-300);
  });

  it('are a trampoline from above, and return grenades', () => {
    const round = room([vec(300, 500), vec(900, 606)], [FLOOR, block('bumper', 250, 580, 100, 40), block('bumper', 600, 400, 40, 220)]);
    let top = Infinity;
    for (let i = 0; i < 60; i++) {
      run(round, 1);
      if (round.players[0].velocity.y < 0) top = Math.min(top, round.players[0].position.y);
    }
    expect(top).toBeLessThan(400);
    round.shots.push({ id: 99, kind: 'grenade', owner: 0, position: vec(500, 480), velocity: vec(900, 0), age: 0 });
    run(round, 10);
    expect(round.shots[0].velocity.x).toBeLessThan(-600);
  });
});

describe('geysers', () => {
  it('warn first, then break the floor above and launch whoever is there', () => {
    const round = room([vec(300, 386), vec(900, 606)], [FLOOR, ...deck(252, 400, 96)]);
    round.jets = [];
    round.geysers = [createGeyser(round, 300, 620, 420)];
    const events: ReturnType<typeof run> = [];
    while (round.geysers[0].phase !== 'erupting') events.push(...run(round, 1));
    expect(only(events, 'geyser').map(({ phase }) => phase)).toEqual(['warning', 'erupting']);
    expect(only(events, 'break')).toMatchObject([{ by: undefined }]);
    run(round, 8);
    expect(round.players[0].velocity.y).toBeLessThan(-900);
    expect(round.players[1].velocity.y).toBe(0);
  });
});

it('a geyser leaves no crumbs of floor hanging', () => {
  const tile = (x: number) => block('brittle', x, 500, 32, 32);
  const round = room([vec(900, 606)], [FLOOR, tile(268), tile(300), tile(332), tile(364)]);
  round.geysers = [createGeyser(round, 300, 620, 420)];
  while (round.geysers[0].phase !== 'erupting') run(round, 1);
  expect(round.blocks.filter(({ kind, broken }) => kind === 'brittle' && !broken)).toEqual([]);
});

describe('weights', () => {
  function swinging() {
    const round = room([vec(640, 400), vec(900, 606)]);
    const pivot = vec(640, 0);
    round.blocks.push({ kind: 'weight', id: 50, broken: false, pivot, ...weightRect(pivot, 400, 0.5, 64) });
    round.pendulums = [{ block: 50, length: 400, angle: 0.5, spin: 0, swing: 0.5 }];
    return round;
  }

  it('keep swinging as far as they started, also after a blast', () => {
    const round = swinging();
    round.players[0].position = vec(100, 606);
    const widest = (ticks: number) => {
      let angle = 0;
      for (let i = 0; i < ticks; i++) {
        run(round, 1);
        angle = Math.max(angle, Math.abs(round.pendulums[0].angle));
      }
      return angle;
    };
    expect(widest(150)).toBeCloseTo(0.5, 1);
    const weight = round.blocks[1];
    round.shots.push({ id: 99, kind: 'grenade', owner: 1, position: vec(weight.x - 5, weight.y + 32), velocity: vec(600, 0), age: 0 });
    expect(widest(300)).toBeGreaterThan(0.7);
    widest(600);
    expect(widest(300)).toBeCloseTo(0.5, 1);
  });

  it('stop a grenade they swing over in flight', () => {
    const round = room([vec(100, 606), vec(900, 606)], [FLOOR, block('weight', 500, 300, 64, 64)]);
    round.pendulums = [{ block: round.blocks[1].id, length: 1, angle: 0, spin: 0, swing: 0 }];
    const targets: never[] = [];
    const shot = (age: number) => ({ id: 99, kind: 'grenade' as const, owner: 0, position: vec(505, 332), velocity: vec(300, 0), age });
    expect(flyShot(round, shot(30), targets)).toBe(true);
    expect(flyShot(round, shot(0), targets)).toBe(false);
  });

  it('knock a player away and credit whoever sent the weight flying', () => {
    const round = swinging();
    round.pendulums[0].pushedBy = { by: 1, tick: round.tick };
    round.players[0].position = vec(790, 351);
    const events = run(round, 20);
    expect(only(events, 'bounce').length).toBeGreaterThan(0);
    expect(round.players[0].influences[0]).toMatchObject({ by: 1, how: 'blast' });
  });

  it('let a shot out that was fired from inside them', () => {
    const round = swinging();
    const { x, y } = round.blocks[1];
    round.players[0].position = vec(x + 32, y + 32);
    round.players[0].hookedTo = 50;
    run(round, 6, [{ ...shoot, aim: vec(0, -1) }]);
    expect(round.shots).toHaveLength(1);
  });

  it('carry a hooked player', () => {
    const round = swinging();
    round.players[0].position = vec(830, 600);
    const { x, y } = round.blocks[1];
    run(round, 8, [{ ...idle, hook: true, aim: vec(x + 32 - 830, y + 32 - 600) }]);
    const { hook, hookedTo } = round.players[0];
    expect(hookedTo).toBe(50);
    const offset = hook.position.x - round.blocks[1].x;
    run(round, 30, [{ ...idle, hook: true }]);
    expect(round.players[0].hook.position.x - round.blocks[1].x).toBeCloseTo(offset, 6);
  });
});

describe('crate weapons', () => {
  it('scatter shoves a close rival hard, misses a far one, and kicks the shooter back', () => {
    const speeds = [80, 400].map(distance => {
      const round = room([vec(300, 606), vec(300 + distance, 606)]);
      run(round, 1);
      equip(round.players[0], 'scatter');
      run(round, 1, [shoot]);
      expect(round.players[0].velocity.x).toBeLessThan(-500);
      return round.players[1].velocity.x;
    });
    expect(speeds[0]).toBeGreaterThan(550);
    expect(speeds[1]).toBe(0);
  });

  it('runs out and goes back to grenades', () => {
    const round = room([vec(300, 606), vec(900, 606)]);
    equip(round.players[0], 'scatter');
    const events = run(round, SCATTER.reload * 2 + 1, [{ ...shoot, aim: vec(0, -1) }]);
    expect(only(events, 'fire').map(({ weapon }) => weapon)).toEqual(['scatter', 'scatter', 'grenade']);
  });

  it('fired down while falling, scatter always lifts', () => {
    const round = room([vec(300, 200), vec(900, 606)]);
    equip(round.players[0], 'scatter');
    round.players[0].velocity.y = 900;
    run(round, 1, [{ ...shoot, aim: vec(0, 1) }]);
    expect(round.players[0].velocity.y).toBeLessThan(-650);
  });

  it('vortex drags a rival in and then throws them out', () => {
    const round = room([vec(300, 300), vec(700, 606)]);
    round.shots.push({ id: 99, kind: 'vortex', owner: 0, position: vec(560, 560), velocity: vec(0, 700), age: 0 });
    const events = run(round, 40);
    expect(only(events, 'vortex')).toMatchObject([{ action: 'open' }]);
    expect(round.players[1].position.x).toBeLessThan(640);
    const after = run(round, VORTEX.openTicks);
    expect(only(after, 'vortex')).toMatchObject([{ action: 'pop' }]);
    expect(only(after, 'hit').filter(({ weapon, seat }) => weapon === 'vortex' && seat === 1)).toHaveLength(1);
  });

  it('hammer delivers a one-hit bonk up close, lunges forward, deflects shots, and runs out', () => {
    const round = room([vec(300, 606), vec(390, 606), vec(600, 606)]);
    run(round, 1);
    equip(round.players[0], 'hammer');
    round.shots.push({ id: 99, kind: 'grenade', owner: 1, position: vec(370, 540), velocity: vec(-600, 0), age: 0 });
    const events = run(round, 1, [shoot]);
    expect(only(events, 'hit').filter(({ weapon, seat }) => weapon === 'hammer' && seat === 1)).toHaveLength(1);
    // A shove for a fresh rival, not a launch across the map.
    expect(round.players[1].velocity.x).toBeGreaterThan(550);
    expect(round.players[1].velocity.x).toBeLessThan(900);
    expect(round.players[2].velocity.x).toBe(0);
    expect(round.players[0].velocity.x).toBeGreaterThan(250);
    expect(round.shots.find(({ id }) => id === 99)).toMatchObject({ owner: 0 });
    const after = run(round, 34, [shoot]);
    expect(only(after, 'fire').map(({ weapon }) => weapon)).toEqual(['hammer']);
    expect(round.players[0].weapon).toBe('grenade');
  });

  it('boomerang flies out, curves back toward a moving owner, hits harder on return, and is caught', () => {
    const round = room([vec(300, 606), vec(1400, 606)]);
    equip(round.players[0], 'boomerang');
    run(round, 1, [shoot]);
    run(round, 10);
    expect(round.shots).toHaveLength(1);
    expect(round.shots[0].kind).toBe('boomerang');
    expect(round.shots[0].returning).toBeFalsy();
    expect(round.shots[0].position.x).toBeGreaterThan(450);

    // Move the owner up and right so the returning boomerang has to curve toward them.
    round.players[0].position = vec(420, 460);
    round.players[0].velocity = vec(0, 0);
    run(round, BOOMERANG.turnAt);
    expect(round.shots).toHaveLength(1);
    expect(round.shots[0].returning).toBe(true);
    expect(round.shots[0].velocity.y).toBeLessThan(-100);

    // Keep owner hovering at that spot until the boomerang is caught cleanly.
    for (let i = 0; i < 40 && round.shots.length; i++) {
      round.players[0].position = vec(420, 460);
      round.players[0].velocity = vec(0, 0);
      run(round, 1);
    }
    expect(round.shots).toHaveLength(0);

    // Compare outbound vs returning hit power.
    const outRound = room([vec(300, 606), vec(480, 606)]);
    equip(outRound.players[0], 'boomerang');
    let outHit;
    for (let i = 0; i < 15 && !outHit; i++) {
      const ev = run(outRound, 1, i === 0 ? [shoot] : []);
      outHit = only(ev, 'hit').find(({ weapon, seat }) => weapon === 'boomerang' && seat === 1);
    }
    expect(outHit).toBeDefined();
    expect(outRound.shots[0]?.returning).toBe(true);

    const retRound = room([vec(300, 606), vec(480, 606)]);
    retRound.shots.push({
      id: 99, kind: 'boomerang', owner: 0, position: vec(620, 606), velocity: vec(-BOOMERANG.returnSpeed, 0),
      age: BOOMERANG.turnAt + 4, returning: true,
    });
    const retEvents = run(retRound, 15);
    const retHit = only(retEvents, 'hit').find(({ weapon, seat }) => weapon === 'boomerang' && seat === 1)!;
    expect(retHit).toBeDefined();
    expect(retHit.power).toBeGreaterThan(outHit!.power * 1.5);
    expect(retRound.shots).toHaveLength(0);
  });

  it('come from crates that float down and sink when missed', () => {
    const round = createRound(setup('dry', 'raft', 3)) as State;
    round.players.forEach(player => { player.position = vec(420 + player.seat * 30, 786); });
    run(round, round.startsAt + CRATE.calm - 1);
    expect(round.crates).toHaveLength(0);
    const events = run(round, 340);
    const id = only(events, 'crate')[0].id;
    expect(only(events, 'crate').filter(crate => crate.id === id).map(({ action }) => action)).toEqual(['drop', 'land']);
    const crate = round.crates.find(candidate => candidate.id === id)!;
    round.players[0].position = vec(crate.position.x, crate.position.y - 20);
    expect(only(run(round, 1), 'pickup')).toEqual([{ type: 'pickup', seat: 0, weapon: crate.weapon }]);
    expect(round.players[0]).toMatchObject({ weapon: crate.weapon });
  });
});
