import type { Vec2 } from '@hookblast/momentum';
import type { InputHub } from './input';
import { actionOf, type KeyAction } from './shell/bindings';
import type { Settings } from './shell/settings';
import { WheelStepper } from './weaponSelect';

/** Some browsers report one huge jump in captured mode; no real flick is this far in one event. */
const MAX_MOUSE_STEP = 600;

const seconds = (): number => performance.now() / 1000;

interface DeviceOptions {
  hub: InputHub;
  canvas: HTMLCanvasElement;
  /** Where the player is on screen, for aiming with a free cursor. */
  playerScreen: Readonly<Vec2>;
  settings(): Readonly<Settings>;
  /** False while a menu is open: menus read the keyboard themselves. */
  playing(): boolean;
  /** Whether the mouse may stay captured. Only while playing, unless told otherwise. */
  mayCapture?(): boolean;
  /** Escape, or losing the mouse, the window or the controller in use. */
  onPause(): void;
}

export interface MouseCapture {
  /** Call from a key or click. Without capture the free cursor still works, so failing is fine. */
  request(): void;
  release(): void;
}

/** Puts back what is physically held after a menu: running should carry on, but nothing fires by itself. */
const RESUMED: readonly KeyAction[] = ['left', 'right'];

export function bindKeyboardMouse(options: DeviceOptions): MouseCapture & { resume(): void } {
  const { hub, canvas, playerScreen, settings, playing, mayCapture = playing, onPause } = options;
  const { keyboard } = hub;
  const captured = () => document.pointerLockElement === canvas;
  const heldKeys = new Set<string>();
  /** Letting go of the mouse on purpose isn't a reason to pause. */
  let releasing = false;

  const capture: MouseCapture = {
    request() {
      if (settings().aimMode === 'free' || captured()) return;
      try {
        void Promise.resolve(canvas.requestPointerLock()).catch(() => {});
      } catch { /* not supported */ }
    },
    release() {
      if (!captured()) return;
      releasing = true;
      document.exitPointerLock();
    },
  };

  const press = (code: string): boolean => {
    const action = actionOf(settings().keys, code);
    if (!action) return false;
    hub.useKeyboard(seconds());
    if (action === 'left' || action === 'right') keyboard.setDirection(action === 'left' ? -1 : 1, true);
    else if (action === 'jump' || action === 'fire' || action === 'hook') keyboard[action].press(code);
    else if (action === 'nextWeapon') hub.cycleWeapon(1);
    else if (action === 'lastWeapon') hub.swapBack();
    else hub.pickSlot(Number(action.slice(4)) - 1);
    return true;
  };
  const release = (code: string): void => {
    heldKeys.delete(code);
    const { keys } = settings();
    const action = actionOf(keys, code);
    if (action === 'left' || action === 'right') {
      // Another key for the same direction may still be down.
      if (!keys[action].some((other) => heldKeys.has(other))) keyboard.setDirection(action === 'left' ? -1 : 1, false);
    } else if (action === 'jump' || action === 'fire' || action === 'hook') keyboard[action].release(code);
  };

  window.addEventListener('keydown', (event) => {
    heldKeys.add(event.code);
    if (!playing()) return;
    if (event.code === 'Escape') {
      event.preventDefault();
      onPause();
      return;
    }
    const bound = actionOf(settings().keys, event.code) !== undefined;
    // Leave browser shortcuts alone, unless the modifier itself is a game key.
    if (!bound || ((event.ctrlKey || event.metaKey || event.altKey) && !/^(Control|Alt)/.test(event.code))) return;
    event.preventDefault();
    if (!event.repeat) press(event.code);
  });
  window.addEventListener('keyup', (event) => release(event.code));

  window.addEventListener('mousemove', (event) => {
    if (!playing()) return;
    const { movementX, movementY } = event;
    const distance = Math.hypot(movementX, movementY);
    if (captured()) {
      const scale = settings().mouseSensitivity;
      if (distance <= MAX_MOUSE_STEP && hub.useMouse(distance, seconds())) keyboard.moveAimBy(movementX * scale, movementY * scale);
      return;
    }
    keyboard.setCursor(event.clientX, event.clientY);
    if (hub.useMouse(distance, seconds())) keyboard.followCursor(playerScreen);
  });

  const wheel = new WheelStepper();
  window.addEventListener('wheel', (event) => {
    if (!playing()) return;
    event.preventDefault();
    // Not in the DOM types, but every current browser has them.
    const { wheelDeltaX, wheelDeltaY } = event as WheelEvent & { wheelDeltaX?: number; wheelDeltaY?: number };
    // Shift turns the wheel sideways in some browsers.
    const sideways = event.deltaY === 0;
    const step = wheel.push({
      delta: sideways ? event.deltaX : event.deltaY, mode: event.deltaMode,
      wheelDelta: sideways ? wheelDeltaX : wheelDeltaY, time: event.timeStamp,
    });
    if (step === 0) return;
    hub.useKeyboard(seconds());
    hub.cycleWeapon(step);
  }, { passive: false });

  // Side buttons would leave the page.
  for (const type of ['mousedown', 'mouseup', 'auxclick'] as const) {
    window.addEventListener(type, (event) => { if (event.button >= 3) event.preventDefault(); });
  }
  canvas.addEventListener('mousedown', (event) => {
    if (!playing()) return;
    event.preventDefault();
    if (!captured()) {
      hub.useKeyboard(seconds());
      keyboard.setCursor(event.clientX, event.clientY);
      keyboard.followCursor(playerScreen);
      capture.request();
    }
    press(`Mouse${event.button}`);
  });
  window.addEventListener('mouseup', (event) => release(`Mouse${event.button}`));
  window.addEventListener('contextmenu', (event) => event.preventDefault());
  document.addEventListener('pointerlockchange', () => {
    // Capture hides the real cursor, and leaving it doesn't say where the cursor is.
    keyboard.clearCursor();
    if (captured()) {
      if (!mayCapture()) capture.release();
      return;
    }
    const expected = releasing;
    releasing = false;
    // Browsers keep the Escape press that ends capture to themselves.
    if (!expected && playing()) onPause();
  });
  window.addEventListener('blur', () => {
    heldKeys.clear();
    hub.releaseAll();
    if (playing()) onPause();
  });
  window.addEventListener('gamepaddisconnected', (event) => {
    if (hub.removePad(event.gamepad.index) && playing()) onPause();
  });

  return {
    ...capture,
    resume() {
      const { keys } = settings();
      for (const action of RESUMED) {
        if (keys[action].some((code) => heldKeys.has(code))) keyboard.setDirection(action === 'left' ? -1 : 1, true);
      }
    },
  };
}

export const readPads = (): readonly (Gamepad | null)[] => {
  try {
    return navigator.getGamepads?.() ?? [];
  } catch {
    // Blocked by the page's permissions policy.
    return [];
  }
};
