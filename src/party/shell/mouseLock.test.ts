// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest';
import { MouseLock } from './mouseLock';

let element: Element | null;
let canvas: HTMLCanvasElement;
let lost = vi.fn();
const asked = vi.fn();

const lockTo = (next: Element | null) => {
  element = next;
  document.dispatchEvent(new Event('pointerlockchange'));
};
const move = (values: Partial<Record<'clientX' | 'clientY' | 'movementX' | 'movementY', number>>) =>
  window.dispatchEvent(Object.assign(new Event('mousemove'), { clientX: 0, clientY: 0, movementX: 0, movementY: 0, ...values }));

beforeEach(() => {
  element = null;
  lost = vi.fn();
  asked.mockClear();
  canvas = document.createElement('canvas');
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, right: 800, bottom: 450 }) as DOMRect;
  canvas.requestPointerLock = async () => { asked(); };
  Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => element });
  document.exitPointerLock = () => lockTo(null);
});

it('carries on from the real cursor and keeps its own inside the game', () => {
  const lock = new MouseLock(canvas, lost);
  move({ clientX: 700, clientY: 100 });
  lockTo(canvas);
  move({ clientX: 700, clientY: 100, movementX: -50, movementY: 20 });
  expect(lock.cursor).toEqual({ x: 650, y: 120 });
  move({ movementX: 400, movementY: -400 });
  expect(lock.cursor).toEqual({ x: 800, y: 0 });
  move({ movementX: -5000 });
  expect(lock.cursor).toEqual({ x: 800, y: 0 });
});

it('tells Escape apart from letting go for a menu', () => {
  const lock = new MouseLock(canvas, lost);
  lockTo(canvas);
  lock.release();
  expect(lost).not.toHaveBeenCalled();
  lockTo(canvas);
  lockTo(null);
  expect(lost).toHaveBeenCalledTimes(1);
});

it('asks again after a refusal, but not every frame, and not while locked', () => {
  const lock = new MouseLock(canvas, lost);
  for (let now = 0; now < 1000; now += 16) lock.hold(now);
  expect(asked).toHaveBeenCalledTimes(3);
  lockTo(canvas);
  lock.hold(5000);
  expect(asked).toHaveBeenCalledTimes(3);
});
