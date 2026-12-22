import { Application, Container, Graphics, Text } from 'pixi.js';
import { colors, gummy } from './gummies';
import { floorY, gateRadius } from './maps';
import { BLAST_TICKS, RADIUS } from './motion';
import { drawTerrain, teams, waterPark } from './park';
import type { Round } from './types';

const ink = 0x182451;
const white = 0xffffff;

function label(text: string, fontSize: number) {
  const view = new Text({ text, style: { fontFamily: 'Fredoka', fontWeight: '700', fontSize, fill: white } });
  view.anchor.set(0.5);
  return view;
}

function marker() {
  const view = new Container();
  const tag = view.addChild(new Graphics());
  tag.poly([-9, 8, 0, 20, 9, 8]).fill(ink).stroke({ color: white, width: 4 });
  tag.roundRect(-29, -14, 58, 28, 14).fill(ink).stroke({ color: white, width: 2 });
  tag.poly([-9, 8, 0, 20, 9, 8]).fill(ink);
  const caption = view.addChild(label('YOU', 19));
  return { view, caption };
}

function beachBall() {
  const ball = new Graphics();
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3;
    ball.moveTo(-5, -6).arc(0, 0, 24, angle, angle + Math.PI / 3)
      .fill([0xfe3f63, white, 0xffc329, white, 0x2883fe, white][i]);
  }
  ball.circle(-5, -6, 6).fill(white);
  ball.circle(0, 0, 24).stroke({ color: ink, width: 3 });
  return ball;
}

function drawAction(g: Graphics, round: Round) {
  g.clear();
  for (const { position: { x, y }, radius, age } of round.blasts) {
    const t = age / BLAST_TICKS;
    const r = radius * Math.sqrt(0.09 + 0.91 * t);
    g.circle(x, y, r).stroke({ color: white, width: 6, alpha: 1 - t });
    g.star(x, y, 11, r, r * 0.42, 0.25).fill({ color: 0xffac20, alpha: 1 - t });
    g.star(x, y, 11, r * 0.75, r * 0.3, 0.25).fill({ color: white, alpha: 1 - t });
  }
  for (const p of round.players) {
    if (p.respawn) continue;
    const { x, y } = p.position;
    if (p.grounded) g.ellipse(x, y + RADIUS, 19, 4).fill({ color: ink, alpha: 0.25 });
    if (p.hook.phase !== 'idle') {
      const end = p.hook.position;
      const color = p.id === 0 ? 0xffec44 : colors[p.id];
      g.moveTo(x, y).lineTo(end.x, end.y).stroke({ color: ink, width: 6 });
      g.moveTo(x, y).lineTo(end.x, end.y).stroke({ color, width: 3 });
      g.circle(end.x, end.y, 7).fill(color).stroke({ color: ink, width: 3 });
      g.circle(end.x, end.y, 3).fill(ink);
    }
    if (p.shield) {
      g.circle(x, y, 30).fill({ color: white, alpha: 0.3 }).stroke({ color: white, width: 3 });
    }
    if (round.mode === 'volley') {
      const team = p.id < 2 ? 0 : 1;
      const cy = y - 34;
      if (team === 0) g.circle(x, cy, 7);
      else g.poly([x, cy - 9, x + 9, cy, x, cy + 9, x - 9, cy]);
      g.fill(teams[team]).stroke({ color: white, width: 2.5 });
    }
  }
  for (const { owner, position: { x, y }, velocity: v } of round.grenades) {
    g.moveTo(x - v.x / 40, y - v.y / 40).lineTo(x, y).stroke({ color: white, width: 6, cap: 'round' });
    g.circle(x, y, 8).fill(colors[owner]).stroke({ color: ink, width: 3 });
    g.circle(x - 2, y - 2, 3).fill(white);
  }
  if (round.ball) {
    const { x, y } = round.ball.position;
    const height = Math.max(0, (floorY - y) / floorY);
    g.ellipse(x, floorY, 24 + 14 * height, 6).fill({ color: ink, alpha: 0.85 - height * 0.45 });
    g.poly([x - 6, floorY + 10, x, floorY + 3, x + 6, floorY + 10]).fill(white);
  }
}

export async function createRenderer(canvas: HTMLCanvasElement): Promise<(round: Round) => void> {
  const app = new Application();
  await app.init({ canvas, width: 1280, height: 720, antialias: true, autoStart: false });
  app.stage.addChild(waterPark());
  const gates = [1, 2, 3].map(n => {
    const hoop = app.stage.addChild(new Container());
    const rim = hoop.addChild(new Graphics());
    rim.circle(0, 0, gateRadius).stroke({ color: white, width: 15 });
    rim.circle(0, 0, gateRadius).stroke({ color: ink, width: 3 });
    rim.circle(0, -gateRadius, 20).fill(ink).stroke({ color: white, width: 3 });
    hoop.addChild(label(String(n), 28)).y = -gateRadius;
    return { hoop, rim };
  });
  const terrain = app.stage.addChild(new Graphics());
  const action = app.stage.addChild(new Graphics());
  const cast = colors.map((_, id) => gummy(id));
  for (const actor of [...cast].reverse()) app.stage.addChild(actor.view);
  const ball = app.stage.addChild(beachBall());
  const { view: you, caption } = marker();
  app.stage.addChild(you);
  let map: Round['platforms'] | undefined;

  return round => {
    if (map !== round.platforms) {
      map = round.platforms;
      drawTerrain(terrain, round);
    }
    const local = round.players[0];
    gates.forEach(({ hoop, rim }, i) => {
      const gate = round.gates[i];
      hoop.visible = !!gate;
      if (!gate) return;
      hoop.position.set(gate.x, gate.y);
      const active = local.score % gates.length === i;
      hoop.alpha = active ? 1 : 0.55;
      rim.tint = active ? 0xffdf26 : 0xffffff;
    });
    drawAction(action, round);
    cast.forEach((actor, id) => actor.update(round.players[id], round));
    ball.visible = !!round.ball;
    if (round.ball) {
      const { position, radius } = round.ball;
      ball.position.set(position.x, position.y);
      ball.scale.set(radius / 24);
      ball.rotation = position.x / 38;
    }
    you.visible = !local.respawn;
    const offset = round.mode === 'volley' ? 66 : 49;
    const below = local.position.y < offset + 16;
    you.scale.y = caption.scale.y = below ? -1 : 1;
    you.position.set(Math.max(32, Math.min(1248, local.position.x)), local.position.y + (below ? 40 : -offset));
    app.render();
  };
}
