import type { Vec2 } from '@hookblast/physics';
import type { MouseLock } from '../mouseLock';
import type { Keys } from '../settings';
import { actionOf } from './bindings';
import type { InputHub } from './hub';

/** An oversized captured mouse event is likely a cursor warp. */
const MAX_MOUSE_STEP = 600;
const seconds = (): number => performance.now() / 1000;
const DIRECTIONS = ['left', 'right'] as const;

interface DeviceOptions {
  hub: InputHub;
  canvas: HTMLCanvasElement;
  lock: MouseLock;
  /** Where the player is on screen, for aiming with a free cursor. */
  playerScreen: Readonly<Vec2>;
  keys(): Keys;
  /** False while a menu is open: menus read the keyboard themselves. */
  playing(): boolean;
  /** Whether the mouse may stay locked. */
  inMatch(): boolean;
  onPause(): void;
}

export function bindKeyboardMouse(options: DeviceOptions): { resume(): void } {
  const { hub, canvas, lock, playerScreen, keys, playing, inMatch, onPause } = options;
  const { keyboard } = hub;
  const heldKeys = new Set<string>();

  const press = (code: string): void => {
    const action = actionOf(keys(), code);
    if (!action) return;
    hub.useKeyboard(seconds());
    if (action === 'left' || action === 'right') keyboard.setDirection(action === 'left' ? -1 : 1, true);
    else keyboard[action].press(code);
  };
  const release = (code: string): void => {
    heldKeys.delete(code);
    const bindings = keys();
    const action = actionOf(bindings, code);
    if (action === 'left' || action === 'right') {
      // Another key for the same direction may still be down.
      if (!bindings[action].some((other) => heldKeys.has(other))) keyboard.setDirection(action === 'left' ? -1 : 1, false);
    } else if (action) keyboard[action].release(code);
  };

  window.addEventListener('keydown', (event) => {
    heldKeys.add(event.code);
    if (!playing()) return;
    if (event.code === 'Escape') {
      event.preventDefault();
      onPause();
      return;
    }
    const bound = actionOf(keys(), event.code) !== undefined;
    // Leave browser shortcuts alone, unless the modifier itself is a game key.
    if (!bound || ((event.ctrlKey || event.metaKey || event.altKey) && !/^(Control|Alt)/.test(event.code))) return;
    event.preventDefault();
    if (!event.repeat) press(event.code);
  });
  window.addEventListener('keyup', (event) => release(event.code));

  window.addEventListener('mousemove', (event) => {
    if (!playing()) return;
    const distance = Math.hypot(event.movementX, event.movementY);
    if (lock.locked) {
      if (distance <= MAX_MOUSE_STEP && hub.useMouse(distance, seconds())) keyboard.pointAimAt(lock.crosshair.x, lock.crosshair.y);
      return;
    }
    keyboard.setCursor(event.clientX, event.clientY);
    if (hub.useMouse(distance, seconds())) keyboard.followCursor(playerScreen);
  });

  // In a frame, as on itch.io, a click that we prevent leaves the keyboard with the page around it.
  window.addEventListener('mousedown', () => window.focus(), true);
  // Side buttons would leave the page.
  for (const type of ['mousedown', 'mouseup', 'auxclick'] as const) {
    window.addEventListener(type, (event) => { if (event.button >= 3) event.preventDefault(); });
  }
  canvas.addEventListener('mousedown', (event) => {
    if (!playing()) return;
    event.preventDefault();
    if (!lock.locked) {
      hub.useKeyboard(seconds());
      keyboard.setCursor(event.clientX, event.clientY);
      keyboard.followCursor(playerScreen);
    }
    press(`Mouse${event.button}`);
  });
  window.addEventListener('mouseup', (event) => release(`Mouse${event.button}`));
  window.addEventListener('contextmenu', (event) => event.preventDefault());
  document.addEventListener('pointerlockchange', () => {
    // Lock hides the real cursor, and leaving it doesn't say where the cursor is.
    keyboard.clearCursor();
    if (lock.locked && !inMatch()) lock.release();
  });
  window.addEventListener('blur', () => {
    heldKeys.clear();
    hub.releaseAll();
    if (playing()) onPause();
  });

  return {
    /** Resume running held before the menu. Firing and jumping need fresh presses. */
    resume() {
      const bindings = keys();
      for (const action of DIRECTIONS) {
        if (bindings[action].some((code) => heldKeys.has(code))) keyboard.setDirection(action === 'left' ? -1 : 1, true);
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
