import { InputHub } from '../momentum/input';
import type { Input, Player } from './types';

export function controls(canvas: HTMLCanvasElement, pause: () => void, restart: () => void, cycle: () => void) {
  const hub = new InputHub();
  const keys = hub.keyboard;
  const now = () => performance.now() / 1000;
  let nextMode = false;
  let replay = false;

  function key(event: KeyboardEvent) {
    const down = event.type === 'keydown';
    if (down && (event.altKey || event.metaKey || event.ctrlKey)) return;
    const code = event.code;
    if (!['Space', 'KeyW', 'ArrowUp', 'KeyA', 'ArrowLeft', 'KeyD', 'ArrowRight'].includes(code)) return;
    if (down && code === 'Space' && event.target instanceof HTMLButtonElement) return;
    event.preventDefault();
    if (event.repeat) return;
    if (down) hub.useKeyboard(now());
    if (code === 'KeyA' || code === 'ArrowLeft') keys.setDirection(-1, down);
    else if (code === 'KeyD' || code === 'ArrowRight') keys.setDirection(1, down);
    else if (down) keys.jump.press(code);
    else keys.jump.release(code);
  }

  function aim(event: MouseEvent) {
    const rect = canvas.getBoundingClientRect();
    keys.setCursor((event.clientX - rect.left) * 1280 / rect.width, (event.clientY - rect.top) * 720 / rect.height);
  }

  window.addEventListener('keydown', key);
  window.addEventListener('keyup', key);
  canvas.addEventListener('contextmenu', event => event.preventDefault());
  canvas.addEventListener('mousemove', event => {
    if (hub.useMouse(Math.hypot(event.movementX, event.movementY), now())) aim(event);
  });
  canvas.addEventListener('mousedown', event => {
    event.preventDefault();
    hub.useKeyboard(now());
    aim(event);
    if (event.button === 0) keys.fire.press('mouse');
    if (event.button === 2) keys.hook.press('mouse');
  });
  window.addEventListener('mouseup', event => {
    if (event.button === 0) keys.fire.release('mouse');
    if (event.button === 2) keys.hook.release('mouse');
  });
  window.addEventListener('gamepaddisconnected', event => {
    if (hub.removePad(event.gamepad.index)) pause();
  });

  return {
    clear() { hub.start(['grenade'], 'grenade', navigator.getGamepads?.() ?? []); },
    poll(toggle: () => void) {
      const pads = navigator.getGamepads?.() ?? [];
      hub.updatePads(pads, now());
      if (hub.takePause()) toggle();
      const standard = pads.filter(pad => pad?.mapping === 'standard');
      const y = standard.some(p => p?.buttons[3]?.pressed);
      const rb = standard.some(p => p?.buttons[5]?.pressed);
      if (y && !replay) restart();
      if (rb && !nextMode) cycle();
      replay = y;
      nextMode = rb;
      return hub.active.kind === 'gamepad';
    },
    read(player: Player): Input {
      keys.followCursor(player.position);
      const { moveX, aim, jump, hook, fire } = hub.nextTick('grenade');
      return { direction: moveX, aimDirection: aim, jump, hook, fire };
    },
  };
}
