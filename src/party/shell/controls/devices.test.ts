// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest';
import type { MouseLock } from '../mouseLock';
import { bindKeyboardMouse } from './devices';
import { InputHub } from './hub';

it('takes the keyboard on a click, also where the click itself is prevented', () => {
  const canvas = document.body.appendChild(document.createElement('canvas'));
  const button = document.body.appendChild(document.createElement('button'));
  button.addEventListener('mousedown', (event) => { event.preventDefault(); event.stopPropagation(); });
  bindKeyboardMouse({
    hub: new InputHub(), canvas, lock: { locked: false } as MouseLock, playerScreen: { x: 0, y: 0 },
    keys: () => ({}) as never, playing: () => false, inMatch: () => false, onPause: () => {},
  });
  const focus = vi.spyOn(window, 'focus').mockImplementation(() => {});
  for (const element of [canvas, button]) {
    focus.mockClear();
    element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    expect(focus).toHaveBeenCalledOnce();
  }
});
