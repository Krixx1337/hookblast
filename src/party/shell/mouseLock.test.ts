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

it('moves the crosshair like Teeworlds: counts times sens, around the player, on a leash', () => {
  const feel = { mouseSens: 200, mouseDistance: 400, rawMouse: false };
  const lock = new MouseLock(canvas, () => feel, lost);
  move({ clientX: 700, clientY: 100, movementX: 90 });
  expect(lock.cursor).toEqual({ x: 700, y: 100 });
  lockTo(canvas);
  Object.assign(lock.crosshair, { x: 0, y: 0 });
  move({ clientX: 700, clientY: 100, movementX: 30, movementY: -20 });
  expect(lock.crosshair).toEqual({ x: 60, y: -40 });
  feel.mouseSens = 50;
  move({ movementX: -20, movementY: 80 });
  expect(lock.crosshair).toEqual({ x: 50, y: 0 });
  // A flick with a fast mouse, all in one event.
  move({ movementX: 3000, movementY: 4000 });
  expect(Math.hypot(lock.crosshair.x, lock.crosshair.y)).toBeCloseTo(400);
  expect(lock.crosshair.y).toBeGreaterThan(300);
});

it('goes without raw input where there is none, and then ignores a jump right after locking', async () => {
  const options: unknown[] = [];
  canvas.requestPointerLock = async (wanted?: PointerLockOptions) => {
    options.push(wanted);
    if (wanted) throw new DOMException('no raw input', 'NotSupportedError');
  };
  const lock = new MouseLock(canvas, () => ({ mouseSens: 100, mouseDistance: 400, rawMouse: true }), lost);
  lock.hold(0);
  await Promise.resolve().then(() => {}).then(() => {});
  lock.hold(1000);
  expect(options).toEqual([{ unadjustedMovement: true }, undefined]);
  lockTo(canvas);
  move({ movementX: -5000 });
  expect(lock.crosshair).toEqual({ x: 200, y: 0 });
  // The same later on is just a fast flick.
  move({ movementX: -5000 });
  expect(lock.crosshair.x).toBeCloseTo(-400);
});

it('tells Escape apart from letting go for a menu', () => {
  const lock = new MouseLock(canvas, () => ({ mouseSens: 200, mouseDistance: 400, rawMouse: false }), lost);
  lockTo(canvas);
  lock.release();
  expect(lost).not.toHaveBeenCalled();
  lockTo(canvas);
  lockTo(null);
  expect(lost).toHaveBeenCalledTimes(1);
});

it('asks again after a refusal, but not every frame, and not while locked', () => {
  const lock = new MouseLock(canvas, () => ({ mouseSens: 200, mouseDistance: 400, rawMouse: false }), lost);
  for (let now = 0; now < 1000; now += 16) lock.hold(now);
  expect(asked).toHaveBeenCalledTimes(3);
  lockTo(canvas);
  lock.hold(5000);
  expect(asked).toHaveBeenCalledTimes(3);
});

it('asks for raw input only when that is wanted, from the next lock on', () => {
  const options: unknown[] = [];
  canvas.requestPointerLock = async (wanted?: PointerLockOptions) => { options.push(wanted); };
  const feel = { mouseSens: 200, mouseDistance: 400, rawMouse: false };
  const lock = new MouseLock(canvas, () => feel, lost);
  lock.hold(0);
  feel.rawMouse = true;
  lock.hold(1000);
  expect(options).toEqual([undefined, { unadjustedMovement: true }]);
});
