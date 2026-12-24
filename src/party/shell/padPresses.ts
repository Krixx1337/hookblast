import { padStyle, PAUSE_BUTTON, type PadStyle } from './controls/bindings';
import type { ConnectedPad } from './controls/hub';

export type PadPress = 'confirm' | 'back' | 'start' | 'left' | 'right' | 'other';

const BUTTONS: Readonly<Record<number, PadPress>> = { 0: 'confirm', 1: 'back', [PAUSE_BUTTON]: 'start', 14: 'left', 15: 'right' };
const PUSHED = 0.6;
const RELAXED = 0.35;

/** New presses on every controller, and whose they are. */
export class PadPresses {
  private readonly down = new Map<number, Set<string>>();

  read(pads: readonly ConnectedPad[]): { pad: { index: number; style: PadStyle }; press: PadPress; button?: number }[] {
    const presses: ReturnType<PadPresses['read']> = [];
    for (const pad of pads) {
      const before = this.down.get(pad.index);
      const now = new Set<string>();
      const hold = (key: string, press: PadPress, button?: number) => {
        now.add(key);
        // What is held when a controller shows up isn't news.
        if (before && !before.has(key)) presses.push({ pad: { index: pad.index, style: padStyle(pad.id ?? '') }, press, ...(button !== undefined && { button }) });
      };
      pad.buttons.forEach(({ pressed, value }, button) => { if (pressed || value > 0.4) hold(String(button), BUTTONS[button] ?? 'other', button); });
      const tilt = pad.axes[0] ?? 0;
      for (const [side, press] of [[-1, 'left'], [1, 'right']] as const) {
        const key = `stick ${side}`;
        if (tilt * side > (before?.has(key) ? RELAXED : PUSHED)) hold(key, press);
      }
      this.down.set(pad.index, now);
    }
    for (const index of this.down.keys()) if (!pads.some((pad) => pad.index === index)) this.down.delete(index);
    return presses;
  }
}
