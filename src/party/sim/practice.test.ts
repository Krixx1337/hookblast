import { vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { FLOOR, idle, only, room, run, shoot } from './fixtures';
import { MODS } from './mods';
import { pickKit, startAgain } from './practice';
import type { Kit, ModId } from './types';
import { WEAPONS } from './weapons';

const KITS = (Object.keys(WEAPONS) as Kit['weapon'][]).flatMap((weapon): Kit[] =>
  [{ weapon }, ...(Object.keys(MODS) as ModId[]).filter(mod => MODS[mod].weapons.includes(weapon)).map(mod => ({ weapon, mod }))]);
const yard = () => room([vec(200, 606), vec(300, 606)], [FLOOR], 'playground');
/** Pressed and let go, again and again: every weapon goes off with that. */
const press = (round: ReturnType<typeof yard>, times: number) =>
  Array.from({ length: times }, () => run(round, 4, [{ ...shoot, aim: vec(1, -0.05) }]).concat(run(round, 40, [idle]))).flat();

describe('picking a kit', () => {
  it.each(KITS)('$weapon $mod is in hand at once, goes off and never runs out', kit => {
    const round = yard();
    pickKit(round, 0, kit);
    expect(round.players[0]).toMatchObject({ ...kit, own: kit, ammo: Infinity, cooldown: 0 });
    const events = press(round, 8);
    expect(events.filter(({ type }) => type === 'fire' || type === 'slash').length).toBeGreaterThan(3);
    expect(round.players[0]).toMatchObject({ ...kit, ammo: Infinity });
  });

  it('leaves everybody else alone', () => {
    const round = yard();
    pickKit(round, 0, { weapon: 'laser' });
    expect(round.players[1]).toMatchObject({ weapon: 'grenade', own: { weapon: 'grenade' } });
  });

  it('takes the boomerang that is out there along, and hands out a new one', () => {
    const round = yard();
    pickKit(round, 0, { weapon: 'boomerang' });
    run(round, 30, [{ ...shoot, aim: vec(1, -0.5) }]);
    run(round, 5, [{ ...idle, aim: vec(1, -0.5) }]);
    expect(round.shots).toHaveLength(1);
    pickKit(round, 0, { weapon: 'boomerang', mod: 'triple' });
    expect(round.shots).toEqual([]);
    expect(round.players[0]).toMatchObject({ hand: 1, mod: 'triple' });
  });

  it('does not wind up a throw with the press for the old weapon', () => {
    const round = yard();
    run(round, 2, [shoot]);
    pickKit(round, 0, { weapon: 'boomerang' });
    run(round, 30, [shoot]);
    expect(round.players[0].charge).toBeUndefined();
    run(round, 1, [idle]);
    run(round, 30, [shoot]);
    expect(round.players[0].charge).toBeGreaterThan(0);
  });

  it('stays after falling in and after starting over', () => {
    const round = yard();
    pickKit(round, 0, { weapon: 'hammer', mod: 'big' });
    round.players[0].position = vec(200, 900);
    expect(only(run(round, 1), 'splash')).toHaveLength(1);
    expect(round.players[0]).toMatchObject({ weapon: 'hammer', mod: 'big' });
    startAgain(round);
    run(round, 1);
    expect(round.players[0]).toMatchObject({ weapon: 'hammer', mod: 'big', ammo: Infinity });
  });
});

it('starting over puts everybody back, unhurt, and clears what is in the air', () => {
  const round = yard();
  press(round, 4);
  run(round, 2, [{ ...shoot, aim: vec(1, -1), hook: true }]);
  expect(round.players[1].wobble).toBeGreaterThan(0);
  expect(round.shots).not.toEqual([]);
  startAgain(round);
  run(round, 1);
  expect(round.shots).toEqual([]);
  round.players.forEach(({ position, wobble, hook, heldBy, holding }, seat) => {
    expect(Math.hypot(position.x - round.spawns[seat].x, position.y - round.spawns[seat].y)).toBeLessThan(2);
    expect({ wobble, phase: hook.phase, heldBy, holding }).toEqual({ wobble: 0, phase: 'idle', heldBy: undefined, holding: undefined });
  });
});
