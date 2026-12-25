import { createCharacterState, type Vec2 } from '@hookblast/physics';
import { physicsOf, rulesOf } from '../sim/rules';
import type { ArenaId, Block, BlockKind, EventId, Player, Round, RoundEvent, Shot } from '../sim/types';
import { REACH } from './camera/view';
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
    own: { weapon: 'grenade' }, weapon: 'grenade', ammo: Infinity, cooldown: 0, reload: 40, hitAt: -999, grounded: true, ...extra,
  };
}

let ids = 0;
const block = (kind: BlockKind, x: number, y: number, width: number, height: number, extra: Partial<Block> = {}): Block =>
  ({ id: ++ids, kind, x, y, width, height, broken: false, ...extra });

function blank(event: EventId, arena: ArenaId, players: Player[]): Round {
  return {
    setup: { event, arena, seed: 1, drivers: players.map(p => p.driver), difficulty: 'normal' },
    rules: rulesOf({ event }), size: REACH, physics: physicsOf({ event }), tick: 200, startsAt: 120, players, blocks: [], shots: [], crates: [], geysers: [], areas: [], frost: [],
    score: [0, 0], splashes: players.map(() => 0), events: [], over: false, winners: [],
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
      if (t % 60 === 0) return [{ type: 'fire', seat: p.seat, weapon: p.weapon, mod: p.mod, position: p.position, aim: p.aim }];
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
  const players = cells.map(({ column, row }, seat) => player(seat, 62 + column * 105, 130 + row * 165, { weapon: (['grenade', 'hammer', 'laser'] as const)[row % 3] }));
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
    player(0, 420, 506), player(1, 760, 506, { wobble: 0.6, weapon: 'hammer', aim: { x: -1, y: -0.1 } }),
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
  round.crates = [{ id: 1, weapon: 'hammer', position: { x: 520, y: 150 }, falling: true }, { id: 3, weapon: 'boomerang', position: { x: 180, y: 340 }, falling: false }];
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
      if (t % 90 === 0) events.push({ type: 'fire', seat: 1, weapon: 'hammer', position: zest.position, aim: zest.aim });
      if (t % 45 === 0) round.shots.push({ id: ++shot, kind: (['grenade', 'balloon'] as const)[shot % 2], owner: shot % 4, position: { x: 200, y: 420 }, velocity: { x: 500, y: -420 }, age: 0 });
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

/**
 * Every state of a boomerang, three shelves of them. Top: in the hand, winding up, special, several. Middle: slash, parry,
 * orbit, fling, a cut. Bottom: flying straight, bent, coming back, giant, bomb, lying about, grey.
 */
function boomerangs(): Scene {
  const top = [140, 350, 560, 770, 980, 1190, 1400, 1610, 1800];
  const players = [
    ...top.map((x, seat) => player(seat, x, 291, { weapon: 'boomerang', hand: 1, aim: { x: 1, y: -0.05 } })),
    ...[180, 560, 900, 1240, 1640].map((x, i) => player(top.length + i, x, 625, { weapon: 'boomerang', hand: i === 2 ? 0 : 1, aim: { x: 1, y: -0.05 } })),
    ...[100, 1180].map((x, i) => player(top.length + 5 + i, x, 961, { weapon: 'boomerang', hand: 0, aim: { x: 1, y: -0.05 } })),
  ];
  const round = blank('dry', 'grove', players);
  round.rules.strike = 'out';
  round.water = 1040;
  round.blocks = [block('solid', 40, 306, 1840, 48), block('solid', 40, 640, 1840, 48), block('solid', 40, 976, 1840, 48)];
  round.crates = (['triple', 'big', 'bomb'] as const).map((mod, i) => ({ id: 90 + i, weapon: 'boomerang', mod, position: { x: 1000 + i * 110, y: 150 }, falling: i === 1 }));
  const [, half, full, triple, big, bomb, two, three, tripleWinding] = players;
  const [slasher, parrier, spinner, slicer, victim] = players.slice(top.length);
  const thrower = top.length + 5;
  half.charge = 0.5;
  Object.assign(triple, { mod: 'triple', charge: 0.7, aim: { x: 0.9, y: -0.4 } });
  big.mod = 'big';
  Object.assign(bomb, { mod: 'bomb', charge: 0.6 });
  two.hand = 2;
  three.hand = 3;
  Object.assign(tripleWinding, { mod: 'triple', aim: { x: -1, y: 0 } });
  const looks = players.map((_, seat) => (seat ? SEAT_LOOKS[seat % 4] : you[0]));
  return {
    round, looks,
    tick(t) {
      const at = t % 240;
      const events: RoundEvent[] = [];
      const tell = (seat: number, action: Extract<RoundEvent, { type: 'boomerang' }>['action'], position: Vec2) => events.push({ type: 'boomerang', seat, action, position });
      full.charge = Math.min(1, at / 42);
      full.aim = { x: -0.8, y: -0.6 };
      const beat = at % 60;
      // Slashes come every second, and the parry when the boomerang gets there.
      if (beat === 20) for (const { seat, position, aim } of [slasher, parrier]) {
        players[seat].slashAt = round.tick + 1;
        events.push({ type: 'slash', seat, position, aim });
      }
      const met = { x: parrier.position.x + 62, y: parrier.position.y - 6 };
      if (beat === 21) tell(parrier.seat, 'parry', met);
      const turn = at / 9;
      const saw = { x: spinner.position.x + Math.cos(turn) * 80, y: spinner.position.y + Math.sin(turn) * 80 };
      const spinning = at < 200;
      if (at === 0) tell(spinner.seat, 'orbit', saw);
      if (at === 200) tell(spinner.seat, 'fling', saw);
      victim.out = at >= 150 ? { tick: 1, place: 4 } : undefined;
      victim.position = at >= 150 ? { x: 1640, y: round.water! } : { x: 1640, y: 625 };
      if (at === 150) events.push({ type: 'splash', seat: victim.seat, by: slicer.seat, how: 'cut', trick: (['bank', 'curve', 'orbit', 'parry'] as const)[Math.floor(t / 240) % 4], position: { x: 1640, y: 625 } });
      if (at === 60) tell(1, 'steal', players[1].position);
      if (at === 90) events.push({ type: 'pickup', seat: 4, weapon: 'boomerang', mod: 'big' });
      const flying = (id: number, x: number, y: number, vx: number, vy: number, extra: Partial<Shot> = {}): Shot =>
        ({ id, kind: 'boomerang', owner: thrower, charge: 1, age: 20, position: { x, y }, velocity: { x: vx, y: vy }, ...extra });
      const out = beat / 60;
      const bend = out * 1.9 - 0.95;
      round.shots = [
        flying(1, 160 + out * 420, 790, 420, 0, { age: beat }),
        flying(2, 640 + Math.sin(bend) * 230, 920 - Math.cos(bend) * 170, Math.cos(bend) * 420, Math.sin(bend) * 320, { curve: 0.9, age: beat }),
        flying(3, 1270 - out * 300, 750, -300, 0, { returning: true }),
        flying(4, 1000 + out * 200, 880, 200, 0, { mod: 'big', owner: thrower + 1 }),
        flying(5, 1360 + out * 220, 750, 220, 0, { mod: 'bomb', owner: 2 }),
        flying(6, 1400, 962, 0, 0, { resting: true, owner: 1 }),
        flying(7, 1560, 962, 0, 0, { resting: true, stray: true, owner: 1 }),
        flying(8, 1740, 962, 0, 0, { resting: true, stray: true, mod: 'big', owner: 1 }),
        beat < 21 ? flying(9, met.x + (21 - beat) * 12, met.y, -720, 0, { owner: 1 })
          : flying(9, met.x + (beat - 21) * 5, met.y - (beat - 21) * 2, 300, -120, { owner: 1, sentBy: parrier.seat }),
        spinning ? flying(10, saw.x, saw.y, -Math.sin(turn) * 700, Math.cos(turn) * 700, { owner: spinner.seat, orbiting: true })
          : flying(10, saw.x + (at - 200) * 14, spinner.position.y - 130, 840, 0, { owner: spinner.seat }),
        ...(at > 130 && at < 170 ? [flying(11, 1640 + (at - 150) * 18, 620, 1080, 0, { owner: slicer.seat })] : []),
      ];
      return events;
    },
  };
}

/** Bamboo thin and thick, cut every which way, and loads that creak, fall and land on somebody. Stone doesn't care. */
function bamboo(arena: ArenaId): Scene {
  const players = [player(0, 300, 961), player(1, 700, 961), player(2, 1220, 961), player(3, 1700, 721)];
  for (const p of players) Object.assign(p, { weapon: 'boomerang', hand: 1 });
  const round = blank('dry', arena, players);
  round.rules.strike = 'out';
  round.water = 1050;
  const T = 32;
  const cells = (x: number, y: number, cols: number, rows: number, extra: Partial<Block> = {}) =>
    Array.from({ length: cols * rows }, (_, i) => block('brittle', x + (i % cols) * T, y + Math.floor(i / cols) * T, T, T, extra));
  const ground = block('solid', 64, 976, 1792, 104);
  const thin = cells(544, 720, 1, 8, { stem: 1 });
  const thick = cells(800, 720, 1, 8, { stem: 1, tough: true });
  const heavy = block('solid', 512, 656, 352, 64, { load: 1 });
  const loneStem = cells(1200, 784, 1, 6, { stem: 2 });
  const board = block('solid', 1104, 752, 224, 32, { load: 2 });
  const wall = [...cells(160, 720, 1, 8), ...cells(224, 720, 1, 8, { tough: true })];
  const bridge = [...cells(1504, 736, 6, 1), ...cells(1696, 736, 4, 1, { tough: true })];
  round.blocks = [
    ground, block('solid', 0, 32, 64, 1048), block('solid', 1856, 32, 64, 1048), block('solid', 1440, 736, 64, 240), block('solid', 1824, 736, 32, 240),
    block('solid', 128, 656, 160, 64), heavy, board, ...thin, ...thick, ...loneStem, ...wall, ...bridge,
  ];
  const ids = (blocks: Block[]) => blocks.map(({ id }) => id);
  const start = new Map(round.blocks.map(b => [b, b.y]));
  return {
    round, looks: you,
    tick(t) {
      const at = t % 420;
      const events: RoundEvent[] = [];
      const cut = (blocks: Block[], by = 0) => {
        for (const b of blocks) b.broken = true;
        events.push({ type: 'break', blocks: ids(blocks), position: { x: blocks[0].x - 20, y: blocks[0].y + 16 }, by });
      };
      const fall = (load: Block, from: number, floor: number, victim: Player | undefined) => {
        const position = { x: load.x + load.width / 2, y: load.y + load.height / 2 };
        const tell = (phase: 'creak' | 'fall' | 'land') => events.push({ type: 'timber', load: load.load!, phase, blocks: [load.id], position, by: 0 });
        if (at === from) {
          load.creaksUntil = round.tick + 46;
          tell('creak');
        }
        if (at === from + 46) {
          load.falling = true;
          cut(round.blocks.filter(({ stem, broken }) => stem === load.load && !broken));
          tell('fall');
        }
        if (!load.falling) return;
        load.y = Math.min(floor - load.height, load.y + (at - from - 46) * 0.8);
        if (load.y < floor - load.height) return;
        load.falling = false;
        tell('land');
        if (!victim) return;
        events.push({ type: 'splash', seat: victim.seat, by: 0, how: 'crush', position: { ...victim.position } });
        victim.out = { tick: round.tick, place: 4 };
        victim.position = { x: victim.position.x, y: round.water! };
      };
      if (at === 0) {
        for (const b of round.blocks) Object.assign(b, { broken: false, cracked: false, creaksUntil: undefined, falling: false, y: start.get(b)! });
        Object.assign(players[1], { out: undefined, position: { x: 700, y: 961 } });
      }
      if (at === 30) {
        for (const b of [thick[4], wall[11]]) b.cracked = true;
        events.push({ type: 'crack', blocks: [thick[4].id, wall[11].id], position: { x: 800, y: 860 }, by: 0 });
      }
      if (at === 60) cut([thin[3], wall[3], bridge[2]]);
      if (at === 90) cut([thick[4], wall[11], bridge[8]]);
      if (at === 210) cut([loneStem[2]], 2);
      fall(heavy, 92, 976, players[1]);
      fall(board, 212, 976, undefined);
      return events;
    },
  };
}

/** 500, 800, 1200 and 1800 px/s, each by themselves and then launched, down to the left off a hook. Right, up and down to the left in turn, round and round the screen. */
function speed(): Scene {
  const speeds = [500, 800, 1200, 1800].flatMap(pace => [pace, pace]);
  const players = speeds.map((_, seat) => player(seat, 0, 0, { grounded: false, airJumpsUsed: seat >> 1 & 1 }));
  const round = blank('playground', 'raft', players);
  const { width, height } = round.size;
  const EACH = 180;
  return {
    round, looks: players.map((_, seat) => SEAT_LOOKS[(seat >> 1) % 4]),
    tick(t) {
      const way = [{ x: 1, y: 0 }, { x: 0, y: -1 }, { x: -0.8, y: 0.6 }][Math.floor(t / EACH) % 3];
      const first = t % EACH === 0;
      players.forEach((p, seat) => {
        const lane = (seat + 0.5) / players.length;
        if (first) p.position = { x: way.y ? width * lane : width / 2, y: way.x && way.y ? height / 2 : way.x ? height * lane : height / 2 };
        p.velocity = { x: way.x * speeds[seat], y: way.y * speeds[seat] };
        p.aim = { x: way.x < 0 ? -1 : 1, y: 0 };
        p.position = { x: (p.position.x + p.velocity.x / 60 + width) % width, y: (p.position.y + p.velocity.y / 60 + height) % height };
      });
      return first ? players.filter(({ seat }) => seat % 2).map(({ seat }) => (way.x < 0
        ? { type: 'fling', seat: (seat + 2) % 8, victim: seat, speed: 700 } : { type: 'hit', seat, by: (seat + 2) % 8, power: 700, wobble: 0.3, weapon: 'grenade' })) : [];
    },
  };
}

export const scenes: Record<string, () => Scene> = {
  moods, speed, volley, finale, edges, tiles, boomerangs, bamboo: () => bamboo('grove'), 'bamboo:raft': () => bamboo('raft'),
  ...Object.fromEntries((['raft', 'bumper', 'river', 'geyser', 'swing', 'cake', 'grove', 'court', 'playground'] as const).map(id => ['all:' + id, () => everything(id)])),
};
