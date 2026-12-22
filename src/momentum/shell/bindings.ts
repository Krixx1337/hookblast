export const KEY_ACTIONS = [
  'left', 'right', 'jump', 'fire', 'hook', 'nextWeapon', 'lastWeapon', 'slot1', 'slot2', 'slot3', 'slot4', 'slot5',
] as const;
export type KeyAction = (typeof KEY_ACTIONS)[number];

export const PAD_ACTIONS = ['jump', 'fire', 'hook', 'nextWeapon', 'lastWeapon', 'slot1', 'slot2', 'slot3', 'slot4'] as const;
export type PadAction = (typeof PAD_ACTIONS)[number];

export const ACTION_NAMES: Readonly<Record<KeyAction, string>> = {
  left: 'Move left', right: 'Move right', jump: 'Jump', fire: 'Fire', hook: 'Hook, let go to throw',
  nextWeapon: 'Next weapon', lastWeapon: 'Last weapon',
  slot1: 'Weapon 1', slot2: 'Weapon 2', slot3: 'Weapon 3', slot4: 'Weapon 4', slot5: 'Weapon 5',
};

/** `KeyboardEvent.code`, or `Mouse0` to `Mouse4`. Every action keeps at least one. */
export type KeyBindings = Readonly<Record<KeyAction, readonly string[]>>;
/** Button numbers of the browser's standard pad. */
export type PadBindings = Readonly<Record<PadAction, readonly number[]>>;

export const DEFAULT_KEYS: KeyBindings = {
  left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], jump: ['Space', 'KeyW'], fire: ['Mouse0'], hook: ['Mouse2'],
  nextWeapon: ['KeyE'], lastWeapon: ['KeyQ'],
  slot1: ['Digit1'], slot2: ['Digit2'], slot3: ['Digit3'], slot4: ['Digit4'], slot5: ['Digit5'],
};

/** Jump on a shoulder button too, so the right thumb can stay on the aim stick. */
export const DEFAULT_PAD: PadBindings = {
  jump: [4, 0], fire: [7], hook: [6], nextWeapon: [5], lastWeapon: [3], slot1: [12], slot2: [15], slot3: [13], slot4: [14],
};

/** Escape and Start always pause, so there is always a way back to this menu. */
const FIXED_KEYS = new Set(['Escape', 'F5', 'F11', 'F12', 'MetaLeft', 'MetaRight']);
export const PAUSE_BUTTON = 9;

export const canBindKey = (code: string): boolean =>
  (/^Mouse/.test(code) ? /^Mouse[0-4]$/.test(code) : /^[A-Z][A-Za-z0-9]+$/.test(code)) && !FIXED_KEYS.has(code);
export const canBindButton = (button: number): boolean => Number.isInteger(button) && button >= 0 && button <= 15 && button !== PAUSE_BUTTON;

/** Gives `action` this one input. Whoever had it gets the old one in exchange, so nothing ends up unbound. */
export function rebind<A extends string, I>(bindings: Readonly<Record<A, readonly I[]>>, action: NoInfer<A>, input: I): Record<A, readonly I[]> {
  const next = { ...bindings } as Record<A, readonly I[]>;
  const [old] = bindings[action];
  for (const other of Object.keys(next) as A[]) {
    if (other === action || !next[other].includes(input)) continue;
    const rest = next[other].filter((entry) => entry !== input);
    next[other] = rest.length > 0 ? rest : [old];
  }
  next[action] = [input];
  return next;
}

/** Reads saved bindings. Anything missing, unusable or shared by two actions brings back the defaults. */
export function parseBindings<A extends string, I>(
  raw: unknown, defaults: Readonly<Record<A, readonly I[]>>, valid: (input: I) => boolean,
): Readonly<Record<A, readonly I[]>> {
  if (typeof raw !== 'object' || raw === null) return defaults;
  const next = {} as Record<A, readonly I[]>;
  const seen = new Set<I>();
  for (const action of Object.keys(defaults) as A[]) {
    const inputs: unknown = (raw as Record<string, unknown>)[action];
    if (!Array.isArray(inputs) || inputs.length === 0) return defaults;
    for (const input of inputs as I[]) {
      if (typeof input !== typeof defaults[action][0] || !valid(input) || seen.has(input)) return defaults;
      seen.add(input);
    }
    next[action] = inputs as I[];
  }
  return next;
}

export function actionOf<A extends string, I>(bindings: Readonly<Record<A, readonly I[]>>, input: I): A | undefined {
  return (Object.keys(bindings) as A[]).find((action) => bindings[action].includes(input));
}

const KEY_NAMES: Readonly<Record<string, string>> = {
  Mouse0: 'Left click', Mouse1: 'Middle click', Mouse2: 'Right click', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5',
  ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'Right shift',
  ControlLeft: 'Ctrl', ControlRight: 'Right ctrl', AltLeft: 'Alt', AltRight: 'Right alt', Minus: '-', Equal: '=', Comma: ',',
  Period: '.', Slash: '/', Semicolon: ';', Quote: "'", Backquote: '`', BracketLeft: '[', BracketRight: ']', Backslash: '\\',
};

export function keyName(code: string): string {
  return KEY_NAMES[code] ?? code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
}

export type PadStyle = 'xbox' | 'playstation';

/** Chrome puts the vendor id in the name, Firefox puts it in front. */
export function padStyle(id: string): PadStyle {
  return /054c|dualsense|dualshock|playstation|^wireless controller/i.test(id) ? 'playstation' : 'xbox';
}

const PAD_NAMES: Readonly<Record<PadStyle, readonly string[]>> = {
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'LS', 'RS', 'D-pad ↑', 'D-pad ↓', 'D-pad ←', 'D-pad →'],
  playstation: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3', 'D-pad ↑', 'D-pad ↓', 'D-pad ←', 'D-pad →'],
};

export const buttonName = (button: number, style: PadStyle): string => PAD_NAMES[style][button] ?? `Button ${button}`;
