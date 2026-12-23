import { InputHub, type ConnectedPad } from '../../momentum/input';
import { bindKeyboardMouse, readPads } from '../../momentum/devices';
import { padStyle, type PadStyle } from '../../momentum/shell/bindings';
import { DEFAULT_SETTINGS as HEIST_SETTINGS } from '../../momentum/shell/settings';
import type { Vec2 } from '@hookblast/physics';
import type { CameraView, Crosshair } from '../render';
import { frameFor } from '../render/frame';
import { HEIGHT, WIDTH, type Input } from '../sim/types';
import { MouseLock } from './mouseLock';
import { heistButtons, heistKeys, type Settings } from './settings';

/** What a player plays with. `any` is for one human alone, who may switch between everything. */
export type Device = 'any' | 'keyboard' | { pad: number };
export type Prompts = 'keyboard' | PadStyle;

interface InputOptions {
  canvas: HTMLCanvasElement;
  settings(): Readonly<Settings>;
  playing(): boolean;
  /** From the first intro to the podium, except on the pause screen. */
  inMatch(): boolean;
  onPause(): void;
  /** Escape while the mouse is locked, or the browser let go of it. */
  onMouseLost(): void;
  /** A controller someone is playing with is gone, whether or not they are playing right now. */
  onLost(): void;
}

const seconds = (): number => performance.now() / 1000;

/** Everyone's input. Each player gets a hub of their own, so one device can never move another's gummy. */
export class PlayerInputs {
  private readonly main = new InputHub();
  private hubs: InputHub[] = [this.main];
  private devices: readonly Device[] = ['any'];
  private readonly mouse: { resume(): void };
  private readonly screen: Vec2 = { x: 0, y: 0 };
  private readonly lock: MouseLock;

  constructor(private readonly options: InputOptions) {
    const { settings, playing, inMatch, onPause, onMouseLost, canvas } = options;
    window.addEventListener('gamepaddisconnected', ({ gamepad: { index } }) => {
      const inUse = this.devices.some((device) =>
        (typeof device === 'object' ? device.pad === index : device === 'any' && this.main.removePad(index)));
      if (inUse) options.onLost();
    });
    this.lock = new MouseLock(canvas, settings, onMouseLost);
    this.mouse = bindKeyboardMouse({
      hub: this.main, canvas, playerScreen: this.screen, playing, mayCapture: inMatch, onPause,
      settings: () => ({ ...HEIST_SETTINGS, aimMode: 'free', keys: heistKeys(settings().keys) }),
    });
  }

  /** Who plays with what, by human number. */
  assign(devices: readonly Device[]): void {
    this.devices = devices;
    this.hubs = devices.map((device) => (typeof device === 'object' ? new InputHub() : this.main));
    this.reset();
  }

  get assigned(): readonly Device[] { return this.devices; }

  /** Players whose controller is not plugged in. */
  missing(): number[] {
    const pads = new Set(connectedPads().map(({ index }) => index));
    return this.devices.flatMap((device, human) => (typeof device === 'object' && !pads.has(device.pad) ? [human] : []));
  }

  /** Swaps a lost controller for another one. */
  replace(human: number, pad: number): void {
    this.assign(this.devices.map((device, index) => (index === human ? { pad } : device)));
  }

  /** After a menu: nothing pressed before now counts, but running carries on. */
  reset(): void {
    this.hubs.forEach((hub, human) => {
      hub.padConfig.bindings = heistButtons(this.options.settings().buttons);
      hub.start(['grenade'], 'grenade', this.padsOf(human));
    });
    this.mouse.resume();
  }

  /** Once per frame, menus included. Someone on a controller keeps their mouse. */
  holdMouse(): void {
    if (!this.options.inMatch()) this.lock.release();
    else if (this.hubs.includes(this.main) && this.main.active.kind === 'keyboard') this.lock.hold(performance.now());
  }

  /** Once per frame. Returns whether someone pressed pause. */
  poll(): boolean {
    let pause = false;
    this.hubs.forEach((hub, human) => {
      hub.updatePads(this.padsOf(human), seconds());
      if (hub.takePause()) pause = true;
    });
    return pause;
  }

  /** Once per simulation step. */
  read(human: number, player: Readonly<Vec2>, camera?: CameraView): Input {
    const hub = this.hubs[human];
    if (hub === this.main) {
      const { left, top, width, height } = this.options.canvas.getBoundingClientRect();
      const frame = frameFor(width, height);
      const zoom = camera?.zoom ?? 1;
      const fx = camera?.focus.x ?? WIDTH / 2;
      const fy = camera?.focus.y ?? HEIGHT / 2;
      const ox = camera?.offset.x ?? 0;
      const oy = camera?.offset.y ?? 0;
      const sx = WIDTH / 2 + ox + (player.x - fx) * zoom;
      const sy = HEIGHT / 2 + oy + (player.y - fy) * zoom;
      this.screen.x = left + (sx - frame.left) * frame.scale;
      this.screen.y = top + (sy - frame.top) * frame.scale;
      const { cursor, locked, crosshair } = this.lock;
      if (locked) {
        hub.keyboard.clearCursor();
        hub.keyboard.pointAimAt(crosshair.x, crosshair.y);
      } else if (cursor) {
        hub.keyboard.setCursor(cursor.x, cursor.y);
        hub.keyboard.followCursor(this.screen);
        const size = frame.scale * zoom;
        this.lock.aimAt((cursor.x - this.screen.x) / size, (cursor.y - this.screen.y) / size);
      }
    }
    const { moveX, aim, jump, fire, hook } = hub.nextTick('grenade');
    const length = Math.hypot(aim.x, aim.y) || 1;
    return { move: moveX, aim: { x: aim.x / length, y: aim.y / length }, jump, fire, hook };
  }

  holding(button: 'jump' | 'fire'): boolean { return this.hubs.some((hub) => hub.active[button].held); }

  prompts(human: number): Prompts {
    const { active } = this.hubs[human];
    if (active.kind === 'keyboard') return 'keyboard';
    return padStyle(this.padsOf(human)[0]?.id ?? '');
  }

  /** Where to draw a keyboard+mouse player's crosshair, or undefined for gamepad players. */
  crosshair(human: number, camera?: CameraView): Crosshair | undefined {
    const hub = this.hubs[human];
    if (!hub || hub !== this.main || hub.active.kind !== 'keyboard') return undefined;
    if (this.lock.locked) return { ...this.lock.crosshair, fromPlayer: true };
    if (!this.lock.cursor) return undefined;
    const { left, top, width, height } = this.options.canvas.getBoundingClientRect();
    if (!width || !height) return undefined;
    const frame = frameFor(width, height);
    const sx = frame.left + (this.lock.cursor.x - left) / frame.scale;
    const sy = frame.top + (this.lock.cursor.y - top) / frame.scale;
    const zoom = camera?.zoom ?? 1;
    const fx = camera?.focus.x ?? WIDTH / 2;
    const fy = camera?.focus.y ?? HEIGHT / 2;
    const ox = camera?.offset.x ?? 0;
    const oy = camera?.offset.y ?? 0;
    return {
      x: fx + (sx - WIDTH / 2 - ox) / zoom,
      y: fy + (sy - HEIGHT / 2 - oy) / zoom,
    };
  }

  rumble(human: number, strong: number, weak: number, milliseconds: number): void {
    if (this.hubs[human]?.active.kind !== 'gamepad') return;
    for (const pad of this.padsOf(human) as Gamepad[]) {
      void pad.vibrationActuator?.playEffect?.('dual-rumble', {
        duration: milliseconds, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak),
      }).catch(() => { /* Not every controller can. */ });
    }
  }

  private padsOf(human: number): ConnectedPad[] {
    const device = this.devices[human];
    if (device === 'keyboard') return [];
    return connectedPads().filter(({ index }) => device === 'any' || device.pad === index);
  }
}

export const connectedPads = (): Gamepad[] =>
  readPads().filter((pad): pad is Gamepad => pad !== null && pad.connected && pad.mapping === 'standard');

/** All controllers as one, so anyone can work the menus. */
export function mergePads(pads: readonly ConnectedPad[], latest?: number): ConnectedPad[] {
  if (pads.length === 0) return [];
  const strongest = (values: readonly number[]) => values.reduce((best, value) => (Math.abs(value) > Math.abs(best) ? value : best), 0);
  return [{
    id: (pads.find(({ index }) => index === latest) ?? pads[0]).id, index: 0, connected: true, mapping: 'standard',
    axes: [0, 1, 2, 3].map((axis) => strongest(pads.map(({ axes }) => axes[axis] ?? 0))),
    buttons: Array.from({ length: 17 }, (_, button) => ({
      pressed: pads.some(({ buttons }) => buttons[button]?.pressed),
      value: Math.max(...pads.map(({ buttons }) => buttons[button]?.value ?? 0)),
    })),
  }];
}
