import { vec } from '@hookblast/physics';
import { expect, it } from 'vitest';
import type { Disc } from './boomerangs';
import { hitPower } from './combat';
import { FLOOR, idle, only, room, run, shoot } from './fixtures';
import { MODS } from './mods';
import { changed, PARTY, physicsAt } from './physics';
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
