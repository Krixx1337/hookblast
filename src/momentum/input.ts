import type { PlayerInput, Vec2 } from '@hookblast/momentum';

/**
 * One action's presses and releases, in order. Each tick takes at most one
 * change, so a tap, or a release and re-press, between ticks (or during
 * hit-stop) still reaches the simulation.
 */
export class ButtonQueue {
  private readonly holders = new Set<string>();
  private readonly pending: boolean[] = [];
  private level = false;

  get held(): boolean { return this.holders.size > 0; }

  press(holder: string): void {
    if (this.holders.has(holder)) return;
    this.holders.add(holder);
    // A second button for the same action (LB while A is held) is a new press.
    if (this.pending.at(-1) ?? this.level) this.pending.push(false);
    this.pending.push(true);
    // Drop whole press/release pairs, so mashing can't build up input lag.
    while (this.pending.length > 4) this.pending.splice(0, 2);
  }

  release(holder: string): void {
    if (this.holders.delete(holder) && !this.held) this.pending.push(false);
  }

  next(): boolean {
    if (this.pending.length > 0) this.level = this.pending.shift()!;
    return this.level;
  }

  /** Forgets queued changes but keeps what is physically held. */
  settle(): void {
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
  /**
   * Player-to-crosshair offset in screen pixels. Only mouse movement changes
   * it, so camera movement can't.
   */
  readonly aimOffset: Vec2 = { x: 160, y: 0 };
  private readonly directions: number[] = [];
  private wakeDistance = 0;
  private wakeAt = -Infinity;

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

  /** Free mouse: the crosshair sits under the cursor. */
  pointAimAt(x: number, y: number): void {
    this.aimOffset.x = x;
    this.aimOffset.y = y;
    if (Math.hypot(x, y) < 1) return;
    this.aim.x = x;
    this.aim.y = y;
  }

  /** True once the mouse has clearly been moved on purpose, not nudged. */
  noticeMovement(distance: number, now: number): boolean {
    if (now - this.wakeAt > WAKE_MOUSE_WINDOW) this.wakeDistance = 0;
    this.wakeAt = now;
    this.wakeDistance += distance;
    return this.wakeDistance >= WAKE_MOUSE_PIXELS;
  }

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
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
}

const MOVE_DEADZONE = 0.2;
/** High enough that a released stick springing back can't flip the aim. */
const AIM_DEADZONE = 0.35;
const TRIGGER_PRESS = 0.3;
const TRIGGER_RELEASE = 0.2;
const WAKE_STICK_CHANGE = 0.2;
const START_BUTTON = 9;

export class GamepadSource extends InputSource {
  readonly kind = 'gamepad';
  private readonly down = new Set<number>();
  private readonly restingSticks = [0, 0, 0, 0];
  private aiming = false;

  /** Reads one poll. `wake` is called before any press, so it can activate this source. */
  update(pad: PadState, wake: () => void, restart: () => void): void {
    const axes = [0, 1, 2, 3].map((index) => pad.axes[index] ?? 0);
    if (this.sticksMoved(axes)) wake();
    const move = axes[0];
    this.moveX = Math.abs(move) <= MOVE_DEADZONE
      ? 0
      : Math.sign(move) * Math.min(1, (Math.abs(move) - MOVE_DEADZONE) / (0.9 - MOVE_DEADZONE));
    this.aiming = Math.hypot(axes[2], axes[3]) > AIM_DEADZONE;
    if (this.aiming) {
      this.aim.x = axes[2];
      this.aim.y = axes[3];
    }
    this.updateButton(pad, 0, this.jump, wake);
    this.updateButton(pad, 4, this.jump, wake);
    this.updateButton(pad, 6, this.hook, wake);
    this.updateButton(pad, 7, this.fire, wake);
    const start = pad.buttons[START_BUTTON]?.pressed ?? false;
    if (start && !this.down.has(START_BUTTON)) {
      this.down.add(START_BUTTON);
      wake();
      restart();
    } else if (!start) {
      this.down.delete(START_BUTTON);
    }
  }

  override adoptAim(aim: Readonly<Vec2>): void {
    if (!this.aiming) super.adoptAim(aim);
  }

  private updateButton(pad: PadState, index: number, queue: ButtonQueue, wake: () => void): void {
    const button = pad.buttons[index];
    const wasDown = this.down.has(index);
    const analog = index === 6 || index === 7;
    const isDown = analog
      ? Math.max(button?.value ?? 0, button?.pressed && !button.value ? 1 : 0) > (wasDown ? TRIGGER_RELEASE : TRIGGER_PRESS)
      : button?.pressed ?? false;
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
      if (Math.hypot(axes[stick], axes[stick + 1]) > AIM_DEADZONE) moved = true;
    }
    return moved;
  }
}

/** Only the source used last drives the player, so an idle device can't interfere. */
export class InputHub {
  readonly keyboard = new KeyboardMouseSource();
  private readonly pads = new Map<number, GamepadSource>();
  active: InputSource = this.keyboard;
  private restartRequested = false;

  activate(source: InputSource): void {
    if (source === this.active) return;
    const aim = this.active.aim;
    this.active = source;
    source.settle();
    source.adoptAim(aim);
  }

  requestRestart(): void { this.restartRequested = true; }

  takeRestart(): boolean {
    const requested = this.restartRequested;
    this.restartRequested = false;
    return requested;
  }

  updatePad(index: number, pad: PadState): void {
    let source = this.pads.get(index);
    if (!source) {
      source = new GamepadSource();
      this.pads.set(index, source);
    }
    const target = source;
    target.update(pad, () => this.activate(target), () => this.requestRestart());
  }

  removePad(index: number): void {
    this.pads.get(index)?.releaseAll();
    this.pads.delete(index);
  }

  nextTick(): PlayerInput {
    const { active } = this;
    return {
      moveX: active.moveX,
      aim: { x: active.aim.x, y: active.aim.y },
      jump: active.jump.next(),
      fire: active.fire.next(),
      hook: active.hook.next(),
      aimAssist: active.kind === 'gamepad',
    };
  }

  releaseAll(): void {
    this.keyboard.releaseAll();
    for (const pad of this.pads.values()) pad.releaseAll();
  }
}
