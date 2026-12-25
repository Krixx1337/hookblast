import { vec } from '@hookblast/physics';
import { expect, it } from 'vitest';
import { block } from './arenas/arena';
import type { Disc } from './boomerangs';
import { hitPower } from './combat';
import { FLOOR, idle, only, room, run, shoot } from './fixtures';
import { MODS } from './mods';
import { changed, PARTY, physicsAt } from './physics';
import { BOOMERANG, KICK, LASER, SPEAR, TILE } from './tuning';
import { equip } from './weapons';

it.each([undefined, 'freeze'] as const)('a %s grenade keeps its kit when a hammer sends it back', mod => {
  const round = room([vec(700, 606), vec(500, 606), vec(1400, 606)]);
  Object.assign(round, { rules: { ...round.rules, crates: { ...round.rules.crates!, shots: 1 } } });
  const [thrower, defender, other] = round.players;
  round.crates.push({ id: round.nextId++, weapon: 'grenade', mod, position: vec(700, 600), falling: false });
  const pickup = only(run(round, 1), 'pickup');
  expect(pickup).toMatchObject([{ seat: 0, weapon: 'grenade' }]);
  expect(pickup[0].mod).toBe(mod);
  expect(other.mod).toBeUndefined();
  expect(thrower.ammo).toBe(1);

  run(round, 2, [{ ...shoot, aim: vec(-1, 0) }]);
  expect(round.shots).toMatchObject([{ owner: 0, kind: 'grenade' }]);
  expect(round.shots[0].mod).toBe(mod);
  expect(thrower.mod).toBeUndefined();
  // Give the defender the opposite modifier. The projectile keeps what it launched with.
  equip(defender, 'hammer', mod ? undefined : 'freeze');
  const events = [...run(round, 1, [idle, shoot]), ...run(round, 10)];
  expect(only(events, 'blast')).toMatchObject([{ owner: 1, weapon: 'grenade' }]);
  expect(only(events, 'hit')).toEqual(expect.arrayContaining([expect.objectContaining({ seat: 0, by: 1, weapon: 'grenade' })]));
  expect(only(events, 'freeze')).toMatchObject(mod ? [{ seat: 0, by: 1 }] : []);
});

it('freezes the thrower when their disc is parried by a plain boomerang', () => {
  const round = room([vec(500, 606), vec(1100, 606), vec(100, 606)]);
  const [defender, thrower] = round.players;
  equip(defender, 'boomerang');
  equip(thrower, 'boomerang');
  thrower.hand = 0;
  const disc: Disc = {
    id: round.nextId++, kind: 'boomerang', owner: 1, mod: 'freeze', position: vec(760, 606), velocity: vec(-1300, 0),
    age: 5, charge: 1, turnAt: 60, bounces: 0, struck: [],
  };
  round.shots.push(disc);
  Object.assign(defender, { charge: 0, woundAt: round.tick, trigger: 'down' });
  expect(only(run(round, 12), 'boomerang')).toMatchObject([{ action: 'parry', seat: 0 }]);
  expect(disc).toMatchObject({ owner: 1, sentBy: 0, mod: 'freeze' });
  expect(only(run(round, 40), 'freeze')).toMatchObject([{ seat: 1, by: 0 }]);
});

it('applies a kit after round, spell and area physics when firing', () => {
  const round = room([vec(500, 606), vec(1300, 606)], [FLOOR], 'playground');
  const [player] = round.players;
  Object.assign(round, { physics: changed(PARTY, { hammer: { lunge: 230, reload: 90 } }) });
  round.spell = { change: { hammer: { reload: 60 } }, from: round.tick, until: round.tick + 10 };
  round.areas = [{ id: round.nextId++, ...player.position, radius: 100, change: { hammer: { reload: 40 } } }];
  equip(player, 'hammer', 'quick');

  const quick = MODS.quick.change!.hammer!.reload;
  expect(physicsAt(round, player.position).hammer.reload).toBe(40);
  expect(physicsAt(round, player.position, 'quick').hammer).toMatchObject({ lunge: 230, reload: quick });
  run(round, 1, [shoot]);
  expect(player.reload).toBe(quick);
});

it.each([['fuse', 600, 900], ['dry', 780, 1350]] as const)('a strong hammer hits half as hard again as the usual one in %s', (event, base, gain) => {
  const round = room([vec(500, 606), vec(560, 606)], [FLOOR], event);
  for (const wobble of [0, 1]) {
    const victim = { ...round.players[1], wobble };
    expect(hitPower(round, victim, 'hammer')).toBeCloseTo(base + gain * wobble);
    expect(hitPower(round, victim, 'hammer', 'strong')).toBeCloseTo(1.5 * (base + gain * wobble));
  }
});

it('uses the laser reach at the firing spot', () => {
  const position = vec(500, 606);
  const round = room([position, vec(800, 606)], [FLOOR], 'playground');
  round.areas = [{ id: round.nextId++, ...position, radius: 40, change: { laser: { reach: 100 } } }];
  equip(round.players[0], 'laser');

  const events = run(round, 1, [shoot]);
  expect(only(events, 'beam')).toMatchObject([{ points: [position, vec(600, 606)] }]);
  expect(only(events, 'hit')).toEqual([]);
});

it('kick adds recoil opposite aim for all weapons and skips hammer lunge', () => {
  for (const weapon of ['grenade', 'hammer', 'laser'] as const) {
    const round = room([vec(500, 606), vec(1300, 606)], [FLOOR], 'playground');
    const [player] = round.players;
    equip(player, weapon, 'kick');
    player.kitUntil = Infinity;
    run(round, 1, [{ ...shoot, aim: vec(1, 0) }]);
    expect(player.velocity.x).toBeLessThan(-KICK[weapon] * 0.5);
  }
  const round = room([vec(500, 606), vec(1300, 606)], [FLOOR], 'playground');
  const [player] = round.players;
  equip(player, 'spear', 'kick');
  player.kitUntil = Infinity;
  run(round, 10, [{ ...shoot, aim: vec(1, 0) }]);
  run(round, 1, [{ ...idle, aim: vec(1, 0) }]);
  expect(player.velocity.x).toBeLessThan(-KICK.spear * 0.5);
});

it('bounce grenade ricochets once off terrain and explodes on the second hit, but explodes directly on rivals', () => {
  const wall = block('solid', 640, 400, TILE, 220);
  const round = room([vec(500, 560), vec(1300, 606)], [FLOOR, wall], 'playground');
  equip(round.players[0], 'grenade', 'bounce');
  round.players[0].kitUntil = Infinity;
  run(round, 1, [{ ...shoot, aim: vec(1, -0.3) }]);
  expect(round.shots[0].bounces).toBe(1);
  const first = run(round, 10);
  expect(only(first, 'bounce').length).toBeGreaterThanOrEqual(1);
  expect(only(first, 'blast')).toEqual([]);
  expect(round.shots[0].bounces).toBe(0);
  expect(round.shots[0].velocity.x).toBeLessThan(0);

  // Direct hit on a rival still explodes immediately without bouncing.
  const direct = room([vec(500, 606), vec(580, 606)], [FLOOR], 'playground');
  equip(direct.players[0], 'grenade', 'bounce');
  direct.players[0].kitUntil = Infinity;
  const hitEvents = [...run(direct, 1, [{ ...shoot, aim: vec(1, 0) }]), ...run(direct, 10)];
  expect(only(hitEvents, 'bounce')).toEqual([]);
  expect(only(hitEvents, 'blast').length).toBe(1);
});

it('bounce spear ricochets once off terrain before sticking', () => {
  const wall = block('solid', 640, 400, TILE, 220);
  const round = room([vec(500, 560), vec(1300, 606)], [FLOOR, wall], 'playground');
  equip(round.players[0], 'spear', 'bounce');
  round.players[0].kitUntil = Infinity;
  run(round, 25, [{ ...shoot, aim: vec(1, -0.2) }]);
  run(round, 1, [{ ...idle, aim: vec(1, -0.2) }]);
  expect(round.shots[0].bounces).toBe(1);
  const events = run(round, 10);
  expect(only(events, 'bounce').length).toBeGreaterThanOrEqual(1);
  expect(only(events, 'lodge')).toEqual([]);
  expect(round.shots[0].bounces).toBe(0);
  expect(round.shots[0].velocity.x).toBeLessThan(0);
});

it('bounce laser gets +2 bounces', () => {
  const round = room([vec(500, 606), vec(1300, 606)], [FLOOR], 'playground');
  expect(physicsAt(round, vec(500, 606), 'bounce').laser.bounces).toBe(LASER.bounces + 2);
});

it('pull inverts knockback on rivals while keeping grenade self-blast outward', () => {
  // Hammer pull yanks rival toward attacker (left).
  const round = room([vec(500, 606), vec(580, 606)], [FLOOR], 'playground');
  equip(round.players[0], 'hammer', 'pull');
  round.players[0].kitUntil = Infinity;
  run(round, 1, [{ ...shoot, aim: vec(1, 0) }]);
  expect(round.players[1].velocity.x).toBeLessThan(0);

  // Grenade pull yanks rival inward, but self-blast still pushes shooter up when shooting feet.
  const selfRound = room([vec(500, 606), vec(1300, 606)], [FLOOR], 'playground');
  equip(selfRound.players[0], 'grenade', 'pull');
  selfRound.players[0].kitUntil = Infinity;
  run(selfRound, 1, [{ ...shoot, aim: vec(0, 1) }]);
  run(selfRound, 6);
  expect(selfRound.players[0].velocity.y).toBeLessThan(-100);
});

it('freeze spear freezes rivals and quick spear/boomerang wind up and reload faster', () => {
  const round = room([vec(500, 606), vec(590, 606)], [FLOOR], 'playground');
  equip(round.players[0], 'spear', 'freeze');
  round.players[0].kitUntil = Infinity;
  run(round, 20, [{ ...shoot, aim: vec(1, 0) }]);
  const events = [...run(round, 1, [{ ...idle, aim: vec(1, 0) }]), ...run(round, 15)];
  expect(only(events, 'freeze')).toMatchObject([{ seat: 1, by: 0 }]);

  expect(physicsAt(round, vec(500, 606), 'quick').spear.reload).toBe(Math.round(SPEAR.reload * 0.65));
  expect(physicsAt(round, vec(500, 606), 'quick').spear.windUp).toBe(Math.round(SPEAR.windUp * 0.65));

  const boom = room([vec(500, 606), vec(1300, 606)], [FLOOR], 'playground');
  equip(boom.players[0], 'boomerang', 'quick');
  boom.players[0].kitUntil = Infinity;
  run(boom, 12, [{ ...shoot, aim: vec(1, 0) }]);
  run(boom, 1, [{ ...idle, aim: vec(1, 0) }]);
  expect(boom.players[0].reload).toBe(Math.round(BOOMERANG.reload * 0.65));
});
