import type { Vec2 } from '@hookblast/momentum';
import type { InputHub } from './input';
import { WheelStepper } from './weaponSelect';

/** Some browsers report one huge jump in captured mode; no real flick is this far in one event. */
const MAX_MOUSE_STEP = 600;

const seconds = (): number => performance.now() / 1000;

interface DeviceOptions {
  hub: InputHub;
  canvas: HTMLCanvasElement;
  /** Where the player is on screen, for aiming with a free cursor. */
  playerScreen: Readonly<Vec2>;
  /** Any key, click or pad press: the moment sound may be unlocked. */
  onGesture(): void;
  onTogglePanel(): void;
}

export function bindKeyboardMouse({ hub, canvas, playerScreen, onGesture, onTogglePanel }: DeviceOptions): void {
  const { keyboard } = hub;
  const captured = () => document.pointerLockElement === canvas;

  const setKey = (code: string, down: boolean): boolean => {
    if (code === 'KeyA') keyboard.setDirection(-1, down);
    else if (code === 'KeyD') keyboard.setDirection(1, down);
    else if (code === 'Space') { if (down) keyboard.jump.press(code); else keyboard.jump.release(code); }
    else return false;
    return true;
  };

  window.addEventListener('keydown', (event) => {
    if (event.code === 'F3') {
      event.preventDefault();
      if (!event.repeat) onTogglePanel();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const slot = /^Digit[1-9]$/.test(event.code) ? Number(event.code.slice(5)) - 1 : -1;
    if (event.code === 'Space' || event.code === 'KeyQ' || slot >= 0) event.preventDefault();
    if (event.repeat) return;
    onGesture();
    if (event.code === 'KeyR') {
      hub.useKeyboard(seconds());
      hub.requestRestart();
    } else if (event.code === 'KeyT') {
      hub.useKeyboard(seconds());
      hub.requestAirToggle();
    } else if (slot >= 0 || event.code === 'KeyQ') {
      hub.useKeyboard(seconds());
      if (slot >= 0) hub.pickSlot(slot);
      else hub.swapBack();
    } else if (['KeyA', 'KeyD', 'Space'].includes(event.code)) {
      hub.useKeyboard(seconds());
      setKey(event.code, true);
    }
  });
  window.addEventListener('keyup', (event) => setKey(event.code, false));

  window.addEventListener('mousemove', (event) => {
    const { movementX, movementY } = event;
    const distance = Math.hypot(movementX, movementY);
    if (captured()) {
      if (distance <= MAX_MOUSE_STEP && hub.useMouse(distance, seconds())) keyboard.moveAimBy(movementX, movementY);
      return;
    }
    keyboard.setCursor(event.clientX, event.clientY);
    if (hub.useMouse(distance, seconds())) keyboard.followCursor(playerScreen);
  });

  const wheel = new WheelStepper();
  window.addEventListener('wheel', (event) => {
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
    onGesture();
    const queue = event.button === 0 ? keyboard.fire : event.button === 2 ? keyboard.hook : undefined;
    if (!queue) return;
    event.preventDefault();
    hub.useKeyboard(seconds());
    if (!captured()) {
      keyboard.setCursor(event.clientX, event.clientY);
      keyboard.followCursor(playerScreen);
      // Without capture the free cursor still works, so failing here is fine.
      try {
        void Promise.resolve(canvas.requestPointerLock()).catch(() => {});
      } catch { /* not supported */ }
    }
    queue.press('mouse');
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) keyboard.fire.release('mouse');
    if (event.button === 2) keyboard.hook.release('mouse');
  });
  window.addEventListener('contextmenu', (event) => event.preventDefault());
  document.addEventListener('pointerlockchange', () => {
    // Capture hides the real cursor, and leaving it doesn't say where the cursor is.
    keyboard.clearCursor();
    if (captured()) return;
    keyboard.fire.release('mouse');
    keyboard.hook.release('mouse');
  });
  window.addEventListener('blur', () => hub.releaseAll());
  window.addEventListener('gamepaddisconnected', (event) => hub.removePad(event.gamepad.index));
}

export function pollGamepads(hub: InputHub, onGesture: () => void): void {
  hub.updatePads(navigator.getGamepads?.() ?? [], seconds());
  if (hub.active.kind === 'gamepad' && hub.active.busy) onGesture();
}
