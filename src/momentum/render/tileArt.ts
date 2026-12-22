import type { Graphics } from 'pixi.js';
import { TILE, TILE_SIZE } from '@hookblast/momentum';
import { CREAM, INK, MINT, RED, WHITE, YELLOW } from '../palette';
import { hash, mix } from './color';
import type { Theme } from './themes';
import { isSolid, outlineRuns, tileAt, type Grid } from './tileGrid';

const S = TILE_SIZE;
/** Outline width, and how much of a convex corner is cut off. */
const LINE = 5;
const CUT = 7;
/** Steel panels are this many tiles a side, so they never cross a chunk border. */
const PANEL = 4;
const SAND = [0xffdcae, 0xf0bd85, 0xe3a66d] as const;
const SAFE_BODY = 0x6d7fa8;
const SAFE_LIGHT = 0x9fb2d9;

/** Draws one rectangle of tiles in world space. */
export function drawTiles(g: Graphics, grid: Grid, theme: Theme, left: number, top: number, right: number, bottom: number): void {
  const each = (visit: (column: number, row: number, tile: number) => void) => {
    for (let row = top; row < bottom; row += 1) {
      for (let column = left; column < right; column += 1) {
        const tile = tileAt(grid, column, row);
        if (tile !== TILE.empty && tile !== TILE.bouncer) visit(column, row, tile);
      }
    }
  };
  drawBase(g, grid, left, top, right, bottom);
  g.fill(theme.steel);
  drawPanels(g, grid, theme, left, top, right, bottom);
  each((column, row, tile) => { if (tile === TILE.brittle) drawBrittle(g, grid, column, row); });
  drawOutline(g, grid, left, top, right, bottom);
  each((column, row, tile) => {
    if (tile === TILE.safe) drawSafe(g, column * S, row * S);
    else if (tile === TILE.tnt) drawTnt(g, column * S, row * S);
    else if (tile === TILE.spikes) drawSpikes(g, grid, theme, column, row);
  });
}

/** Steel under everything, as long strips, with convex corners cut. */
function drawBase(g: Graphics, grid: Grid, left: number, top: number, right: number, bottom: number): void {
  for (let row = top; row < bottom; row += 1) {
    let start = -1;
    const flush = (end: number) => {
      if (start >= 0) g.rect(start * S, row * S, (end - start) * S, S);
      start = -1;
    };
    for (let column = left; column < right; column += 1) {
      const tile = tileAt(grid, column, row);
      if (tile === TILE.empty || tile === TILE.bouncer) {
        flush(column);
        continue;
      }
      const corners = cutCorners(grid, column, row);
      if (corners) {
        flush(column);
        g.poly(corners);
      } else if (start < 0) start = column;
    }
    flush(right);
  }
}

/** Which corners of a tile stick out: top left, top right, bottom right, bottom left. */
function openCorners(grid: Grid, column: number, row: number): [boolean, boolean, boolean, boolean] {
  const up = !isSolid(grid, column, row - 1);
  const down = !isSolid(grid, column, row + 1);
  const before = !isSolid(grid, column - 1, row);
  const after = !isSolid(grid, column + 1, row);
  return [up && before, up && after, down && after, down && before];
}

function cutCorners(grid: Grid, column: number, row: number): number[] | undefined {
  const [a, b, c, d] = openCorners(grid, column, row);
  if (!a && !b && !c && !d) return undefined;
  const x = column * S;
  const y = row * S;
  const e = x + S;
  const f = y + S;
  return [
    ...(a ? [x, y + CUT, x + CUT, y] : [x, y]), ...(b ? [e - CUT, y, e, y + CUT] : [e, y]),
    ...(c ? [e, f - CUT, e - CUT, f] : [e, f]), ...(d ? [x + CUT, f, x, f - CUT] : [x, f]),
  ];
}

function drawOutline(g: Graphics, grid: Grid, left: number, top: number, right: number, bottom: number): void {
  const open = (column: number, row: number) => !isSolid(grid, column, row);
  for (const { side, column, row, length } of outlineRuns(grid, left, top, right, bottom)) {
    if (side === 'top' || side === 'bottom') {
      const from = column * S + (open(column - 1, row) ? CUT : 0);
      const to = (column + length) * S - (open(column + length, row) ? CUT : 0);
      g.rect(from, side === 'top' ? row * S : (row + 1) * S - LINE, to - from, LINE);
    } else {
      const from = row * S + (open(column, row - 1) ? CUT : 0);
      const to = (row + length) * S - (open(column, row + length) ? CUT : 0);
      g.rect(side === 'left' ? column * S : (column + 1) * S - LINE, from, LINE, to - from);
    }
  }
  for (let row = top; row < bottom; row += 1) {
    for (let column = left; column < right; column += 1) {
      if (open(column, row)) continue;
      const corners = openCorners(grid, column, row);
      for (let corner = 0; corner < 4; corner += 1) {
        const sideX = corner === 0 || corner === 3 ? -1 : 1;
        const sideY = corner < 2 ? -1 : 1;
        const x = (column + (sideX > 0 ? 1 : 0)) * S;
        const y = (row + (sideY > 0 ? 1 : 0)) * S;
        if (corners[corner]) {
          g.poly([
            x, y - sideY * CUT, x - sideX * CUT, y, x - sideX * CUT, y - sideY * LINE,
            x - sideX * (CUT + 1), y - sideY * (LINE + 1), x - sideX * LINE, y - sideY * CUT,
          ]);
        } else if (open(column + sideX, row + sideY) && !open(column + sideX, row) && !open(column, row + sideY)) {
          // The inside of a bend, where two runs meet corner to corner.
          g.rect(sideX > 0 ? x - LINE : x, sideY > 0 ? y - LINE : y, LINE, LINE);
        }
      }
    }
  }
  g.fill(CREAM);
}

function drawPanels(g: Graphics, grid: Grid, theme: Theme, left: number, top: number, right: number, bottom: number): void {
  const steel = (column: number, row: number) => tileAt(grid, column, row) === TILE.steel;
  for (let row = top; row < bottom; row += 1) {
    for (let column = left; column < right; column += 1) {
      if (!steel(column, row)) continue;
      // Every other row of panels is shifted, like brickwork.
      const shift = Math.floor(row / PANEL) % 2 ? PANEL / 2 : 0;
      if ((column + shift) % PANEL === 0 && steel(column - 1, row)) g.rect(column * S - 1, row * S, 2, S);
      if (row % PANEL === 0 && steel(column, row - 1)) g.rect(column * S, row * S - 1, S, 2);
      if (row % PANEL === 0 && (column + shift) % PANEL === 0 && steel(column - 1, row) && steel(column, row - 1)) {
        g.rect(column * S + 6, row * S + 6, 5, 5).rect(column * S - 11, row * S + 6, 5, 5);
      }
    }
  }
  g.fill(theme.steelLine);
  for (let row = top; row < bottom; row += PANEL * 2) {
    for (let column = left; column + PANEL <= right; column += PANEL) {
      let whole = true;
      for (let i = -1; i <= PANEL && whole; i += 1) {
        for (let j = -1; j <= PANEL && whole; j += 1) whole = steel(column + i, row + j);
      }
      if (whole) drawPanelDetail(g, theme, column, row);
    }
  }
}

function drawPanelDetail(g: Graphics, theme: Theme, column: number, row: number): void {
  const x = column * S;
  const y = row * S;
  const pick = hash(column, row, 7);
  const line = { width: 4, color: theme.steelLine };
  if (pick < 0.2) {
    for (let i = 0; i < 5; i += 1) g.roundRect(x + 28, y + 26 + i * 17, 72, 7, 3);
    g.fill(theme.steelLine);
  } else if (pick < 0.38) {
    // Hazard stripes, in the steel's own tone: yellow is taken.
    for (let i = 0; i < 6; i += 1) {
      const from = x + 14 + i * 18;
      g.poly([from, y + 72, from + 9, y + 72, from + 19, y + 54, from + 10, y + 54]);
    }
    g.fill(theme.steelLine);
  } else if (pick < 0.52) {
    g.circle(x + 64, y + 64, 32).moveTo(x + 64, y + 32).lineTo(x + 64, y + 96).moveTo(x + 32, y + 64).lineTo(x + 96, y + 64).stroke(line);
  } else if (pick < 0.7) {
    g.roundRect(x + 24, y + 42, 80, 40, 5).stroke(line);
    for (let i = 0; i < 3; i += 1) if (hash(column, row, 20 + i) > 0.35) g.rect(x + 36 + i * 22, y + 56, 12, 12);
    g.fill({ color: theme.accent, alpha: 0.75 });
  }
}

/** Shattered masonry: cracks run on across neighbours, so a wall reads as one thing about to go. */
function drawBrittle(g: Graphics, grid: Grid, column: number, row: number): void {
  const x = column * S;
  const y = row * S;
  // Neighbours hash the same shared edge, so cracks meet.
  const across = (c: number, r: number) => 7 + hash(c, r, 1) * (S - 14);
  const upright = (c: number, r: number) => 7 + hash(c, r, 2) * (S - 14);
  const topX = x + across(column, row);
  const bottomX = x + across(column, row + 1);
  const leftY = y + upright(column, row);
  const rightY = y + upright(column + 1, row);
  const cx = x + 10 + hash(column, row, 3) * 12;
  const cy = y + 10 + hash(column, row, 4) * 12;
  const tone = (salt: number) => SAND[Math.floor(hash(column, row, salt) * 3)];
  const [a, b, c, d] = openCorners(grid, column, row).map((cut) => (cut ? CUT : 0));
  g.poly([x, y + a, x + a, y, topX, y, cx, cy, x, leftY]).fill(tone(5));
  g.poly([topX, y, x + S - b, y, x + S, y + b, x + S, rightY, cx, cy]).fill(tone(6));
  g.poly([cx, cy, x + S, rightY, x + S, y + S - c, x + S - c, y + S, bottomX, y + S]).fill(tone(7));
  g.poly([x, leftY, cx, cy, bottomX, y + S, x + d, y + S, x, y + S - d]).fill(tone(8));
  // Bend each crack once, or they look like a net.
  const crack = (fromX: number, fromY: number, salt: number) => {
    const bendX = (fromX + cx) / 2 + (hash(column, row, salt) - 0.5) * 9;
    const bendY = (fromY + cy) / 2 + (hash(column, row, salt + 1) - 0.5) * 9;
    g.moveTo(fromX, fromY).lineTo(bendX, bendY).lineTo(cx, cy);
  };
  crack(topX, y, 10);
  crack(bottomX, y + S, 12);
  crack(x, leftY, 14);
  crack(x + S, rightY, 16);
  g.stroke({ width: 3.5, color: INK, join: 'round' });
}

function drawSafe(g: Graphics, x: number, y: number): void {
  g.rect(x, y, S, S).fill(INK);
  g.roundRect(x + 3, y + 3, S - 6, S - 6, 4).fill(SAFE_BODY);
  g.rect(x + 5, y + 5, S - 10, 3).fill(SAFE_LIGHT);
  g.circle(x + 14, y + 17, 7.5).fill(INK).circle(x + 14, y + 17, 4.5).fill(SAFE_LIGHT);
  g.rect(x + 13, y + 10, 2, 14).rect(x + 7, y + 16, 14, 2).fill(INK);
  g.roundRect(x + 24, y + 11, 3, 12, 1.5).fill(MINT);
}

export function drawTnt(g: Pick<Graphics, 'rect' | 'fill' | 'poly' | 'roundRect'>, x: number, y: number): void {
  g.rect(x, y, S, S).fill(INK);
  g.roundRect(x + 2.5, y + 2.5, S - 5, S - 5, 4).fill(YELLOW);
  g.rect(x + 2.5, y + 9, S - 5, 14).fill(INK);
  // T N T
  for (const at of [5, 20]) g.rect(x + at, y + 11, 7, 2.5).rect(x + at + 2.25, y + 11, 2.5, 10);
  g.rect(x + 13, y + 11, 2, 10).rect(x + 17, y + 11, 2, 10).poly([x + 13, y + 11, x + 15, y + 11, x + 19, y + 21, x + 17, y + 21]);
  g.fill(WHITE);
}

function drawSpikes(g: Graphics, grid: Grid, theme: Theme, column: number, row: number): void {
  const x = column * S;
  const y = row * S;
  const reach = 15;
  const sides = ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const).filter(([dx, dy]) => !isSolid(grid, column + dx, row + dy));
  if (sides.length === 0) return;
  // Cover the shared outline: this edge isn't friendly.
  g.rect(x, y, S, S).fill(mix(theme.sky[1], theme.shade, 0.55));
  g.rect(
    x + (sides.some(([dx]) => dx < 0) ? reach - 2 : 0), y + (sides.some(([, dy]) => dy < 0) ? reach - 2 : 0),
    S - (sides.some(([dx]) => dx < 0) ? reach - 2 : 0) - (sides.some(([dx]) => dx > 0) ? reach - 2 : 0),
    S - (sides.some(([, dy]) => dy < 0) ? reach - 2 : 0) - (sides.some(([, dy]) => dy > 0) ? reach - 2 : 0),
  ).fill(theme.steel);
  for (const [dx, dy] of sides) {
    // From the middle of the tile, `out` towards open space and `side` along the face.
    const point = (side: number, out: number) => [x + S / 2 + dx * out - dy * side, y + S / 2 + dy * out + dx * side];
    for (const at of [-8, 8]) {
      g.poly([...point(at - 8, S / 2 - reach), ...point(at, S / 2), ...point(at + 8, S / 2 - reach)]).fill(RED)
        .stroke({ width: 2, color: INK, join: 'round', alignment: 1 });
      g.poly([...point(at - 2.5, S / 2 - 7), ...point(at, S / 2 - 1), ...point(at + 2.5, S / 2 - 7)]).fill(WHITE);
    }
  }
}
