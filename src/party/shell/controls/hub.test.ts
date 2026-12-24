import { describe, expect, it } from 'vitest';
import { DEFAULT_BUTTONS } from '../settings';
import { rebind } from './bindings';
import { ButtonQueue, InputHub, shapeMove, type ConnectedPad } from './hub';

function pad(axes: number[] = [0, 0, 0, 0], down: Record<number, number> = {}): ConnectedPad {
  return { index: 0, connected: true, mapping: 'standard', axes, buttons: Array.from({ length: 16 }, (_, index) => ({ pressed: (down[index] ?? 0) > 0.5, value: down[index] ?? 0 })) };
}

describe('ButtonQueue', () => {
  it('delivers a tap that starts and ends between ticks', () => {
    const button = new ButtonQueue();
    button.press('Space');
    button.release('Space');
    expect([button.next(), button.next(), button.next()]).toEqual([true, false, false]);
  });

  it('delivers a release and re-press between ticks', () => {
    const button = new ButtonQueue();
    button.press('Space');
    button.next();
    button.release('Space');
    button.press('Space');
    expect([button.next(), button.next(), button.next()]).toEqual([false, true, true]);
  });

  it('treats a second button for the same action as a new press', () => {
    const button = new ButtonQueue();
    button.press('A');
    button.next();
    button.press('LB');
    button.release('A');
    expect([button.next(), button.next(), button.next()]).toEqual([false, true, true]);
  });

  it('ends in the real state after mashing, without a long backlog', () => {
    const button = new ButtonQueue();
    for (let i = 0; i < 20; i += 1) { button.press('x'); button.release('x'); }
    button.press('x');
    for (let i = 0; i < 5; i += 1) button.next();
    expect(button.next()).toBe(true);
  });
});

describe('InputHub', () => {
  it('switches to whichever device was used last', () => {
    const hub = new InputHub();
    hub.updatePads([pad([0, 0, 0, 0], { 0: 1 })], 0);
    expect(hub.active.kind).toBe('gamepad');
    expect(hub.nextTick()).toMatchObject({ jump: true });
    hub.useKeyboard(0);
    hub.keyboard.fire.press('mouse');
    expect(hub.nextTick()).toMatchObject({ fire: true, jump: false });
  });

  it('ignores an idle, drifting or permanently deflected pad', () => {
    const hub = new InputHub();
    hub.updatePads([pad([0.12, -0.1, 0.15, 0])], 0);
    expect(hub.active.kind).toBe('keyboard');
    hub.updatePads([{ ...pad([1, 0, 0, 0]), index: 1 }], 0);
    hub.useKeyboard(0);
    for (let i = 0; i < 10; i += 1) hub.updatePads([{ ...pad([1, 0, 0, 0]), index: 1 }], 0);
    expect(hub.active.kind).toBe('keyboard');
  });

  it('is not blocked by an idle pad in the first slot', () => {
    const hub = new InputHub();
    hub.updatePads([pad()], 0);
    hub.updatePads([{ ...pad([0, 0, 0, -1], { 7: 1 }), index: 1 }], 0);
    expect(hub.nextTick()).toMatchObject({ fire: true, aim: { x: 0, y: -1 } });
  });

  it('keeps the last aim while the right stick rests', () => {
    const hub = new InputHub();
    hub.updatePads([pad([0, 0, 0, -1])], 0);
    hub.updatePads([pad([0, 0, 0.05, 0.1])], 0);
    expect(hub.nextTick().aim).toEqual({ x: 0, y: -1 });
  });

  it('jumps on both A and LB, and hooks and fires on the triggers', () => {
    const hub = new InputHub();
    hub.updatePads([pad(undefined, { 4: 1, 6: 0.5, 7: 0.5 })], 0);
    expect(hub.nextTick()).toMatchObject({ jump: true, hook: true, fire: true });
    hub.updatePads([pad(undefined, { 0: 1, 4: 1, 6: 0.25, 7: 0 })], 0);
    expect(hub.nextTick()).toMatchObject({ jump: false, hook: true, fire: false });
    expect(hub.nextTick().jump).toBe(true);
  });

  it('pauses once per Start press', () => {
    const hub = new InputHub();
    hub.updatePads([pad(undefined, { 9: 1 })], 0);
    hub.updatePads([pad(undefined, { 9: 1 })], 0);
    expect(hub.takePause()).toBe(true);
    hub.updatePads([pad(undefined, { 9: 1 })], 0);
    expect(hub.takePause()).toBe(false);
  });

  it('ignores buttons still held from a menu until they are pressed again', () => {
    const hub = new InputHub();
    const held = pad(undefined, { 0: 1, 7: 1 });
    hub.reset(DEFAULT_BUTTONS, [held]);
    hub.updatePads([held], 0);
    expect(hub.nextTick()).toMatchObject({ jump: false, fire: false });
    hub.updatePads([pad()], 0.1);
    hub.updatePads([held], 0.2);
    expect(hub.nextTick()).toMatchObject({ jump: true, fire: true });
  });

  it('follows rebound pad buttons', () => {
    const hub = new InputHub();
    hub.reset(rebind(DEFAULT_BUTTONS, 'jump', 10), []);
    hub.updatePads([pad(undefined, { 0: 1 })], 0);
    expect(hub.nextTick().jump).toBe(false);
    hub.updatePads([pad(undefined, { 10: 1 })], 0);
    expect(hub.nextTick().jump).toBe(true);
  });

  it('says whether the controller that vanished was in use and falls back to keyboard', () => {
    const hub = new InputHub();
    hub.updatePads([pad(undefined, { 0: 1 })], 0);
    expect(hub.active.kind).toBe('gamepad');
    expect(hub.removePad(1)).toBe(false);
    expect(hub.active.kind).toBe('gamepad');
    expect(hub.removePad(0)).toBe(true);
    expect(hub.active).toBe(hub.keyboard);
  });

  it('lets the latest direction key win', () => {
    const { keyboard } = new InputHub();
    keyboard.setDirection(-1, true);
    keyboard.setDirection(1, true);
    expect(keyboard.moveX).toBe(1);
    keyboard.setDirection(1, false);
    expect(keyboard.moveX).toBe(-1);
  });

  it('keeps the previous aim if the crosshair is over the player', () => {
    const hub = new InputHub();
    hub.keyboard.pointAimAt(0, 100);
    hub.keyboard.pointAimAt(0, 0);
    expect(hub.nextTick().aim).toEqual({ x: 0, y: 1 });
  });

  it('takes over by mouse only for 40 px within one fixed 0.3 s window', () => {
    const hub = new InputHub();
    hub.updatePads([pad(undefined, { 0: 1 })], 0);
    hub.updatePads([pad()], 0.1);
    // Endless jitter: 1 px every 10 ms never adds up.
    for (let now = 2; now < 8; now += 0.01) expect(hub.useMouse(1, now)).toBe(false);
    expect(hub.useMouse(25, 9)).toBe(false);
    expect(hub.useMouse(25, 9.1)).toBe(true);
    expect(hub.active.kind).toBe('keyboard');
  });

  it('ignores the mouse while the pad is held or was just used', () => {
    const hub = new InputHub();
    hub.updatePads([pad([1, 0, 0, 0])], 0);
    hub.updatePads([pad([1, 0, 0, 0])], 3);
    expect(hub.useMouse(500, 3.1)).toBe(false);
    hub.updatePads([pad()], 3.2);
    expect(hub.useMouse(500, 3.9)).toBe(false);
    expect(hub.useMouse(500, 4.5)).toBe(true);
  });

  it('lets a held pad win control back, but not a stuck one', () => {
    const hub = new InputHub();
    const held = pad([1, 0, 0, 0]);
    hub.updatePads([held], 0);
    hub.useKeyboard(0.1);
    hub.updatePads([held], 0.3);
    expect(hub.active.kind).toBe('keyboard');
    hub.updatePads([held], 0.7);
    expect(hub.nextTick().move).toBe(1);
    hub.useKeyboard(10);
    hub.updatePads([held], 20);
    expect(hub.active.kind).toBe('keyboard');
  });

  it('keeps aiming at a still free cursor while the player moves', () => {
    const { keyboard } = new InputHub();
    keyboard.setCursor(500, 300);
    keyboard.followCursor({ x: 400, y: 300 });
    expect(keyboard.aim).toEqual({ x: 100, y: 0 });
    keyboard.followCursor({ x: 500, y: 400 });
    expect(keyboard.aim).toEqual({ x: 0, y: -100 });
    keyboard.clearCursor();
    keyboard.followCursor({ x: 0, y: 0 });
    expect(keyboard.aim).toEqual({ x: 0, y: -100 });
  });

  it('releases everything when focus is lost', () => {
    const hub = new InputHub();
    hub.keyboard.setDirection(1, true);
    hub.keyboard.hook.press('mouse');
    hub.nextTick();
    hub.releaseAll();
    expect(hub.nextTick()).toMatchObject({ move: 0, hook: false });
  });
});

describe('shapeMove', () => {
  it('starts moving at 20% just beyond the deadzone', () => {
    expect(shapeMove(0.2)).toBe(0);
    expect(shapeMove(0.201)).toBeCloseTo(0.2);
    expect(shapeMove(-0.201)).toBeCloseTo(-0.2);
  });

  it('reaches full speed at 0.7 tilt and rises steadily', () => {
    expect(shapeMove(0.7)).toBeCloseTo(1);
    expect(shapeMove(-1)).toBe(-1);
    expect(shapeMove(0.45)).toBeGreaterThan(shapeMove(0.3));
  });
});
