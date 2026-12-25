import type { Vec2 } from '@hookblast/physics';

/** How much of the world you always see at 100% zoom, whatever the map or the window: a gummy is a good size with it. */
export const REACH = { width: 1920, height: 1080 } as const;

/** A piece of the world, in world pixels. */
export interface Frame { left: number; top: number; right: number; bottom: number }

/** The window: how much of the world fits in at 100% zoom, and how many of its own pixels one of the world gets. */
export interface Pane { width: number; height: number; scale: number }

export function paneFor(width: number, height: number): Pane {
  const scale = Math.min(width / REACH.width, height / REACH.height) || 1;
  return { width: Math.max(REACH.width, width / scale), height: Math.max(REACH.height, height / scale), scale };
}

/** The only answer to what is on screen. The camera moves it, everybody else asks. */
export class View {
  readonly pane = paneFor(REACH.width, REACH.height);
  /** What is in the middle. */
  readonly focus: Vec2 = { x: REACH.width / 2, y: REACH.height / 2 };
  /** The kick of a blast, in pixels of the pane. */
  readonly offset: Vec2 = { x: 0, y: 0 };
  zoom = 1;
  /** The world on screen, leaving out the shake: nothing that sits at the edge should jump about in it. */
  readonly sight: Frame = { left: 0, top: 0, right: 0, bottom: 0 };

  constructor() { this.measure(); }

  /** Window pixels for one of the world, right now. */
  get scale(): number { return this.pane.scale * this.zoom; }

  /** In window pixels. */
  resize(width: number, height: number): void {
    Object.assign(this.pane, paneFor(width, height));
    this.measure();
  }

  show({ x, y }: Readonly<Vec2>, zoom: number, offset: Readonly<Vec2> = { x: 0, y: 0 }): void {
    Object.assign(this.focus, { x, y });
    Object.assign(this.offset, { x: offset.x, y: offset.y });
    this.zoom = zoom;
    this.measure();
  }

  /** From the corner of the window, shake included: it is where you see it, and where the mouse points at it. */
  toScreen({ x, y }: Readonly<Vec2>): Vec2 {
    const { pane, focus, offset, scale } = this;
    return { x: (pane.width / 2 + offset.x) * pane.scale + (x - focus.x) * scale, y: (pane.height / 2 + offset.y) * pane.scale + (y - focus.y) * scale };
  }

  toWorld({ x, y }: Readonly<Vec2>): Vec2 {
    const { pane, focus, offset, scale } = this;
    return { x: focus.x + (x - (pane.width / 2 + offset.x) * pane.scale) / scale, y: focus.y + (y - (pane.height / 2 + offset.y) * pane.scale) / scale };
  }

  private measure(): void {
    const { pane, focus: { x, y }, zoom } = this;
    const [halfX, halfY] = [pane.width / 2 / zoom, pane.height / 2 / zoom];
    Object.assign(this.sight, { left: x - halfX, top: y - halfY, right: x + halfX, bottom: y + halfY });
  }
}
