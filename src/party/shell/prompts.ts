import { actionOf, buttonName, keyName, PAUSE_BUTTON, PAUSE_KEY, type PadStyle } from './controls/bindings';
import type { Prompts } from './input';
import type { Action, ButtonAction, Settings } from './settings';

/** Buttons that mean the same in every menu. */
const MENU = {
  confirm: { key: 'Enter', button: 0 },
  // Escape would leave itch.io's fullscreen too.
  back: { key: import.meta.env.MODE === 'itch' ? 'Backspace' : 'Esc', button: 1 },
  join: { key: 'Space', button: 0 },
  start: { key: 'Enter', button: PAUSE_BUTTON },
  pause: { key: 'Esc', button: PAUSE_BUTTON },
} as const;
export type PromptKey = Action | keyof typeof MENU;

const MOUSE: Readonly<Record<string, string>> = { Mouse0: 'left', Mouse1: 'middle', Mouse2: 'right' };

/** A drawn mouse beats the words "left click". */
const mouse = (side: string): string => `<svg class="mouse ${side}" viewBox="0 0 20 26" role="img" aria-label="${side} mouse button">
  <path class="l" d="M9.4 1.6C4.5 2 1.6 5 1.6 10h7.8z"/><path class="r" d="M10.6 1.6C15.500 2 18.400 5 18.400 10h-7.800z"/>
  <path class="b" d="M1.600 11.200h16.800V16a8.400 8.400 0 0 1-16.800 0z"/></svg>`;

function label(key: PromptKey, prompts: Prompts, settings: Readonly<Settings>): string {
  if (key === 'pause' && prompts === 'keyboard' && !actionOf(settings.keys, PAUSE_KEY)) return keyName(PAUSE_KEY);
  if (key in MENU) {
    const { key: name, button } = MENU[key as keyof typeof MENU];
    return prompts === 'keyboard' ? name : padButton(button, prompts);
  }
  if (prompts === 'keyboard') return keyLabel(settings.keys[key as Action][0]);
  return key === 'left' || key === 'right' ? 'Stick' : padButton(settings.buttons[key as ButtonAction][0], prompts);
}

export const keyLabel = (code: string): string => (MOUSE[code] ? mouse(MOUSE[code]) : keyName(code));
export const padButton = (button: number, style: PadStyle): string =>
  (button < 4 ? `<i class="face-${style} b${button}">${buttonName(button, style)}</i>` : buttonName(button, style));

/** A key cap that follows the player's bindings and the device in their hands. */
export const cap = (key: PromptKey): string => `<kbd data-prompt="${key}"></kbd>`;
export const withCaps = (text: string): string => text.replace(/<k (\w+)>/g, (_, key: PromptKey) => cap(key));

export function fillPrompts(root: ParentNode, prompts: Prompts, settings: Readonly<Settings>): void {
  for (const element of root.querySelectorAll<HTMLElement>('[data-prompt]')) {
    const html = label(element.dataset.prompt as PromptKey, prompts, settings);
    if (element.dataset.shown === html) continue;
    element.dataset.shown = html;
    element.innerHTML = html;
  }
}
