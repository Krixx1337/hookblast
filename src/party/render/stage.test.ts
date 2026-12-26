import type { Vec2 } from '@hookblast/physics';
import { BrowserAdapter, DOMAdapter, Graphics, Texture, type Mesh } from 'pixi.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createRound, step } from '../sim';
import { goalFor, goalOf } from '../sim/beachball';
import { FLOOR, idle, masher, room, ROOM, setup, shoot as fire } from '../sim/fixtures';
import { SIZED } from '../sim/sizes';
import { FOOTBALL } from '../sim/tuning';
import type { ArenaId, Block, EventId, Round, RoundEvent, Size } from '../sim/types';
import { castOf, dummyOf, type Contender } from '../shell/cast';
import { arenaLook } from './arenas';
import { PAST } from './arenas/scenery';
import type { CameraPlan } from './camera/plans';
import { View } from './camera/view';
import { apart, outlineOf, shapeOf, sunk } from './fakeCanvas';
import { madeOf } from './materials';
import type { MotionChanges } from './motion';
import { Stage } from './stage';
import { SEAT_LOOKS, TEAMS } from './style';
import type { Speck } from './textures';

// Maps that only tests have come without a look. Every real one has to have its own.
vi.mock('./arenas', async original => {
  const { arenaLook } = await original<typeof import('./arenas')>();
  return { arenaLook: (id: ArenaId) => arenaLook(id) ?? arenaLook('raft') };
});

// A stage paints textures and measures words on canvases, which there are none of here. Nobody looks at them.
const context: object = new Proxy({}, { get: (_, key) => (key === 'measureText' ? () => ({ width: 10 }) : () => context), set: () => true });
const createCanvas = () => ({ width: 0, height: 0, getContext: () => context }) as never;
beforeAll(() => {
  DOMAdapter.set({ ...BrowserAdapter, createCanvas, getCanvasRenderingContext2D: () => class {} as never });
  vi.stubGlobal('document', { createElement: createCanvas });
  vi.spyOn(Texture, 'from').mockReturnValue(Texture.EMPTY);
});
afterAll(() => {
  DOMAdapter.set(BrowserAdapter);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const { width: WIDTH, height: HEIGHT } = ROOM;
const SPECKS: Speck[] = ['dot', 'drop', 'shard', 'star', 'puff', 'boom', 'ring', 'streak', 'confetti'];
const textures = Object.fromEntries(SPECKS.map(speck => [speck, Texture.EMPTY])) as Record<Speck, Texture>;
const [you, bot] = castOf([{ device: 'any', gummy: 'cat' }]);
const [one, two] = castOf([{ device: 'keyboard', gummy: 'cat' }, { device: { pad: 0 }, gummy: 'blob' }]);

function focusOf(crew: readonly Contender[], followCamera = true, size: Size = ROOM) {
  const round = createRound({ event: 'playground', arena: 'playground', seed: 1, difficulty: 'normal', drivers: crew.map(({ driver }) => driver) });
  Object.assign(round, { size });
  const view = new View();
  const stage = new Stage(round, crew.map(({ look }) => look), textures, { shake: 0, flashes: true, followCamera }, view);
  for (let i = 0; i < 5; i++) {
    step(round, []);
    stage.observe(round);
    stage.draw(round, 1, 1 / 60);
  }
  return { focus: { ...view.focus }, you: { ...round.players[0].position }, others: round.players.slice(1).map(({ position }) => position) };
}

it('follows the only person, with a dummy or a bot beside them', () => {
  for (const other of [dummyOf(bot), bot]) {
    const { focus, you: at } = focusOf([you, other]);
    expect(focus.x).toBeCloseTo(at.x);
    expect(focus.y).toBeCloseTo(at.y);
  }
});

it('stays on the whole arena for two people, or with the setting off', () => {
  const middle = { x: WIDTH / 2, y: HEIGHT / 2 };
  expect(focusOf([one, two, dummyOf(bot)]).focus).toEqual(middle);
  expect(focusOf([you, dummyOf(bot)], false).focus).toEqual(middle);
});

describe('on a map of three screens', () => {
  const size = { width: WIDTH * 3, height: HEIGHT * 1.5 };

  it('still follows the only person', () => {
    const { focus, you: at } = focusOf([you, dummyOf(bot)], true, size);
    expect(focus.x).toBeCloseTo(at.x);
    expect(focus.y).toBeCloseTo(at.y);
  });

  it('goes over to whoever is left once the only person is out', () => {
    const { place, draw, round } = shoot(crewOf(), { size });
    [500, 4000, 4300, 800].forEach((x, seat) => place(seat, x, 900));
    round.players[3].out = { tick: 1, place: 4 };
    expect(draw(3).x).toBeCloseTo(500);
    round.players[0].out = { tick: 1, place: 3 };
    expect(draw(60).x).toBeCloseTo(4150);
  });

  it('frames two people and leaves the dummy out, and one person with the setting off', () => {
    const both = focusOf([one, two, dummyOf(bot)], true, size);
    // The start of the map is closer to them than half a window, so the view stops there.
    expect(both.focus.x).toBeCloseTo(Math.max(WIDTH / 2, (both.you.x + both.others[0].x) / 2), 0);
    expect(both.focus.y).toBeGreaterThan(HEIGHT / 2);
    expect(focusOf([you, dummyOf(bot)], false, size).focus).not.toEqual({ x: WIDTH / 2, y: HEIGHT / 2 });
  });
});

/** A round that is only drawn: the test moves people and says what happens. */
function shoot(crew: readonly Contender[], { event = 'dry', followCamera = true, zoom = 1, window = [WIDTH, HEIGHT], arena, size, camera, view = new View() }: {
  event?: 'dry' | 'fuse' | 'football' | 'playground' | 'catch'; followCamera?: boolean; zoom?: number; window?: number[]; arena?: ArenaId; size?: Size; camera?: Partial<CameraPlan>; view?: View;
} = {}) {
  const usual = { dry: 'raft', fuse: 'ratrace', football: 'pitch', playground: 'playground', catch: 'range' } as const;
  const round = createRound({ event, arena: arena ?? usual[event], seed: 1, difficulty: 'normal', drivers: crew.map(({ driver }) => driver) });
  Object.assign(round, { size: size ?? (arena ? round.size : ROOM), tick: 400, startsAt: 0, events: [] });
  round.players.forEach((player, seat) => { player.position = { x: 700 + seat * 150, y: 500 }; });
  view.resize(window[0], window[1]);
  const stage = new Stage(round, crew.map(({ look }) => look), textures, { shake: 0, flashes: true, followCamera, zoom, camera }, view);
  const { width: wide, height: high } = view.pane;
  const shot = {
    round, stage, view,
    place: (seat: number, x: number, y = 500) => { round.players[seat].position = { x, y }; },
    draw(frames = 1, ...events: RoundEvent[]) {
      for (let i = 0; i < frames; i++) {
        round.events = i ? [] : events;
        stage.observe(round);
        stage.draw(round, 1, 1 / 60);
      }
      return shot.seen();
    },
    /** What is really on screen, from what Pixi is told. */
    seen() {
      const { pivot: { x, y }, scale: { x: scale } } = stage.view;
      return { x, y, zoom: scale, left: x - wide / 2 / scale, right: x + wide / 2 / scale, top: y - high / 2 / scale, bottom: y + high / 2 / scale };
    },
  };
  return shot;
}
const crewOf = () => [you, ...castOf([]).slice(1)];

describe.each(['blocker', 'lanterns', 'coldstore'] as const)('stuck in the freeze on %s', arena => {
  /** Holds the first player in the frost, for this many ticks so far. */
  const stuckAt = (shot: ReturnType<typeof shoot>, x: number, y: number, ticks: number) => {
    const { round, place } = shot;
    Object.assign(round, { rules: { ...round.rules, freeze: { ...round.rules.freeze, hold: true } } });
    [1, 2, 3].forEach(seat => place(seat, round.size.width / 2 + seat * 60, round.size.height * 0.6));
    place(0, x, y);
    round.players[0].ice = { from: round.tick - ticks, until: round.tick + 180 };
  };

  it('goes with you as you fall, then back to the room, and to you again once free', () => {
    const shot = shoot(crewOf(), { arena });
    const { width, height } = shot.round.size;
    stuckAt(shot, 300, height + 400, 5);
    expect(shot.draw(3)).toMatchObject({ x: 300, y: height + 400 });
    stuckAt(shot, 300, height + 400, 60);
    const back = shot.draw(60);
    expect(back.y).toBeLessThan(height * 0.75);
    expect(back.x).toBeGreaterThan(width * 0.25);
    expect(back.bottom).toBeLessThan(height + 200);
    shot.round.players[0].ice = undefined;
    expect(shot.draw(60).y).toBeCloseTo(height + 400);
  });

  it('does not open up a shared screen for them', () => {
    const shot = shoot(crewOf(), { arena, followCamera: false, camera: { shared: 'map' } });
    stuckAt(shot, -400, 500, 60);
    const { x, zoom } = shot.draw(60);
    expect(x).toBeCloseTo(shot.round.size.width / 2);
    stuckAt(shot, -400, 500, 5);
    expect(shot.draw(60).zoom).toBeLessThan(zoom);
  });
});

it.each<[ArenaId, Partial<Block>]>([['volcano', {}], ['icebox', { tough: true }], ['pagoda', { load: 1 }], ['towers', { load: 1 }],
  // Each in another part of it.
  ['playground', { x: 320 }], ['playground', { x: 2720 }], ['playground', { x: 3520, load: 1 }], ['playground', { x: 4640, tough: true }], ['playground', { x: 5120 }],
])('throws pieces on %s in the colours of what broke: %o', (arena, extra) => {
  const { round, stage, draw } = shoot([you, bot], { arena });
  const tile: Block = { id: 9999, kind: 'brittle', x: 640, y: 320, width: 32, height: 32, broken: false, ...extra };
  round.blocks.push(tile);
  const { colors } = madeOf(tile, arenaLook(arena));
  const position = { x: 640, y: 330 };
  const pieces = (type: 'crack' | 'break') => {
    for (const spark of stage.effects.sparks['live']) spark.age = Infinity;
    draw(1, { type, blocks: [tile.id], position, by: 0 });
    return new Set(stage.effects.sparks['live'].filter(({ look }) => look === 'shard').map(({ color }) => color));
  };
  expect(pieces('crack')).toEqual(new Set([colors[1].main, colors[1].light]));
  expect(pieces('break')).toEqual(new Set(colors.map(({ main }) => main)));
});

describe('words', () => {
  const position = { x: 1000, y: 500 };
  const hit = (seat: number, by: number): RoundEvent => ({ type: 'hit', seat, by, power: 900, wobble: 0, weapon: 'hammer' });
  const said = (crew: readonly Contender[], ...events: RoundEvent[]) => {
    const { draw, stage } = shoot(crew);
    draw(1, ...events);
    return stage.effects.callouts['live'].map(({ word: { text }, size, life }) => ({ text, size, life }));
  };

  it('are bigger and stay longer about you than about bots, and in between with several people', () => {
    const out = (seat: number, by: number): RoundEvent => ({ type: 'splash', seat, by, how: 'burst', position });
    const [[mine], [theirs], [crowd]] = [said(crewOf(), out(1, 0)), said(crewOf(), out(2, 3)), said([one, two, ...castOf([]).slice(2)], out(1, 0))];
    expect(mine.size).toBeGreaterThan(crowd.size);
    expect(crowd.size).toBeGreaterThan(theirs.size);
    expect(mine.life).toBeGreaterThan(theirs.life);
    expect(mine.life).toBeLessThan(1);
  });

  it('come one to a hit, about the biggest thing it did', () => {
    const at = { position };
    expect(said(crewOf(), { type: 'smash', seat: 1, by: 0, ...at }, hit(1, 0)).map(({ text }) => text)).toEqual(['SMASH!']);
    expect(said(crewOf(), hit(1, 0), { type: 'freeze', seat: 1, by: 0, ...at }).map(({ text }) => text)).toEqual(['FROZEN!']);
    expect(said(crewOf(), hit(1, 0), { type: 'tag', seat: 1, by: 0, ...at }).map(({ text }) => text)).toEqual(['PASSED!']);
    expect(said(crewOf(), hit(0, 1), { type: 'tag', seat: 0, by: 1, ...at }).map(({ text }) => text)).toEqual(['YOU’RE IT!']);
    // Somebody else's hit in the same step keeps its own.
    expect(said(crewOf(), hit(1, 0), { type: 'smash', seat: 2, by: 0, ...at })).toHaveLength(2);
  });

  it('name what you picked up, not what bots did', () => {
    const pickup = (seat: number): RoundEvent => ({ type: 'pickup', seat, weapon: 'laser', position } as RoundEvent);
    expect(said(crewOf(), pickup(0)).map(({ text }) => text)).toEqual(['LASER!']);
    expect(said(crewOf(), pickup(1))).toEqual([]);
  });
});

it('the mouse points at what is under it, in every shot', () => {
  const shots = [shoot(crewOf()), shoot(crewOf(), { followCamera: false }), shoot(crewOf(), { followCamera: false, size: { width: WIDTH * 3, height: 1620 } })];
  for (const { draw, view, place } of shots) {
    place(0, 1200, 700);
    const { left, top, right, bottom } = draw(3);
    const [corner, middle] = [view.toWorld({ x: 0, y: 0 }), view.toWorld({ x: WIDTH / 2, y: HEIGHT / 2 })];
    for (const [got, wanted] of [[corner.x, left], [corner.y, top], [middle.x, (left + right) / 2], [middle.y, (top + bottom) / 2]]) expect(got).toBeCloseTo(wanted);
  }
});

const WINDOWS = [[3840, 1080], [2560, 1080], [1920, 1080], [600, 900]];
const SIZES: Size[] = [ROOM, { width: 1280, height: 720 }, { width: WIDTH * 6, height: HEIGHT * 2 }, { width: 1200, height: 2400 }, { width: 640, height: 4800 }];

/** Whether there is sea and backdrop wherever you look right now. */
function covered({ stage, seen }: ReturnType<typeof shoot>, what: string): void {
  const { left, right, top, bottom, zoom } = seen();
  // A shake moves the picture a bit on top.
  const shake = 17 / zoom;
  const [{ position, scale }] = stage.view.children;
  const sea = stage.sea.front.getLocalBounds();
  const gaps = {
    left: left - shake - (position.x - PAST * scale.x), right: position.x + (1280 + PAST) * scale.x - right - shake,
    top: top - shake - (position.y - PAST * scale.y), bottom: position.y + (720 + PAST) * scale.y - bottom - shake,
    seaLeft: left - shake - sea.minX, seaRight: sea.maxX - right - shake, seaBottom: sea.maxY - bottom - shake,
  };
  expect(Object.entries(gaps).filter(([, gap]) => gap <= 0), what).toEqual([]);
}

describe('sea and backdrop reach as far as the view does, in any window and on any map', () => {
  it('for follow, furthest out', () => {
    for (const size of SIZES) for (const window of WINDOWS) for (const x of [-420, 200, size.width + 420]) for (const y of [-300, size.height]) {
      const shot = shoot(crewOf(), { zoom: 0.7, window, size });
      shot.place(0, x, y);
      shot.draw(2);
      covered(shot, `${size.width} × ${size.height} in ${window}, at ${x} ${y}`);
    }
  });

  const cases = (['group', 'map'] as const).flatMap(shared => SIZES.map(size => ({ shared, size, name: `${size.width} × ${size.height}` })));
  it.each(cases)('for $shared on $name, also with people off the sides, and while it goes to the last knockout', ({ shared, size }) => {
    for (const window of WINDOWS) for (const zoom of shared === 'group' ? [0.5, 0.25] : [0.5]) {
      for (const [one, other] of [[0.2, 0.8], [-1, 0.5], [0.5, 2], [-1, 2]]) {
        const shot = shoot(crewOf(), { followCamera: false, window, size, camera: { shared, zoom: [zoom, 1] } });
        const at = (share: number) => (share < 0 ? -420 : share > 1 ? size.width + 420 : size.width * share);
        shot.place(0, at(one), size.height * 0.2);
        [1, 2, 3].forEach(seat => shot.place(seat, at(other), size.height * 0.9));
        const what = `${shared} ${zoom} of ${size.width} × ${size.height} in ${window}, at ${one} ${other}`;
        // Until it is as far out as it goes.
        shot.draw(40);
        covered(shot, what);
        shot.draw(1, { type: 'splash', seat: 1, how: 'slip', position: { x: at(other), y: size.height } }, { type: 'over' });
        for (let i = 1; i <= 3; i++) {
          shot.draw(15);
          covered(shot, `${what}, ${i * 15} frames after the end`);
        }
      }
    }
  });

  it('for the ground too, on a pitch of any size', () => {
    for (const { event, name, arena } of SIZED) if (event === 'football') for (const window of WINDOWS) {
      const shot = shoot(crewOf(), { event, arena, followCamera: false, window, camera: { shared: 'map' } });
      const { bottom, zoom } = shot.draw(2);
      const solids = shot.stage['blocks'].view.getLocalBounds();
      expect(solids.maxY, `${name} in ${window}`).toBeGreaterThan(bottom + 17 / zoom);
    }
  });

  it('without more columns for the sea to move on a taller map', () => {
    const columns = (size: Size) => (shoot(crewOf(), { size }).stage.sea.front.children[0] as Mesh).geometry.positions.length / 4;
    expect(columns({ width: 1920, height: 9600 }) - columns(ROOM)).toBeLessThan(40);
  });
});

/** Every map size, watched from the first step to well after the end. */
describe.each(SIZED)('$event on a $name map', ({ event, arena }) => {
  const watch = (events: (round: Round) => RoundEvent[] = () => []) => {
    const round = createRound(setup(event, arena, 1, 4));
    const stage = new Stage(round, SEAT_LOOKS, textures, { shake: 1, flashes: true, followCamera: false }, new View());
    const hands = [0, 1, 2, 3].map(seat => masher(seat + 1));
    for (let i = 0; i < 400; i++) {
      step(round, hands.map(hand => hand()));
      if (i === 300) round.events = [...round.events, ...events(round)];
      stage.observe(round);
      if (i % 4 === 0) stage.draw(round, 1, 1 / 15);
    }
    return { round, stage };
  };

  it('is drawn, with loud things happening near its far end', () => {
    const { round, stage } = watch(({ size, blocks }) => {
      const position = { x: size.width - 60, y: size.height / 2 };
      const some = blocks.slice(0, 2).map(({ id }) => id);
      return [
        { type: 'break', blocks: some, position, by: 0 }, { type: 'blast', owner: 0, position, radius: 120, weapon: 'grenade' }, { type: 'splash', seat: 1, by: 0, how: 'floor', position },
        { type: 'tide', phase: 'warning' }, { type: 'hurry', seconds: 10 }, { type: 'bang', team: 0, position, force: 1, thrown: [] }, { type: 'caught', seat: 2, by: 3, position }, { type: 'over' },
      ] as RoundEvent[];
    });
    const { x, y } = stage.view.pivot;
    expect(Number.isFinite(x + y + stage.view.scale.x)).toBe(true);
    for (const { x, y } of stage.effects.callouts.view.children) expect(Number.isFinite(x + y)).toBe(true);
    expect(round.tick).toBeGreaterThan(300);
  });
});

describe.each(['small', 'wide', 'tall', 'large'])('on a %s map', name => {
  const stageOf = (wanted: EventId) => {
    const { event, arena } = SIZED.find(one => one.event === wanted && one.name === name)!;
    const round = createRound(setup(event, arena));
    const stage = new Stage(round, SEAT_LOOKS, textures, { shake: 0, flashes: true }, new View());
    stage.draw(round, 1, 1 / 60);
    return { round, stage };
  };

  it('the nets hang in the goals, up to the line where a ball counts', () => {
    const { round: { size, blocks }, stage } = stageOf('football');
    const [left, , right] = stage['goals'].view.children.map(child => child.getLocalBounds());
    const { radius } = FOOTBALL;
    for (const [line, way, team] of [[left.maxX, -1, 1], [right.minX, 1, 0]]) {
      expect(goalFor({ x: line + way * (radius + 3), y: 0 }, size.width)).toBe(team);
      expect(goalFor({ x: line + way * (radius - 3), y: 0 }, size.width)).toBeUndefined();
    }
    for (const { minX, maxX, minY, maxY } of [left, right]) {
      expect(minX).toBeGreaterThan(0);
      expect(maxX).toBeLessThan(size.width);
      expect(blocks.filter(({ x, y, width, height }) => x < maxX - 3 && x + width > minX + 3 && y < maxY - 3 && y + height > minY + 3)).toEqual([]);
    }
  });

  it('the net that a ball blows up in is the one that bulges', () => {
    const { round, round: { size }, stage } = stageOf('football');
    const [, , right] = stage['goals'].view.children as Graphics[];
    const before = right.getLocalBounds().minX;
    stage['goals'].bulge({ x: size.width - 100, y: goalOf(round).bottom - 124 }, 1);
    let furthest = 0;
    for (let i = 0; i < 20; i++) {
      stage['goals'].advance(1 / 60);
      furthest = Math.max(furthest, Math.abs(right.getLocalBounds().minX - before));
    }
    expect(furthest).toBeGreaterThan(3);
  });

  it('the curtain hangs over the net, and each team has its colour on its own half', () => {
    const { round: { size, blocks }, stage } = stageOf('volley');
    const net = blocks.find(({ kind }) => kind === 'net')!;
    const { minX, maxX, minY, maxY } = stage['veil'].view.getLocalBounds();
    expect(Math.abs((minX + maxX) / 2 - (net.x + net.width / 2))).toBeLessThan(4);
    expect(maxX - minX).toBeLessThan(net.width + 20);
    expect(minY).toBeLessThan(0);
    expect(Math.abs(maxY - net.y)).toBeLessThan(8);
    const fills = stage['blocks'].view.children.flatMap(child => (child instanceof Graphics ? child.context.instructions : []))
      .flatMap(({ action, data }) => (action === 'fill' ? [data] : []));
    const [first, second] = TEAMS.map(color => fills.filter(({ style }) => style.color === color).map(({ path }) => path.shapePath.bounds));
    expect(first.map(({ minX, maxX }) => [minX, maxX])).toEqual([[0, size.width / 2]]);
    expect(second.map(({ minX, maxX }) => [minX, maxX])).toEqual([[size.width / 2, size.width]]);
  });
});

it('a new round starts in place, whatever the last one ended on', () => {
  const view = new View();
  const old = shoot(crewOf(), { view });
  old.draw(20, { type: 'splash', seat: 1, how: 'slip', position: { x: 1800, y: 1000 } }, { type: 'over' });
  const { sight } = shoot([one, two], { view }).view;
  expect(sight).toEqual({ left: 0, top: 0, right: WIDTH, bottom: HEIGHT });
});

describe('what used to go wrong', () => {
  it('a knockout glides to the whole map instead of cutting', () => {
    const { round, place, draw } = shoot(crewOf());
    place(0, 250);
    let last = draw(5);
    expect(last.x).toBeCloseTo(250);
    round.players[0].out = { tick: 400, place: 4 };
    for (let i = 0; i < 30; i++) {
      const next = draw();
      expect(Math.abs(next.x - last.x), `frame ${i}`).toBeLessThan(710 * 0.1);
      last = next;
    }
    expect(last.x).toBeCloseTo(960);
  });

  it('the last knockout is in view, wherever you are', () => {
    for (const x of [250, 1750]) {
      const { place, draw } = shoot(crewOf());
      place(0, 2000 - x);
      draw(5);
      const { left, right, zoom } = draw(40, { type: 'splash', seat: 1, how: 'slip', position: { x, y: 1000 } }, { type: 'over' });
      expect(x).toBeGreaterThan(left + 50);
      expect(x).toBeLessThan(right - 50);
      expect(zoom).toBeGreaterThan(1.1);
    }
  });

  it('big words are on screen', () => {
    const { place, draw, stage } = shoot(crewOf(), { event: 'football', zoom: 1.6 });
    place(0, 200);
    draw(60);
    const { left, right } = draw(1, { type: 'point', team: 0, position: { x: 1800, y: 700 } });
    const [word] = stage.effects.callouts.view.children;
    expect(word.x).toBeGreaterThan(left);
    expect(word.x).toBeLessThan(right);
  });

  it('keeps small words about somebody at the top of the view', () => {
    const { place, draw, stage } = shoot([one, two, ...castOf([]).slice(2)]);
    place(2, 1000, 60);
    draw(1, { type: 'freeze', seat: 2, by: 3, position: { x: 1000, y: 60 } });
    expect(stage.effects.callouts.view.children).toHaveLength(1);
  });

  it('opens up for people off the sides wherever water takes you out', () => {
    for (const event of ['dry', 'fuse'] as const) {
      const { place, draw } = shoot([one, two, ...castOf([]).slice(2)], { event });
      place(2, -200);
      expect(draw(90).left, event).toBeLessThan(-200);
    }
    const { place, draw } = shoot([one, two, ...castOf([]).slice(2)], { event: 'catch' });
    place(2, -200);
    expect(draw(90).left).toBeCloseTo(0);
  });

  it('arrows at the edge go along with the view in the same frame', () => {
    const { place, draw, stage } = shoot(crewOf());
    place(1, 1800);
    const gap = () => {
      const { right } = draw();
      const [marker] = stage.markers.slice(1);
      return right - marker.view.children[2].x;
    };
    place(0, 300);
    gap();
    const still = gap();
    place(0, 320);
    expect(gap()).toBeCloseTo(still);
  });

  it('an arrow shows where the ball is, but only while it is out of view', () => {
    const { round, place, draw, stage } = shoot(crewOf(), { event: 'football' });
    const pointer = stage['ballMarker'].view;
    place(0, 300);
    round.ball = { position: { x: 300, y: 500 }, velocity: { x: 0, y: 0 }, radius: 30, spin: 0, servedAt: 0 };
    draw(5);
    expect(pointer.visible).toBe(false);
    round.ball.position = { x: 1800, y: 500 };
    const { right } = draw(5);
    expect(pointer.visible).toBe(true);
    expect(pointer.x).toBeLessThan(right);
    round.ball = undefined;
    draw(1);
    expect(pointer.visible).toBe(false);
  });
});

describe('blows and walls', () => {
  /** The first player's body right after a step that left them at this speed. */
  const after = (was: Vec2, now: Vec2, ...events: RoundEvent[]) => {
    const { round, draw, stage } = shoot(crewOf());
    round.players[0].velocity = was;
    draw(40);
    round.players[0].velocity = now;
    draw(1, ...events);
    return shapeOf(stage['actors'][0].gummy['body'], 0.68 * 1.5);
  };

  it('a blow squashes along its way, whatever they were doing', () => {
    for (const [change, degrees] of [[{ x: 1000, y: 0 }, 0], [{ x: 0, y: -1000 }, 90], [{ x: 700, y: 700 }, 45]] as const) for (const was of [{ x: 0, y: 0 }, { x: -300, y: 200 }]) {
      const { axis, long, thin } = after(was, { x: was.x + change.x, y: was.y + change.y }, { type: 'hit', seat: 0, by: 1, power: 900, wobble: 0.3, weapon: 'grenade' });
      expect(apart(axis, degrees + 90), `${degrees}`).toBeLessThan(8);
      expect(long / thin).toBeGreaterThan(1.4);
    }
  });

  it('a hard wall flattens, and running into one does not', () => {
    const at = (speed: number) => {
      const round = createRound(setup('playground', 'playground', 1, 1));
      round.blocks.push({ id: 999, kind: 'solid', x: 714, y: 0, width: 40, height: 600, broken: false });
      const stage = new Stage(round, SEAT_LOOKS, textures, { shake: 0, flashes: true }, new View());
      Object.assign(round.players[0], { position: { x: 699.9, y: 300 }, velocity: { x: speed, y: 0 } });
      // As if they had been flying for a while.
      stage['impacts']['keep'](round);
      step(round, []);
      stage.observe(round);
      stage.draw(round, 1, 1 / 240);
      expect(round.players[0].velocity.x).toBe(0);
      return shapeOf(stage['actors'][0].gummy['body'], 0.68 * 1.5);
    };
    const { axis, long, thin } = at(1500);
    expect(apart(axis, 90)).toBeLessThan(5);
    expect(long / thin).toBeGreaterThan(1.6);
    const soft = at(500);
    expect(soft.long / soft.thin).toBeLessThan(1.06);
  });
});

describe('in the real simulation', () => {
  /** The first player shoots at the second, who stands on the floor right beside them. */
  function duel(weapon: 'hammer' | 'laser' | 'grenade' | 'boomerang', event: EventId = 'dry') {
    const round = room([{ x: 600, y: 606 }, { x: 650, y: 606 }], [FLOOR], event);
    Object.assign(round.players[0], { weapon, ammo: 3, hand: weapon === 'boomerang' ? 1 : undefined });
    const stage = new Stage(round, SEAT_LOOKS, textures, { shake: 0, flashes: true }, new View());
    const { gummy } = stage['actors'][1];
    const next = (input = idle, alpha = 1) => {
      step(round, [input, idle]);
      stage.observe(round);
      stage.draw(round, alpha, 1 / 60);
      return round.events;
    };
    for (let i = 0; i < 30; i++) next();
    return { round, stage, gummy, next };
  }

  it('somebody hit where they stand never sinks into the floor', () => {
    // Hammers and lasers hit before anybody moves, so those lift them in the same step. The others leave them standing for one more.
    for (const [weapon, standing] of [['hammer', false], ['laser', false], ['grenade', true], ['boomerang', true]] as const) for (const alpha of [0, 0.5, 1]) {
      const { round, gummy, next } = duel(weapon);
      let since = -1;
      for (let i = 0; i < 90 && since < 30; i++) {
        const hit = next(i < 20 ? fire : idle, alpha).some(event => event.type === 'hit' && event.seat === 1);
        if (since < 0 && !hit) continue;
        if (++since === 0) {
          expect(round.players[1].grounded, weapon).toBe(standing);
          expect(gummy['flight'].scale.x).toBeGreaterThan(1.2);
          expect(Math.abs(sunk(gummy))).toBeLessThan(1);
        }
        // High up there is room below.
        expect(sunk(gummy), `${weapon} ${alpha} ${since}`).toBeLessThan(1 + 606 - gummy.view.y);
      }
      expect(since).toBe(30);
    }
  });

  it('whoever is caught jiggles in their bubble', () => {
    const { round, gummy, next } = duel('laser', 'catch');
    // Everybody breathes from a random moment on.
    gummy['time'] = 0;
    const talls: ReturnType<typeof shapeOf>[] = [];
    let events: readonly RoundEvent[] = [];
    for (let i = 0; i < 60 && !events.some(({ type }) => type === 'caught'); i++) events = next(i > 5 ? fire : idle);
    expect(round.players[1].caught).toBeDefined();
    for (let i = 0; i < 90; i++) {
      next();
      talls.push(shapeOf(gummy['body']));
    }
    expect(Math.max(...talls.map(({ long, thin }) => long / thin))).toBeGreaterThan(1.15);
    expect(talls.at(-1)!.long / talls.at(-1)!.thin).toBeLessThan(1.06);
  });
});

it('other numbers for how speed shows count from the next picture on, and none go back', () => {
  const { round, draw, stage } = shoot(crewOf());
  const long = (motion?: MotionChanges) => {
    if (motion) stage['options'].motion = motion;
    draw(40);
    return stage['actors'][0].gummy['flight'].scale.x;
  };
  round.players[0].velocity = { x: 1500, y: 0 };
  const usual = long();
  expect(usual).toBeGreaterThan(1.3);
  expect(long({ stretch: { most: 0.1 } })).toBeCloseTo(1.1, 1);
  expect(long({})).toBeCloseTo(usual, 3);
});

it('somebody thrown trails until they are out, in a bubble or in pieces', () => {
  const gone: ((shot: ReturnType<typeof shoot>) => RoundEvent[])[] = [
    ({ round }) => { round.players[1].out = { tick: 400, place: 4 }; return []; },
    ({ round }) => { round.players[1].caught = { by: 0, tick: 400 }; return []; },
    ({ round }) => [{ type: 'splash', seat: 1, by: 0, how: 'cut', position: round.players[1].position }],
  ];
  for (const go of gone) {
    const shot = shoot(crewOf());
    const { round, draw, place, stage } = shot;
    const [, { ribbon }] = stage['actors'];
    const fly = (...events: RoundEvent[]) => {
      place(1, round.players[1].position.x + 20, 300);
      draw(1, ...events);
    };
    round.players[1].velocity = { x: 1200, y: 0 };
    fly({ type: 'fling', seat: 0, victim: 1, speed: 1200 });
    for (let i = 0; i < 12; i++) fly();
    expect(ribbon.view.visible).toBe(true);
    expect(ribbon['attached']).toBe(true);
    fly(...go(shot));
    expect(ribbon['attached']).toBe(false);
    for (let i = 0; i < 30; i++) fly();
    expect(ribbon.view.visible).toBe(false);
  }
});

it('no trail shows ahead of the body, however it tumbles, and there is no gap between them', () => {
  for (let degrees = 0; degrees < 360; degrees += 45) for (const speed of [400, 1200, 1800]) for (const alpha of [0, 0.4, 1]) {
    const { round, stage, place } = shoot(crewOf());
    const way = { x: Math.cos(degrees * Math.PI / 180), y: Math.sin(degrees * Math.PI / 180) };
    const { gummy, ribbon, at } = stage['actors'][1];
    round.players[1].velocity = { x: way.x * speed, y: way.y * speed };
    for (let i = 0; i < 40; i++) {
      place(1, 900 + way.x * speed / 60 * i, 500 + way.y * speed / 60 * i);
      round.events = i ? [] : [{ type: 'fling', seat: 0, victim: 1, speed: 1200 }];
      stage.observe(round);
      stage.draw(round, alpha, 1 / 60);
      if (i < 12) continue;
      const { x, y, reach } = outlineOf({ view: gummy.view, flight: gummy['flight'] });
      const { positions } = ribbon.view.geometry;
      let ahead = -Infinity;
      for (let j = 0; j < positions.length; j += 2) if (positions[j] || positions[j + 1]) ahead = Math.max(ahead, (positions[j] - x) * way.x + (positions[j + 1] - y) * way.y);
      expect(ahead, `${degrees}° ${speed} ${alpha} ${i}`).toBeLessThan(reach(way.x, way.y));
      // Its tip is under the body.
      const [tipX, tipY] = [positions[0] - x, positions[1] - y];
      const far = Math.hypot(tipX, tipY);
      expect(far, `${degrees}° ${speed} ${alpha} ${i}`).toBeLessThan(reach(tipX / far, tipY / far));
      expect(Math.hypot(positions[0] - at.x, positions[1] - at.y)).toBeLessThan(12);
    }
  }
});

it('drawing changes nothing about the round', () => {
  const round = createRound(setup('dry', 'grove', 3, 4));
  const stage = new Stage(round, SEAT_LOOKS, textures, { shake: 1, flashes: true, followCamera: false }, new View());
  const hands = [0, 1, 2, 3].map(seat => masher(seat + 5));
  for (let i = 0; i < 300; i++) {
    step(round, hands.map(hand => hand()));
    const before = JSON.stringify(round);
    stage.observe(round);
    stage.draw(round, 0.5, 1 / 60);
    if (i % 5 === 0) expect(JSON.stringify(round) === before, `tick ${i}`).toBe(true);
  }
});
