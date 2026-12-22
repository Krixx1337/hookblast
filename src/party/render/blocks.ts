import type { Vec2 } from '@hookblast/physics';
import { Container, FillGradient, Graphics } from 'pixi.js';
import { WIDTH, type Block, type Round } from '../sim/types';
import type { ArenaLook, Vinyl } from './arenas/look';
import type { History } from './history';
import { Spring } from './spring';
import { HOOKABLE, INK, mix, TEAMS, WHITE } from './style';

const gradients = new Map<string, FillGradient>();

/** Top to bottom. Each gradient is a small texture, so equal ones are shared. */
export function gradient(...colors: number[]): FillGradient {
  const key = colors.join();
  let fill = gradients.get(key);
  if (!fill) {
    fill = new FillGradient({ colorStops: colors.map((color, i) => ({ color, offset: i / (colors.length - 1) })) });
    gradients.set(key, fill);
  }
  return fill;
}

function gloss(g: Graphics, x: number, y: number, w: number) {
  if (w < 16) return;
  g.roundRect(x, y, w, 4, 2).fill({ color: WHITE, alpha: 0.72 });
  if (w > 40) g.circle(x + w + 7, y + 2, 2).fill({ color: WHITE, alpha: 0.72 });
}

function solid(g: Graphics, w: number, h: number, look: Vinyl) {
  const r = Math.min(h * 0.46, w * 0.46, 22);
  g.roundRect(0, 0, w, h, r).fill(gradient(look.light, look.main, look.main, look.dark));
  // Fat inflated tubes run across whichever way is longer.
  const wide = w >= h;
  const count = Math.max(1, Math.round((wide ? w : h) / 78));
  for (let i = 1; i < count; i++) {
    if (wide) {
      const x = w * i / count;
      g.moveTo(x, 3).quadraticCurveTo(x + 5, h / 2, x, h - 3).stroke({ color: look.edge, alpha: 0.4, width: 3 });
      g.moveTo(x + 6, 8).quadraticCurveTo(x + 10, h * 0.4, x + 7, h * 0.65).stroke({ color: WHITE, alpha: 0.28, width: 3, cap: 'round' });
    } else {
      const y = h * i / count;
      g.moveTo(3, y).quadraticCurveTo(w / 2, y + 5, w - 3, y).stroke({ color: look.edge, alpha: 0.4, width: 3 });
    }
  }
  g.roundRect(0, 0, w, h, r).stroke({ color: look.edge, width: 3.5, alignment: 1 });
  gloss(g, r * 0.8 + 3, 5, w - r * 1.6 - 18);
}

/** Quilted and stitched: soft, patched together, obviously not going to last. */
function brittle(g: Graphics, w: number, h: number, look: Vinyl) {
  const r = Math.min(9, w * 0.3, h * 0.3);
  g.roundRect(0.5, 0.5, w - 1, h - 1, r).fill(gradient(look.light, look.main, look.dark));
  const inset = 6;
  const dash = { color: look.edge, width: 2, alpha: 0.75, cap: 'round' } as const;
  for (let x = inset + 3; x < w - inset - 3; x += 9) {
    g.moveTo(x, inset + 3).lineTo(Math.min(x + 4, w - inset - 2), inset + 3);
    g.moveTo(x, h - inset).lineTo(Math.min(x + 4, w - inset - 2), h - inset);
  }
  g.stroke(dash);
  if (w > 20 && h > 20) {
    const [cx, cy] = [w / 2, h / 2 + 1];
    g.moveTo(cx - 5, cy - 4).lineTo(cx + 5, cy + 4).moveTo(cx + 5, cy - 4).lineTo(cx - 5, cy + 4).stroke({ ...dash, width: 2.6 });
  }
  g.roundRect(0.5, 0.5, w - 1, h - 1, r).stroke({ color: look.edge, width: 2.4, alignment: 1 });
  g.roundRect(r, 3, w - r * 2, 2.6, 1.3).fill({ color: WHITE, alpha: 0.8 });
}

/** Hot pink with white targets, on every bumper in the park and nothing else. */
function bumper(g: Graphics, w: number, h: number) {
  const r = Math.min(w, h) * 0.5;
  g.roundRect(0, 0, w, h, r).fill(gradient(0xff7cc0, 0xff2f93, 0xd3126f)).stroke({ color: INK, width: 3, alignment: 1 });
  g.roundRect(4, 4, w - 8, h - 8, r - 4).stroke({ color: WHITE, width: 3.5 });
  const long = Math.max(w, h);
  const ring = Math.min(r * 0.62, 26);
  const count = Math.max(1, Math.floor(long / (ring * 3.4)));
  for (let i = 0; i < count; i++) {
    const at = long * (i + 0.5) / count;
    const [x, y] = w >= h ? [at, h / 2] : [w / 2, at];
    g.circle(x, y, ring).fill(WHITE).circle(x, y, ring * 0.66).fill(0xff2f93).circle(x, y, ring * 0.32).fill(WHITE);
  }
}

function raft(g: Graphics, w: number, h: number, look: Vinyl) {
  g.roundRect(0, 0, w, h, h * 0.45).fill(gradient(look.light, look.main, look.dark));
  const count = Math.max(3, Math.round(w / 30));
  for (let i = 1; i < count; i += 2) {
    g.roundRect(w * i / count, 1.5, w / count, h - 3, 5).fill({ color: WHITE, alpha: 0.9 });
  }
  // A pillow at each end says "lounger", so it reads as the thing that floats.
  for (const x of [-5, w - 13]) {
    g.roundRect(x, -1, 18, h + 2, 8).fill(gradient(look.light, look.main, look.dark)).stroke({ color: look.edge, width: 3 });
  }
  g.roundRect(0, 0, w, h, h * 0.45).stroke({ color: look.edge, width: 3, alignment: 1 });
  gloss(g, 22, 3.5, w - 60);
}

export function hookRing(g: Graphics, x: number, y: number, r: number) {
  g.circle(x, y, r).stroke({ color: INK, width: 9 }).circle(x, y, r).stroke({ color: HOOKABLE, width: 4.5 });
  g.beginPath().arc(x, y, r, 3.5, 4.6).stroke({ color: WHITE, width: 2, cap: 'round' });
}

function anchor(g: Graphics, w: number, h: number) {
  const r = Math.min(w, h) * 0.32;
  g.roundRect(0, 0, w, h, r).fill(gradient(0xf2f7ff, 0xa9b8d4, 0x7082a8)).stroke({ color: INK, width: 3, alignment: 1 });
  gloss(g, r, 3.5, w - r * 2 - 9);
  hookRing(g, w / 2, h / 2, Math.max(6, Math.min(w, h) * 0.3));
}

function weight(g: Graphics, w: number, h: number) {
  const r = Math.min(w, h) * 0.42;
  g.roundRect(0, 0, w, h, r).fill(gradient(0x7c8cb8, 0x4a5688, 0x2d3563));
  g.rect(2, h * 0.4, w - 4, h * 0.24).fill(HOOKABLE);
  for (let x = 6; x < w - 10; x += 16) {
    g.poly([x, h * 0.64, x + 7, h * 0.4, x + 14, h * 0.4, x + 7, h * 0.64]).fill(INK);
  }
  g.roundRect(0, 0, w, h, r).stroke({ color: INK, width: 3.5, alignment: 1 });
  g.ellipse(w * 0.32, h * 0.2, w * 0.13, h * 0.07).fill({ color: WHITE, alpha: 0.75 });
  hookRing(g, w / 2, -6, 8);
}

function net(g: Graphics, w: number, h: number) {
  g.roundRect(0, 0, w, h, 6).fill(0xf4f8ff);
  for (let y = 22; y < h; y += 34) g.poly([0, y + 9, w, y, w, y + 17, 0, y + 26]).fill(0xff4f6e);
  g.roundRect(0, 0, w, h, 6).stroke({ color: INK, width: 3, alignment: 1 });
  g.roundRect(-4, -3, w + 8, 16, 7).fill(HOOKABLE).stroke({ color: INK, width: 3 });
}

function paint(g: Graphics, block: Block, look: ArenaLook, court: boolean): void {
  const { width: w, height: h } = block;
  switch (block.kind) {
    case 'solid': {
      solid(g, w, h, look.solid);
      const middle = WIDTH / 2 - block.x;
      if (!court || middle <= 0 || middle >= w || w < WIDTH / 2) return;
      g.roundRect(0, 0, middle, 13, 6).fill(TEAMS[0]).roundRect(middle, 0, w - middle, 13, 6).fill(TEAMS[1]);
      g.rect(0, 2.5, w, 3).fill({ color: WHITE, alpha: 0.6 });
      return;
    }
    case 'brittle': {
      const odd = Math.abs(Math.round(block.x / w) + Math.round(block.y / h)) % 2;
      return brittle(g, w, h, look.brittle[odd as 0 | 1]);
    }
    case 'anchor': return anchor(g, w, h);
    case 'bumper': return bumper(g, w, h);
    case 'raft': return raft(g, w, h, look.raft);
    case 'weight': return weight(g, w, h);
    case 'net': return net(g, w, h);
  }
}

interface View { root: Container; art: Graphics; squash: Spring; key: string }

export class Blocks {
  readonly view = new Container();
  private readonly ropes = this.view.addChild(new Graphics());
  private readonly views = new Map<number, View>();
  private readonly spot = { x: 0, y: 0 };

  constructor(private readonly look: ArenaLook) {}

  bounce(id: number, strength: number): void {
    this.views.get(id)?.squash.kick(6 + Math.min(8, strength / 120));
  }

  update(round: Round, history: History, alpha: number, dt: number): void {
    const { ropes, spot } = this;
    ropes.clear();
    for (const block of round.blocks) {
      let view = this.views.get(block.id);
      const key = block.kind + block.width + 'x' + block.height;
      if (!view || view.key !== key) {
        view?.root.destroy({ children: true });
        view = this.create(block, round, key);
        this.views.set(block.id, view);
      }
      view.root.visible = !block.broken;
      if (block.broken) continue;
      history.at('b' + block.id, block, alpha, spot);
      view.root.position.set(spot.x + block.width / 2, spot.y + block.height / 2);
      if (block.kind === 'bumper') {
        const s = view.squash.advance(dt);
        const thin = Math.min(block.width, block.height);
        // Long bumpers bulge by pixels, not by proportion.
        view.root.scale.set(1 + s * 0.42 * thin / block.width, 1 + s * 0.42 * thin / block.height);
      }
      if (block.pivot) this.rope(block.pivot, spot, block, view);
    }
  }

  private create(block: Block, round: Round, key: string): View {
    const root = this.view.addChild(new Container());
    const art = root.addChild(new Graphics());
    art.position.set(-block.width / 2, -block.height / 2);
    const { x, y, width, height } = block;
    const seen = x + width > 0 && x < WIDTH && y + height > 0 && y < 720;
    if (seen) paint(art, block, this.look, round.setup.event === 'volley');
    return { root, art, squash: new Spring(520, 13), key };
  }

  private rope(pivot: Vec2, at: Vec2, block: Block, view: View): void {
    const g = this.ropes;
    const [x, y] = [at.x + block.width / 2, at.y + block.height / 2];
    const angle = Math.atan2(x - pivot.x, y - pivot.y);
    view.root.rotation = -angle * 0.6;
    g.moveTo(pivot.x, pivot.y).lineTo(x, y).stroke({ color: INK, width: 8 });
    g.moveTo(pivot.x, pivot.y).lineTo(x, y).stroke({ color: mix(HOOKABLE, 0xff8a3d, 0.5), width: 4 });
    g.circle(pivot.x, pivot.y, 7).fill(0xa9b8d4).stroke({ color: INK, width: 3 });
  }
}
