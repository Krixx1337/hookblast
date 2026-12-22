// @vitest-environment happy-dom
import { createRun, newProfile } from '@hookblast/momentum';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ConnectedPad } from '../input';
import { MenuNav } from './nav';
import {
  INPUT_LOCK_SECONDS, PAUSE_LOCK_SECONDS, renderPause, renderResults,
  type ScreenActions, type ScreenContext,
} from './screens';
import { DEFAULT_SETTINGS } from './settings';

function stubActions(): ScreenActions {
  return {
    goto: vi.fn(),
    openSetup: vi.fn(),
    launchRun: vi.fn(),
    resumeRun: vi.fn(),
    restartRun: vi.fn(),
    quitToTitle: vi.fn(),
    updateLoadout: vi.fn(),
    updateSetting: vi.fn(),
    rebindKey: vi.fn(),
    rebindPad: vi.fn(),
    resetControls: vi.fn(),
    draftChoose: vi.fn(),
    draftReroll: vi.fn(),
    draftHeal: vi.fn(),
    setCollectionTab: vi.fn(),
    setControlsTab: vi.fn(),
    playUi: vi.fn(),
  };
}

function stubContext(): ScreenContext {
  const run = createRun({ mode: 'heist', seed: 1, heat: 0, startWeapon: 'grenade' });
  return {
    profile: newProfile(),
    settings: { ...DEFAULT_SETTINGS },
    padStyle: 'xbox',
    setupMode: 'heist',
    collectionTab: 'unlocks',
    controlsTab: 'keys',
    run,
    backTarget: 'title',
  };
}

function makePad(pressedButtons: readonly number[], axes: readonly number[] = [0, 0, 0, 0]): ConnectedPad {
  const buttons = Array.from({ length: 16 }, (_, i) => ({
    pressed: pressedButtons.includes(i),
    value: pressedButtons.includes(i) ? 1 : 0,
  }));
  return {
    id: 'Xbox Wireless Controller',
    index: 0,
    connected: true,
    mapping: 'standard',
    axes,
    buttons,
  };
}

describe('transition screen input locks', () => {
  let nav: MenuNav | undefined;

  afterEach(() => {
    nav?.unmount();
    nav = undefined;
    document.body.innerHTML = '';
  });

  it('locks Results screen clicks and keyboard confirm for 0.45s', () => {
    const actions = stubActions();
    const handle = renderResults(stubContext(), actions);
    document.body.appendChild(handle.element);

    nav = new MenuNav({
      onHover: vi.fn(),
      onClick: vi.fn(),
      onBack: vi.fn(),
      onUnlockAudio: vi.fn(),
      onIntercept: () => handle.interceptInput(),
    });
    nav.mount(handle.element);

    const againBtn = handle.element.querySelector<HTMLButtonElement>('[data-act="again"]')!;
    const titleBtn = handle.element.querySelector<HTMLButtonElement>('[data-act="title"]')!;

    // Immediately after opening: clicks and Space/Enter are ignored.
    expect(handle.interceptInput()).toBe(true);
    againBtn.click();
    titleBtn.click();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' }));
    expect(actions.restartRun).not.toHaveBeenCalled();
    expect(actions.quitToTitle).not.toHaveBeenCalled();

    // Still locked just under 0.45s.
    handle.tick(INPUT_LOCK_SECONDS - 0.05);
    expect(handle.interceptInput()).toBe(true);
    againBtn.click();
    expect(actions.restartRun).not.toHaveBeenCalled();

    // Unlocked once 0.45s has elapsed.
    handle.tick(0.06);
    expect(handle.interceptInput()).toBe(false);

    // Held-key repeat still must not trigger confirm.
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: true }));
    expect(actions.restartRun).not.toHaveBeenCalled();

    // Fresh Space press triggers focused PLAY AGAIN button.
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    expect(actions.restartRun).toHaveBeenCalledTimes(1);

    // Direct click on TITLE also works after unlock.
    titleBtn.click();
    expect(actions.quitToTitle).toHaveBeenCalledTimes(1);
  });

  it('locks Pause screen briefly when entering from gameplay, but not when skipLock is true', () => {
    const actions = stubActions();
    const handle = renderPause(stubContext(), actions, false);
    document.body.appendChild(handle.element);

    const resumeBtn = handle.element.querySelector<HTMLButtonElement>('[data-act="resume"]')!;
    const quitBtn = handle.element.querySelector<HTMLButtonElement>('[data-act="quit"]')!;

    expect(handle.interceptInput()).toBe(true);
    resumeBtn.click();
    quitBtn.click();
    expect(actions.resumeRun).not.toHaveBeenCalled();
    expect(actions.quitToTitle).not.toHaveBeenCalled();

    handle.tick(PAUSE_LOCK_SECONDS + 0.01);
    expect(handle.interceptInput()).toBe(false);
    resumeBtn.click();
    expect(actions.resumeRun).toHaveBeenCalledTimes(1);

    // Returning from Settings/Controls passes skipLock = true.
    const unlocked = renderPause(stubContext(), actions, true);
    expect(unlocked.interceptInput()).toBe(false);
    unlocked.element.querySelector<HTMLButtonElement>('[data-act="quit"]')!.click();
    expect(actions.quitToTitle).toHaveBeenCalledTimes(1);
  });

  it('ignores gamepad buttons already held when mounting a screen', () => {
    const actions = stubActions();
    const handle = renderPause(stubContext(), actions, true);
    document.body.appendChild(handle.element);
    const onBack = vi.fn();

    nav = new MenuNav({
      onHover: vi.fn(),
      onClick: vi.fn(),
      onBack: vi.fn(),
      onUnlockAudio: vi.fn(),
    });

    // Player is holding A (0) and Start (9) at the exact moment the screen mounts.
    const heldPad = makePad([0, 9]);
    nav.mount(handle.element, onBack, undefined, [heldPad]);

    // Still held on next frames: must not fire confirm or back.
    nav.pollPads([heldPad], 1.0);
    nav.pollPads([heldPad], 1.1);
    expect(actions.resumeRun).not.toHaveBeenCalled();
    expect(onBack).not.toHaveBeenCalled();

    // Release buttons, then press Start fresh -> triggers back.
    nav.pollPads([makePad([])], 1.2);
    nav.pollPads([makePad([9])], 1.3);
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
