import { BufferImageSource, Container, Geometry, Mesh, Particle, ParticleContainer, Shader, type Texture } from 'pixi.js';
import { TILE, TILE_SIZE, type Vec2 } from '@hookblast/momentum';
import { SPRITE_SIZE, type SpriteName } from './atlas';
import { CollapseFront } from './collapseFront';
import type { Particles } from './particles';
import type { View } from './terrainView';
import type { Grid } from './tileGrid';

const VERTEX = `#version 300 es
precision highp float;
in vec2 aPosition;
out vec2 vWorld;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform vec4 uView;
void main() {
  vWorld = uView.xy + aPosition * uView.zw;
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
}`;

/**
 * Compares each pixel's distance from the core with the front. Flat colour bands inside, cracks of
 * light in the walls that go next, and a glow spilling ahead.
 */
const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 vWorld;
out vec4 finalColor;
uniform sampler2D uDistance;
uniform sampler2D uSolid;
uniform float uFront;
uniform float uTime;
uniform float uCalm;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float at(ivec2 cell) {
  return texelFetch(uDistance, clamp(cell, ivec2(0), textureSize(uDistance, 0) - 1), 0).r;
}
float reach(vec2 world) {
  vec2 p = world / ${TILE_SIZE}.0 - 0.5;
  vec2 f = fract(p);
  ivec2 i = ivec2(floor(p));
  return mix(mix(at(i), at(i + ivec2(1, 0)), f.x), mix(at(i + ivec2(0, 1)), at(i + ivec2(1, 1)), f.x), f.y);
}
void main() {
  float slow = uTime * uCalm;
  float rough = reach(vWorld);
  // Far from the front there is nothing to work out.
  if (rough - uFront > 620.0) { finalColor = vec4(0.0); return; }
  vec2 wobble = vec2(noise(vWorld * 0.017 + slow * 1.3), noise(vWorld * 0.017 + 40.0 - slow * 1.1)) - 0.5;
  float inside = uFront - reach(vWorld + wobble * 46.0) + (noise(vWorld * 0.03 - slow * vec2(0.4, 2.0)) - 0.5) * 70.0;
  if (inside > 0.0) {
    float swirl = noise(vWorld * 0.006 + wobble * 1.6 + slow * vec2(0.25, -0.35));
    swirl = swirl * 0.65 + noise(vWorld * 0.015 - wobble * 2.0 - slow * vec2(0.5, 0.2)) * 0.35;
    vec3 color = vec3(0.17, 0.01, 0.10);
    color = mix(color, vec3(0.36, 0.02, 0.14), smoothstep(0.42, 0.44, swirl));
    color = mix(color, vec3(0.62, 0.04, 0.17), smoothstep(0.58, 0.60, swirl));
    color = mix(color, vec3(0.95, 0.13, 0.24), smoothstep(0.70, 0.715, swirl));
    color = mix(vec3(0.78, 0.05, 0.18), color, smoothstep(105.0, 112.0, inside + swirl * 40.0));
    color = mix(vec3(1.0, 0.18, 0.26), color, smoothstep(52.0, 56.0, inside));
    color = mix(vec3(1.0, 0.55, 0.42), color, smoothstep(24.0, 27.0, inside));
    color = mix(vec3(1.0, 0.95, 0.85), color, smoothstep(9.0, 12.0, inside));
    finalColor = vec4(color, 1.0);
    return;
  }
  float ahead = -inside;
  float light = 1.0 - smoothstep(0.0, 420.0, ahead);
  vec3 glow = vec3(1.0, 0.16, 0.2) * light * light * 0.62;
  float solid = texelFetch(uSolid, clamp(ivec2(floor(vWorld / ${TILE_SIZE}.0)), ivec2(0), textureSize(uSolid, 0) - 1), 0).r;
  float cracks = 0.0;
  if (solid > 0.0 && ahead < 300.0) {
    float ridge = abs(noise(vWorld * 0.034) + noise(vWorld * 0.071 + 9.0) * 0.5 - 0.75);
    float width = 0.05 * (1.0 - ahead / 300.0);
    cracks = 1.0 - smoothstep(width * 0.6, width + 0.012, ridge);
    cracks *= 1.0 - smoothstep(200.0, 300.0, ahead);
  }
  vec3 color = glow + vec3(1.0, 0.5, 0.36) * cracks;
  // Low alpha adds light instead of covering what is there.
  finalColor = vec4(color, max(cracks * 0.9, light * light * 0.25));
}`;

/** How long before the front a tile starts to shake loose, px. */
const TREMBLE_REACH = 130;
const MAX_TREMBLING = 220;
/** The void's edge wanders this far, so a chunk is only safely hidden beyond it. */
const RAGGED = 120;

export class CollapseView extends Container {
  readonly front: CollapseFront;
  private readonly mesh: Mesh<Geometry, Shader>;
  private readonly distanceSource: BufferImageSource;
  private readonly solidSource: BufferImageSource;
  private readonly solid: Uint8Array;
  private readonly loose: ParticleContainer;
  private readonly spare: Particle[] = [];
  private reach = 0;
  private spill = 0;
  reducedMotion = false;

  constructor(private readonly grid: Grid, distance: Readonly<Float32Array>, private readonly textures: Record<SpriteName, Texture>) {
    super();
    this.front = new CollapseFront(grid, distance);
    const { columns: width, rows: height, tiles } = grid;
    this.solid = Uint8Array.from(tiles, (tile) => (tile === TILE.empty ? 0 : 255));
    const options = { width, height, scaleMode: 'nearest', alphaMode: 'no-premultiply-alpha', autoGarbageCollect: false } as const;
    this.distanceSource = new BufferImageSource({ ...options, resource: new Float32Array(distance), format: 'r32float' });
    this.solidSource = new BufferImageSource({ ...options, resource: this.solid, format: 'r8unorm' });
    const shader = Shader.from({
      gl: { vertex: VERTEX, fragment: FRAGMENT, name: 'collapse' },
      resources: {
        uDistance: this.distanceSource,
        uSolid: this.solidSource,
        collapse: {
          uView: { value: new Float32Array(4), type: 'vec4<f32>' },
          uFront: { value: 0, type: 'f32' },
          uTime: { value: 0, type: 'f32' },
          uCalm: { value: 1, type: 'f32' },
        },
      },
    });
    const geometry = new Geometry({
      attributes: { aPosition: { buffer: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), format: 'float32x2' } },
      indexBuffer: new Uint32Array([0, 1, 2, 0, 2, 3]),
    });
    this.mesh = new Mesh({ geometry, shader });
    this.loose = new ParticleContainer({ texture: textures.block, dynamicProperties: { position: true, rotation: true, vertex: true, uvs: true, color: true } });
    this.addChild(this.loose, this.mesh);
  }

  removeTile(index: number): void {
    this.solid[index] = 0;
    this.solidSource.update();
  }

  buried(chunk: number): boolean { return this.front.buried(chunk, this.reach, RAGGED); }

  update(front: number, view: Readonly<View>, particles: Particles, dt: number, time: number): void {
    this.reach = front;
    const { uniforms } = this.mesh.shader!.resources.collapse;
    uniforms.uView[0] = view.left;
    uniforms.uView[1] = view.top;
    uniforms.uView[2] = view.right - view.left;
    uniforms.uView[3] = view.bottom - view.top;
    uniforms.uFront = front;
    // Wrapped, or the noise turns blocky after some minutes.
    uniforms.uTime = time % 1000;
    uniforms.uCalm = this.reducedMotion ? 0.25 : 1;
    this.mesh.position.set(view.left, view.top);
    this.mesh.scale.set(view.right - view.left, view.bottom - view.top);
    this.shakeLoose(front, view, particles, dt, time);
  }

  /** Copies of the tiles about to go rattle on top of the still ones, and spit embers. */
  private shakeLoose(front: number, view: Readonly<View>, particles: Particles, dt: number, time: number): void {
    const live = this.loose.particleChildren as Particle[];
    let count = 0;
    let embers = 0;
    this.spill += dt * 90;
    const due = Math.floor(this.spill);
    this.spill -= due;
    this.front.eachDoomed(front - 20, TREMBLE_REACH + 20, (index, closeness) => {
      const x = (index % this.grid.columns + 0.5) * TILE_SIZE;
      const y = (Math.floor(index / this.grid.columns) + 0.5) * TILE_SIZE;
      if (x < view.left || x > view.right || y < view.top || y > view.bottom) return true;
      const tile = live[count] ?? (live[count] = this.spare.pop() ?? new Particle({ texture: this.textures.block, anchorX: 0.5, anchorY: 0.5 }));
      tile.texture = this.textures[this.grid.tiles[index] === TILE.steel ? 'block' : 'brick'];
      const shake = this.reducedMotion ? 0 : closeness * closeness;
      const phase = index * 1.7;
      tile.x = x + Math.sin(time * 53 + phase) * 4 * shake;
      tile.y = y + Math.cos(time * 47 + phase * 1.3) * 4 * shake;
      tile.rotation = Math.sin(time * 39 + phase) * 0.14 * shake;
      tile.scaleX = tile.scaleY = (TILE_SIZE / (SPRITE_SIZE - 12)) * (0.94 + 0.1 * closeness);
      tile.alpha = Math.min(1, closeness * 2.5);
      count += 1;
      if (embers < due && Math.random() < 0.25) {
        embers += 1;
        particles.burst({ x, y }, {
          sprites: ['dot'], colors: [0xff8a5c, 0xff2d42, 0xffe0c0], count: 1, size: [9, 2], speed: [60, 320], life: [0.4, 1.1],
          alpha: [1, 0], gravity: -260, drag: 1.2, glow: true,
        });
      }
      return count < MAX_TREMBLING;
    });
    while (live.length > count) this.spare.push(live.pop()!);
    this.loose.update();
  }

  /** Which way the void lies from here. */
  pull(from: Readonly<Vec2>, output: Vec2): Vec2 { return this.front.sourceDirection(from, output); }

  override destroy(): void {
    const { shader, geometry } = this.mesh;
    super.destroy({ children: true });
    shader?.destroy(true);
    geometry.destroy(true);
    this.distanceSource.destroy();
    this.solidSource.destroy();
  }
}
