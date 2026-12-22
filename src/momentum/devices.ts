import type { Vec2 } from '@hookblast/momentum';
import type { InputHub } from './input';

/** Some browsers report one huge jump in captured mode; no real flick is this far in one event. */
const MAX_MOUSE_STEP = 600;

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
    if (event.code === 'Space') event.preventDefault();
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    onGesture();
    if (event.code === 'KeyR') {
      hub.activate(keyboard);
      hub.requestRestart();
    } else if (['KeyA', 'KeyD', 'Space'].includes(event.code)) {
      hub.activate(keyboard);
      setKey(event.code, true);
    }
  });
  window.addEventListener('keyup', (event) => setKey(event.code, false));

  window.addEventListener('mousemove', (event) => {
    const { movementX, movementY } = event;
    const distance = Math.hypot(movementX, movementY);
    if (distance > MAX_MOUSE_STEP && captured()) return;
    const awake = keyboard.noticeMovement(distance, performance.now() / 1000);
    if (hub.active !== keyboard) {
      if (!awake) return;
      hub.activate(keyboard);
    }
    if (captured()) keyboard.moveAimBy(movementX, movementY);
    else keyboard.pointAimAt(event.clientX - playerScreen.x, event.clientY - playerScreen.y);
  });

  canvas.addEventListener('mousedown', (event) => {
    onGesture();
    const queue = event.button === 0 ? keyboard.fire : event.button === 2 ? keyboard.hook : undefined;
    if (!queue) return;
    event.preventDefault();
    if (!captured()) {
      hub.activate(keyboard);
      keyboard.pointAimAt(event.clientX - playerScreen.x, event.clientY - playerScreen.y);
      // Without capture the free cursor still works, so failing here is fine.
      try {
        void Promise.resolve(canvas.requestPointerLock()).catch(() => {});
      } catch { /* not supported */ }
    }
    hub.activate(keyboard);
    queue.press('mouse');
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) keyboard.fire.release('mouse');
    if (event.button === 2) keyboard.hook.release('mouse');
  });
  window.addEventListener('contextmenu', (event) => event.preventDefault());
  document.addEventListener('pointerlockchange', () => {
    if (captured()) return;
    keyboard.fire.release('mouse');
    keyboard.hook.release('mouse');
  });
  window.addEventListener('blur', () => hub.releaseAll());
  window.addEventListener('gamepaddisconnected', (event) => hub.removePad(event.gamepad.index));
}

export function pollGamepads(hub: InputHub, onGesture: () => void): void {
  for (const pad of navigator.getGamepads?.() ?? []) {
    if (!pad?.connected) continue;
    hub.updatePad(pad.index, pad);
    if (hub.active.kind === 'gamepad' && hub.active.busy) onGesture();
  }
}
