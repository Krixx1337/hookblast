import { createCharacterState } from '@hookblast/physics';
import { rulesOf } from '../sim/rules';
import type { ArenaId, Block, BlockKind, EventId, Player, Round, RoundEvent } from '../sim/types';
import { SEAT_LOOKS, type SeatLook } from './style';

/** Hand-made rounds for looking at the drawing without playing. Each scene scripts its own ticks. */
export interface Scene {
  round: Round;
  looks: SeatLook[];
  tick(t: number): RoundEvent[];
}

function player(seat: number, x: number, y: number, extra: Partial<Player> = {}): Player {
  return {
    ...createCharacterState({ x, y }), seat, driver: { kind: 'human' }, aim: { x: 1, y: 0 }, wobble: 0,
    weapon: 'grenade', ammo: Infinity, cooldown: 0, reload: 40, hitAt: -999, grounded: true, ...extra,
  };
}

let ids = 0;
const block = (kind: BlockKind, x: number, y: number, width: number, height: number, extra: Partial<Block> = {}): Block =>
  ({ id: ++ids, kind, x, y, width, height, broken: false, ...extra });

function blank(event: EventId, arena: ArenaId, players: Player[]): Round {
  return {
    setup: { event, arena, seed: 1, drivers: players.map(p => p.driver), difficulty: 'normal' },
    rules: rulesOf({ event }), tick: 200, startsAt: 120, players, blocks: [], shots: [], vortexes: [], crates: [], geysers: [],
    score: [0, 0], events: [], over: false, winners: [],
  };
}

const you: SeatLook[] = SEAT_LOOKS.map((look, i) => i ? look : { ...look, tag: 'YOU' });

/** Every character down, every state across. */
function moods(): Scene {
  const states: ((p: Player, t: number) => RoundEvent[] | void)[] = [
    () => {},
    (p, t) => { p.velocity.x = 420; p.aim = { x: Math.cos(t / 40), y: Math.sin(t / 40) }; },
    (p, t) => {
      p.cooldown = Math.max(0, 40 - t % 60);
      if (t % 60 === 0) return [{ type: 'fire', seat: p.seat, weapon: p.weapon, position: p.position, aim: p.aim }];
    },
    (p, t) => { if (t % 34 === 0) return [{ type: 'hit', seat: p.seat, by: (p.seat + 1) % 4, power: 420, wobble: 0.3, weapon: 'grenade' }]; },
    (p, t) => {
      p.grounded = false;
      p.velocity = { x: 700, y: -300 };
      if (t % 50 === 0) return [{ type: 'hit', seat: p.seat, by: (p.seat + 1) % 4, power: 900, wobble: 0.3, weapon: 'grenade' }];
    },
    p => { p.heldBy = 0; p.grounded = false; },
    p => { p.wobble = 0.55; },
    p => { p.wobble = 0.85; },
    p => { p.wobble = 1.05; },
    (p, t) => { if (t % 60 === 0) return [{ type: 'save', seat: p.seat }]; },
    (p, t) => { if (t % 60 === 0) return [{ type: 'point', team: 0, seat: p.seat, position: { x: -500, y: 1500 } }]; },
    p => { p.out = { tick: 1, place: 2 }; },
  ];
  const cells = states.flatMap((state, column) => SEAT_LOOKS.map((_, row) => ({ state, column, row })));
  const players = cells.map(({ column, row }, seat) => player(seat, 62 + column * 105, 130 + row * 165, { weapon: (['grenade', 'scatter', 'vortex'] as const)[row % 3] }));
  const round = blank('playground', 'raft', players);
  round.blocks = [0, 1, 2, 3].map(row => block('solid', 0, 144 + row * 165, 1280, 30));
  return {
    round, looks: cells.map(({ row }) => SEAT_LOOKS[row]),
    tick: t => cells.flatMap(({ state }, i) => state(players[i], t) ?? []),
  };
}

/** One of everything, in any arena. */
function everything(arena: ArenaId): Scene {
  const players = [
    player(0, 420, 506), player(1, 760, 506, { wobble: 0.6, weapon: 'scatter', aim: { x: -1, y: -0.1 } }),
    player(2, 880, 260, { wobble: 0.9, grounded: false }), player(3, 1100, 640, { out: { tick: 1, place: 4 }, aim: { x: -0.7, y: -0.7 } }),
  ];
  const round = blank('dry', arena, players);
  round.water = 668;
  for (let i = 0; i < 14; i++) for (let j = 0; j < 2; j++) round.blocks.push(block('brittle', 330 + i * 44, 520 + j * 32, 44, 32));
  const weight = block('weight', 0, 0, 56, 56, { pivot: { x: 640, y: 0 }, velocity: { x: 0, y: 0 } });
  const raft = block('raft', 60, 600, 170, 26, { velocity: { x: 0, y: 0 } });
  round.blocks.push(
    block('solid', 60, 360, 210, 40), block('solid', 1030, 380, 60, 180), block('anchor', 300, 130, 44, 44), block('anchor', 950, 90, 44, 44),
    block('bumper', 1180, 300, 34, 200), block('bumper', 120, 220, 70, 70), block('bumper', 760, 330, 150, 28), weight, raft,
  );
  round.geysers = [{ id: 1, x: 290, y: 668, width: 62, height: 420, phase: 'idle', progress: 0 }];
  round.crates = [{ id: 1, weapon: 'scatter', position: { x: 520, y: 150 }, falling: true }, { id: 2, weapon: 'vortex', position: { x: 690, y: 504 }, falling: false }, { id: 3, weapon: 'boomerang', position: { x: 180, y: 340 }, falling: false }];
  let shot = 0;
  return {
    round, looks: you,
    tick(t) {
      const events: RoundEvent[] = [];
      const angle = Math.sin(t / 30) * 0.8;
      Object.assign(weight, { x: 640 + Math.sin(angle) * 250 - 28, y: Math.cos(angle) * 250 - 28 });
      raft.x = 60 + Math.sin(t / 90) * 40;
      const [me, zest, mochi] = players;
      me.position.x = 420 + Math.sin(t / 25) * 60;
      me.velocity.x = Math.cos(t / 25) * 150;
      me.aim = { x: 0.9, y: -0.4 };
      // Mochi is dragged about by the player's hook half the time, and flying off the other half.
      const held = t % 160 < 80;
      mochi.position = held
        ? { x: 600 + Math.sin(t / 12) * 60, y: 300 + Math.cos(t / 9) * 30 } : { x: 600 + (t % 160 - 80) * 13, y: 300 - (t % 160 - 80) * 6 };
      mochi.velocity = held ? { x: 60, y: 0 } : { x: 780, y: -360 };
      mochi.heldBy = held ? 0 : undefined;
      me.holding = held ? 2 : undefined;
      me.hook.phase = held ? 'attached' : 'idle';
      if (t % 160 === 0) events.push({ type: 'grab', seat: 0, victim: 2 });
      if (t % 160 === 80) {
        events.push({ type: 'fling', seat: 0, victim: 2, speed: 900 });
        events.push({ type: 'hit', seat: 2, by: 0, power: 950, wobble: 0.9, weapon: 'grenade' }, { type: 'blast', position: { x: 570, y: 330 }, radius: 120, weapon: 'grenade', owner: 0 });
      }
      zest.hook.phase = t % 120 < 14 ? 'flying' : t % 120 < 80 ? 'attached' : 'idle';
      zest.hook.position = t % 120 < 14 ? { x: 760 + (t % 120) * 15, y: 506 - (t % 120) * 28 } : { x: 972, y: 112 };
      zest.cooldown = Math.max(0, 40 - t % 90);
      if (t % 90 === 0) events.push({ type: 'fire', seat: 1, weapon: 'scatter', position: zest.position, aim: zest.aim });
      if (t % 45 === 0) round.shots.push({ id: ++shot, kind: (['grenade', 'balloon', 'vortex'] as const)[shot % 3], owner: shot % 4, position: { x: 200, y: 420 }, velocity: { x: 500, y: -420 }, age: 0 });
      round.shots = round.shots.filter(s => ++s.age < 70);
      for (const s of round.shots) {
        s.position = { x: s.position.x + s.velocity.x / 60, y: s.position.y + s.velocity.y / 60 };
        s.velocity.y += 10;
      }
      const jet = round.geysers[0];
      const phase = t % 200 < 40 ? 'idle' : t % 200 < 110 ? 'warning' : 'erupting';
      if (phase !== jet.phase && phase !== 'idle') events.push({ type: 'geyser', id: 1, phase });
      jet.phase = phase;
      jet.progress = phase === 'idle' ? 0 : phase === 'warning' ? (t % 200 - 40) / 70 : (t % 200 - 110) / 90;
      if (t % 170 === 40) round.vortexes = [{ id: t, owner: 2, position: { x: 900, y: 440 }, radius: 130, openedAt: round.tick, until: round.tick + 80 }];
      if (t % 170 === 120) {
        round.vortexes = [];
        events.push({ type: 'blast', position: { x: 900, y: 440 }, radius: 150, weapon: 'vortex', owner: 2 });
      }
      if (t % 70 === 30) events.push({ type: 'bounce', block: round.blocks[33].id, position: { x: 190, y: 250 }, strength: 700 });
      if (t % 140 === 20) {
        const gone = round.blocks.filter(b => b.kind === 'brittle').filter((_, i) => i % 28 > 12 && i % 28 < 19);
        const breaking = t % 280 === 20;
        for (const b of gone) b.broken = breaking;
        if (breaking) events.push({ type: 'break', blocks: gone.map(b => b.id), position: { x: 680, y: 500 } }, { type: 'blast', position: { x: 680, y: 505 }, radius: 130, weapon: 'grenade', owner: 3 });
      }
      if (t % 240 === 60) events.push({ type: 'splash', seat: 3, by: t % 480 === 60 ? 1 : undefined, how: t % 480 === 60 ? 'blast' : 'slip', position: { x: 1100, y: 668 } });
      round.water = 668 - Math.max(0, Math.sin(t / 200)) * 30;
      players[3].position.y = round.water;
      return events;
    },
  };
}

function volley(): Scene {
  const players = [player(0, 250, 606), player(1, 480, 606), player(2, 800, 606, { aim: { x: -1, y: -0.5 } }), player(3, 1050, 606, { aim: { x: -1, y: -0.5 } })];
  const round = blank('volley', 'court', players);
  round.blocks = [block('solid', 0, 620, 1280, 100), block('net', 630, 450, 20, 170)];
  const ball = round.ball = { position: { x: 300, y: 300 }, velocity: { x: 430, y: -500 }, radius: 30, spin: 0, servedAt: 0 };
  return {
    round, looks: you,
    tick(t) {
      const events: RoundEvent[] = [];
      ball.velocity.y += 12;
      ball.position = { x: ball.position.x + ball.velocity.x / 60, y: ball.position.y + ball.velocity.y / 60 };
      ball.spin += ball.velocity.x / 1800;
      if (ball.position.y > 560 || ball.position.x < 40 || ball.position.x > 1240) {
        const smash = t % 3 === 0;
        ball.position.y = Math.min(555, ball.position.y);
        ball.velocity = { x: ball.position.x < 640 ? 560 : -560, y: -720 };
        events.push({ type: 'touch', seat: ball.position.x < 640 ? 1 : 2, position: { ...ball.position }, power: 700, smash });
      }
      if (t % 300 === 200) events.push({ type: 'point', team: 1, position: { x: 200, y: 610 } });
      return events;
    },
  };
}

/** The last knockout, over and over. */
function finale(): Scene {
  const scene = everything('raft');
  const { round } = scene;
  round.geysers = [];
  return {
    ...scene,
    tick(t) {
      if (t !== 20) return [];
      round.over = true;
      round.winners = [0];
      round.players[1].out = { tick: 1, place: 2 };
      round.players[1].position = { x: 880, y: 668 };
      return [{ type: 'splash', seat: 1, by: 0, how: 'hook', position: { x: 880, y: 668 } }, { type: 'over' }];
    },
  };
}

function edges(): Scene {
  const spots = [[640, -160], [1500, 300], [-90, 420], [900, -30]];
  const round = blank('dry', 'swing', spots.map(([x, y], seat) => player(seat, x, y, { grounded: false })));
  round.water = 690;
  return { round, looks: you, tick: () => [] };
}

/** Every kind of floor tile next to every other. Shots land, tiles start to shake, and all of it comes back. */
function tiles(): Scene {
  const round = blank('dry', 'cake', [player(0, 480, 305), player(1, 1080, 305, { aim: { x: -1, y: 0 } }), player(2, 760, 529), player(3, 1300, 529)]);
  round.water = 1008;
  const row = (y: number, count: number, make: (i: number) => Partial<Block>) =>
    Array.from({ length: count }, (_, i) => block('brittle', 320 + i * 32, y, 32, 32, make(i)));
  const foam = row(320, 40, () => ({}));
  const mixed = row(544, 40, i => ({ tough: i % 10 >= 5 }));
  const tough = row(768, 40, () => ({ tough: true }));
  round.blocks = [...foam, ...mixed, ...tough, block('solid', 200, 768, 120, 64)];
  const ids = (blocks: Block[]) => blocks.map(({ id }) => id);
  return {
    round, looks: you,
    tick(t) {
      const at = t % 300;
      const events: RoundEvent[] = [];
      const [hit, gone] = [[...mixed.slice(7, 9), ...tough.slice(12, 17), tough[21]], [...foam.slice(18, 21), ...mixed.slice(14, 17), ...tough.slice(26, 28)]];
      const loose = [...foam.slice(28, 34), ...mixed.slice(27, 33), ...tough.slice(33, 37)];
      if (at === 0) for (const b of round.blocks) Object.assign(b, { broken: false, cracked: false, crumbleAt: undefined });
      if (at === 30) {
        for (const b of hit) b.cracked = true;
        events.push({ type: 'crack', blocks: ids(hit), position: { x: 800, y: 760 }, by: 0 });
      }
      if (at === 60) {
        for (const b of gone) b.broken = true;
        events.push({ type: 'break', blocks: ids(gone), position: { x: 900, y: 540 }, by: 1 });
      }
      if (at === 90) {
        for (const b of loose) b.crumbleAt = round.tick + 90;
        events.push({ type: 'crumble', blocks: ids(loose) });
      }
      if (at === 180) {
        for (const b of loose) b.broken = true;
        events.push({ type: 'break', blocks: ids(loose), position: { x: 1300, y: 540 } });
      }
      return events;
    },
  };
}

/** Every state of a boomerang: thrown, coming back, on the floor, in the hand, away, winding up, a clash, and a cut. */
function boomerangs(): Scene {
  const spots = [[300, 401], [620, 401], [960, 401], [1300, 401], [300, 689], [700, 689], [1200, 689], [1560, 689]];
  const players = spots.map(([x, y], seat) => player(seat, x, y, { weapon: 'boomerang', aim: { x: 1, y: -0.05 } }));
  const round = blank('dry', 'grove', players);
  round.rules.oneHit = true;
  round.water = 1008;
  round.blocks = [block('solid', 160, 416, 1600, 64), block('solid', 160, 704, 800, 64), ...Array.from({ length: 22 }, (_, i) => block('brittle', 1024 + i * 32, 704, 32, 32, { tough: i > 15 }))];
  const [, half, full, , thrower, caller, dropped, victim] = players;
  const looks = spots.map((_, seat) => (seat ? SEAT_LOOKS[seat % 4] : you[0]));
  return {
    round, looks,
    tick(t) {
      const at = t % 240;
      const events: RoundEvent[] = [];
      half.charge = 0.5;
      full.charge = Math.min(1, at / 42);
      full.aim = { x: -0.8, y: -0.6 };
      const [out, back] = [(at % 60) / 60, 1 - (at % 60) / 60];
      victim.out = at >= 150 ? { tick: 1, place: 4 } : undefined;
      victim.position = at >= 150 ? { x: 1560, y: round.water! } : { x: 1560, y: 689 };
      round.shots = [
        { id: 1, kind: 'boomerang', owner: 4, charge: 1, age: at % 60, position: { x: 340 + out * 480, y: 600 - Math.sin(out * 3) * 70 }, velocity: { x: 1200, y: 0 } },
        { id: 2, kind: 'boomerang', owner: 5, charge: 0.4, age: 60, returning: true, position: { x: 740 + back * 420, y: 560 + out * 110 }, velocity: { x: -1100, y: 200 } },
        { id: 3, kind: 'boomerang', owner: 6, age: 90, resting: true, position: { x: 1390, y: 690 }, velocity: { x: 0, y: 0 } },
        { id: 4, kind: 'boomerang', owner: 0, charge: 1, age: 20, position: { x: 1300 + (at - 130) * 13, y: 401 + (at - 130) * 14 }, velocity: { x: 780, y: 840 } },
      ].filter(({ id }) => id !== 4 || (at > 130 && at < 170)) as Round['shots'];
      const tell = (seat: number, action: Extract<RoundEvent, { type: 'boomerang' }>['action'], x: number, y: number) => events.push({ type: 'boomerang', seat, action, position: { x, y } });
      if (at % 60 === 0) {
        events.push({ type: 'fire', seat: 4, weapon: 'boomerang', position: thrower.position, aim: thrower.aim, charge: 1 });
        tell(5, 'catch', caller.position.x + 30, caller.position.y);
      }
      if (at === 20) tell(6, 'drop', 1390, 690);
      if (at === 40) tell(6, 'recall', 1390, 690);
      if (at === 60) tell(6, 'pickup', dropped.position.x, dropped.position.y);
      if (at === 80) tell(3, 'bounce', 1700, 300);
      if (at === 100) tell(0, 'clash', 460, 250);
      if (at === 120) tell(0, 'lost', 1000, 1008);
      if (at === 150) events.push({ type: 'splash', seat: 7, by: 0, how: 'cut', position: { x: 1560, y: 689 } });
      return events;
    },
  };
}

export const scenes: Record<string, () => Scene> = {
  moods, volley, finale, edges, tiles, boomerangs,
  ...Object.fromEntries((['raft', 'bumper', 'river', 'geyser', 'swing', 'cake', 'grove', 'court', 'playground'] as const).map(id => ['all:' + id, () => everything(id)])),
};
