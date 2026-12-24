import { createCharacterState, RectCollisionWorld, stepCharacter, TEE_PHYSICS_TUNING, vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { FLOOR, idle, only, room, run, shoot } from './fixtures';
import { freeze } from './ice';
import { BODY_RADIUS } from './tuning';
import { block } from './arenas/arena';

const launch = { ...shoot, aim: vec(0, 1) };
const far = vec(1200, 606);

describe('60 Hz movement traces', () => {
  it('matches Classic through the run, jump, hook, release and wall scrape', () => {
    const round = room([vec(240, 606), far], [
      block('solid', 0, 620, 900, 50), block('solid', 360, 390, 100, 32), block('solid', 550, 0, 32, 620), FLOOR,
    ]);
    const terrain = new RectCollisionWorld(round.blocks);
    const [party] = round.players;
    const classic = createCharacterState(party.position);
    let apex = party.position.y;
    for (let tick = 0; tick < 90; tick++) {
      const held = { jump: tick === 6, hook: tick >= 15 && tick < 23 };
      stepCharacter(classic, { ...held, direction: 1, aimDirection: vec(0.65, -1) }, terrain, TEE_PHYSICS_TUNING, 1 / 60);
      run(round, 1, [{ ...idle, ...held, move: 1, aim: vec(0.65, -1) }]);
      apex = Math.min(apex, party.position.y);
      expect(party.position.x).toBeCloseTo(classic.position.x, 9);
      expect(party.position.y).toBeCloseTo(classic.position.y, 9);
      expect(party.velocity.x).toBeCloseTo(classic.velocity.x, 6);
      expect(party.velocity.y).toBeCloseTo(classic.velocity.y, 6);
      expect(party.hook.phase).toBe(classic.hook.phase);
      if (tick === 20) expect(party.hook.phase).toBe('attached');
      if (tick === 23) expect(party.hook.phase).toBe('idle');
    }
    expect(apex).toBeLessThan(450);
    expect(party.position.x).toBeCloseTo(550 - BODY_RADIUS);
  });

  it.each([-1, 0, 1])('preserves lift when jumping %i ticks from firing at the floor', offset => {
    const round = room([vec(240, 606), far]);
    const events = [-1, 0, 1, 2].flatMap(tick => run(round, 1, [{ ...launch, fire: tick === 0, jump: tick === offset }]));
    expect(only(events, 'blast')).toHaveLength(1);
    expect(round.players[0].velocity.y).toBeLessThan(-1150);
  });

  it('gives the same blast jump however wobbly the player is, with full control', () => {
    const [fresh, wobbly] = [0, 1.5].map(wobble => {
      const round = room([vec(240, 606), far]);
      round.players[0].wobble = wobble;
      run(round, 20, [{ ...launch, move: 1 }]);
      return round.players[0];
    });
    expect(wobbly.position).toEqual(fresh.position);
    expect(wobbly.tumble).toBe(0);
    expect(wobbly.wobble).toBe(1.5);
  });

  it.each([5, 6])('leaving the ledge for %i ticks before jumping uses the right jump', delay => {
    const round = room([vec(913, 306), far], [block('solid', 0, 320, 900, 50), FLOOR]);
    const [p] = round.players;
    p.velocity.x = 500;
    run(round, 1 + delay, [{ ...idle, move: 1 }]);
    run(round, 1, [{ ...idle, move: 1, jump: true }]);
    expect(p.airJumpsUsed).toBe(delay === 5 ? 0 : 1);
    expect(p.velocity.y).toBe(delay === 5 ? -660 : -600);
  });

  it('buffers a jump before landing, without repeating while held', () => {
    const round = room([vec(240, 585), far]);
    const [p] = round.players;
    p.velocity.y = 420;
    p.airJumpsUsed = 1;
    run(round, 4, [{ ...idle, jump: true }]);
    expect(p.velocity.y).toBe(-660);
    run(round, 85, [{ ...idle, jump: true }]);
    expect(p.grounded).toBe(true);
  });

  it('adds one air jump to a rising launch', () => {
    const round = room([vec(240, 606), far]);
    const [p] = round.players;
    run(round, 1, [{ ...launch, jump: true }]);
    run(round, 1);
    const before = p.velocity.y;
    run(round, 1, [{ ...idle, jump: true }]);
    expect(p.velocity.y).toBeCloseTo(before + 1250 / 60 - 250);
    run(round, 1);
    run(round, 1, [{ ...idle, jump: true }]);
    expect(p.velocity.y).toBeCloseTo(before + 3 * 1250 / 60 - 250);
  });
});

describe('pileups', () => {
  it('treats every seat the same when three players collide', () => {
    const spots = [vec(560, 606), vec(600, 606), vec(640, 606)];
    const moves = [1, 0, -1];
    const orders = [[0, 1, 2], [2, 0, 1], [1, 2, 0], [2, 1, 0]];
    const results = orders.map(order => {
      const round = room(order.map(i => spots[i]));
      run(round, 40, order.map(i => ({ ...idle, move: moves[i] })));
      return spots.map((_, i) => round.players[order.indexOf(i)].position);
    });
    for (const result of results.slice(1)) {
      result.forEach((position, i) => {
        expect(position.x).toBeCloseTo(results[0][i].x, 6);
        expect(position.y).toBeCloseTo(results[0][i].y, 6);
      });
    }
    // Symmetric runners leave the middle one in the middle.
    expect(results[0][1].x).toBeCloseTo(600, 6);
    expect(results[0][2].x - results[0][0].x).toBeGreaterThan(40);
  });
});

describe('walking into somebody who stands still', () => {
  /** How far they get pushed in each of three seconds, after the first bump. */
  const pushed = (gap: number, frozen: boolean) => {
    const round = room([vec(300, 606), vec(300 + gap, 606)]);
    Object.assign(round, { rules: { ...round.rules, freeze: { ...round.rules.freeze, ticks: 600 } } });
    if (frozen) freeze(round, round.players[1]);
    run(round, 60, [{ ...idle, move: 1 }]);
    return [1, 2, 3].map(() => {
      const { x } = round.players[1].position;
      run(round, 60, [{ ...idle, move: 1 }]);
      return round.players[1].position.x - x;
    });
  };

  it.each([[29, false], [100, false], [29, true], [100, true]])('pushes them slowly and for as long as it takes, as in Teeworlds: from %i px, frozen %s', (gap, frozen) => {
    for (const far of pushed(gap, frozen)) {
      expect(far).toBeGreaterThan(7);
      expect(far).toBeLessThan(28);
    }
  });
});
