import { Container, Graphics } from 'pixi.js';
import { RADIUS, RELOAD_TICKS } from './motion';
import type { Player, Round } from './types';

export const colors = [0xff358b, 0x9cea28, 0xad6dff, 0xffdb26];
const shades = [0xd71967, 0x64bf08, 0x8043dc, 0xff9d12];
const ink = 0x30204b;
const edge = { color: ink, width: 2.4, join: 'round' } as const;

function face(squint: boolean) {
  const g = new Graphics();
  for (const sign of [-1, 1]) {
    if (squint) {
      g.moveTo(sign * 9, -10).lineTo(sign * 5, -7).lineTo(sign * 9, -5)
        .stroke({ ...edge, cap: 'round' });
    } else {
      g.ellipse(sign * 7, -7, 2.1, 3.4).fill(ink);
      g.circle(sign * 7 - 0.4, -8.5, 0.8).fill(0xffffff);
    }
    g.ellipse(sign * 10, -2, 2.8, 1.5).fill({ color: 0xff366a, alpha: 0.64 });
  }
  g.moveTo(-4, -3).lineTo(4, -3).quadraticCurveTo(4, 3, 0, 3)
    .quadraticCurveTo(-4, 3, -4, -3).fill(ink);
  g.ellipse(0, 1, 2.5, 1.4).fill(0xff7984);
  return g;
}

// Keep articulated pieces between frames so running and stretching only change transforms.
export function gummy(id: number) {
  const color = colors[id];
  const cat = id % 2 === 0;
  const view = new Container();
  const body = view.addChild(new Container());
  const tail = body.addChild(new Graphics());
  if (cat) {
    tail.position.set(-11, 4);
    for (const [width, tint] of [[11, ink], [6.5, color]]) {
      tail.moveTo(0, 0).quadraticCurveTo(-12, 4, -14, -8).stroke({ width, color: tint, cap: 'round' });
    }
  }
  const feet = [-1, 1].map(() => body.addChild(new Graphics().ellipse(0, 0, 6, 4).fill(color).stroke(edge)));
  const head = body.addChild(new Graphics());
  if (cat) {
    for (const sign of [-1, 1]) {
      head.roundShape([
        { x: 16 * sign, y: -7, radius: 2 },
        { x: 14 * sign, y: -26, radius: 3 },
        { x: 1 * sign, y: -13, radius: 2 },
      ], 2).fill(color).stroke(edge);
    }
  }
  const h = cat ? 13 : 15;
  head.ellipse(0, -4, 17, h).fill(shades[id]).stroke(edge);
  head.ellipse(0, -6, 16, h - 2).fill(color);
  head.ellipse(-6, -13, 3.8, 1.8).fill({ color: 0xffffff, alpha: 0.68 });
  const happy = body.addChild(face(false));
  const excited = body.addChild(face(true));
  const gun = view.addChild(new Graphics());
  gun.roundRect(11, -5, 15, 11, 4).fill(0xff7621).stroke(edge);
  gun.roundRect(21, -6, 6, 13, 2.5).fill(0xffdc45).stroke(edge);
  gun.circle(12, 4, 5).fill(color).stroke(edge);

  function update(p: Player | undefined, round: Round) {
    view.visible = !!p && !p.respawn;
    if (!p || p.respawn) return;
    const { velocity, position, grounded, aim, cooldown } = p;
    const direction = aim.x < 0 ? -1 : 1;
    const stride = grounded ? Math.sin(round.tick * 0.46) * Math.min(1, Math.abs(velocity.x) / 300) : 0;
    const stretch = grounded ? -0.07 * Math.abs(stride) : Math.min(Math.abs(velocity.y) / 5000, 0.16);
    view.position.set(position.x, position.y);
    view.scale.x = direction;
    body.pivot.y = RADIUS;
    body.y = RADIUS;
    body.scale.set(1 - stretch, 1 + stretch);
    body.skew.x = Math.max(-0.2, Math.min(velocity.x * direction / 3800, 0.2));
    tail.rotation = 0.3 * Math.sin(round.tick * 0.14);
    feet[0].position.set(-7 - 3 * stride, 10 - Math.max(0, 4 * stride));
    feet[1].position.set(7 + 3 * stride, 10 + Math.min(0, 4 * stride));
    excited.visible = cooldown > RELOAD_TICKS - 7 || Math.hypot(velocity.x, velocity.y) > 720;
    happy.visible = !excited.visible;
    happy.x = excited.x = 2;
    happy.y = excited.y = aim.y * 2;
    gun.visible = id === 0 || round.mode !== 'playground';
    gun.rotation = Math.atan2(aim.y, Math.abs(aim.x));
    gun.y = 4;
    // Swing the grip out to the side when aiming up so it clears the eyes.
    const recoil = Math.max(0, cooldown - RELOAD_TICKS + 5);
    gun.x = 15 * Math.max(0, -aim.y) ** 2 - recoil * Math.abs(aim.x);
    gun.y -= recoil * aim.y;
  }
  return { view, update };
}
