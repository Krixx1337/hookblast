import type { Vec2 } from '@hookblast/physics';
import { Container, Graphics } from 'pixi.js';
import { HEIGHT, WIDTH, type Block, type Round } from '../sim/types';
import type { ArenaLook, Vinyl } from './arenas/look';
import { edgeFade, Floors } from './floors';
import { BEYOND } from './frame';
import type { History } from './history';
import { Spring } from './spring';
import { gradient, HOOKABLE, INK, mix, TEAMS, WHITE } from './style';
import { teardown } from './teardown';

/** Vinyl hangs this far below the surface you collide with, so a thin floor still looks fat with air. */
const BELLY = 14;

function gloss(g: Graphics, x: number, y: number, w: number, thick = 5) {
  if (w < 10) return;
  g.roundRect(x, y, w, thick, thick / 2).fill({ color: WHITE, alpha: 0.88 });
  if (w > 22) g.circle(x + w + thick + 1, y + thick / 2, thick * 0.45).fill({ color: WHITE, alpha: 0.88 });
}

/** One fat, shiny, air-filled cell. */
function cell(g: Graphics, x: number, w: number, h: number, r: number, look: Vinyl) {
  g.roundRect(x, 0, w, h, r).fill(gradient(look.light, look.main, look.main, look.dark));
  g.roundRect(x + 4, h * 0.74, w - 8, h * 0.13, h * 0.065).fill({ color: look.light, alpha: 0.5 });
}

function solid(g: Graphics, w: number, h: number, look: Vinyl) {
  const tall = h + BELLY;
  const r = Math.min(tall * 0.46, w * 0.46, 26);
  cell(g, 0, w, tall, r, look);
  // Fat tubes run across whichever way is longer, pinched where they are welded.
  const wide = w >= tall;
  const count = Math.max(1, Math.round((wide ? w : tall) / 92));
  for (let i = 1; i < count; i++) {
    const at = (wide ? w : tall) * i / count;
    if (wide) {
      g.moveTo(at, 1).quadraticCurveTo(at + 7, tall / 2, at, tall - 1).stroke({ color: look.edge, alpha: 0.6, width: 4 });
      g.poly([at - 7, 0, at + 7, 0, at + 1, 7]).fill({ color: look.edge, alpha: 0.6 });
    } else g.moveTo(1, at).quadraticCurveTo(w / 2, at + 7, w - 1, at).stroke({ color: look.edge, alpha: 0.6, width: 4 });
  }
  if (wide) for (let i = 0; i < count; i++) gloss(g, w * i / count + (i ? 11 : r * 0.7), 6, w / count - 34, 6);
  else g.roundRect(7, r, 6, tall * 0.5, 3).fill({ color: WHITE, alpha: 0.8 });
  g.roundRect(0, 0, w, tall, r).stroke({ color: look.edge, width: 4, alignment: 1 });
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
  const tall = h + BELLY;
  cell(g, 0, w, tall, 12, look);
  const count = Math.max(3, Math.round(w / 26)) | 1;
  for (let i = 1; i < count; i += 2) g.rect(w * i / count, 2, w / count, tall - 4).fill({ color: WHITE, alpha: 0.85 });
  gloss(g, 20, 6, w - 52, 6);
  g.roundRect(0, 0, w, tall, 12).stroke({ color: look.edge, width: 3.5, alignment: 1 });
  // Fat bolsters at the ends make it the one piece that clearly floats and never pops.
  for (const x of [-4, w - 14]) {
    g.roundRect(x, -3, 18, tall + 6, 9).fill(gradient(look.light, look.main, look.dark)).stroke({ color: look.edge, width: 3 });
    g.roundRect(x + 4, 3, 4, tall * 0.4, 2).fill({ color: WHITE, alpha: 0.8 });
  }
}

export function hookRing(g: Graphics, x: number, y: number, r: number) {
  g.circle(x, y, r).stroke({ color: INK, width: 9 }).circle(x, y, r).stroke({ color: HOOKABLE, width: 4.5 });
  g.beginPath().arc(x, y, r, 3.5, 4.6).stroke({ color: WHITE, width: 2, cap: 'round' });
}

/** A long hold is a white pole with a hook ring every so often, solid from end to end. */
function beam(g: Graphics, w: number, h: number) {
  g.roundRect(0, 0, w, h, h / 2).fill(gradient(0xffffff, 0xb4c3de, 0x6d7fa8)).stroke({ color: INK, width: 3.5, alignment: 1 });
  g.roundRect(h / 2, 5, w - h, 4, 2).fill({ color: WHITE, alpha: 0.9 });
  const count = Math.max(2, Math.round(w / 64));
  for (let i = 0; i < count; i++) hookRing(g, w * (i + 0.5) / count, h / 2, h * 0.27);
}

function anchor(g: Graphics, w: number, h: number) {
  if (w > h * 2) return beam(g, w, h);
  const [x, y, r] = [w / 2, h / 2, Math.max(20, Math.min(w, h) * 0.6)];
  g.circle(x, y, r).fill(gradient(0xffffff, 0xb4c3de, 0x6d7fa8)).stroke({ color: INK, width: 3.5 });
  g.circle(x, y, r * 0.62).stroke({ color: INK, width: 11 }).circle(x, y, r * 0.62).stroke({ color: HOOKABLE, width: 6 });
  g.beginPath().arc(x, y, r * 0.62, 3.5, 4.7).stroke({ color: WHITE, width: 2.4, cap: 'round' });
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
      // Ground at the bottom of the arena goes on down, for tall windows.
      solid(g, w, block.y + h >= HEIGHT ? h + BEYOND : h, look.solid);
      const middle = WIDTH / 2 - block.x;
      if (!court || middle <= 0 || middle >= w || w < WIDTH / 2) return;
      g.roundRect(0, 0, middle, 13, 6).fill(TEAMS[0]).roundRect(middle, 0, w - middle, 13, 6).fill(TEAMS[1]);
      g.rect(0, 2.5, w, 3).fill({ color: WHITE, alpha: 0.6 });
      return;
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
  readonly view = new Container({ sortableChildren: true });
  private readonly ropes = this.view.addChild(new Graphics({ zIndex: -1 }));
  private readonly views = new Map<number, View>();
  private readonly spot = { x: 0, y: 0 };

  private readonly floors: Floors;

  constructor(round: Round, private readonly look: ArenaLook) {
    this.floors = new Floors(round.blocks, look.brittle);
    this.view.addChild(this.floors.view);
  }

  bounce(id: number, strength: number): void {
    this.views.get(id)?.squash.kick(6 + Math.min(8, strength / 120));
  }

  update(round: Round, history: History, alpha: number, dt: number): void {
    const { ropes, spot } = this;
    ropes.clear();
    this.floors.update(history, alpha, dt);
    for (const block of round.blocks) {
      if (block.kind === 'brittle') continue;
      let view = this.views.get(block.id);
      const key = block.kind + block.width + 'x' + block.height;
      if (!view || view.key !== key) {
        if (view) teardown(view.root);
        view = this.create(block, round, key);
        this.views.set(block.id, view);
      }
      history.at('b' + block.id, block, alpha, spot);
      view.root.position.set(spot.x + block.width / 2, spot.y + block.height / 2);
      if (block.kind === 'raft') view.root.alpha = edgeFade(spot.x, block.width, block.width, block.velocity?.x);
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
    // In front of the floats tied to it. Lower ones cover the bellies of those above.
    const root = this.view.addChild(new Container({ zIndex: 1 + block.y / HEIGHT }));
    const art = root.addChild(new Graphics());
    art.position.set(-block.width / 2, -block.height / 2);
    paint(art, block, this.look, round.setup.event === 'volley' || round.setup.event === 'fuse');
    return { root, art, squash: new Spring(520, 13), key };
  }

  private rope(pivot: Vec2, at: Vec2, block: Block, view: View): void {
    const g = this.ropes;
    const [x, y] = [at.x + block.width / 2, at.y + block.height / 2];
    const angle = Math.atan2(x - pivot.x, y - pivot.y);
    view.root.rotation = -angle;
    g.moveTo(pivot.x, pivot.y).lineTo(x, y).stroke({ color: INK, width: 8 });
    g.moveTo(pivot.x, pivot.y).lineTo(x, y).stroke({ color: mix(HOOKABLE, 0xff8a3d, 0.5), width: 4 });
    g.circle(pivot.x, pivot.y, 7).fill(0xa9b8d4).stroke({ color: INK, width: 3 });
  }
}
