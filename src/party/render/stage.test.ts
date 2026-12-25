import { BrowserAdapter, DOMAdapter, Texture } from 'pixi.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createRound, step } from '../sim';
import { HEIGHT, ONE_SCREEN, WIDTH, type RoundEvent, type Size } from '../sim/types';
import { castOf, dummyOf, type Contender } from '../shell/cast';
import { PAST } from './arenas/scenery';
import { View } from './camera/view';
import { Stage } from './stage';
import type { Speck } from './textures';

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

const SPECKS: Speck[] = ['dot', 'drop', 'shard', 'star', 'puff', 'boom', 'ring', 'streak', 'confetti'];
const textures = Object.fromEntries(SPECKS.map(speck => [speck, Texture.EMPTY])) as Record<Speck, Texture>;
const [you, bot] = castOf([{ device: 'any', gummy: 'cat' }]);
const [one, two] = castOf([{ device: 'keyboard', gummy: 'cat' }, { device: { pad: 0 }, gummy: 'blob' }]);

function focusOf(crew: readonly Contender[], followCamera = true, size: Size = ONE_SCREEN) {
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
function shoot(crew: readonly Contender[], { event = 'dry', followCamera = true, zoom = 1, window = [WIDTH, HEIGHT], size = ONE_SCREEN, view = new View() }: {
  event?: 'dry' | 'fuse' | 'football' | 'playground' | 'catch'; followCamera?: boolean; zoom?: number; window?: number[]; size?: Size; view?: View;
} = {}) {
  const arena = { dry: 'raft', fuse: 'dome', football: 'pitch', playground: 'playground', catch: 'range' } as const;
  const round = createRound({ event, arena: arena[event], seed: 1, difficulty: 'normal', drivers: crew.map(({ driver }) => driver) });
  Object.assign(round, { size, tick: 400, startsAt: 0, events: [] });
  round.players.forEach((player, seat) => { player.position = { x: 700 + seat * 150, y: 500 }; });
  view.resize(window[0], window[1]);
  const stage = new Stage(round, crew.map(({ look }) => look), textures, { shake: 0, flashes: true, followCamera, zoom }, view);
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

it('the mouse points at what is under it, in every shot', () => {
  const shots = [shoot(crewOf()), shoot(crewOf(), { followCamera: false }), shoot(crewOf(), { followCamera: false, size: { width: WIDTH * 3, height: 1620 } })];
  for (const { draw, view, place } of shots) {
    place(0, 1200, 700);
    const { left, top, right, bottom } = draw(3);
    const [corner, middle] = [view.toWorld({ x: 0, y: 0 }), view.toWorld({ x: WIDTH / 2, y: HEIGHT / 2 })];
    for (const [got, wanted] of [[corner.x, left], [corner.y, top], [middle.x, (left + right) / 2], [middle.y, (top + bottom) / 2]]) expect(got).toBeCloseTo(wanted);
  }
});

it('sea and backdrop reach as far as the view does, in any window and on any map', () => {
  for (const size of [ONE_SCREEN, { width: 1280, height: 720 }, { width: WIDTH * 6, height: HEIGHT * 2 }, { width: 1200, height: 2400 }]) {
    for (const window of [[3840, 1080], [2560, 1080], [1920, 1080], [600, 900]]) {
      for (const x of [-420, 200, size.width + 420]) {
        for (const y of [-300, size.height]) {
          const { place, draw, stage } = shoot(crewOf(), { zoom: 0.7, window, size });
          place(0, x, y);
          const { left, right, top, bottom } = draw(2);
          const what = `${size.width} × ${size.height} in ${window}, at ${x} ${y}`;
          // A shake moves the picture a bit on top.
          const shake = 17 / 0.7;
          const [{ position, scale }] = stage.view.children;
          expect(position.x - PAST * scale.x, what).toBeLessThan(left - shake);
          expect(position.x + (1280 + PAST) * scale.x, what).toBeGreaterThan(right + shake);
          expect(position.y - PAST * scale.y, what).toBeLessThan(top - shake);
          expect(position.y + (720 + PAST) * scale.y, what).toBeGreaterThan(bottom + shake);
          const sea = stage.sea.front.getLocalBounds();
          expect(sea.minX, what).toBeLessThan(left - shake);
          expect(sea.maxX, what).toBeGreaterThan(right + shake);
          expect(sea.maxY, what).toBeGreaterThan(bottom + shake);
        }
      }
    }
  }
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
});
