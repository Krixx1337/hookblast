// @vitest-environment happy-dom
import { expect, it } from 'vitest';
import type { Prompts } from './input';
import { cap, fillPrompts } from './prompts';
import { DEFAULT_KEYS, DEFAULT_SETTINGS } from './settings';

const shown = (prompts: Prompts, keys = DEFAULT_KEYS) => {
  const root = document.createElement('div');
  root.innerHTML = cap('pause');
  fillPrompts(root, prompts, { ...DEFAULT_SETTINGS, keys });
  return root.textContent;
};

it('names the pause key that keeps fullscreen, unless the player moved an action there', () => {
  expect(shown('keyboard')).toBe('P');
  expect(shown('keyboard', { ...DEFAULT_KEYS, jump: ['KeyP'] })).toBe('Esc');
  expect(shown('xbox')).toBe('Menu');
});
