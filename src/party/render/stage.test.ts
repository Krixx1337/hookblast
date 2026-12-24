import { BrowserAdapter, DOMAdapter, Texture } from 'pixi.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createRound, step } from '../sim';
import { HEIGHT, ONE_SCREEN, WIDTH, type Size } from '../sim/types';
import { castOf, dummyOf, type Contender } from '../shell/cast';
import { frameFor } from './frame';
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
  const stage = new Stage(round, crew.map(({ look }) => look), textures, { shake: 0, flashes: true, followCamera }, frameFor(WIDTH, HEIGHT));
  for (let i = 0; i < 5; i++) {
    step(round, []);
    stage.observe(round);
    stage.draw(round, 1, 1 / 60);
  }
  return { focus: { ...stage.effects.camera.focus }, you: { ...round.players[0].position }, others: round.players.slice(1).map(({ position }) => position) };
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

  it('frames two people and leaves the dummy out, and one person with the setting off', () => {
    const both = focusOf([one, two, dummyOf(bot)], true, size);
    // The start of the map is closer to them than half a window, so the view stops there.
    expect(both.focus.x).toBeCloseTo(Math.max(WIDTH / 2, (both.you.x + both.others[0].x) / 2), 0);
    expect(both.focus.y).toBeGreaterThan(HEIGHT / 2);
    expect(focusOf([you, dummyOf(bot)], false, size).focus).not.toEqual({ x: WIDTH / 2, y: HEIGHT / 2 });
  });
});
