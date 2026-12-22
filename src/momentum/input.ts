import { TUNING, type PlayerInput, type Vec2, type WeaponId } from '@hookblast/momentum';
import { DEFAULT_PAD, PAUSE_BUTTON, type PadAction, type PadBindings, type PadStyle, padStyle } from './shell/bindings';
import { DEFAULT_SETTINGS } from './shell/settings';
import { WeaponSelector } from './weaponSelect';

/**
 * One action's presses and releases, in order. Each tick takes at most one
 * change, so a tap, or a release and re-press, between ticks (or during
 * hit-stop) still reaches the simulation.
 */
export class ButtonQueue {
  private readonly holders = new Set<string>();
  private readonly pending: boolean[] = [];
  private level = false;
  private taken = 0;

  /** Changes delivered so far. */
  get delivered(): number { return this.taken; }

  /** Changes delivered or still waiting. */
  get recorded(): number { return this.taken + this.pending.length; }

  get held(): boolean { return this.holders.size > 0; }

  press(holder: string): void {
    if (this.holders.has(holder)) return;
    this.holders.add(holder);
    // A second button for the same action (LB while A is held) is a new press.
    if (this.pending.at(-1) ?? this.level) this.pending.push(false);
    this.pending.push(true);
    // Drop whole press/release pairs, so mashing can't build up input lag.
    while (this.pending.length > 4) this.taken += this.pending.splice(0, 2).length;
  }

  release(holder: string): void {
    if (this.holders.delete(holder) && !this.held) this.pending.push(false);
  }

  next(): boolean {
    if (this.pending.length > 0) {
      this.level = this.pending.shift()!;
      this.taken += 1;
    }
    return this.level;
  }

  /** Forgets queued changes but keeps what is physically held. */
  settle(): void {
    this.taken += this.pending.length;
    this.pending.length = 0;
    this.level = this.held;
  }

  releaseAll(): void {
    this.holders.clear();
    this.settle();
  }
}

export type DeviceKind = 'keyboard' | 'gamepad';

export abstract class InputSource {
  abstract readonly kind: DeviceKind;
  readonly jump = new ButtonQueue();
  readonly fire = new ButtonQueue();
  readonly hook = new ButtonQueue();
  readonly aim: Vec2 = { x: 1, y: 0 };
  moveX = 0;
  /** When it was last used on purpose, in seconds. */
  lastUsed = -Infinity;

  get busy(): boolean {
    return this.moveX !== 0 || this.jump.held || this.fire.held || this.hook.held;
  }

  /** Called when this source takes over; `aim` is where the last one pointed. */
  adoptAim(aim: Readonly<Vec2>): void {
    this.aim.x = aim.x;
    this.aim.y = aim.y;
  }

  settle(): void {
    this.jump.settle();
    this.fire.settle();
    this.hook.settle();
  }

  releaseAll(): void {
    this.moveX = 0;
    this.jump.releaseAll();
    this.fire.releaseAll();
    this.hook.releaseAll();
  }
}

/** Crosshair distance limit while the mouse is captured, in screen pixels. */
const MAX_AIM_OFFSET = 230;
const WAKE_MOUSE_PIXELS = 40;
const WAKE_MOUSE_WINDOW = 0.3;

export class KeyboardMouseSource extends InputSource {
  readonly kind = 'keyboard';
  /** Player-to-crosshair offset in screen pixels. While captured, only mouse movement changes it. */
  readonly aimOffset: Vec2 = { x: 160, y: 0 };
  private readonly directions: number[] = [];
  private wakeDistance = 0;
  private wakeStart = -Infinity;
  /** Where the free cursor is on screen. Unset while captured. */
  private cursor?: Vec2;

  setDirection(direction: -1 | 1, down: boolean): void {
    const index = this.directions.indexOf(direction);
    if (down && index < 0) this.directions.push(direction);
    if (!down && index >= 0) this.directions.splice(index, 1);
    // The latest key wins, so rolling from A to D never has a dead spot.
    this.moveX = this.directions.at(-1) ?? 0;
  }

  /** Captured mouse: moves the crosshair relative to the player. */
  moveAimBy(dx: number, dy: number): void {
    const x = this.aimOffset.x + dx;
    const y = this.aimOffset.y + dy;
    const distance = Math.hypot(x, y);
    const fit = distance > MAX_AIM_OFFSET ? MAX_AIM_OFFSET / distance : 1;
    this.pointAimAt(x * fit, y * fit);
  }

  pointAimAt(x: number, y: number): void {
    this.aimOffset.x = x;
    this.aimOffset.y = y;
    if (Math.hypot(x, y) < 1) return;
    this.aim.x = x;
    this.aim.y = y;
  }

  setCursor(x: number, y: number): void { this.cursor = { x, y }; }

  clearCursor(): void { this.cursor = undefined; }

  get cursorFree(): boolean { return this.cursor !== undefined; }

  /** Free mouse: the player moves under a still cursor, so this runs every frame. */
  followCursor(playerScreen: Readonly<Vec2>): void {
    if (this.cursor) this.pointAimAt(this.cursor.x - playerScreen.x, this.cursor.y - playerScreen.y);
  }

  /** True once the mouse has clearly been moved on purpose, not jittered. */
  noticeMovement(distance: number, now: number): boolean {
    // The window is fixed: steady jitter must not add up forever.
    if (now - this.wakeStart > WAKE_MOUSE_WINDOW) {
      this.wakeStart = now;
      this.wakeDistance = 0;
    }
    this.wakeDistance += distance;
    return this.wakeDistance >= WAKE_MOUSE_PIXELS;
  }

  ignoreMovement(): void { this.wakeStart = -Infinity; }

  override adoptAim(aim: Readonly<Vec2>): void {
    const distance = Math.hypot(aim.x, aim.y) || 1;
    this.pointAimAt((aim.x / distance) * 160, (aim.y / distance) * 160);
  }

  override releaseAll(): void {
    this.directions.length = 0;
    super.releaseAll();
  }
}

/** The parts of the browser's Gamepad that are used. */
export interface PadState {
  /** Only 'standard' pads have a known button layout. */
  readonly id?: string;
  readonly mapping: string;
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
}

const MOVE_DEADZONE = 0.2;
const MOVE_FULL_TILT = 0.7;
/** Starts above the simulation's own deadzone, so this one is the only one felt. */
const MOVE_MINIMUM = TUNING.player.moveDeadzone + 0.05;
const TRIGGER_PRESS = 0.3;
const TRIGGER_RELEASE = 0.2;
const WAKE_STICK_CHANGE = 0.2;
/** A held stick or button this long without any change is a stuck one, not a player. */
const STUCK_SECONDS = 5;
/** Held as long as the button is. Everything else acts once per press. */
const HELD_ACTIONS = ['jump', 'hook', 'fire'] as const;
type PressAction = Exclude<PadAction, (typeof HELD_ACTIONS)[number]>;

/** What the player can change about controllers. */
export interface PadConfig {
  bindings: PadBindings;
  /** The default is high enough that a released stick springing back can't flip the aim. */
  aimDeadzone: number;
  aimAssist: boolean;
}

export type ConnectedPad = PadState & { readonly index: number; readonly connected: boolean };

/** What a pad can ask for besides moving and aiming. */
export interface PadActions {
  activate(): void;
  /** A button that acts once per press. */
  press(button: number, action: PressAction | 'pause'): void;
}

export class GamepadSource extends InputSource {
  readonly kind = 'gamepad';
  private readonly down = new Set<number>();
  private readonly restingSticks = [0, 0, 0, 0];
  private aiming = false;
  private lastChange = -Infinity;
  style: PadStyle = 'xbox';

  constructor(private readonly config: Readonly<PadConfig>) { super(); }

  override get busy(): boolean { return super.busy || this.aiming; }

  /** Buttons held right now count as already used, so the press that closed a menu isn't also a jump. */
  ignoreHeld(pad: PadState): void {
    this.down.clear();
    pad.buttons.forEach(({ pressed, value }, index) => { if (pressed || value > TRIGGER_RELEASE) this.down.add(index); });
  }

  /** Held right now by someone who is really playing. */
  engaged(now: number): boolean { return this.busy && now - this.lastChange < STUCK_SECONDS; }

  /** Reads one poll. `wake` is called before any press, so it can activate this source. */
  update(pad: PadState, now: number, actions: PadActions): void {
    const wake = () => {
      this.lastChange = this.lastUsed = now;
      actions.activate();
    };
    const { bindings, aimDeadzone } = this.config;
    this.style = padStyle(pad.id ?? '');
    const axes = [0, 1, 2, 3].map((index) => pad.axes[index] ?? 0);
    if (this.sticksMoved(axes)) wake();
    const move = axes[0];
    this.moveX = shapeMove(move);
    this.aiming = Math.hypot(axes[2], axes[3]) > aimDeadzone;
    if (this.aiming) {
      this.aim.x = axes[2];
      this.aim.y = axes[3];
    }
    // Weapons before the trigger: a swap and a shot in one poll mean the new weapon.
    for (const action of Object.keys(bindings) as PadAction[]) {
      if (isHeldAction(action)) continue;
      for (const button of bindings[action]) this.onPress(pad, button, wake, () => actions.press(button, action));
    }
    this.onPress(pad, PAUSE_BUTTON, wake, () => actions.press(PAUSE_BUTTON, 'pause'));
    for (const action of HELD_ACTIONS) {
      for (const button of bindings[action]) this.updateButton(pad, button, this[action], wake);
    }
    if (this.engaged(now)) this.lastUsed = now;
  }

  override adoptAim(aim: Readonly<Vec2>): void {
    if (!this.aiming) super.adoptAim(aim);
  }

  private onPress(pad: PadState, index: number, wake: () => void, action: () => void): void {
    const isDown = isPressed(pad, index, this.down.has(index));
    if (!isDown) {
      this.down.delete(index);
    } else if (!this.down.has(index)) {
      this.down.add(index);
      wake();
      action();
    }
  }

  private updateButton(pad: PadState, index: number, queue: ButtonQueue, wake: () => void): void {
    const wasDown = this.down.has(index);
    const isDown = isPressed(pad, index, wasDown);
    if (isDown === wasDown) return;
    if (isDown) {
      wake();
      this.down.add(index);
      queue.press(String(index));
    } else {
      this.down.delete(index);
      queue.release(String(index));
    }
  }

  /** Only a real change counts: a stick that drifts or rests off-centre stays idle. */
  private sticksMoved(axes: readonly number[]): boolean {
    let moved = false;
    for (const stick of [0, 2]) {
      const change = Math.hypot(axes[stick] - this.restingSticks[stick], axes[stick + 1] - this.restingSticks[stick + 1]);
      if (change < WAKE_STICK_CHANGE) continue;
      this.restingSticks[stick] = axes[stick];
      this.restingSticks[stick + 1] = axes[stick + 1];
      if (Math.hypot(axes[stick], axes[stick + 1]) > this.config.aimDeadzone) moved = true;
    }
    return moved;
  }
}

function isHeldAction(action: PadAction): action is (typeof HELD_ACTIONS)[number] {
  return (HELD_ACTIONS as readonly PadAction[]).includes(action);
}

/** Triggers count from a light pull, and let go a little below that. */
function isPressed(pad: PadState, index: number, wasDown: boolean): boolean {
  const button = pad.buttons[index];
  if (index !== 6 && index !== 7) return button?.pressed ?? false;
  return Math.max(button?.value ?? 0, button?.pressed && !button.value ? 1 : 0) > (wasDown ? TRIGGER_RELEASE : TRIGGER_PRESS);
}

/** One deadzone, then a ramp that reaches full run speed well before full tilt. */
export function shapeMove(tilt: number): number {
  const amount = (Math.abs(tilt) - MOVE_DEADZONE) / (MOVE_FULL_TILT - MOVE_DEADZONE);
  return amount <= 0 ? 0 : Math.sign(tilt) * Math.min(1, MOVE_MINIMUM + (1 - MOVE_MINIMUM) * amount);
}

/** Mouse movement can't take over this soon after the pad was used. */
const PAD_GRACE_SECONDS = 1;
/** A held pad takes over again once the other device has been quiet this long. */
const WIN_BACK_SECONDS = 0.5;

/** Only the source used last drives the player, so an idle device can't interfere. */
export class InputHub {
  readonly keyboard = new KeyboardMouseSource();
  private readonly pads = new Map<number, GamepadSource>();
  active: InputSource = this.keyboard;
  /** A pad with an unknown button layout is plugged in. */
  unsupportedPad = false;
  readonly padConfig: PadConfig = {
    bindings: DEFAULT_PAD, aimDeadzone: DEFAULT_SETTINGS.aimDeadzone, aimAssist: DEFAULT_SETTINGS.aimAssist,
  };
  private pauseRequested = false;
  private readonly weapons = new WeaponSelector();

  activate(source: InputSource): void {
    if (source === this.active) return;
    const aim = this.active.aim;
    this.active = source;
    source.settle();
    source.adoptAim(aim);
    // Choices were counted against the old trigger, so they can't wait for the new one.
    this.weapons.settle();
  }

  pickSlot(slot: number): void { this.weapons.pickSlot(slot, this.active.fire.recorded); }

  cycleWeapon(step: number): void { this.weapons.cycle(step, this.active.fire.recorded); }

  swapBack(): void { this.weapons.swapBack(this.active.fire.recorded); }

  pickWeapon(weapon: WeaponId): void { this.weapons.pick(weapon, this.active.fire.recorded); }

  ownWeapons(weapons: readonly WeaponId[]): void { this.weapons.own(weapons); }

  /** A new level, or coming back from a menu: nothing pressed before now counts. */
  start(owned: readonly WeaponId[], inHand: WeaponId, pads: Iterable<ConnectedPad | null>): void {
    this.releaseAll();
    this.weapons.reset(owned, inHand);
    this.pauseRequested = false;
    for (const pad of pads) if (pad?.connected && pad.mapping === 'standard') this.sourceOf(pad.index).ignoreHeld(pad);
  }

  takePause(): boolean {
    const requested = this.pauseRequested;
    this.pauseRequested = false;
    return requested;
  }

  /** Keys and clicks: always takes over at once. */
  useKeyboard(now: number): void {
    this.keyboard.lastUsed = now;
    this.activate(this.keyboard);
  }

  /** Mouse movement. Returns whether it may aim, taking over from a pad only when that's clearly meant. */
  useMouse(distance: number, now: number): boolean {
    if (this.active !== this.keyboard) {
      if (now - this.active.lastUsed < PAD_GRACE_SECONDS) {
        this.keyboard.ignoreMovement();
        return false;
      }
      if (!this.keyboard.noticeMovement(distance, now)) return false;
    }
    this.useKeyboard(now);
    return true;
  }

  updatePads(pads: Iterable<ConnectedPad | null>, now: number): void {
    this.unsupportedPad = false;
    // One controller can show up as two pads, and its press must not count twice.
    const pressed = new Set<number>();
    for (const pad of pads) {
      if (!pad?.connected) continue;
      if (pad.mapping === 'standard') this.updatePad(pad.index, pad, now, pressed);
      else this.unsupportedPad = true;
    }
  }

  /** True if it was the one being played with. */
  removePad(index: number): boolean {
    const source = this.pads.get(index);
    source?.releaseAll();
    this.pads.delete(index);
    const wasActive = source !== undefined && source === this.active;
    if (wasActive) this.active = this.keyboard;
    return wasActive;
  }

  private sourceOf(index: number): GamepadSource {
    let source = this.pads.get(index);
    if (!source) {
      source = new GamepadSource(this.padConfig);
      this.pads.set(index, source);
    }
    return source;
  }

  private updatePad(index: number, pad: PadState, now: number, pressed: Set<number>): void {
    const target = this.sourceOf(index);
    target.update(pad, now, {
      activate: () => this.activate(target),
      press: (button, action) => {
        if (pressed.has(button)) return;
        pressed.add(button);
        this.padAction(action);
      },
    });
    const { active } = this;
    if (active !== target && target.engaged(now) && !active.busy && now - active.lastUsed > WIN_BACK_SECONDS) this.activate(target);
  }

  private padAction(action: PressAction | 'pause'): void {
    if (action === 'pause') this.pauseRequested = true;
    else if (action === 'nextWeapon') this.cycleWeapon(1);
    else if (action === 'lastWeapon') this.swapBack();
    else this.pickSlot(Number(action.slice(4)) - 1);
  }

  /** `weapon` is what the world has in hand. */
  nextTick(weapon: WeaponId): PlayerInput {
    const { active } = this;
    const selectWeapon = this.weapons.next(weapon, active.fire.delivered);
    return {
      moveX: active.moveX,
      aim: { x: active.aim.x, y: active.aim.y },
      jump: active.jump.next(),
      fire: active.fire.next(),
      hook: active.hook.next(),
      aimAssist: active.kind === 'gamepad' && this.padConfig.aimAssist,
      selectWeapon,
    };
  }

  releaseAll(): void {
    this.keyboard.releaseAll();
    for (const pad of this.pads.values()) pad.releaseAll();
  }
}
