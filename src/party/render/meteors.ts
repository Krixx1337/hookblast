import { Container, Graphics, GraphicsContext, Sprite, Texture } from 'pixi.js';
import { landingOf } from '../sim/queries';
import { METEOR } from '../sim/tuning';
import type { Meteor, Round } from '../sim/types';
import type { History } from './history';
import type { Particles } from './particles';
import { clamp01, INK } from './style';
import { teardown } from './teardown';

/** How far up the heat reaches from where the rock lands. It is gone well before its end. */
const REACH = 760;
const WIDE = 120;
/** How flat the mark lies. */
const FLAT = 0.13;
/** Over this many pixels the rock fades in, for tall windows that show where it starts. */
const APPEAR = 90;
const HOT = 0xffe23d;
const EMBERS = [0xffe066, 0xffa62b, 0xff6a2b] as const;

/** Heat in the air: soft at the sides, nothing at the top and hottest at the bottom. */
function streakTexture(): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const c = canvas.getContext('2d')!;
  const across = c.createLinearGradient(0, 0, 64, 0);
  for (const [at, alpha] of [[0, 0], [0.2, 0.1], [0.38, 0.5], [0.5, 1], [0.62, 0.5], [0.8, 0.1], [1, 0]]) across.addColorStop(at, `rgba(255,${Math.round(90 + alpha * 130)},${Math.round(40 + alpha * 60)},${alpha})`);
  c.fillStyle = across;
  c.fillRect(0, 0, 64, 256);
  // Keeps only as much of that as there is heat at this height.
  c.globalCompositeOperation = 'destination-in';
  const down = c.createLinearGradient(0, 0, 0, 256);
  for (const [at, alpha] of [[0, 0], [0.3, 0.12], [0.7, 0.5], [1, 1]]) down.addColorStop(at, `rgba(0,0,0,${alpha})`);
  c.fillStyle = down;
  c.fillRect(0, 0, 64, 256);
  return Texture.from(canvas);
}

const rockArt = new GraphicsContext()
  .circle(0, 0, 26).fill(0x3a1c28).stroke({ color: INK, width: 4 })
  .circle(0, 2, 16).fill(0xff5a1f)
  .circle(-4, -2, 8).fill(0xffe066);
const flame = (wide: number, tall: number, color: number) => (g: GraphicsContext) =>
  g.moveTo(-wide, 4).quadraticCurveTo(-wide * 0.9, -tall * 0.45, 0, -tall).quadraticCurveTo(wide * 0.9, -tall * 0.45, wide, 4).closePath().fill(color);
const tailArt = [flame(28, 124, 0xff451f), flame(20, 92, 0xffa62b), flame(11, 60, 0xffe98a)]
  .reduce((g, draw) => draw(g), new GraphicsContext());

class MeteorView {
  readonly view = new Container();
  private readonly streak: Sprite;
  private readonly mark = this.view.addChild(new Graphics());
  private readonly falling = this.view.addChild(new Container());
  private readonly tail = this.falling.addChild(new Graphics(tailArt));
  private readonly rock = this.falling.addChild(new Graphics(rockArt));
  private readonly spot = { x: 0, y: 0 };
  private time = 0;

  constructor(texture: Texture) {
    this.streak = this.view.addChildAt(new Sprite(texture), 0);
    this.streak.anchor.set(0.5, 1);
  }

  update(round: Round, meteor: Meteor, history: History, alpha: number, dt: number, sparks: Particles): void {
    const { streak, mark, falling, spot } = this;
    this.time += dt;
    const land = landingOf(round, meteor);
    const left = meteor.warn > 0 ? Math.min(METEOR.warn, meteor.warn + 1 - alpha) : 0;
    const urgency = 1 - left / METEOR.warn;
    const shown = clamp01(this.time * 6);

    streak.position.set(meteor.x, land);
    // Tightens as it gets close.
    streak.setSize(WIDE * (1.25 - urgency * 0.35), REACH);
    streak.alpha = shown * (0.45 + urgency * 0.4 + Math.sin(this.time * (10 + urgency * 16)) * 0.08);

    mark.position.set(meteor.x, land);
    mark.alpha = shown;
    this.drawMark(urgency);

    falling.visible = !left;
    if (left) this.embers(meteor.x, land, urgency, dt, sparks);
    else {
      history.at('m' + meteor.id, meteor, alpha, spot);
      falling.position.set(spot.x, spot.y);
      falling.alpha = clamp01((spot.y + 40) / APPEAR);
      this.rock.rotation = this.time * 10;
      this.tail.scale.set(1 + Math.sin(this.time * 47) * 0.08, 1 + Math.sin(this.time * 61) * 0.12);
      if (Math.random() < dt * 60) {
        sparks.add({
          look: 'puff', x: spot.x + (Math.random() - 0.5) * 24, y: spot.y - 60,
          vx: (Math.random() - 0.5) * 90, vy: -180 - Math.random() * 140,
          drag: 3, life: 0.32, size: 22, end: 5, color: Math.random() < 0.5 ? 0xffa62b : 0xff451f,
        });
      }
    }
  }

  /** Lies flat on the floor, as wide as the blast. The inner ring shuts when the rock is let go. */
  private drawMark(urgency: number): void {
    const g = this.mark;
    const [w, h] = [METEOR.radius, METEOR.radius * FLAT];
    g.clear().ellipse(0, 0, w, h).fill({ color: 0xff451f, alpha: 0.3 + urgency * 0.3 })
      .ellipse(0, 0, w * 0.62, h * 0.62).fill({ color: 0xffa62b, alpha: 0.2 + urgency * 0.6 })
      .ellipse(0, 0, w, h).stroke({ color: INK, width: 7 }).ellipse(0, 0, w, h).stroke({ color: HOT, width: 3.5 });
    const open = 1 - urgency;
    if (open > 0.04) g.ellipse(0, 0, w * open, h * open).stroke({ color: INK, width: 6 }).ellipse(0, 0, w * open, h * open).stroke({ color: 0xffffff, width: 3 });
    else g.ellipse(0, 0, w * 0.3, h * 0.5).fill(HOT);
  }

  /** Falling down the streak, more and faster as time runs out. */
  private embers(x: number, land: number, urgency: number, dt: number, sparks: Particles): void {
    if (Math.random() > dt * (14 + urgency * 34)) return;
    const [from, speed] = [120 + Math.random() * 380, 260 + urgency * 520];
    sparks.add({
      look: 'streak', x: x + (Math.random() - 0.5) * 44, y: land - from, vy: speed, follow: true, long: 1.6,
      life: Math.min(0.6, from / speed), size: 9 + Math.random() * 7, end: 4, color: EMBERS[Math.floor(Math.random() * EMBERS.length)],
    });
  }
}

/** Rocks from the volcano, and the warning before each. */
export class Meteors {
  readonly view = new Container();
  private readonly texture = streakTexture();
  private readonly views = new Map<number, MeteorView>();

  update(round: Round, history: History, alpha: number, dt: number, sparks: Particles): void {
    const meteors = round.meteors ?? [];
    for (const [id, { view }] of this.views) {
      if (meteors.some(meteor => meteor.id === id)) continue;
      teardown(view);
      this.views.delete(id);
    }
    for (const meteor of meteors) {
      let view = this.views.get(meteor.id);
      if (!view) {
        this.views.set(meteor.id, view = new MeteorView(this.texture));
        this.view.addChild(view.view);
      }
      view.update(round, meteor, history, alpha, dt, sparks);
    }
  }

  /** The views are freed with the rest of the hazards. */
  destroy(): void {
    this.texture.destroy(true);
  }
}
