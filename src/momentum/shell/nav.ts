import { canBindButton, canBindKey, padStyle, type PadStyle } from './bindings';
import type { ConnectedPad } from '../input';

export interface NavCallbacks {
  onHover(): void;
  onClick(): void;
  onBack(): void;
  onUnlockAudio(): void;
  /** Optional hook before a confirm/back action; return true to consume the press (e.g. Payday count-up skip). */
  onIntercept?(): boolean;
  onPadStyle?(style: PadStyle): void;
}

type CaptureMode =
  | { kind: 'key'; resolve: (code: string | undefined) => void }
  | { kind: 'pad'; resolve: (button: number | undefined) => void; held: Set<number> };

const STICK_THRESHOLD = 0.55;
const REPEAT_INITIAL = 0.36;
const REPEAT_RATE = 0.11;

/** Keyboard + mouse + gamepad navigation for menu screens. */
export class MenuNav {
  private root?: HTMLElement;
  private active = false;
  private focused?: HTMLElement;
  private backHandler?: () => void;
  private capture?: CaptureMode;
  private readonly padDown = new Set<number>();
  private stickDir: { x: number; y: number } = { x: 0, y: 0 };
  private stickRepeatAt = 0;

  constructor(private readonly cb: NavCallbacks) {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('mousedown', this.onMouseDown);
  }

  /** Attaches navigation to a newly rendered screen container. */
  mount(
    root: HTMLElement | undefined,
    onBack?: () => void,
    focusSelector?: string,
    pads?: Iterable<ConnectedPad | null>,
  ): void {
    this.root = root;
    this.active = root !== undefined;
    this.backHandler = onBack;
    this.focused = undefined;
    this.capture = undefined;
    if (!root) return;

    if (pads) {
      this.padDown.clear();
      this.stickDir = { x: 0, y: 0 };
      for (const pad of pads) {
        if (!pad?.connected || pad.mapping !== 'standard') continue;
        pad.buttons.forEach((b, i) => {
          if (b.pressed || b.value > 0.4) this.padDown.add(i);
        });
        const ax = pad.axes[0] ?? 0;
        const ay = pad.axes[1] ?? 0;
        let dx = ax > STICK_THRESHOLD ? 1 : ax < -STICK_THRESHOLD ? -1 : 0;
        let dy = ay > STICK_THRESHOLD ? 1 : ay < -STICK_THRESHOLD ? -1 : 0;
        if (pad.buttons[14]?.pressed) dx = -1;
        if (pad.buttons[15]?.pressed) dx = 1;
        if (pad.buttons[12]?.pressed) dy = -1;
        if (pad.buttons[13]?.pressed) dy = 1;
        this.stickDir = { x: dx, y: dy };
        this.stickRepeatAt = Infinity;
        break;
      }
    }

    const items = this.items();
    for (const item of items) {
      item.addEventListener('mouseenter', () => {
        if (!this.active || this.capture) return;
        if (this.focused !== item) {
          this.setFocus(item, false);
          this.cb.onHover();
        }
      });
    }
    const target = focusSelector ? root.querySelector<HTMLElement>(focusSelector) : null;
    this.setFocus(target && !this.isDisabled(target) ? target : items[0], false);
  }

  unmount(): void {
    this.mount(undefined);
  }

  /** Wait for the next bindable key or mouse button. Escape cancels (returns undefined). */
  captureKey(): Promise<string | undefined> {
    this.cancelCapture();
    return new Promise((resolve) => {
      this.capture = { kind: 'key', resolve };
    });
  }

  /** Wait for the next bindable controller button. Escape or Start cancels. */
  capturePad(pads: Iterable<ConnectedPad | null>): Promise<number | undefined> {
    this.cancelCapture();
    const held = new Set<number>();
    for (const pad of pads) {
      if (!pad?.connected || pad.mapping !== 'standard') continue;
      pad.buttons.forEach((b, i) => { if (b.pressed || b.value > 0.3) held.add(i); });
    }
    return new Promise((resolve) => {
      this.capture = { kind: 'pad', resolve, held };
    });
  }

  cancelCapture(): void {
    if (!this.capture) return;
    const prev = this.capture;
    this.capture = undefined;
    prev.resolve(undefined);
  }

  /** Call once per animation frame while menus are open. */
  pollPads(pads: Iterable<ConnectedPad | null>, now: number): void {
    if (!this.active) return;

    let activePad: ConnectedPad | undefined;
    for (const pad of pads) {
      if (pad?.connected && pad.mapping === 'standard') {
        activePad = pad;
        this.cb.onPadStyle?.(padStyle(pad.id ?? ''));
        break;
      }
    }
    if (!activePad) {
      this.padDown.clear();
      return;
    }

    // Pad rebind capture mode
    if (this.capture?.kind === 'pad') {
      const cap = this.capture;
      for (let i = 0; i < activePad.buttons.length; i += 1) {
        const down = activePad.buttons[i].pressed || activePad.buttons[i].value > 0.4;
        if (!down) {
          cap.held.delete(i);
        } else if (!cap.held.has(i)) {
          this.cb.onUnlockAudio();
          this.capture = undefined;
          cap.resolve(canBindButton(i) ? i : undefined);
          return;
        }
      }
      return;
    }

    const pressed = (index: number): boolean => {
      const btn = activePad.buttons[index];
      const down = Boolean(btn?.pressed || (btn?.value ?? 0) > 0.4);
      const was = this.padDown.has(index);
      if (down) this.padDown.add(index);
      else this.padDown.delete(index);
      return down && !was;
    };

    // Stick + D-pad direction
    const ax = activePad.axes[0] ?? 0;
    const ay = activePad.axes[1] ?? 0;
    let dx = ax > STICK_THRESHOLD ? 1 : ax < -STICK_THRESHOLD ? -1 : 0;
    let dy = ay > STICK_THRESHOLD ? 1 : ay < -STICK_THRESHOLD ? -1 : 0;
    if (activePad.buttons[14]?.pressed) dx = -1;
    if (activePad.buttons[15]?.pressed) dx = 1;
    if (activePad.buttons[12]?.pressed) dy = -1;
    if (activePad.buttons[13]?.pressed) dy = 1;

    if (dx !== this.stickDir.x || dy !== this.stickDir.y) {
      this.stickDir = { x: dx, y: dy };
      this.stickRepeatAt = now + REPEAT_INITIAL;
      if (dx !== 0 || dy !== 0) {
        this.cb.onUnlockAudio();
        this.navigate(dx, dy);
      }
    } else if ((dx !== 0 || dy !== 0) && now >= this.stickRepeatAt) {
      this.stickRepeatAt = now + REPEAT_RATE;
      this.navigate(dx, dy);
    }

    if (pressed(0)) {
      this.cb.onUnlockAudio();
      this.confirm();
    } else if (pressed(1) || pressed(9)) {
      this.cb.onUnlockAudio();
      this.back();
    } else if (pressed(4)) {
      this.cb.onUnlockAudio();
      this.triggerTab(-1);
    } else if (pressed(5)) {
      this.cb.onUnlockAudio();
      this.triggerTab(1);
    }
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (!this.active) return;
    this.cb.onUnlockAudio();

    if (this.capture) {
      event.preventDefault();
      event.stopPropagation();
      if (event.code === 'Escape') {
        this.cancelCapture();
        return;
      }
      if (this.capture.kind === 'key' && canBindKey(event.code)) {
        const cap = this.capture;
        this.capture = undefined;
        cap.resolve(event.code);
      }
      return;
    }

    switch (event.code) {
      case 'ArrowUp':
      case 'KeyW':
        event.preventDefault();
        this.navigate(0, -1);
        break;
      case 'ArrowDown':
      case 'KeyS':
        event.preventDefault();
        this.navigate(0, 1);
        break;
      case 'ArrowLeft':
      case 'KeyA':
        event.preventDefault();
        this.navigate(-1, 0);
        break;
      case 'ArrowRight':
      case 'KeyD':
        event.preventDefault();
        this.navigate(1, 0);
        break;
      case 'Enter':
      case 'Space':
        event.preventDefault();
        if (!event.repeat) this.confirm();
        break;
      case 'Escape':
      case 'Backspace':
        event.preventDefault();
        if (!event.repeat) this.back();
        break;
      case 'KeyQ':
        event.preventDefault();
        if (!event.repeat) this.triggerTab(-1);
        break;
      case 'KeyE':
        event.preventDefault();
        if (!event.repeat) this.triggerTab(1);
        break;
      case 'Tab':
        event.preventDefault();
        this.stepLinear(event.shiftKey ? -1 : 1);
        break;
    }
  };

  private readonly onMouseDown = (event: MouseEvent): void => {
    if (!this.active) return;
    this.cb.onUnlockAudio();
    if (this.capture?.kind === 'key') {
      const code = `Mouse${event.button}`;
      if (canBindKey(code)) {
        event.preventDefault();
        event.stopPropagation();
        const cap = this.capture;
        this.capture = undefined;
        cap.resolve(code);
      }
    }
  };

  private items(): HTMLElement[] {
    if (!this.root) return [];
    return [...this.root.querySelectorAll<HTMLElement>('[data-nav]')].filter((el) => !this.isDisabled(el));
  }

  private isDisabled(el: HTMLElement): boolean {
    return el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true' || el.hidden;
  }

  private setFocus(target: HTMLElement | undefined, scroll = true): void {
    this.focused?.classList.remove('is-focused');
    this.focused = target;
    if (!target) return;
    target.classList.add('is-focused');
    if (scroll) target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  private navigate(dx: number, dy: number): void {
    if (this.cb.onIntercept?.()) return;
    // Left/Right on a range slider adjusts its value directly.
    if (dx !== 0 && dy === 0 && this.focused?.dataset.range) {
      this.focused.dispatchEvent(new CustomEvent('nav-step', { detail: dx }));
      this.cb.onHover();
      return;
    }
    const items = this.items();
    if (items.length === 0) return;
    if (!this.focused || !items.includes(this.focused)) {
      this.setFocus(items[0]);
      this.cb.onHover();
      return;
    }
    const current = this.focused.getBoundingClientRect();
    const cx = current.left + current.width / 2;
    const cy = current.top + current.height / 2;
    let best: HTMLElement | undefined;
    let bestScore = Infinity;

    for (const candidate of items) {
      if (candidate === this.focused) continue;
      const r = candidate.getBoundingClientRect();
      const ox = r.left + r.width / 2 - cx;
      const oy = r.top + r.height / 2 - cy;
      const primary = dx !== 0 ? ox * dx : oy * dy;
      const cross = Math.abs(dx !== 0 ? oy : ox);
      if (primary <= 4) continue;
      const score = primary + cross * 2.5;
      if (score < bestScore) {
        bestScore = score;
        best = candidate;
      }
    }

    if (!best) {
      // Wrap around linearly when at an edge.
      const idx = items.indexOf(this.focused);
      const step = dx !== 0 ? dx : dy;
      best = items[(idx + step + items.length) % items.length];
    }
    if (best && best !== this.focused) {
      this.setFocus(best);
      this.cb.onHover();
    }
  }

  private stepLinear(step: number): void {
    const items = this.items();
    if (items.length === 0) return;
    const idx = this.focused ? items.indexOf(this.focused) : -1;
    const next = items[(idx + step + items.length) % items.length];
    this.setFocus(next);
    this.cb.onHover();
  }

  private confirm(): void {
    if (this.cb.onIntercept?.()) return;
    if (!this.focused) return;
    this.cb.onClick();
    this.focused.click();
  }

  private back(): void {
    if (this.cb.onIntercept?.()) return;
    if (!this.backHandler) return;
    this.cb.onBack();
    this.backHandler();
  }

  private triggerTab(dir: -1 | 1): void {
    if (!this.root) return;
    const tabs = [...this.root.querySelectorAll<HTMLElement>('[data-tab]')];
    if (tabs.length < 2) return;
    const activeIdx = tabs.findIndex((t) => t.classList.contains('is-active'));
    const next = tabs[(Math.max(0, activeIdx) + dir + tabs.length) % tabs.length];
    if (next) {
      this.cb.onClick();
      next.click();
    }
  }
}
