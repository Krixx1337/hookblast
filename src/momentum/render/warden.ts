import { Container, Graphics, type DestroyOptions } from 'pixi.js';
import type { Body } from '@hookblast/momentum';
import { CREAM, INK, RED, WHITE } from '../palette';
import type { BodyFrame } from './bodies';
import { approach, clamp01, mix } from './color';

const PLATE = 0x3a2a5e;
const PLATE_LIGHT = 0x5d4690;
const HEART = 0xffc9a8;
const ROUND = { join: 'round', cap: 'round' } as const;

function plate(g: Graphics, points: number[], fill = INK, line = CREAM, width = 9): void {
  g.poly(points).stroke({ width: width * 2, color: line, ...ROUND });
  g.poly(points).fill(fill);
}

/** Jagged lines, more with every step of damage. In body space, over the armour. */
const CRACKS: readonly (readonly number[])[] = [
  [-66, -92, -50, -66, -62, -44, -44, -22], [-50, -66, -30, -60, -20, -44],
  [40, -88, 32, -62, 50, -44, 38, -20], [50, -44, 72, -40],
  [-70, 14, -48, 22, -52, 44, -30, 60], [-48, 22, -28, 16],
  [20, 62, 34, 42, 58, 46, 74, 22], [34, 42, 26, 26], [-8, -98, 4, -76, -8, -60],
];

/**
 * The boss. Drawn for a radius of 100 facing right. Its fists hang low and lead every charge, the
 * core in its chest burns hotter by phase, and armour falls away as the fight goes on.
 */
export class WardenView extends Container {
  private readonly backArm = new Graphics();
  private readonly frontArm = new Graphics();
  private readonly legs = [new Graphics(), new Graphics()];
  private readonly torso = new Graphics();
  private readonly pauldrons = [new Graphics(), new Graphics()];
  private readonly heart = new Graphics();
  private readonly cracks = new Graphics();
  private readonly head = new Graphics();
  private readonly face = new Graphics();
  private readonly flashView = new Graphics();
  private readonly figure = new Container();
  private shownCracks = -1;
  private shownPhase = -1;
  private shownFace = '';
  private stride = 0;
  private flash = 0;
  private lean = 0;
  private reach = 0;

  constructor() {
    super();
    for (const leg of this.legs) {
      plate(leg, [-26, -14, 26, -14, 32, 34, -30, 34]);
      leg.rect(-24, 16, 50, 7).fill(PLATE_LIGHT);
    }
    for (const arm of [this.backArm, this.frontArm]) {
      arm.moveTo(0, 0).lineTo(16, 46).stroke({ width: 54, color: CREAM, cap: 'round' });
      arm.moveTo(0, 0).lineTo(16, 46).stroke({ width: 38, color: INK, cap: 'round' });
      plate(arm, [-22, 44, 44, 38, 60, 60, 56, 100, 30, 116, -20, 110, -32, 78]);
      arm.poly([-12, 54, 38, 49, 46, 62, -20, 68]).fill(PLATE);
      for (const x of [-2, 16, 34]) arm.rect(x, 90, 5, 20);
      arm.fill(CREAM);
    }
    this.backArm.tint = 0xb0a8c8;
    plate(this.torso, [-92, -58, -40, -98, 44, -98, 92, -56, 74, 34, 44, 74, -46, 74, -78, 34]);
    this.torso.poly([-74, -52, -34, -82, -30, 58, -40, 60, -64, 30]).poly([74, -50, 38, -82, 32, 58, 36, 60, 60, 30]).fill(PLATE);
    this.torso.rect(-44, 60, 88, 7).fill(PLATE_LIGHT);
    // Horned helmet, low between the shoulders.
    for (const side of [-1, 1]) {
      const horn = [side * 26, -120, side * 62, -134, side * 84, -186, side * 40, -158, side * 14, -140];
      plate(this.head, horn, side > 0 ? CREAM : mix(CREAM, INK, 0.2), INK, 6);
    }
    plate(this.head, [-40, -78, -46, -124, -20, -150, 26, -150, 52, -122, 48, -78, 20, -64, -14, -64]);
    this.head.poly([-4, -150, 10, -150, 14, -118, 0, -118]).fill(PLATE_LIGHT);
    this.pauldrons.forEach((pauldron, index) => {
      const side = index ? 1 : -1;
      plate(pauldron, [side * 48, -66, side * 58, -112, side * 98, -126, side * 134, -92, side * 138, -44, side * 104, -30], PLATE);
      plate(pauldron, [side * 92, -120, side * 112, -164, side * 122, -100], CREAM, INK, 5);
      pauldron.circle(side * 80, -80, 6).circle(side * 112, -62, 6).fill(CREAM);
    });
    this.flashView.poly([-140, -40, -98, -130, -40, -150, 44, -150, 100, -130, 142, -40, 80, 80, -80, 80]).fill(WHITE);
    this.figure.addChild(
      this.backArm, ...this.legs, this.torso, this.heart, this.cracks, this.head, this.face, ...this.pauldrons, this.frontArm, this.flashView,
    );
    this.addChild(this.figure);
  }

  override destroy(options?: DestroyOptions): void {
    const opts: DestroyOptions = options === undefined
      ? { children: true }
      : typeof options === 'boolean'
        ? options
        : { children: true, ...options };
    super.destroy(opts);
  }

  hit(amount: number): void { this.flash = Math.max(this.flash, amount); }

  animate(body: Readonly<Body>, { dt, time, player, lively }: BodyFrame, bossPhase: number): void {
    const { phase, phaseProgress, facing } = body;
    const hurt = 1 - clamp01(body.health / body.maxHealth);
    this.figure.scale.x = facing < 0 ? -1 : 1;
    this.flash = Math.max(0, this.flash - dt * 6);
    this.flashView.visible = this.flash > 0.05;
    this.flashView.alpha = this.flash * 0.75;

    const windup = phase === 'windup' ? phaseProgress : 0;
    const charge = phase === 'charge' ? 1 : 0;
    this.lean = approach(this.lean, charge ? 0.3 : phase === 'stunned' ? -0.12 : -0.2 * windup, 14, dt);
    this.reach = approach(this.reach, charge ? 1 : -0.9 * windup, charge ? 22 : 10, dt);
    const tremble = lively ? windup * 3 : 0;
    this.figure.rotation = this.lean * (facing < 0 ? -1 : 1);
    this.figure.position.set(Math.sin(time * 71) * tremble, Math.cos(time * 63) * tremble);

    this.stride += body.velocity.x * facing * dt * 0.016;
    this.legs.forEach((leg, index) => {
      const step = this.stride * 2 + index * Math.PI;
      leg.position.set((index ? 34 : -34) + Math.cos(step) * 16, 66 + Math.min(0, Math.sin(step)) * 14);
    });
    const breathe = Math.sin(time * 2.2) * 2;
    this.head.y = this.face.y = breathe + (phase === 'stunned' ? 12 : 0);
    this.head.rotation = this.face.rotation = phase === 'stunned' ? Math.sin(time * 5) * 0.08 : 0;
    // Fists swing back in the windup and lead the charge.
    this.frontArm.position.set(88 + this.reach * 26, -52 + breathe);
    this.frontArm.rotation = -this.reach * 1.25 + Math.sin(this.stride) * 0.1;
    this.backArm.position.set(-84 + this.reach * 40, -50 + breathe);
    this.backArm.rotation = -this.reach * 1.1 + 0.25 - Math.sin(this.stride) * 0.1;

    this.drawHeart(time, bossPhase, windup + charge, lively);
    this.drawFace(phase, (player.x - body.position.x) * facing > 0);
    const steps = Math.min(CRACKS.length, Math.ceil(hurt * (CRACKS.length + 1)));
    if (steps !== this.shownCracks) this.drawCracks(steps);
    if (bossPhase !== this.shownPhase) {
      this.shownPhase = bossPhase;
      // Loses the far shoulder first, then the near one.
      this.pauldrons[0].visible = bossPhase < 2;
      this.pauldrons[1].visible = bossPhase < 3;
    }
  }

  private drawHeart(time: number, bossPhase: number, anger: number, lively: boolean): void {
    const pace = 3 + bossPhase * 2 + anger * 8;
    const beat = lively ? Math.max(0, Math.sin(time * pace)) ** 3 : 0.5;
    const hot = clamp01((bossPhase - 1) * 0.35 + anger);
    const color = mix(HEART, RED, hot);
    this.heart.clear();
    this.heart.circle(0, -8, 52 + beat * 10).fill({ color, alpha: 0.28 });
    this.heart.circle(0, -8, 34).fill(INK).circle(0, -8, 27).fill(color).circle(0, -8, 14 + beat * 6).fill(WHITE);
    for (let i = 0; i < 3; i += 1) {
      const angle = time * (0.8 + bossPhase * 0.6) + i * Math.PI * 2 / 3;
      this.heart.moveTo(Math.cos(angle) * 34, -8 + Math.sin(angle) * 34).lineTo(Math.cos(angle) * 18, -8 + Math.sin(angle) * 18);
    }
    this.heart.stroke({ width: 9, color: INK });
  }

  private drawFace(phase: Body['phase'], ahead: boolean): void {
    const key = `${phase}:${ahead}`;
    if (key === this.shownFace) return;
    this.shownFace = key;
    const g = this.face.clear();
    if (phase === 'stunned') {
      for (const x of [-12, 26]) g.moveTo(x - 9, -118).lineTo(x + 9, -100).moveTo(x + 9, -118).lineTo(x - 9, -100);
      g.stroke({ width: 7, color: WHITE, cap: 'round' });
      return;
    }
    const color = phase === 'idle' ? WHITE : RED;
    g.poly([-24, -120, 6, -108, 4, -98, -20, -102]).poly([46, -120, 16, -108, 18, -98, 42, -102]).fill(color);
    g.circle(ahead ? -4 : -14, -106, 3.5).circle(ahead ? 34 : 24, -106, 3.5).fill(INK);
    for (let i = 0; i < 4; i += 1) g.rect(-10 + i * 12, -88, 6, 14);
    g.fill(phase === 'idle' ? PLATE_LIGHT : RED);
  }

  private drawCracks(steps: number): void {
    this.shownCracks = steps;
    const g = this.cracks.clear();
    for (const [width, color] of [[9, RED], [4, 0xffe0c8]]) {
      for (const crack of CRACKS.slice(0, steps)) {
        for (let i = 0; i < crack.length; i += 2) {
          if (i === 0) g.moveTo(crack[0], crack[1]);
          else g.lineTo(crack[i], crack[i + 1]);
        }
      }
      if (steps > 0) g.stroke({ width, color, ...ROUND });
    }
  }
}
