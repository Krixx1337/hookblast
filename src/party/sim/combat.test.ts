import { vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { anchor, block, deck } from './arenas/arena';
import { creditFor, hitPower } from './combat';
import { FLOOR, idle, only, room, run, setup, shoot } from './fixtures';
import { aimAt, createRound, step } from '.';
import { GRENADE, HITS } from './tuning';
import type { State } from './state';
import { WIDTH } from './types';
import { equip } from './weapons';

const right = { ...shoot, aim: vec(1, -0.05) };

describe('wobble', () => {
  it('throws harder with each hit', () => {
    const round = room([vec(200, 606), vec(300, 606)]);
    const [, victim] = round.players;
    const powers: number[] = [];
    for (let i = 0; i < 4; i++) {
      victim.position = vec(300, 606);
      victim.velocity = vec();
      const hits = only(run(round, GRENADE.reload, [right]), 'hit').filter(hit => hit.seat === 1);
      expect(hits).toHaveLength(1);
      expect(hits[0]).toMatchObject({ by: 0, weapon: 'grenade' });
      expect(hits[0].wobble).toBe(victim.wobble);
      powers.push(hits[0].power);
    }
    expect(powers[0]).toBeCloseTo(hitPower('grenade', 0));
    for (let i = 1; i < 4; i++) expect(powers[i] - powers[i - 1]).toBeCloseTo(HITS.grenade.gain * victim.wobble / 4);
  });

  it('moves a rival who steers against the hit, more so when wobbly', () => {
    const [fresh, wobbly] = [0, 1].map(wobble => {
      const round = room([vec(200, 606), vec(300, 606)]);
      round.players[1].wobble = wobble;
      run(round, 6, [right, idle]);
      let furthest = 0;
      for (let i = 0; i < 60; i++) {
        run(round, 1, [idle, { ...idle, move: -1 }]);
        furthest = Math.max(furthest, round.players[1].position.x - 300);
      }
      return furthest;
    });
    expect(fresh).toBeGreaterThan(90);
    expect(wobbly).toBeGreaterThan(420);
  });

  it('lets the victim jump and hook right after a hit', () => {
    const round = room([vec(200, 606), vec(300, 606)], [FLOOR, anchor(300, 350)]);
    run(round, 6, [right]);
    expect(round.players[1].tumble).toBeGreaterThan(0);
    const events = run(round, 8, [idle, { ...idle, jump: true, hook: true, aim: vec(300 - round.players[1].position.x, 350 - round.players[1].position.y) }]);
    expect(only(events, 'jump')).toHaveLength(1);
    expect(round.players[1].hook.phase).toBe('attached');
  });
});

/** Hits from a rival at the given distance until the victim, who recovers as best they can, is out. */
function hitsToKnockOut(start: number, distance: number): number {
  const anchors = [vec(150, 560), vec(660, 380), vec(960, 200), vec(1260, 380), vec(1770, 560)];
  const round = room([vec(start - distance, 786), vec(start, 786), vec(200, 100)], [
    block('solid', 408, 800, 1104), block('solid', 96, 900, 144), block('solid', 1680, 900, 144), ...anchors.map(({ x, y }) => anchor(x, y)), block('solid', 150, 114, 100),
  ]);
  round.water = 1010;
  const [shooter, victim] = round.players;
  let hits = 0;
  while (!victim.out && hits < 30) {
    shooter.position = vec(victim.position.x - distance, 786);
    shooter.velocity = vec();
    const { x, y } = victim.position;
    const ready = victim.grounded && Math.abs(x - start) < 60;
    if (ready) shooter.position = vec(x - distance, 786);
    const lost = x < 408 || x > 1512;
    const hold = [...anchors]
      .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
    const recover = {
      ...idle, move: Math.sign(start - x), jump: lost && victim.velocity.y > 100 && !victim.previousJump,
      hook: lost && victim.hook.phase !== 'retracting', aim: vec(hold.x - x, hold.y - y),
    };
    const events = run(round, 1, [{ ...right, fire: ready }, recover]);
    hits += only(events, 'hit').filter(hit => hit.seat === 1).length;
  }
  return hits;
}

describe('knockouts', () => {
  it.each([[960, 200], [1150, 150], [1080, 250]])('take 3 to 8 clean hits from x=%i at %i px', (start, distance) => {
    const hits = hitsToKnockOut(start, distance);
    expect(hits).toBeGreaterThanOrEqual(3);
    expect(hits).toBeLessThanOrEqual(8);
  });

  it('credits the strongest recent push, then the later one', () => {
    const round = room([vec(200, 606), vec(300, 606), vec(400, 606)]);
    const [victim] = round.players;
    const push = (by: number, strength: number, age: number) => ({ by, strength, tick: round.tick - age, how: 'blast' as const });
    victim.influences = [push(1, 900, 30), push(2, 500, 5)];
    expect(creditFor(round, victim)?.by).toBe(1);
    victim.influences = [push(1, 900, 200), push(2, 600, 5)];
    expect(creditFor(round, victim)?.by).toBe(2);
    victim.influences = [push(1, 600, 5), push(2, 600, 5)];
    expect(creditFor(round, victim)?.by).toBe(1);
    victim.influences = [];
    expect(creditFor(round, victim)).toBeUndefined();
  });

  it('says the floor did it when a blast broke it, unless the push alone would have', () => {
    const round = room([vec(200, 606), vec(300, 606), vec(400, 606)]);
    const [victim] = round.players;
    const push = (by: number, strength: number, how: 'blast' | 'floor') => ({ by, strength, how, tick: round.tick });
    victim.influences = [push(1, 900, 'blast'), push(1, 620, 'floor')];
    expect(creditFor(round, victim)).toEqual({ by: 1, how: 'floor' });
    victim.influences = [push(1, 1600, 'blast'), push(1, 620, 'floor')];
    expect(creditFor(round, victim)).toEqual({ by: 1, how: 'blast' });
    // Somebody else's hole changes nothing.
    victim.influences = [push(1, 900, 'blast'), push(2, 620, 'floor')];
    expect(creditFor(round, victim)).toEqual({ by: 1, how: 'blast' });
  });

  it('forgets pushes once the victim has stood for half a second', () => {
    const round = room([vec(200, 606), vec(300, 606)]);
    run(round, 6, [right]);
    expect(round.players[1].influences).toHaveLength(1);
    run(round, 160);
    expect(round.players[1].influences).toHaveLength(0);
    round.players[1].position.y = 700;
    expect(only(run(round, 1), 'splash')).toMatchObject([{ seat: 1, by: undefined, how: 'slip' }]);
  });

  it('credits whoever broke the floor under somebody', () => {
    const round = room([vec(300, 496), vec(900, 496)], deck(136, 510, 1008));
    // From below and to the side: too far to push, close enough to break.
    round.shots.push({ id: 99, kind: 'grenade', owner: 0, position: vec(900, 640), velocity: vec(0, -1000), age: 0 });
    const events = run(round, 90);
    expect(only(events, 'break')).toMatchObject([{ by: 0 }]);
    const [splash] = only(events, 'splash');
    expect(splash).toMatchObject({ seat: 1, by: 0 });
    expect(round).toMatchObject({ over: true, winners: [0] });
  });

  it('ties only those who fall on the same tick', () => {
    const round = room([vec(300, 300), vec(500, 300), vec(700, 200), vec(900, 100)], []);
    round.players.forEach(player => { player.velocity.y = 0; });
    const events = run(round, 80);
    expect(only(events, 'splash').map(({ seat }) => seat)).toEqual([0, 1, 2]);
    expect(round.players.map(player => player.out?.place)).toEqual([3, 3, 2, undefined]);
    expect(round.winners).toEqual([3]);

    const tie = room([vec(300, 300), vec(500, 300)], []);
    run(tie, 80);
    expect(tie.winners).toEqual([0, 1]);
    expect(tie.players.map(player => player.out?.place)).toEqual([1, 1]);
  });

  it('announces a save after a hit nearly drowned somebody', () => {
    const round = room([vec(600, 496), vec(940, 590)], [block('solid', 136, 510, 640), block('solid', 1000, 560, 200)]);
    round.players[1].velocity = vec(200, 100);
    round.players[1].influences = [{ by: 0, how: 'blast', strength: 700, tick: round.tick }];
    const right = { ...idle, move: 1 };
    const events = [...run(round, 2, [idle, right]), ...run(round, 1, [idle, { ...right, jump: true }]), ...run(round, 100, [idle, right])];
    expect(only(events, 'save')).toEqual([{ type: 'save', seat: 1 }]);
  });
});

describe('chain reactions', () => {
  it('knock down a bystander hit by a thrown player, for whoever threw them', () => {
    const round = room([vec(200, 606), vec(300, 500), vec(420, 500)]);
    const [, thrown, bystander] = round.players;
    thrown.velocity = vec(1000, 0);
    thrown.tumble = 30;
    thrown.influences = [{ by: 0, how: 'hook', strength: 800, tick: round.tick }];
    const [bowled] = only(run(round, 8), 'hit');
    expect(bowled).toMatchObject({ seat: 2, by: 0, weapon: 'body' });
    expect(bystander.velocity.x).toBeGreaterThan(600);
    expect(thrown.velocity.x).toBeLessThan(500);
    expect(creditFor(round, bystander)?.by).toBe(0);
  });

  it('do not start from somebody just running into you', () => {
    const round = room([vec(300, 606), vec(400, 606)]);
    expect(only(run(round, 60, [{ ...idle, move: 1 }, { ...idle, move: -1 }]), 'hit')).toHaveLength(0);
  });

  it.each(['grenade', 'scatter'] as const)('send a rival grenade back with a %s', weapon => {
    const round = room([vec(300, 300), vec(900, 300)]);
    equip(round.players[0], weapon);
    round.shots.push({ id: 99, kind: 'grenade', owner: 1, position: vec(430, 300), velocity: vec(-600, 0), age: 0 });
    // The grenade has to go off next to it, so shoot at a wall there.
    if (weapon === 'grenade') round.shots.push({ id: 98, kind: 'grenade', owner: 0, position: vec(370, 300), velocity: vec(), age: 119 });
    run(round, 1, [weapon === 'scatter' ? shoot : idle]);
    const shot = round.shots.find(({ id }) => id === 99)!;
    expect(shot.owner).toBe(0);
    expect(shot.velocity.x).toBeGreaterThan(900);
  });

  it('set off every grenade a vortex swallowed when it pops', () => {
    const round = room([vec(100, 606), vec(1200, 606)]);
    round.vortexes = [{ id: 5, owner: 0, position: vec(600, 300), radius: 230, openedAt: 0, until: round.tick + 1 }];
    for (const x of [560, 640]) round.shots.push({ id: x, kind: 'grenade', owner: 1, position: vec(x, 300), velocity: vec(), age: 0 });
    const events = run(round, 1);
    expect(only(events, 'blast').map(({ weapon, owner }) => [weapon, owner])).toEqual([['vortex', 0], ['grenade', 0], ['grenade', 0]]);
    expect(round.shots).toHaveLength(0);
  });
});

describe('floor', () => {
  it('breaks brittle blocks under the shooter and starts whole again next round', () => {
    const round = createRound(setup('dry', 'raft')) as State;
    round.tick = round.startsAt;
    // Most of the ship is permanent, so stand on a part that is not.
    const plank = round.blocks.find(({ kind, y }) => kind === 'brittle' && y > 600)!;
    round.players[0].position = vec(plank.x + 60, plank.y - 15);
    const events = run(round, 2, [{ ...shoot, aim: vec(0, 1) }]);
    const broken = round.blocks.filter(({ broken }) => broken).map(({ id }) => id);
    expect(broken.length).toBeGreaterThan(0);
    expect([...only(events, 'break')[0].blocks].sort((a, b) => a - b)).toEqual(broken);
    expect(createRound(setup('dry', 'raft')).blocks.every(({ broken }) => !broken)).toBe(true);
  });

  it('drops a crumb left hanging by a hole, along with whoever stands on it', () => {
    const round = room([vec(700, 586), vec(216, 386)], [FLOOR, ...deck(200, 400, 224)]);
    round.shots.push({ id: 99, kind: 'grenade', owner: 0, position: vec(280, 380), velocity: vec(0, 1200), age: 0 });
    const events = run(round, 2);
    // Three tiles of hole, one crumb; the three tiles on the other side hold.
    expect(only(events, 'break')[0].blocks).toEqual([3, 4, 5, 2]);
    expect(round.players[1].influences.map(({ how }) => how)).toContain('floor');
  });

  it('takes two blasts to get through a mass of four tiles', () => {
    const round = room([vec(900, 606), vec(1200, 606)], [FLOOR, ...[0, 1, 2, 3].flatMap(row => deck(200, 400 + row * 32, 320))]);
    const holes = [0, 1].map(() => {
      round.shots.push({ id: 99, kind: 'grenade', owner: 0, position: vec(360, 380), velocity: vec(0, 1200), age: 0 });
      return only(run(round, 12), 'break').flatMap(({ blocks }) => blocks).map(id => round.blocks.find(block => block.id === id)!.y);
    });
    expect(Math.max(...holes[0])).toBe(432);
    expect(Math.max(...holes[1])).toBe(496);
    round.players[0].position = vec(360, 300);
    run(round, 60);
    expect(round.players[0].position.y).toBeCloseTo(606);
  });

  it('grows back in the playground, but never around a player', () => {
    const round = room([vec(630, 588)], [...deck(600, 602, 48), FLOOR], 'playground');
    run(round, 2, [{ ...shoot, aim: vec(0, 1) }]);
    expect(round.blocks[0].broken).toBe(true);
    run(round, 400);
    expect(round.blocks[0].broken).toBe(true);
    run(round, 60, [{ ...idle, move: 1 }]);
    expect(round.blocks[0].broken).toBe(false);
  });
});

describe('after the round is decided', () => {
  it('plays on without changing the result, even if the winner lands in the water', () => {
    for (const x of [500, WIDTH - 10]) {
      const round = room([vec(300, 660), vec(x, 400)], []);
      round.players[1].velocity.x = 300;
      round.shots.push({ id: 99, kind: 'grenade', owner: 0, position: vec(700, 200), velocity: vec(0, 0), age: 0 });
      expect(only(run(round, 1), 'over')).toHaveLength(1);
      const { winners, score } = structuredClone(round);
      const places = round.players.map(({ out }) => out);
      const events = run(round, 60 * 60, [shoot, shoot]);
      expect(only(events, 'blast').map(({ owner }) => owner)).toEqual([0]);
      expect(['over', 'splash', 'fire', 'tide'].flatMap(type => events.filter(event => event.type === type))).toEqual([]);
      expect(round).toMatchObject({ over: true, winners, score });
      expect(round.players.map(({ out }) => out)).toEqual(places);
      expect(winners).toEqual([1]);
      const { position } = round.players[1];
      expect(position.x).toBeLessThanOrEqual(WIDTH - 14);
      expect(position.y).toBeLessThanOrEqual(Math.max(0, round.water! - 14) + 1e-6);
    }
  });

  it('keeps bodies falling', () => {
    const round = room([vec(300, 660), vec(500, 100)]);
    run(round, 1);
    expect(round.over).toBe(true);
    run(round, 60);
    expect(round.players[1].position.y).toBeGreaterThan(500);
  });
});

describe('ducks', () => {
  it('shove survivors without wobble or broken floor', () => {
    const round = room([vec(300, 496), vec(500, 496), vec(700, 700)], deck(136, 510, 1008));
    run(round, 60);
    const duck = round.players[2];
    expect(duck.out?.place).toBe(3);
    const events = run(round, 60, [idle, idle, { ...shoot, aim: aimAt(duck.position, vec(500, 496), 'balloon')! }]);
    const hits = only(events, 'hit');
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every(({ weapon, wobble, by }) => weapon === 'balloon' && wobble === 0 && by === 2)).toBe(true);
    expect(only(events, 'break')).toHaveLength(0);
  });
});

it('plays the same round again from the same seed and inputs, also after a clone', () => {
  const inputs = (tick: number) => [0, 1, 2, 3].map(seat => ({
    move: Math.sin(tick / 30 + seat), aim: vec(Math.cos(tick / 17 + seat), Math.sin(tick / 23 + seat)),
    jump: tick % 40 < 4, fire: tick % 50 === seat, hook: tick % 90 > 50,
  }));
  const first = createRound(setup('dry', 'raft', 7));
  let second = createRound(setup('dry', 'raft', 7));
  for (let tick = 0; tick < 900; tick++) {
    step(first, inputs(tick));
    step(second, inputs(tick));
    if (tick === 400) second = structuredClone(second);
  }
  expect(second).toEqual(first);
  expect(createRound(setup('dry', 'raft', 8)).players.map(p => p.position)).not.toEqual(createRound(setup('dry', 'raft', 7)).players.map(p => p.position));
});
