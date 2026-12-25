import { Container, Graphics, GraphicsContext, Texture, TilingSprite } from 'pixi.js';
import { effectOf } from '../sim/mods';
import type { Crate, Geyser, ModId, Round } from '../sim/types';
import type { History } from './history';
import { Meteors } from './meteors';
import type { Particles } from './particles';
import { INK, mix, WHITE } from './style';
import { boomerangArt, MOD_COLORS, YANKY, weaponArt } from './weapons';
import { teardown } from './teardown';

function jetTexture(): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#7fe0ff';
  c.fillRect(0, 0, 64, 128);
  c.lineCap = 'round';
  // Drawn twice, one tile apart, so streaks crossing the edge line up.
  for (const [x, y, long, width, color] of [
    [8, 10, 60, 7, '#fff'], [22, 70, 44, 5, '#c9f4ff'], [34, 20, 80, 8, '#fff'],
    [48, 60, 50, 6, '#38b9f2'], [57, 5, 46, 6, '#c9f4ff'], [15, 100, 30, 5, '#38b9f2'],
  ] as const) {
    c.strokeStyle = color;
    c.lineWidth = width;
    for (const shift of [0, -128]) {
      c.beginPath(); c.moveTo(x, y + shift); c.lineTo(x, y + long + shift); c.stroke();
    }
  }
  const texture = Texture.from(canvas);
  texture.source.addressMode = 'repeat';
  return texture;
}

const chevron = new GraphicsContext().moveTo(-13, 7).lineTo(0, -7).lineTo(13, 7)
  .stroke({ color: INK, width: 10, cap: 'round', join: 'round' })
  .moveTo(-13, 7).lineTo(0, -7).lineTo(13, 7).stroke({ color: 0xffe23d, width: 5, cap: 'round', join: 'round' });

class Jet {
  readonly view = new Container();
  private readonly zone;
  private readonly column;
  private readonly rim;
  private readonly head = new Graphics();
  private readonly arrows = [0, 1, 2].map(() => new Graphics(chevron));
  private readonly vent = new Graphics();
  private shown = 0;

  constructor({ width: w, height: h }: Geyser, texture: Texture) {
    this.zone = new Graphics().roundRect(-w / 2, -h, w, h, 14).fill({ color: 0x1f9bff, alpha: 0.32 })
      .roundRect(-w / 2, -h, w, h, 14).stroke({ color: 0x1668c9, width: 7 })
      .roundRect(-w / 2, -h, w, h, 14).stroke({ color: WHITE, width: 3 });
    this.rim = new Graphics().rect(-w / 2 - 3, -1, w + 6, 1).fill(0x1b86c9);
    this.column = new TilingSprite({ texture, width: w, height: 1 });
    this.column.anchor.set(0.5, 1);
    for (const [x, r] of [[-0.42, 0.24], [0.42, 0.24], [-0.16, 0.34], [0.2, 0.32]]) this.head.circle(x * w, 0, r * w + 3).fill(0x1b86c9);
    for (const [x, r] of [[-0.42, 0.24], [0.42, 0.24], [-0.16, 0.34], [0.2, 0.32]]) this.head.circle(x * w, 0, r * w).fill(WHITE);
    this.vent.roundRect(-w / 2 - 9, -9, w + 18, 15, 7).fill(0x8697bd).stroke({ color: INK, width: 3 })
      .roundRect(-w / 2 - 1, -6, w + 2, 5, 2.5).fill(INK);
    this.view.addChild(this.zone, this.rim, this.column, this.head, ...this.arrows, this.vent);
  }

  update(geyser: Geyser, time: number, dt: number, sparks: Particles): void {
    const { x, y, width: w, height: h, phase, progress } = geyser;
    const { zone, column, rim, head, arrows, vent } = this;
    this.view.position.set(x, y);
    const warning = phase === 'warning';
    const erupting = phase === 'erupting';
    zone.visible = warning;
    if (warning) zone.alpha = 0.45 + 0.55 * Math.abs(Math.sin(time * (5 + progress * 12)));
    vent.x = warning ? Math.sin(time * 70) * 3 * progress : 0;
    arrows.forEach((arrow, i) => {
      arrow.visible = warning;
      const t = (time * (0.7 + progress) + i / 3) % 1;
      arrow.position.set(0, -20 - t * Math.min(170, h - 40));
      arrow.alpha = Math.min(1, t * 5, (1 - t) * 4);
    });
    const want = erupting ? Math.min(1, progress * 9, (1 - progress) * 8) : warning ? 0.06 * progress : 0;
    this.shown += (want - this.shown) * (1 - Math.exp(-26 * dt));
    const tall = this.shown * h;
    column.visible = rim.visible = head.visible = tall > 5;
    if (column.visible) {
      const throb = 1 + Math.sin(time * 38) * 0.05;
      column.height = rim.scale.y = tall;
      column.width = w * throb;
      rim.scale.x = throb;
      column.tilePosition.y -= dt * 1500;
      head.y = -tall;
      head.scale.set(throb * (1 + Math.sin(time * 23) * 0.06), throb);
    }
    if (erupting && Math.random() < dt * 60) {
      sparks.add({
        look: 'drop', x: x + (Math.random() - 0.5) * w, y: y - tall, vx: (Math.random() - 0.5) * 420, vy: -80 - Math.random() * 240,
        gravity: 1100, life: 0.7, size: 13 + Math.random() * 10, end: 4, color: 0xd6f6ff, follow: true,
      });
    }
    if (warning && Math.random() < dt * (12 + 40 * progress)) {
      sparks.add({
        look: 'ring', x: x + (Math.random() - 0.5) * w, y: y - 6, vy: -90 - 190 * progress * Math.random(), life: 0.55,
        size: 5, end: 13, color: WHITE,
      });
    }
  }
}

const chute = new GraphicsContext()
  .moveTo(-27, -44).lineTo(-15, -14).moveTo(27, -44).lineTo(15, -14).moveTo(0, -44).lineTo(0, -14).stroke({ color: INK, width: 2 })
  .moveTo(-34, -42).bezierCurveTo(-32, -84, 32, -84, 34, -42).quadraticCurveTo(23, -50, 11, -42)
  .quadraticCurveTo(0, -50, -11, -42).quadraticCurveTo(-23, -50, -34, -42).fill(0xff5470)
  .moveTo(-11, -42).bezierCurveTo(-15, -62, -8, -74, 0, -74).bezierCurveTo(8, -74, 15, -62, 11, -42).quadraticCurveTo(0, -50, -11, -42).fill(WHITE)
  .moveTo(-34, -42).bezierCurveTo(-32, -84, 32, -84, 34, -42).quadraticCurveTo(23, -50, 11, -42)
  .quadraticCurveTo(0, -50, -11, -42).quadraticCurveTo(-23, -50, -34, -42).stroke({ color: INK, width: 3, join: 'round' });
const glow = new GraphicsContext().star(0, 0, 12, 40, 27).fill({ color: 0xfff7c4, alpha: 0.9 });

const boxArt = (main: number, light: number, dark: number): GraphicsContext =>
  new GraphicsContext().roundRect(-19, -16, 38, 32, 7).fill(main).roundRect(-19, 7, 38, 9, 5).fill(dark)
    .roundRect(-14, -12, 28, 4, 2).fill(light).roundRect(-19, -16, 38, 32, 7).stroke({ color: INK, width: 3 });

function crateArt(weapon: Crate['weapon']): GraphicsContext {
  const [main, light, dark] = weapon === 'hammer' ? [0xffd84d, 0xfff3b0, 0xd48b18]
    : weapon === 'boomerang' ? [0x3be0d6, 0xb8fff9, 0x169aa0]
    : weapon === 'laser' ? [0x8fe3ff, 0xffffff, 0x3f9fd8]
    : weapon === 'yank' ? [YANKY, 0xf3c4ff, 0x8a17ad]
    : weapon === 'spear' ? [0xb7e36b, 0xe9ffc4, 0x5f9a2c]
    : [0xff8c42, 0xffd6a5, 0xc94214];
  return boxArt(main, light, dark);
}
const modBoxes = new Map<ModId, GraphicsContext>((Object.keys(MOD_COLORS) as ModId[]).map((mod) => {
  const color = MOD_COLORS[mod];
  return [mod, boxArt(color, mix(color, WHITE, 0.6), mix(color, INK, 0.4))];
}));
const crates: Record<Crate['weapon'], GraphicsContext> = {
  grenade: crateArt('grenade'), hammer: crateArt('hammer'), boomerang: crateArt('boomerang'), laser: crateArt('laser'), yank: crateArt('yank'), spear: crateArt('spear'),
};

class Parcel {
  readonly view = new Container();
  private readonly shine = this.view.addChild(new Graphics(glow));
  private readonly chute = this.view.addChild(new Graphics(chute));
  private readonly box = this.view.addChild(new Container());
  private open = 1;

  constructor(crate: Crate) {
    const { weapon, mod } = crate;
    const specialBoomerang = weapon === 'boomerang' && !!mod;
    const icon = new Graphics(specialBoomerang ? boomerangArt(0xffcf33, 0, mod) : weaponArt[weapon]);
    // The modified boomerang sticks out of the box.
    icon.scale.set(specialBoomerang ? 0.95 : 0.72);
    icon.position.set(specialBoomerang ? effectOf(mod) === 'bomb' ? -6 : 0 : -14, specialBoomerang ? -3 : 1);
    this.box.addChild(new Graphics(mod ? modBoxes.get(mod)! : crates[weapon]), icon);
  }

  update(crate: Crate, time: number, dt: number): void {
    this.open += ((crate.falling ? 1 : 0) - this.open) * (1 - Math.exp(-14 * dt));
    this.chute.visible = this.open > 0.05;
    this.chute.scale.set(this.open);
    this.view.scale.set(1.15);
    this.shine.rotation = time * 0.9;
    this.shine.scale.set(1 + Math.sin(time * 6) * 0.08);
    this.view.rotation = crate.falling ? Math.sin(time * 2.4) * 0.1 : 0;
    this.box.scale.set(1 + (1 - Number(crate.falling)) * Math.max(0, Math.sin(time * 5)) * 0.06);
  }
}

/** Keeps one view per id and drops views whose thing is gone. */
export class Roster<T extends { id: number }, V extends { view: Container }> {
  readonly view = new Container();
  private readonly views = new Map<number, V>();
  private readonly seen = new Set<number>();

  constructor(private readonly create: (thing: T) => V) {}

  update(things: readonly T[], draw: (view: V, thing: T) => void): void {
    this.seen.clear();
    for (const thing of things) {
      let view = this.views.get(thing.id);
      if (!view) {
        view = this.create(thing);
        this.views.set(thing.id, view);
        this.view.addChild(view.view);
      }
      this.seen.add(thing.id);
      draw(view, thing);
    }
    if (this.views.size === this.seen.size) return;
    for (const [id, view] of this.views) {
      if (this.seen.has(id)) continue;
      teardown(view.view);
      this.views.delete(id);
    }
  }
}

export class Hazards {
  readonly behind = new Container();
  readonly front = new Container();
  private readonly texture = jetTexture();
  private readonly jets = new Roster((g: Geyser) => new Jet(g, this.texture));
  private readonly parcels = new Roster((c: Crate) => new Parcel(c));
  private readonly meteors = new Meteors();
  private readonly spot = { x: 0, y: 0 };

  constructor() {
    this.behind.addChild(this.jets.view);
    this.front.addChild(this.parcels.view, this.meteors.view);
  }

  update(round: Round, history: History, alpha: number, time: number, dt: number, sparks: Particles): void {
    this.jets.update(round.geysers, (jet, g) => jet.update(g, time, dt, sparks));
    this.meteors.update(round, history, alpha, dt, sparks);
    this.parcels.update(round.crates, (parcel, crate) => {
      history.at('c' + crate.id, crate.position, alpha, this.spot);
      parcel.view.position.set(this.spot.x, this.spot.y);
      parcel.update(crate, time, dt);
    });
  }

  destroy(): void {
    teardown(this.behind);
    teardown(this.front);
    this.meteors.destroy();
    this.texture.destroy(true);
  }
}
