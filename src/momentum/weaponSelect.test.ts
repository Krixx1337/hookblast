import { WEAPONS } from '@hookblast/momentum';
import { describe, expect, it } from 'vitest';
import { InputHub } from './input';
import { WeaponSelector, WheelStepper } from './weaponSelect';

const [first, second, third] = WEAPONS.map(({ id }) => id);
const last = WEAPONS[WEAPONS.length - 1].id;

describe('WeaponSelector', () => {
  it('picks slots, wraps when cycling, and ignores empty slots', () => {
    const selector = new WeaponSelector();
    selector.pickSlot(1);
    expect(selector.next(first)).toBe(second);
    selector.pickSlot(99);
    expect(selector.next(second)).toBeUndefined();
    selector.cycle(-1);
    selector.cycle(-1);
    expect(selector.next(second)).toBe(last);
    selector.cycle(1);
    expect(selector.next(last)).toBe(first);
  });

  it('swaps between the last two', () => {
    const selector = new WeaponSelector();
    selector.pickSlot(2);
    selector.swapBack();
    expect(selector.next(third)).toBe(first);
    selector.swapBack();
    expect(selector.next(first)).toBe(third);
  });

  it('keeps asking until the world agrees', () => {
    const selector = new WeaponSelector();
    selector.pickSlot(1);
    expect(selector.next(first)).toBe(second);
    expect(selector.next(first)).toBe(second);
    expect(selector.next(second)).toBeUndefined();
  });
});

describe('weapon changes and the trigger', () => {
  it('fires the new weapon when swap and shot land in the same tick', () => {
    const hub = new InputHub();
    hub.pickSlot(1);
    hub.keyboard.fire.press('mouse');
    expect(hub.nextTick(first)).toMatchObject({ selectWeapon: second, fire: true });
  });

  it('keeps shot, swap, shot in order when all three land between two ticks', () => {
    const hub = new InputHub();
    const { fire } = hub.keyboard;
    fire.press('mouse');
    fire.release('mouse');
    hub.pickSlot(1);
    fire.press('mouse');
    const opening = hub.nextTick(first);
    expect(opening.fire).toBe(true);
    expect(opening.selectWeapon).toBeUndefined();
    expect(hub.nextTick(first).fire).toBe(false);
    expect(hub.nextTick(first)).toMatchObject({ selectWeapon: second, fire: true });
  });

  it('never strands a swap when queued shots are dropped', () => {
    const hub = new InputHub();
    const { fire } = hub.keyboard;
    for (let i = 0; i < 9; i += 1) {
      fire.press('mouse');
      fire.release('mouse');
      if (i === 4) hub.pickSlot(2);
    }
    hub.keyboard.settle();
    expect(hub.nextTick(first).selectWeapon).toBe(third);
  });

  const poll = (index: number, ...down: number[]) => ({
    index, connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, (_, button) => ({ pressed: down.includes(button), value: down.includes(button) ? 1 : 0 })),
  });

  it.each([['RB', 5, second], ['Y', 3, second], ['D-pad', 13, third]])('fires the new weapon when %s and RT land in one poll', (_, button, weapon) => {
    const hub = new InputHub();
    hub.updatePads([poll(0, button, 7)], 0);
    expect(hub.nextTick(first)).toMatchObject({ selectWeapon: weapon, fire: true });
  });

  it('counts a press once when one controller shows up as two pads', () => {
    const hub = new InputHub();
    hub.updatePads([poll(0, 5, 8), poll(1, 5, 8)], 0);
    expect(hub.nextTick(first).selectWeapon).toBe(second);
    expect(hub.takeAirToggle()).toBe(true);
    hub.updatePads([poll(0), poll(1)], 0.1);
    hub.updatePads([poll(0, 5), poll(1)], 0.2);
    expect(hub.nextTick(second).selectWeapon).toBe(third);
  });

  it("doesn't leave a swap waiting for the trigger of another device", () => {
    const hub = new InputHub();
    const { fire } = hub.keyboard;
    for (let i = 0; i < 6; i += 1) {
      fire.press('mouse');
      fire.release('mouse');
    }
    hub.pickSlot(1);
    hub.updatePads([poll(0, 5)], 0);
    expect(hub.nextTick(first).selectWeapon).toBe(third);
  });

  it('works from the pad: RB next, Y last used, D-pad direct, LB still jumps', () => {
    const hub = new InputHub();
    const send = (...down: number[]) => hub.updatePads([{
      index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, (_, index) => ({ pressed: down.includes(index), value: down.includes(index) ? 1 : 0 })),
    }], 0);
    send(5);
    send(5);
    expect(hub.nextTick(first).selectWeapon).toBe(second);
    send(3);
    expect(hub.nextTick(second).selectWeapon).toBe(first);
    send(13);
    expect(hub.nextTick(first).selectWeapon).toBe(third);
    send(4);
    expect(hub.nextTick(third)).toMatchObject({ jump: true, selectWeapon: undefined });
  });
});

describe('WheelStepper', () => {
  /** Events `gap` ms apart, as Chrome on Windows reports them. Returns the steps of each. */
  const scroll = (wheel: WheelStepper, amounts: readonly number[], gap: number, start = 0) => amounts.map((amount, index) =>
    wheel.push({ delta: amount / 1.2, mode: 0, wheelDelta: -amount, time: start + index * gap }));
  const total = (steps: readonly number[]) => steps.reduce((sum, step) => sum + step, 0);

  it('counts every notch of a fast flick, in either direction', () => {
    const wheel = new WheelStepper();
    expect(scroll(wheel, [120, 120, 120, 120], 12)).toEqual([1, 1, 1, 1]);
    expect(scroll(wheel, [-120, -120], 20, 50)).toEqual([-1, -1]);
  });

  it('counts both notches of a merged event', () => {
    expect(scroll(new WheelStepper(), [240, -240], 16)).toEqual([2, -2]);
  });

  it('counts notches that scroll only a few pixels', () => {
    const wheel = new WheelStepper();
    expect([0, 30, 60].map((time) => wheel.push({ delta: 33.3, mode: 0, wheelDelta: -120, time }))).toEqual([1, 1, 1]);
  });

  it('adds up the parts of a high-resolution wheel, even turned slowly', () => {
    expect(total(scroll(new WheelStepper(), Array<number>(24).fill(15), 6))).toBe(3);
    expect(total(scroll(new WheelStepper(), Array<number>(8).fill(15), 200))).toBe(1);
    expect(total(scroll(new WheelStepper(), Array<number>(7).fill(15), 6))).toBe(0);
  });

  it('works without wheelDelta, in pixels, lines and pages', () => {
    const wheel = new WheelStepper();
    expect([[100, 0], [3, 1], [1, 2]].map(([delta, mode], index) => wheel.push({ delta, mode, time: index * 200 }))).toEqual([1, 1, 1]);
  });

  it('stops a free-spinning wheel after one flick', () => {
    const wheel = new WheelStepper();
    expect(total(scroll(wheel, Array<number>(200).fill(120), 10))).toBe(6);
    expect(total(scroll(wheel, Array<number>(800).fill(30), 6, 5000))).toBe(6);
    expect(scroll(wheel, [120], 0, 20000)).toEqual([1]);
  });

  it('counts a trackpad swipe and its glide as one step, and a nudge as none', () => {
    const glide = Array.from({ length: 80 }, (_, index) => Math.max(1, 47 - index));
    const wheel = new WheelStepper();
    expect(total(scroll(wheel, glide, 16))).toBe(1);
    expect(total(scroll(wheel, [8], 16, 5000))).toBe(0);
    const mac = new WheelStepper();
    expect(total(glide.map((delta, index) => mac.push({ delta, mode: 0, wheelDelta: -3 * delta, time: index * 16 })))).toBe(1);
  });
});
