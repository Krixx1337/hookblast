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
  it('steps once per notch, in either direction and any unit', () => {
    const wheel = new WheelStepper();
    expect([0, 80, 160].map((time) => wheel.push(100, 0, time))).toEqual([1, 1, 1]);
    expect(wheel.push(-120, 0, 170)).toBe(-1);
    expect(wheel.push(3, 1, 300)).toBe(1);
  });

  it('counts a free-spinning wheel as one step', () => {
    const wheel = new WheelStepper();
    let steps = 0;
    for (let time = 0; time < 2000; time += 12) steps += wheel.push(120, 0, time);
    expect(steps).toBe(1);
  });

  it('counts a trackpad swipe and its glide as one step, and a nudge as none', () => {
    const wheel = new WheelStepper();
    let steps = 0;
    for (let i = 0; i < 80; i += 1) steps += wheel.push(Math.max(1, 40 - i), 0, i * 16);
    expect(steps).toBe(1);
    expect(wheel.push(8, 0, 5000)).toBe(0);
  });
});
