import { Container, Graphics, GraphicsContext } from 'pixi.js';
import { TILE, TILE_SIZE, type Vec2 } from '@hookblast/momentum';
import { INK, PINK, WHITE } from '../palette';
import { approach } from './color';
import { drawTiles } from './tileArt';
import type { Theme } from './themes';
import { CHUNK, DirtyChunks, isSolid, type Grid } from './tileGrid';

/** More than this per frame could be felt; the rest waits, nearest first. */
const REDRAWS_PER_FRAME = 3;
const OUTSIDE = 4000;
const SIZE = CHUNK * TILE_SIZE;

export interface View { left: number; top: number; right: number; bottom: number }

interface Bouncer { view: Graphics; squash: number; speed: number; x: number; y: number }

/** Steel and breakables in static chunks. Only chunks that changed are drawn again. */
export class TerrainView extends Container {
  private readonly chunks: (Graphics | undefined)[];
  private readonly dirty: DirtyChunks;
  private readonly bouncers = new Map<number, Bouncer>();
  private readonly bouncerArt = new Map<number, GraphicsContext>();
  private readonly frame = new Graphics();
  private readonly chunkLayer = new Container();

  constructor(private readonly grid: Grid, private readonly theme: Theme) {
    super();
    const width = grid.columns * TILE_SIZE;
    const height = grid.rows * TILE_SIZE;
    this.frame.rect(-OUTSIDE, -OUTSIDE, width + OUTSIDE * 2, OUTSIDE).rect(-OUTSIDE, height, width + OUTSIDE * 2, OUTSIDE)
      .rect(-OUTSIDE, 0, OUTSIDE, height).rect(width, 0, OUTSIDE, height).fill(theme.steel);
    this.addChild(this.frame, this.chunkLayer);
    this.dirty = new DirtyChunks(grid.columns, grid.rows);
    this.chunks = new Array<Graphics | undefined>(this.dirty.across * this.dirty.down);
    grid.tiles.forEach((tile, index) => { if (tile === TILE.bouncer) this.addBouncer(index); });
  }

  get waiting(): number { return this.dirty.size; }

  markTile(index: number): void {
    this.dirty.markTile(index);
    const bouncer = this.bouncers.get(index);
    if (bouncer && this.grid.tiles[index] !== TILE.bouncer) {
      bouncer.view.destroy();
      this.bouncers.delete(index);
    }
  }

  /** Presses the pads next to a bounce. */
  press(at: Readonly<Vec2>): void {
    for (const bouncer of this.bouncers.values()) {
      if (Math.hypot(bouncer.x - at.x, bouncer.y - at.y) > TILE_SIZE * 2) continue;
      bouncer.squash = 0.75;
      bouncer.speed = 0;
    }
  }

  /** `buried` tells which chunks the collapse has fully covered; they are never drawn again. */
  update(view: Readonly<View>, near: Readonly<Vec2>, dt: number, buried?: (chunk: number) => boolean): void {
    const { across, down } = this.dirty;
    for (let chunk = 0; chunk < across * down; chunk += 1) {
      const x = (chunk % across) * SIZE;
      const y = Math.floor(chunk / across) * SIZE;
      const shown = x < view.right && y < view.bottom && x + SIZE > view.left && y + SIZE > view.top;
      let graphics = this.chunks[chunk];
      if (buried?.(chunk)) {
        if (graphics) graphics.visible = false;
        this.dirty.drop(chunk);
        continue;
      }
      if (graphics) graphics.visible = shown;
      else if (shown) {
        // First sight can't wait.
        graphics = this.chunks[chunk] = new Graphics();
        this.chunkLayer.addChild(graphics);
        this.redraw(chunk, graphics);
        this.dirty.drop(chunk);
      }
    }
    for (const chunk of this.dirty.take(REDRAWS_PER_FRAME, near)) {
      const graphics = this.chunks[chunk];
      if (graphics) this.redraw(chunk, graphics);
    }
    for (const bouncer of this.bouncers.values()) {
      const { view: pad } = bouncer;
      pad.visible = pad.x > view.left - TILE_SIZE && pad.x < view.right + TILE_SIZE && pad.y > view.top - TILE_SIZE && pad.y < view.bottom + TILE_SIZE;
      if (bouncer.squash === 0 && bouncer.speed === 0) continue;
      const step = Math.min(dt, 1 / 30);
      bouncer.speed += (-900 * bouncer.squash - 16 * bouncer.speed) * step;
      bouncer.squash = approach(bouncer.squash + bouncer.speed * step, 0, 1.5, step);
      if (Math.abs(bouncer.squash) < 0.004 && Math.abs(bouncer.speed) < 0.1) bouncer.squash = bouncer.speed = 0;
      pad.scale.set(1, 1 - bouncer.squash * 0.6);
    }
  }

  private redraw(chunk: number, graphics: Graphics): void {
    const left = (chunk % this.dirty.across) * CHUNK;
    const top = Math.floor(chunk / this.dirty.across) * CHUNK;
    graphics.clear();
    drawTiles(graphics, this.grid, this.theme, left, top, Math.min(left + CHUNK, this.grid.columns), Math.min(top + CHUNK, this.grid.rows));
  }

  /** Pads are views of their own because they move. Anchored at their closed side. */
  private addBouncer(index: number): void {
    const column = index % this.grid.columns;
    const row = Math.floor(index / this.grid.columns);
    const open = (dx: number, dy: number) => !isSolid(this.grid, column + dx, row + dy);
    // 0 faces up, then clockwise.
    const facing = open(0, -1) ? 0 : open(1, 0) ? 1 : open(0, 1) ? 2 : open(-1, 0) ? 3 : 0;
    const [side, other] = facing % 2 ? [open(0, -1), open(0, 1)] : [open(-1, 0), open(1, 0)];
    const flipped = facing > 1;
    const [first, last] = facing === 3 || facing === 2 ? [other, side] : [side, other];
    const key = (first ? 1 : 0) | (last ? 2 : 0) | (flipped ? 4 : 0);
    let art = this.bouncerArt.get(key);
    if (!art) this.bouncerArt.set(key, art = drawPad(first, last));
    const view = new Graphics(art);
    view.rotation = facing * Math.PI / 2;
    const half = TILE_SIZE / 2;
    const x = column * TILE_SIZE + half;
    const y = row * TILE_SIZE + half;
    view.position.set(x - Math.sin(view.rotation) * half, y + Math.cos(view.rotation) * half);
    this.addChild(view);
    this.bouncers.set(index, { view, squash: 0, speed: 0, x, y });
  }

  override destroy(): void {
    super.destroy({ children: true, context: true });
    for (const art of this.bouncerArt.values()) if (!art.destroyed) art.destroy();
  }
}

/** Faces up, base at 0,0. */
function drawPad(first: boolean, last: boolean): GraphicsContext {
  const g = new GraphicsContext();
  const left = first ? -13 : -16;
  const right = last ? 13 : 16;
  g.rect(-16, -9, 32, 9).fill(INK);
  // The spring, seen under the pad.
  g.moveTo(-12, -4).lineTo(-6, -12).lineTo(0, -4).lineTo(6, -12).lineTo(12, -4).stroke({ width: 3, color: WHITE, join: 'round' });
  g.rect(left - (first ? 3 : 0), -32, right - left + (first ? 3 : 0) + (last ? 3 : 0), 20).fill(INK);
  g.rect(left, -29, right - left, 14).fill(PINK);
  g.rect(left, -29, right - left, 4).fill(WHITE);
  g.poly([-7, -17, 0, -23, 7, -17, 7, -20.5, 0, -26.5, -7, -20.5]).fill(INK);
  return g;
}
