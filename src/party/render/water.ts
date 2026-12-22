import { Container, Mesh, MeshGeometry, Texture } from 'pixi.js';
import { HEIGHT, WIDTH } from '../sim/types';
import { BEYOND } from './frame';
import type { WaterLook } from './arenas/look';
import { COLUMN, Surface } from './surface';
import { teardown } from './teardown';

const LEFT = -BEYOND;
const COLUMNS = (WIDTH + BEYOND * 2) / COLUMN + 1;
const BOTTOM = HEIGHT + BEYOND;
/** The colour is fully deep at the bottom of the arena, and stays that way below it. */
const DEEP = (BOTTOM - HEIGHT * 0.93) / (HEIGHT * 0.07 + 30);

function strip() {
  const uvs = new Float32Array(COLUMNS * 4);
  const indices = new Uint32Array((COLUMNS - 1) * 6);
  for (let i = 0; i < COLUMNS; i++) {
    uvs[i * 4 + 3] = DEEP;
    if (i < COLUMNS - 1) indices.set([0, 1, 2, 2, 1, 3].map(n => n + i * 2), i * 6);
  }
  return new MeshGeometry({ positions: new Float32Array(COLUMNS * 4), uvs, indices });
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

/** Two layers of the same surface: the far edge behind the ducks and a see-through near one in front. */
export class Water {
  readonly behind = new Container();
  readonly front = new Container();
  readonly surface = new Surface(COLUMNS);
  private readonly texture: Texture;
  private readonly far;
  private readonly near;
  private readonly foam;
  private readonly shine;
  private time = 0;

  constructor(look: WaterLook) {
    this.texture = shades(look);
    this.far = this.behind.addChild(new Mesh({ geometry: strip(), texture: this.texture }));
    this.far.tint = look.far;
    this.near = this.front.addChild(new Mesh({ geometry: strip(), texture: this.texture }));
    this.near.alpha = 0.86;
    this.shine = this.front.addChild(new Mesh({ geometry: strip(), texture: Texture.WHITE }));
    this.shine.alpha = 0.32;
    this.foam = this.front.addChild(new Mesh({ geometry: strip(), texture: Texture.WHITE }));
    this.foam.tint = look.foam;
  }

  splash(x: number, power: number): void {
    // Down in the middle, up either side: the crown of a real splash.
    this.disturb(x, -420 * power, 26);
    this.disturb(x - 46, 260 * power, 18);
    this.disturb(x + 46, 260 * power, 18);
  }

  heightAt(x: number): number {
    return this.surface.at(x - LEFT) + this.swell(x, 0);
  }

  update(level: number | undefined, dt: number, agitated: boolean): void {
    this.behind.visible = this.front.visible = level !== undefined;
    if (level === undefined) return;
    this.time += dt;
    if (agitated && Math.random() < dt * 14) this.disturb(Math.random() * WIDTH, 110, 22);
    this.surface.advance(dt);
    const layers = [
      [this.far, -7, 0, 2.2], [this.near, 0, 0, 0], [this.foam, -2, 5, 0], [this.shine, 13, 3.5, 0.5],
    ] as const;
    for (const [mesh, drop, thick, phase] of layers) {
      const { positions } = mesh.geometry;
      for (let i = 0; i < COLUMNS; i++) {
        const x = LEFT + i * COLUMN;
        const y = level + drop - this.surface.heights[i] * (phase ? 0.6 : 1) - this.swell(x, phase);
        const width = thick && thick + Math.sin(x * 0.031 + this.time * 1.7 + phase * 9) * thick * 0.6;
        positions[i * 4] = positions[i * 4 + 2] = x;
        positions[i * 4 + 1] = y;
        positions[i * 4 + 3] = thick ? y + width : BOTTOM;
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

  private swell(x: number, phase: number): number {
    return Math.sin(x * 0.018 + this.time * 1.9 + phase) * 3.2 + Math.sin(x * 0.041 - this.time * 2.7 + phase) * 1.7;
  }
}
