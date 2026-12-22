import { describe, expect, it } from 'vitest';
import { ButtonQueue, InputHub, type PadState } from './input';

function pad(axes: number[] = [0, 0, 0, 0], down: Record<number, number> = {}): PadState {
  return { axes, buttons: Array.from({ length: 16 }, (_, index) => ({ pressed: (down[index] ?? 0) > 0.5, value: down[index] ?? 0 })) };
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
    hub.updatePad(0, pad([0, 0, 0, 0], { 0: 1 }));
    expect(hub.active.kind).toBe('gamepad');
    expect(hub.nextTick()).toMatchObject({ jump: true, aimAssist: true });
    hub.activate(hub.keyboard);
    hub.keyboard.fire.press('mouse');
    expect(hub.nextTick()).toMatchObject({ fire: true, jump: false, aimAssist: false });
  });

  it('ignores an idle, drifting or permanently deflected pad', () => {
    const hub = new InputHub();
    hub.updatePad(0, pad([0.12, -0.1, 0.15, 0]));
    expect(hub.active.kind).toBe('keyboard');
    hub.updatePad(1, pad([1, 0, 0, 0]));
    hub.activate(hub.keyboard);
    for (let i = 0; i < 10; i += 1) hub.updatePad(1, pad([1, 0, 0, 0]));
    expect(hub.active.kind).toBe('keyboard');
  });

  it('is not blocked by an idle pad in the first slot', () => {
    const hub = new InputHub();
    hub.updatePad(0, pad());
    hub.updatePad(1, pad([0, 0, 0, -1], { 7: 1 }));
    expect(hub.nextTick()).toMatchObject({ fire: true, aim: { x: 0, y: -1 } });
  });

  it('keeps the last aim while the right stick rests', () => {
    const hub = new InputHub();
    hub.updatePad(0, pad([0, 0, 0, -1]));
    hub.updatePad(0, pad([0, 0, 0.05, 0.1]));
    expect(hub.nextTick().aim).toEqual({ x: 0, y: -1 });
  });

  it('jumps on both A and LB, and hooks and fires on the triggers', () => {
    const hub = new InputHub();
    hub.updatePad(0, pad(undefined, { 4: 1, 6: 0.5, 7: 0.5 }));
    expect(hub.nextTick()).toMatchObject({ jump: true, hook: true, fire: true });
    hub.updatePad(0, pad(undefined, { 0: 1, 4: 1, 6: 0.25, 7: 0 }));
    expect(hub.nextTick()).toMatchObject({ jump: false, hook: true, fire: false });
    expect(hub.nextTick().jump).toBe(true);
  });

  it('restarts once per Start press', () => {
    const hub = new InputHub();
    hub.updatePad(0, pad(undefined, { 9: 1 }));
    hub.updatePad(0, pad(undefined, { 9: 1 }));
    expect(hub.takeRestart()).toBe(true);
    hub.updatePad(0, pad(undefined, { 9: 1 }));
    expect(hub.takeRestart()).toBe(false);
  });

  it('lets the latest direction key win', () => {
    const { keyboard } = new InputHub();
    keyboard.setDirection(-1, true);
    keyboard.setDirection(1, true);
    expect(keyboard.moveX).toBe(1);
    keyboard.setDirection(1, false);
    expect(keyboard.moveX).toBe(-1);
  });

  it('never produces a zero aim and limits the captured crosshair', () => {
    const { keyboard } = new InputHub();
    keyboard.moveAimBy(-160, 0);
    expect(keyboard.aim).toEqual({ x: 1, y: 0 });
    keyboard.moveAimBy(0, 5000);
    expect(Math.hypot(keyboard.aimOffset.x, keyboard.aimOffset.y)).toBeCloseTo(230);
  });

  it('wakes for a deliberate mouse move, not a nudge', () => {
    const { keyboard } = new InputHub();
    expect(keyboard.noticeMovement(10, 0)).toBe(false);
    expect(keyboard.noticeMovement(35, 1)).toBe(false);
    expect(keyboard.noticeMovement(10, 1.1)).toBe(true);
  });

  it('releases everything when focus is lost', () => {
    const hub = new InputHub();
    hub.keyboard.setDirection(1, true);
    hub.keyboard.hook.press('mouse');
    hub.nextTick();
    hub.releaseAll();
    expect(hub.nextTick()).toMatchObject({ moveX: 0, hook: false });
  });
});
