import { createCharacterState, RectCollisionWorld, stepCharacter, TEE_PHYSICS_TUNING, vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { platforms, spawn } from './maps';
import { BLAST_TICKS, move, RADIUS, RELOAD_TICKS } from './motion';
import type { Input, Mode, Player, Round } from './types';

const idle: Input = { direction: 0, aimDirection: vec(1, 0), jump: false, hook: false, fire: false };
const shoot = { ...idle, fire: true };
const launch = { ...shoot, aimDirection: vec(0, 1) };

function player(id: number, x: number, y = 606): Player {
  return { ...createCharacterState(vec(x, y)), id, aim: vec(1, 0), respawn: 0, shield: 0, cooldown: 0, score: 0 };
}

function room(mode: Mode = 'playground', players = [player(0, 240)]): Round {
  return {
    mode, players, tick: 0, over: false, remaining: 600, result: '', grenades: [], blasts: [], gates: [],
    hits: [], groundedTicks: [], platforms: [{ x: 0, y: 620, width: 900, height: 50 }],
  };
}

describe('60 Hz movement traces', () => {
  it('matches Classic through the run, jump, hook, release and wall scrape', () => {
    const round = room();
    round.platforms.push({ x: 360, y: 390, width: 100, height: 32 }, { x: 550, y: 0, width: 32, height: 620 });
    const terrain = new RectCollisionWorld(round.platforms);
    const [party] = round.players;
    const classic = createCharacterState(party.position);
    let apex = party.position.y;
    for (let tick = 0; tick < 90; tick++) {
      const input = {
        ...idle, direction: 1, jump: tick === 6, aimDirection: vec(0.65, -1), hook: tick >= 15 && tick < 23,
      };
      stepCharacter(classic, input, terrain, TEE_PHYSICS_TUNING, 1 / 60);
      move(round, [input]);
      apex = Math.min(apex, party.position.y);
      expect(party.position).toEqual(classic.position);
      expect(party.velocity).toEqual(classic.velocity);
      expect(party.hook.phase).toBe(classic.hook.phase);
      if (tick === 20) expect(party.hook.phase).toBe('attached');
      if (tick === 23) expect(party.hook.phase).toBe('idle');
    }
    expect(apex).toBeLessThan(450);
    expect(party.position.x).toBeCloseTo(550 - RADIUS);
  });

  it.each([-1, 0, 1])('preserves lift when jumping %i ticks from firing at the floor', offset => {
    const round = room();
    for (let tick = -1; tick <= 2; tick++) move(round, [{ ...launch, fire: tick === 0, jump: tick === offset }]);
    expect(round.blasts).toHaveLength(1);
    expect(round.players[0].velocity.y).toBeLessThan(-1150);
  });

  it('keeps the previous blast where a Classic jump replaces it', () => {
    const round = room();
    const [party] = round.players;
    move(round, [launch]);
    const classic = structuredClone(party);
    const input = { ...idle, jump: true };
    stepCharacter(classic, input, new RectCollisionWorld(round.platforms), TEE_PHYSICS_TUNING, 1 / 60);
    move(round, [input]);
    expect(classic.velocity.y).toBe(-660);
    expect(party.velocity.y).toBeCloseTo(-640 - 660 + 1250 / 60);
  });

  it('reaches the high center shelf on the playground, then hooks the next anchor', () => {
    const round = room();
    round.platforms = platforms('playground');
    const [p] = round.players;
    p.position = spawn('playground', 0);
    for (let t = 0; t < 142; t++) {
      const direction = t < 11 || (t >= 45 && t < 76) ? 1 : 0;
      move(round, [{ ...launch, jump: t === 20, fire: t === 20, direction }]);
    }
    expect(p.grounded).toBe(true);
    expect(p.position.y).toBeCloseTo(310 - RADIUS);
    for (let t = 0; t < 6; t++) move(round, [{ ...idle, hook: true, aimDirection: vec(0, -1) }]);
    expect(p.hook.phase).toBe('attached');
    expect(p.velocity.y).toBeLessThan(0);
  });

  it.each([5, 6])('leaving the ledge for %i ticks before jumping uses the right jump', delay => {
    const round = room('race', [player(0, 913)]);
    const [p] = round.players;
    p.velocity.x = 500;
    const right = { ...idle, direction: 1 };
    move(round, [right]);
    for (let t = 0; t < delay; t++) move(round, [right]);
    move(round, [{ ...right, jump: true }]);
    expect(p.airJumpsUsed).toBe(delay === 5 ? 0 : 1);
    expect(p.velocity.y).toBe(delay === 5 ? -660 : -600);
  });

  it('buffers a jump before landing, without repeating while held', () => {
    const round = room('race', [player(0, 240, 585)]);
    const [p] = round.players;
    p.velocity.y = 420;
    p.airJumpsUsed = 1;
    for (let t = 0; t < 4; t++) move(round, [{ ...idle, jump: true }]);
    expect(p.velocity.y).toBe(-660);
    for (let t = 0; t < 85; t++) move(round, [{ ...idle, jump: true }]);
    expect(p.grounded).toBe(true);
  });

  it('adds one air jump to a rising launch', () => {
    const round = room();
    const [p] = round.players;
    move(round, [{ ...launch, jump: true }]);
    move(round, [idle]);
    const before = p.velocity.y;
    move(round, [{ ...idle, jump: true }]);
    expect(p.velocity.y).toBeCloseTo(before + 1250 / 60 - 250);
    move(round, [idle]);
    move(round, [{ ...idle, jump: true }]);
    expect(p.velocity.y).toBeCloseTo(before + 3 * 1250 / 60 - 250);
  });
});

describe('grenade interactions', () => {
  it.each(['race', 'volley'] as const)('has no player blocking or enemy fire in %s', mode => {
    const round = room(mode, [player(0, 140), player(1, 180)]);
    for (let t = 0; t < 30; t++) expect(move(round, [{ ...shoot, direction: 1 }, idle])).toEqual([]);
    expect(round.players[0].position.x).toBeGreaterThan(300);
    expect(round.players[1].position.x).toBe(180);
  });

  it('hits a volley ball and gives no player hit credit', () => {
    const round = room('volley');
    round.ball = { position: vec(296, 600), velocity: vec(), radius: 20 };
    move(round, [shoot]);
    expect(move(round, [idle])).toEqual([]);
    expect(round.ball.velocity.x).toBeGreaterThan(500);
    expect(round.ball.velocity.y).toBeLessThan(0);
  });

  it('counts only the enemy velocity change and excludes a respawning player', () => {
    const round = room('ring', [player(0, 140), player(1, 200), player(2, 170)]);
    const [, victim, absent] = round.players;
    absent.respawn = 1;
    const before = structuredClone(absent);
    const hits = [shoot, idle, idle].flatMap(input => move(round, [input, idle, launch]));
    expect(absent).toEqual(before);
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ victim: 1, attacker: 0 });
    expect(hits[0].strength).toBeCloseTo(Math.hypot(victim.velocity.x, victim.velocity.y));
  });

  it('reports exact ties for simultaneous direct hits from different angles', () => {
    const round = room('ring', [player(0, 40), player(1, 200), player(2, 400)]);
    round.grenades.push(
      { position: vec(180, 606), velocity: vec(1200, 0), owner: 0 },
      { position: vec(210, 590), velocity: vec(-600, 900), owner: 2 },
    );
    expect(move(round, [idle, idle, idle])).toEqual([
      { attacker: 0, victim: 1, strength: 1050 },
      { attacker: 2, victim: 1, strength: 1050 },
    ]);
  });

  it.each([false, true])('protects the full final shield tick unless firing (fire=%s)', fire => {
    const round = room('ring', [player(0, 140), player(1, 180)]);
    round.players[1].shield = 1;
    round.grenades.push({ position: vec(155, 606), velocity: vec(1200, 0), owner: 0 });
    const hits = move(round, [idle, { ...idle, fire }]);
    expect(hits.length).toBe(Number(fire));
    expect(round.players[1].shield).toBe(0);
    expect(round.players[1].velocity.x > 0).toBe(fire);
  });

  it('clears blasts, reloads on schedule and expires missed shots', () => {
    const round = room();
    move(round, [launch]);
    for (let t = 1; t < RELOAD_TICKS; t++) {
      move(round, [shoot]);
      expect(round.grenades).toHaveLength(0);
      expect(round.blasts.length).toBe(Number(t < BLAST_TICKS));
    }
    round.platforms = [];
    move(round, [shoot]);
    expect(round.grenades).toHaveLength(1);
    for (let t = 1; t < 120; t++) move(round, [idle]);
    expect(round.grenades).toHaveLength(0);
    expect(round.blasts).toHaveLength(1);
  });
});
