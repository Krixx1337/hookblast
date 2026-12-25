import { vec, type Vec2 } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { block, type Place } from '../sim/arenas/arena';
import { only, room, run } from '../sim/fixtures';
import { rulesOf } from '../sim/rules';
import type { State } from '../sim/state';
import { SPEAR } from '../sim/tuning';
import { mindOf } from './mind';

const GROUND = block('solid', 0, 620, 2000, 50);
/** A bot with a spear on the left, and somebody who just stands there. */
function facing(gap: number, places: readonly Place[] = [GROUND], seed = 1): State {
  const spots: Vec2[] = [vec(500, 605), vec(500 + gap, 605), vec(1900, 605), vec(1950, 605)];
  const round = room(spots, places, 'dry');
  Object.assign(round, { rules: { ...rulesOf({ event: 'dry' }), crates: undefined, loadout: ['spear'] }, setup: { ...round.setup, seed, difficulty: 'hard' } });
  Object.assign(round.players[0], { weapon: 'spear', ammo: SPEAR.shots, driver: { kind: 'bot', bot: 'pip' } });
  for (const player of round.players.slice(1)) player.driver = { kind: 'dummy' };
  Object.assign(mindOf(round, 0), { target: 1, targetUntil: Infinity });
  return round;
}
/** How far wound up its first throws were. */
const throws = (gap: number, places?: readonly Place[]) => [1, 2, 3, 4, 5, 6, 7, 8].flatMap(seed =>
  only(run(facing(gap, places, seed), 150), 'fire').filter(({ seat }) => seat === 0).slice(0, 1).map(({ charge = 0 }) => charge));

describe('a bot with a spear', () => {
  it('taps up close, where winding up takes too long', () => {
    const near = throws(90);
    expect(near.length).toBeGreaterThan(4);
    expect(Math.max(...near)).toBeLessThan(0.2);
  });

  it('winds up for somebody a tap would not reach', () => {
    const far = throws(560);
    expect(far.length).toBeGreaterThan(4);
    expect(Math.min(...far)).toBeGreaterThan(0.5);
  });

  it('throws through tiles at whoever hides behind them, but not at solid walls', () => {
    const behind = (kind: 'brittle' | 'solid') => throws(400, [GROUND, block(kind, 700, 200, 32, 420)]).filter(charge => charge >= 0.5).length;
    expect(behind('brittle')).toBeGreaterThan(4);
    expect(behind('solid')).toBe(0);
  });

  it('does not let it slip while it jumps or takes a hit', () => {
    const round = facing(560);
    for (let i = 0; i < 150 && !round.players[0].charge; i++) run(round, 1);
    expect(round.players[0].charge).toBeGreaterThan(0);
    Object.assign(mindOf(round, 0), { startledUntil: round.tick + 20 });
    expect(only(run(round, 15), 'fire')).toEqual([]);
    expect(round.players[0].charge).toBeGreaterThan(0.2);
  });
});
