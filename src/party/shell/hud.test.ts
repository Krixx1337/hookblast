import { expect, it } from 'vitest';
import { View } from '../render/camera/view';
import type { Round } from '../sim/types';
import { behindPanels } from './hud';

it('panels step aside for what is behind them on screen, also when the view has moved', () => {
  const view = new View();
  view.resize(2560, 1440);
  const round = { players: [{ position: { x: 1800, y: 60 } }, { position: { x: 1000, y: 900 } }], crates: [], blocks: [], ball: undefined } as unknown as Round;
  // Interface pixels, 1280 across.
  expect(behindPanels(round, view, 1280)).toEqual([{ x: 1200, y: 40 }]);
  view.show({ x: 1800, y: 1400 }, 1);
  const [only, ...more] = behindPanels(round, view, 1280);
  expect(more).toEqual([]);
  expect(only.x).toBeCloseTo((1000 - 840) / 1.5);
  expect(only.y).toBeCloseTo((900 - 860) / 1.5);
});
