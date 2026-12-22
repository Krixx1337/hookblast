import { expect, it } from 'vitest';
import type { ConnectedPad } from '../../momentum/input';
import { PadPresses } from './padPresses';

const pad = (index: number, held: number[] = [], x = 0): ConnectedPad => ({
  index, connected: true, mapping: 'standard', axes: [x, 0, 0, 0],
  buttons: Array.from({ length: 17 }, (_, button) => ({ pressed: held.includes(button), value: 0 })),
});
const read = (presses: PadPresses, ...pads: ConnectedPad[]) => presses.read(pads).map(({ pad: { index }, press }) => `${index} ${press}`);

it('reports each press once, for the controller it came from', () => {
  const presses = new PadPresses();
  read(presses, pad(0), pad(3));
  expect(read(presses, pad(0), pad(3, [0]))).toEqual(['3 confirm']);
  expect(read(presses, pad(0, [9]), pad(3, [0]))).toEqual(['0 start']);
  read(presses, pad(0), pad(3));
  expect(read(presses, pad(0), pad(3, [0]))).toEqual(['3 confirm']);
});

it('turns a stick push into one step, even if it trembles', () => {
  const presses = new PadPresses();
  read(presses, pad(0));
  expect(read(presses, pad(0, [], 0.7))).toEqual(['0 right']);
  expect(read(presses, pad(0, [], 0.5))).toEqual([]);
  expect(read(presses, pad(0, [], 0.7))).toEqual([]);
  expect(read(presses, pad(0, [], -0.9))).toEqual(['0 left']);
});

it('ignores what is already held when a controller appears', () => {
  const presses = new PadPresses();
  expect(read(presses, pad(1, [0]))).toEqual([]);
  expect(read(presses, pad(1, [0]))).toEqual([]);
});
