import { Container, Graphics, GraphicsContext, Texture, TilingSprite } from 'pixi.js';
import type { Crate, Geyser, Meteor, Power, Round, Vortex } from '../sim/types';
import type { History } from './history';
import type { Particles } from './particles';
import { INK, WHITE } from './style';
import { boomerangArt, weaponArt } from './weapons';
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
  const [main, light, dark] = weapon === 'scatter' ? [0xff8fa0, 0xffd3d9, 0xd9405c]
    : weapon === 'hammer' ? [0xffd84d, 0xfff3b0, 0xd48b18]
    : weapon === 'boomerang' ? [0x3be0d6, 0xb8fff9, 0x169aa0]
    : weapon === 'grenade' ? [0xff8c42, 0xffd6a5, 0xc94214]
    : [0x9f7bff, 0xd8c9ff, 0x5f36cf];
  return boxArt(main, light, dark);
}
const specials: Record<Power, GraphicsContext> = {
  triple: boxArt(0x3be0d6, 0xb8fff9, 0x169aa0), giant: boxArt(0xa77bff, 0xe0ceff, 0x6a3fd0), bomb: boxArt(0xff6a4d, 0xffc2ad, 0xc22f22),
};
const crates: Record<Crate['weapon'], GraphicsContext> = {
  grenade: crateArt('grenade'), scatter: crateArt('scatter'), vortex: crateArt('vortex'), hammer: crateArt('hammer'), boomerang: crateArt('boomerang'),
};

class Parcel {
  readonly view = new Container();
  private readonly shine = this.view.addChild(new Graphics(glow));
  private readonly chute = this.view.addChild(new Graphics(chute));
  private readonly box = this.view.addChild(new Container());
  private open = 1;

  constructor(crate: Crate) {
    const { weapon, power } = crate;
    const icon = new Graphics(power ? boomerangArt(0xffcf33, 0, power) : weaponArt[weapon]);
    // What is special about it sticks out of the box.
    icon.scale.set(power ? 0.95 : 0.72);
    icon.position.set(power === 'bomb' ? -6 : power ? 0 : -14, power ? -3 : 1);
    this.box.addChild(new Graphics(power ? specials[power] : crates[weapon]), icon);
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

const arm = (g: GraphicsContext, turn: number) => {
  for (let i = 0; i <= 22; i++) {
    const a = turn + i * 0.19;
    const r = 100 * (1 - i / 22) ** 1.25;
    if (i) g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
};
const swirlArt = (() => {
  const g = new GraphicsContext().circle(0, 0, 100).fill({ color: 0x6b36e8, alpha: 0.2 });
  for (let i = 0; i < 5; i++) {
    arm(g, i * Math.PI * 0.4);
    g.stroke({ color: i % 2 ? 0x49f0e6 : 0xd7b8ff, width: 8, alpha: 0.9, cap: 'round' });
  }
  return g;
})();
const holeArt = new GraphicsContext().circle(0, 0, 20).fill(0x23104f).stroke({ color: WHITE, width: 4 })
  .circle(-6, -6, 4).fill({ color: WHITE, alpha: 0.8 });

class Whirl {
  readonly view = new Container();
  private readonly swirl = this.view.addChild(new Graphics(swirlArt));
  private readonly hole = this.view.addChild(new Graphics(holeArt));
  private readonly edge = this.view.addChild(new Graphics().circle(0, 0, 100).stroke({ color: 0xd7b8ff, width: 3 }));

  update(radius: number, left: number, age: number, time: number): void {
    const grow = Math.min(1, age / 8);
    // It visibly winds up tight just before it pops.
    const wind = 1 - Math.max(0, 1 - left / 14) * 0.45;
    this.swirl.rotation = time * 7;
    this.swirl.scale.set(radius / 100 * grow * wind);
    this.edge.scale.set(radius / 100 * grow * (1 - (time * 1.6) % 1 * 0.75));
    this.edge.alpha = (time * 1.6) % 1;
    this.hole.scale.set(grow * (1 + Math.sin(time * 30) * 0.08) * (2 - wind));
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

const meteorRock = new GraphicsContext()
  .circle(0, 0, 26).fill(0x3a1c28).stroke({ color: INK, width: 4 })
  .circle(0, 2, 16).fill(0xff5a1f)
  .circle(-4, -2, 8).fill(0xffe066);

class MeteorView {
  readonly view = new Container();
  private readonly beam = this.view.addChild(new Graphics());
  private readonly sign = this.view.addChild(new Graphics());
  private readonly rock = this.view.addChild(new Graphics(meteorRock));

  constructor() {
    this.beam.rect(-28, 0, 56, 1080).fill({ color: 0xff451f, alpha: 0.16 })
      .rect(-6, 0, 12, 1080).fill({ color: 0xffd23f, alpha: 0.25 });
    this.sign.poly([-24, -18, 24, -18, 0, 20]).fill(0xff451f).stroke({ color: INK, width: 4, join: 'round' })
      .circle(0, -4, 6).fill(0xffe066);
  }

  update(meteor: Meteor, time: number, dt: number, sparks: Particles): void {
    const warning = meteor.warn > 0;
    this.beam.visible = warning;
    this.sign.visible = warning;
    this.rock.visible = !warning;
    if (warning) {
      const urgency = 1 - Math.min(1, meteor.warn / 78);
      const pulse = 0.5 + 0.5 * Math.sin(time * (12 + urgency * 26));
      this.beam.position.set(meteor.x, 0);
      this.beam.alpha = 0.35 + pulse * (0.35 + urgency * 0.3);
      this.sign.position.set(meteor.x, 58 + Math.sin(time * 16) * 6);
      this.sign.scale.set(0.95 + pulse * 0.22);
    } else {
      this.rock.position.set(meteor.x, meteor.y);
      this.rock.rotation = time * 10;
      if (Math.random() < dt * 75) {
        sparks.add({
          look: 'puff', x: meteor.x + (Math.random() - 0.5) * 24, y: meteor.y - 16,
          vx: (Math.random() - 0.5) * 90, vy: -180 - Math.random() * 140,
          drag: 3, life: 0.32, size: 22, end: 5, color: Math.random() < 0.5 ? 0xffa62b : 0xff451f,
        });
      }
    }
  }
}

export class Hazards {
  readonly behind = new Container();
  readonly front = new Container();
  private readonly texture = jetTexture();
  private readonly jets = new Roster((g: Geyser) => new Jet(g, this.texture));
  private readonly parcels = new Roster((c: Crate) => new Parcel(c));
  private readonly whirls = new Roster((_: Vortex) => new Whirl());
  private readonly meteors = new Roster((_: Meteor) => new MeteorView());
  private readonly spot = { x: 0, y: 0 };

  constructor() {
    this.behind.addChild(this.whirls.view, this.jets.view);
    this.front.addChild(this.parcels.view, this.meteors.view);
  }

  update(round: Round, history: History, alpha: number, time: number, dt: number, sparks: Particles): void {
    this.jets.update(round.geysers, (jet, g) => jet.update(g, time, dt, sparks));
    this.meteors.update(round.meteors ?? [], (view, m) => view.update(m, time, dt, sparks));
    this.parcels.update(round.crates, (parcel, crate) => {
      history.at('c' + crate.id, crate.position, alpha, this.spot);
      parcel.view.position.set(this.spot.x, this.spot.y);
      parcel.update(crate, time, dt);
    });
    this.whirls.update(round.vortexes, (whirl, v) => {
      whirl.view.position.set(v.position.x, v.position.y);
      whirl.update(v.radius, v.until - round.tick, round.tick - v.openedAt, time);
      if (Math.random() < dt * 50) {
        const a = Math.random() * 7;
        const speed = v.radius * 2.2;
        sparks.add({
          look: 'streak', x: v.position.x + Math.cos(a) * v.radius, y: v.position.y + Math.sin(a) * v.radius,
          vx: -Math.cos(a) * speed - Math.sin(a) * speed * 0.6, vy: -Math.sin(a) * speed + Math.cos(a) * speed * 0.6,
          life: 0.34, size: 14, end: 4, long: 2, color: 0xd7b8ff, follow: true,
        });
      }
    });
  }

  destroy(): void {
    teardown(this.behind);
    teardown(this.front);
    this.texture.destroy(true);
  }
}
