import { vec, type Rect, type Vec2 } from '@hookblast/physics';
import type { Mode } from './types';

export const floorY = 620;
export const gateRadius = 64;
export const net = { x: 630, y: 450, width: 20, height: floorY - 450 };
export const stage = pad(320, 510, 640, 52);

function pad(x: number, y: number, width: number, height = 32): Rect {
  return { x, y, width, height };
}

export function platforms(mode: Mode): Rect[] {
  const ceiling = pad(0, -40, 1280, 40);
  if (mode === 'ring') return [
    ceiling, { ...stage },
    pad(230, 245, 120), pad(580, 150, 120), pad(930, 245, 120),
  ];

  const walls = [ceiling, pad(-40, 0, 40, 720), pad(1280, 0, 40, 720)];
  if (mode === 'volley') return [...walls, pad(0, floorY, 1280, 100), { ...net }];
  if (mode === 'race') return [
    ...walls, pad(84, floorY, 1112, 64),
    pad(830, 480, 150), pad(545, 340, 190),
    pad(280, 215, 120), pad(880, 165, 120),
  ];
  return [
    ...walls, pad(0, floorY, 1280, 100),
    pad(68, 420, 200), pad(490, 310, 300), pad(1012, 420, 200),
    pad(300, 160, 120), pad(860, 160, 120),
  ];
}

export function gates(mode: Mode): Vec2[] {
  return mode === 'race' ? [vec(1100, 566), vec(640, 286), vec(170, 566)] : [];
}

export function spawn(mode: Mode, id: number): Vec2 {
  switch (mode) {
    case 'playground': return vec(id ? 915 : 365, floorY - 14);
    case 'ring': return vec([520, 760, 380, 900][id], 496);
    case 'volley': return vec([415, 190, 865, 1090][id], floorY - 14);
    case 'race': return vec([208, 164, 120, 252][id], floorY - 14);
  }
}
