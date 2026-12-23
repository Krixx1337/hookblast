import { Container, Graphics, GraphicsContext } from 'pixi.js';
import { TILE } from '../sim/tuning';
import type { Paint, Round, Seat } from '../sim/types';
import { WHITE, type SeatLook } from './style';
import { teardown } from './teardown';

/** Solids are drawn with a belly hanging this far below what you collide with, and the paint sits on that. */
const BELLY = 14;
const HALF = TILE / 2;
/** Seconds a fresh splat takes to settle. */
const SETTLE = 0.32;

/** On a floor, a wall and an underside: where goo starts and ends, seen with that surface at 0, and how far it runs in between. */
const GOO = [
  { top: -7, end: 10, runs: [20, 12, 27] },
  { top: -7, end: 9, runs: [13, 8, 11] },
  { top: -10, end: 7, runs: [16, 9, 22] },
] as const;
const VARIANTS = 3;
const OPEN_LEFT = 1;
const OPEN_RIGHT = 2;

interface Blob { art: Graphics; owner?: Seat; key: number; /** Seconds since the last change, until it settles. */ age: number }

/** One tile of goo. It meets its neighbours unless that side is open. */
function goo(look: SeatLook, open: number, kind: number, variant: number): GraphicsContext {
  const { top, end, runs } = GOO[kind];
  const g = new GraphicsContext();
  const left = open & OPEN_LEFT ? -HALF - 3 : -HALF;
  const right = open & OPEN_RIGHT ? HALF + 3 : HALF;
  const shape = (grow: number, color: number) => {
    const [a, b] = [open & OPEN_LEFT ? left - grow : left, open & OPEN_RIGHT ? right + grow : right];
    const [ra, rb] = [open & OPEN_LEFT ? 8 : 0, open & OPEN_RIGHT ? 8 : 0];
    // A curve gets only halfway to its control point.
    const control = 2 * (runs[variant] + grow) - end - grow;
    g.moveTo(a + ra, top - grow).lineTo(b - rb, top - grow).quadraticCurveTo(b, top - grow, b, top - grow + rb).lineTo(b, end + grow)
      .quadraticCurveTo(0, control, a, end + grow).lineTo(a, top - grow + ra).quadraticCurveTo(a, top - grow, a + ra, top - grow).closePath().fill(color);
  };
  shape(3, look.shade);
  shape(0, look.color);
  // A wet shine that runs on from tile to tile, broken now and then.
  const from = left + (open & OPEN_LEFT ? 7 : 0);
  const to = variant === 2 ? 4 : right - (open & OPEN_RIGHT ? 7 : 0);
  g.rect(from, top + 3, to - from, 3.5).fill({ color: WHITE, alpha: 0.75 });
  return g;
}

/** All the paint in the arena. A tile changes its drawing only when it, or the one beside it, changes hands. */
export class PaintView {
  readonly view = new Container();
  private readonly blobs: Blob[] = [];
  /** By edge: the ones before and after it on the same surface. */
  private readonly beside: [number, number][] = [];
  private readonly drawings = new Map<number, GraphicsContext>();
  private readonly settling = new Set<Blob>();

  constructor({ paint }: Round, private readonly looks: readonly SeatLook[]) {
    if (!paint) return;
    const at = new Map(paint.edges.map(({ x, y, side }, i) => [`${x},${y},${side}`, i]));
    for (const { x, y, side } of paint.edges) {
      // Turned so that the open air is up. "Before" is then to the left.
      const art = this.view.addChild(new Graphics({ visible: false }));
      const angle = side === 2 ? 0 : side * Math.PI / 2;
      art.rotation = angle;
      art.position.set(x, y + (side === 2 ? BELLY : 0));
      const [dx, dy] = [Math.round(Math.cos(angle)) * TILE, Math.round(Math.sin(angle)) * TILE];
      this.beside.push([at.get(`${x - dx},${y - dy},${side}`) ?? -1, at.get(`${x + dx},${y + dy},${side}`) ?? -1]);
      this.blobs.push({ art, key: -1, age: SETTLE });
    }
  }

  update({ paint }: Round, dt: number): void {
    if (!paint) return;
    const { blobs, beside, settling } = this;
    const changed = new Set<number>();
    paint.edges.forEach(({ owner }, i) => {
      if (blobs[i].owner === owner) return;
      blobs[i].owner = owner;
      blobs[i].age = 0;
      settling.add(blobs[i]);
      for (const index of [i, ...beside[i]]) if (index >= 0) changed.add(index);
    });
    for (const i of changed) this.dress(paint, i);
    for (const blob of settling) {
      blob.age += dt;
      const left = Math.max(0, 1 - blob.age / SETTLE);
      // Slaps on thick, then sinks back.
      blob.art.scale.y = 1 + left * left * 0.9 * Math.cos(blob.age * 26);
      if (!left) settling.delete(blob);
    }
  }

  destroy(): void {
    teardown(this.view);
    // The tiles share these, so none of them frees them.
    for (const drawing of this.drawings.values()) drawing.destroy();
  }

  private dress({ edges }: Paint, i: number): void {
    const { art, owner, key } = this.blobs[i];
    art.visible = owner !== undefined;
    if (owner === undefined) return;
    const [before, after] = this.beside[i].map(other => other >= 0 && edges[other].owner === owner);
    const open = (before ? 0 : OPEN_LEFT) | (after ? 0 : OPEN_RIGHT);
    const { x, y, side } = edges[i];
    const kind = side === 0 ? 0 : side === 2 ? 2 : 1;
    const variant = Math.floor((x + y) / TILE) % VARIANTS;
    const wanted = ((owner * 4 + open) * GOO.length + kind) * VARIANTS + variant;
    if (wanted === key) return;
    this.blobs[i].key = wanted;
    let drawing = this.drawings.get(wanted);
    if (!drawing) this.drawings.set(wanted, drawing = goo(this.looks[owner], open, kind, variant));
    art.context = drawing;
  }
}
