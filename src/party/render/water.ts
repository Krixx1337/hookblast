import type { Vec2 } from '@hookblast/physics';
import { Container, Graphics, Mesh, MeshGeometry, Texture } from 'pixi.js';
import type { Size } from '../sim/types';
import type { WaterLook } from './arenas/look';
import { COLUMN, Surface } from './surface';
import { INK, WHITE } from './style';
import { teardown } from './teardown';

/** The surface has waves of its own up to this far past the map. From there on it only swells, on columns at least `FAR` apart. */
const LIVELY = 800;
const LEFT = -LIVELY;
const FAR = 40;
/** This many on either side at most. Where the view goes that far out, nobody can tell. */
const MOST = 80;
/** How much water there is above the bottom of a map, about. The colour is fully deep a little below that, and stays that way. */
const SHALLOWS = 75.6;
const DEEP = SHALLOWS + 30;

/** The colour gets fully deep after one part in `deep` of the way down. */
function strip(columns: number, deep: number) {
  const uvs = new Float32Array(columns * 4);
  const indices = new Uint32Array((columns - 1) * 6);
  for (let i = 0; i < columns; i++) {
    uvs[i * 4 + 3] = deep;
    if (i < columns - 1) indices.set([0, 1, 2, 2, 1, 3].map(n => n + i * 2), i * 6);
  }
  return new MeshGeometry({ positions: new Float32Array(columns * 4), uvs, indices });
}

function shades(look: WaterLook): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 64;
  const c = canvas.getContext('2d')!;
  const fill = c.createLinearGradient(0, 0, 0, 64);
  const css = (n: number) => '#' + n.toString(16).padStart(6, '0');
  fill.addColorStop(0, css(look.top));
  fill.addColorStop(1, css(look.deep));
  c.fillStyle = fill;
  c.fillRect(0, 0, 2, 64);
  return Texture.from(canvas);
}

/** Marks where the map ends, for windows that show the open sea past it. */
function buoy(): Graphics {
  const g = new Graphics().roundRect(-5, -54, 10, 30, 5).fill(WHITE).stroke({ color: INK, width: 3 });
  g.circle(0, -58, 8).fill(0xffd23f).stroke({ color: INK, width: 3 });
  g.circle(0, -8, 24).fill(0xff4f6e).ellipse(0, -8, 9, 24).fill(WHITE);
  return g.circle(0, -8, 24).stroke({ color: INK, width: 3.5 }).ellipse(-12, -18, 4, 6).fill({ color: WHITE, alpha: 0.8 });
}

/** Two layers of the same surface: the far edge behind the ducks and a see-through near one in front. */
export class Water {
  readonly behind = new Container();
  readonly front = new Container();
  readonly surface: Surface;
  /** Where the columns are, from the left. */
  private readonly xs: number[];
  private readonly bottom: number;
  private readonly texture: Texture;
  private readonly far;
  private readonly near;
  private readonly foam;
  private readonly shine;
  private readonly buoys: Graphics[];
  private time = 0;

  /** `past` is how far it goes on beyond the map. */
  constructor(look: WaterLook, private readonly size: Size, past: Readonly<Vec2>) {
    const lively = Math.ceil((size.width + LIVELY * 2) / COLUMN) + 1;
    const far = Math.min(MOST, Math.ceil((past.x - LIVELY) / FAR));
    const step = Math.max(FAR, (past.x - LIVELY) / far);
    const deep = (past.y + SHALLOWS) / DEEP;
    const last = LEFT + (lively - 1) * COLUMN;
    this.xs = [
      ...Array.from({ length: far }, (_, i) => LEFT - (far - i) * step), ...Array.from({ length: lively }, (_, i) => LEFT + i * COLUMN),
      ...Array.from({ length: far }, (_, i) => last + (i + 1) * step),
    ];
    const columns = this.xs.length;
    this.bottom = size.height + past.y;
    this.surface = new Surface(lively);
    this.buoys = [0, size.width].map(x => {
      const mark = this.behind.addChild(buoy());
      mark.x = x;
      return mark;
    });
    this.texture = shades(look);
    this.far = this.behind.addChild(new Mesh({ geometry: strip(columns, deep), texture: this.texture }));
    this.far.tint = look.far;
    this.behind.setChildIndex(this.far, 0);
    this.near = this.front.addChild(new Mesh({ geometry: strip(columns, deep), texture: this.texture }));
    this.near.alpha = 0.86;
    this.shine = this.front.addChild(new Mesh({ geometry: strip(columns, deep), texture: Texture.WHITE }));
    this.shine.alpha = 0.32;
    this.foam = this.front.addChild(new Mesh({ geometry: strip(columns, deep), texture: Texture.WHITE }));
    this.foam.tint = look.foam;
  }

  splash(x: number, power: number): void {
    // Down in the middle, up either side: the crown of a real splash.
    this.disturb(x, -420 * power, 26);
    this.disturb(x - 46, 260 * power, 18);
    this.disturb(x + 46, 260 * power, 18);
  }

  heightAt(x: number): number {
    return this.wave(x) + this.swell(x, 0);
  }

  update(level: number | undefined, dt: number, agitated: boolean): void {
    this.behind.visible = this.front.visible = level !== undefined;
    if (level === undefined) return;
    this.time += dt;
    if (agitated && Math.random() < dt * 14) this.disturb(Math.random() * this.size.width, 110, 22);
    this.surface.advance(dt);
    for (const mark of this.buoys) {
      mark.y = level - this.heightAt(mark.x);
      mark.rotation = Math.sin(this.time * 1.6 + mark.x) * 0.14;
    }
    const layers = [
      [this.far, -7, 0, 2.2], [this.near, 0, 0, 0], [this.foam, -2, 5, 0], [this.shine, 13, 3.5, 0.5],
    ] as const;
    for (const [mesh, drop, thick, phase] of layers) {
      const { positions } = mesh.geometry;
      for (let i = 0; i < this.xs.length; i++) {
        const x = this.xs[i];
        const y = level + drop - this.wave(x) * (phase ? 0.6 : 1) - this.swell(x, phase);
        const width = thick && thick + Math.sin(x * 0.031 + this.time * 1.7 + phase * 9) * thick * 0.6;
        positions[i * 4] = positions[i * 4 + 2] = x;
        positions[i * 4 + 1] = y;
        positions[i * 4 + 3] = thick ? y + width : this.bottom;
      }
      mesh.geometry.getBuffer('aPosition').update();
    }
  }

  destroy(): void {
    teardown(this.behind);
    teardown(this.front);
    this.texture.destroy(true);
  }

  private disturb(x: number, speed: number, width: number): void {
    this.surface.disturb(x - LEFT, speed, width);
  }

  /** Dies down towards the end of the lively part. */
  private wave(x: number): number {
    const inside = Math.min(x - LEFT, this.size.width + LIVELY - x);
    return inside > 0 ? this.surface.at(x - LEFT) * Math.min(1, inside / 200) : 0;
  }

  private swell(x: number, phase: number): number {
    return Math.sin(x * 0.018 + this.time * 1.9 + phase) * 3.2 + Math.sin(x * 0.041 - this.time * 2.7 + phase) * 1.7;
  }
}
