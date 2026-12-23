import { distance, vec, type Vec2 } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { traceShot } from '.';
import { block } from './arenas/arena';
import { traceBeam } from './beam';
import { explode } from './combat';
import { FLOOR, idle, only, room, run, shoot } from './fixtures';
import { GRENADE, TUNING } from './tuning';
import { equip } from './weapons';

const HERE = vec(500, 300);

/** Fire once in mid-air at a rival, given as an offset, and see where it goes off and who flies where. */
function fire(offset: Vec2, aim: Vec2, speed = 0) {
  const round = room([HERE, vec(HERE.x + offset.x, HERE.y + offset.y), vec(1800, 606)]);
  const [shooter, rival] = round.players;
  shooter.velocity.x = speed;
  const trace = traceShot(round, 0, aim);
  const events = run(round, 1, [{ ...shoot, aim, move: Math.sign(speed) }]);
  const [blast] = only(events, 'blast');
  return { round, trace, blast, shooter, rival, hits: only(events, 'hit') };
}

describe('a grenade', () => {
  it.each([[33, true], [35, false]])('that passes a rival at %i px: hit %s', (gap, hit) => {
    const round = room([vec(100, 606), vec(900, 300)], []);
    // No gravity to speak of within a tick, so it flies level.
    round.shots.push({ id: 99, kind: 'grenade', owner: 0, position: vec(895, 300 - gap), velocity: vec(1000, 0), age: 5 });
    const [blast] = only(run(round, 1), 'blast');
    expect(!!blast).toBe(hit);
    // Next to them, not where it first came near.
    if (blast) expect(Math.abs(blast.position.x - 900)).toBeLessThan(0.5);
  });

  it.each([28, 33])('goes off ahead of the shooter with a rival %i px in front, and throws both apart', gap => {
    const { blast, trace, shooter, rival } = fire(vec(gap, 0), vec(1, 0));
    expect(blast.position.x - HERE.x).toBeCloseTo(gap, 0);
    expect(Math.abs(blast.position.y - HERE.y)).toBeLessThan(1);
    expect(shooter.velocity.x).toBeLessThan(-500);
    expect(Math.abs(shooter.velocity.y)).toBeLessThan(100);
    expect(rival.velocity.x).toBeGreaterThan(350);
    expect(trace).toMatchObject({ hits: 1, ticks: 1 });
    // Bodies this close nudge each other a little, which the trace leaves out.
    expect(distance(trace.position, blast.position)).toBeLessThan(0.01);
  });

  it.each([-28, -33])('fired with a rival %i px behind flies on', gap => {
    const { blast, trace, shooter, round } = fire(vec(gap, 0), vec(1, 0));
    expect(blast).toBeUndefined();
    expect(round.shots).toHaveLength(1);
    // Only what two bodies this close do to each other.
    const still = room([HERE, vec(HERE.x + gap, HERE.y), vec(1800, 606)]);
    run(still, 1);
    expect(shooter.velocity).toEqual(still.players[0].velocity);
    expect(trace.hits).toBeUndefined();
  });

  it.each([28, 33])('fired level flies on under a rival %i px above, and fired up throws the shooter down', gap => {
    expect(fire(vec(0, -gap), vec(1, 0)).blast).toBeUndefined();
    const { blast, shooter, rival } = fire(vec(0, -gap), vec(0, -1));
    expect(HERE.y - blast.position.y).toBeCloseTo(gap, 0);
    expect(shooter.velocity.y).toBeGreaterThan(500);
    expect(rival.velocity.y).toBeLessThan(-350);
  });

  it.each([600, -600])('throws a shooter who runs at %i px/s back as well', speed => {
    const { blast, shooter } = fire(vec(33, 0), vec(1, 0), speed);
    expect(blast.position.x - shooter.position.x).toBeGreaterThan(15);
    expect(shooter.velocity.x - speed).toBeLessThan(-450);
    expect(Math.abs(shooter.velocity.y)).toBeLessThan(100);
  });

  it('at your feet hits the floor and sends you up, rival next to you or not', () => {
    for (const beside of [200, 30]) {
      const round = room([vec(500, 606), vec(500 + beside, 606)]);
      const [blast] = only(run(round, 1, [{ ...shoot, aim: vec(0, 1) }]), 'blast');
      expect(blast.position.x).toBeCloseTo(500);
      expect(blast.position.y).toBeCloseTo(620);
      expect(round.players[0].velocity.y).toBeLessThan(-550);
    }
  });

  it('lets two who shoot each other at once both hit', () => {
    const round = room([HERE, vec(530, 300)]);
    const events = run(round, 1, [shoot, { ...shoot, aim: vec(-1, 0) }]);
    expect(only(events, 'blast').map(({ owner }) => owner)).toEqual([0, 1]);
    const [left, right] = round.players;
    expect(left.velocity.x).toBeLessThan(-800);
    expect(right.velocity.x).toBeCloseTo(-left.velocity.x, 0);
  });

  it('goes off at a wall in front of the hand, not behind it', () => {
    const round = room([vec(500, 300), vec(565, 300)], [FLOOR, block('solid', 515, 200, 32, 200)]);
    const [blast] = only(run(round, 1, [shoot]), 'blast');
    expect(blast.position).toMatchObject({ x: 515, y: 300 });
    expect(round.players[0].velocity.x).toBeLessThan(-500);
  });

  it('still touches a ball where it did', () => {
    const round = room([vec(400, 500), vec(1200, 906), vec(1300, 906), vec(1500, 906)], [FLOOR], 'football');
    Object.assign(round.ball!, { position: vec(454, 500), velocity: vec(), servedAt: 0 });
    const [blast] = only(run(round, 1, [shoot]), 'blast');
    expect(454 - blast.position.x).toBeCloseTo(46, 0);
  });
});

describe('the blast', () => {
  /** Speed a blast this far to the left of the middle of a body gives it. */
  const push = (gap: number, owner: number) => {
    const round = room([HERE, vec(1800, 606)], []);
    explode(round, vec(HERE.x - gap, HERE.y), owner, 'grenade');
    return round.players[0].velocity.x;
  };

  it('throws its owner at 600 px/s from up to 48 px away, and not at all from 135', () => {
    for (const gap of [14, 47]) expect(push(gap, 0)).toBeCloseTo(600);
    expect(push(91.5, 0)).toBeCloseTo(300);
    expect(push(135, 0)).toBe(0);
    expect(push(134, 1)).toBeGreaterThan(0);
    expect(push(135, 1)).toBe(0);
  });

  it.each([0, 0.5, 2])('leaves full steering before the same rival can shoot again, at %f wobble', wobble => {
    const round = room([vec(400, -100), vec(500, -100)], []);
    const [, victim] = round.players;
    victim.wobble = wobble;
    while (!victim.tumble) run(round, 1, [shoot]);
    run(round, GRENADE.reload - 1);
    expect(round.players[0].cooldown).toBeLessThanOrEqual(1);
    expect(victim.out).toBeUndefined();
    expect(victim.tumble).toBe(0);
    victim.velocity.x = 0;
    run(round, 1, [idle, { ...idle, move: -1 }]);
    expect(victim.velocity.x).toBeCloseTo(-TUNING.airControlAcceleration / 60, 0);
  });
});

describe('a laser', () => {
  const beam = (rival: Vec2, places = [FLOOR], aim = vec(1, 0)) => {
    const round = room([vec(200, 300), rival], places, 'catch');
    equip(round.players[0], 'laser');
    return traceBeam(round, 0, aim);
  };

  it('hits 27 px off its line, and is drawn to where it passes them', () => {
    const { hit, points } = beam(vec(700, 327));
    expect(hit).toBe(1);
    expect(points.at(-1)).toEqual({ x: 700, y: 300 });
    expect(beam(vec(700, 329)).hit).toBeUndefined();
  });

  it('leaves somebody behind the shooter alone', () => {
    expect(beam(vec(172.5, 300)).hit).toBeUndefined();
  });

  it('does not reach around a corner', () => {
    const rival = vec(714, 324);
    expect(beam(rival).hit).toBe(1);
    // A ledge along the beam: it passes above, they are tucked in below.
    expect(beam(rival, [FLOOR, block('solid', 600, 304, 200, 5)]).hit).toBeUndefined();
    // The beam ends at a wall that they stand behind.
    expect(beam(vec(724, 300), [FLOOR, block('solid', 700, 200, 8, 200)]).hit).toBeUndefined();
  });

  it('hits somebody with their back to the wall', () => {
    expect(beam(vec(686, 320), [FLOOR, block('solid', 700, 200, 32, 200)]).hit).toBe(1);
    expect(beam(vec(706, 326), [FLOOR, block('solid', 720, 200, 32, 200)], vec(1, 0.001)).hit).toBe(1);
  });
});
