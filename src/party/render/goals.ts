import { Graphics } from 'pixi.js';
import { FOOTBALL } from '../sim/tuning';
import { WIDTH } from '../sim/types';
import { INK, TEAMS, WHITE } from './style';

/** Both football nets, each in the colour of the team that guards it. */
export function drawGoals(): Graphics {
  const g = new Graphics();
  const { depth, top, bottom } = FOOTBALL.goal;
  const back = 32;
  TEAMS.forEach((color, team) => {
    const at = (x: number) => (team ? WIDTH - x : x);
    const box = (from: number, to: number, y: number, height: number) => g.rect(Math.min(at(from), at(to)), y, to - from, height);
    box(back, depth, top, bottom - top).fill({ color, alpha: 0.42 });
    for (let x = back + 20; x < depth; x += 24) g.moveTo(at(x), top).lineTo(at(x), bottom);
    for (let y = top + 20; y < bottom; y += 24) g.moveTo(at(back), y).lineTo(at(depth), y);
    g.stroke({ color: WHITE, width: 2.5, alpha: 0.75 });
    // Crossbar, sill and the goal line the whole ball has to pass.
    for (const y of [top - 9, bottom - 9]) box(back, depth + 8, y, 18).fill(color).stroke({ color: INK, width: 3.5 });
    for (let y = top + 16; y < bottom - 16; y += 28) box(depth - 3, depth + 3, y, 16).fill({ color: WHITE, alpha: 0.9 });
  });
  return g;
}
