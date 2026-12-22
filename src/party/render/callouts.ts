import type { Vec2 } from '@hookblast/physics';
import { Container, Text } from 'pixi.js';
import { WIDTH } from '../sim/types';
import { INK, WHITE } from './style';

export const FONT = 'Fredoka';

export const words = {
  blast: ['SPLASH!', 'KABOOSH!', 'BYE-BYE!', 'YEETED!', 'SENT IT!', 'SPLOOSH!'],
  hook: ['HOOKED!', 'YOINK!', 'GONE FISHING!', 'COME HERE!', 'REELED IN!'],
  floor: ['MIND THE GAP!', 'WHERE FLOOR?', 'TRAPDOOR!', 'NO FLOOR 4 U!'],
  slip: ['OOPS!', 'BUTTERFEET!', 'NOBODY SAW!', 'WHOOPSIE!', 'SELF-OWN!'],
  tide: ['GLUB GLUB!', 'SOGGY!', 'BATH TIME!', 'TIDE TAX!'],
  save: ['SAVE!', 'PHEW!', 'NOT TODAY!', 'STILL DRY!'],
  smash: ['SMASH!', 'BOOM!', 'SPIKED!'],
  hit: ['BONK!', 'POW!', 'WHAM!', 'BOING!'],
  rising: ['WATER RISING!'],
};

/** Never the same word twice in a row for the same thing. */
export function createPicker(random: () => number = Math.random) {
  const last = new Map<string, string>();
  return (list: keyof typeof words): string => {
    const options = words[list].length > 1 ? words[list].filter(w => w !== last.get(list)) : words[list];
    const word = options[Math.floor(random() * options.length)];
    last.set(list, word);
    return word;
  };
}

export interface Pose { scale: number; rise: number; alpha: number }

/** Pops in past full size, holds, then lifts away. `t` runs 0–1 over the callout's life. */
export function calloutPose(t: number): Pose {
  const enter = Math.min(1, t / 0.16);
  const leave = Math.max(0, (t - 0.78) / 0.22);
  const back = enter - 1;
  return { scale: 1 + 2.7 * back ** 3 + 1.7 * back ** 2, rise: 10 * t + 26 * leave * leave, alpha: 1 - leave };
}

interface Live { text: Text; x: number; y: number; age: number; life: number; size: number; tilt: number }

const LIMIT = 7;
/** The line under a headline: always straight, and free to sit close to it. */
const SMALL = 25;

export class Callouts {
  readonly view = new Container();
  readonly pick = createPicker();
  private live: Live[] = [];
  /** Text is slow to rasterise, so each phrase keeps its picture for reuse. */
  private readonly spare = new Map<string, Text[]>();

  show(message: string, at: Vec2, color: number, size: number, life: number): void {
    if (this.live.length >= LIMIT) this.retire(this.live.shift()!);
    const text = this.spare.get(message)?.pop() ?? this.make(message);
    text.tint = color;
    text.visible = true;
    this.view.addChild(text);
    const half = text.width / text.scale.x * size / 128;
    let y = Math.max(74, at.y);
    // Stack instead of overlapping when several happen in one place.
    for (const other of this.live) {
      if (other.size > SMALL && Math.abs(other.x - at.x) < 190 && Math.abs(other.y - y) < 40) y = Math.max(74, other.y - 44);
    }
    const x = Math.max(half + 16, Math.min(WIDTH - half - 16, at.x));
    this.live.push({ text, x, y, age: 0, life, size, tilt: size > SMALL ? Math.random() * 0.16 - 0.08 : 0 });
    this.place(this.live[this.live.length - 1]);
  }

  advance(dt: number): void {
    this.live = this.live.filter(c => {
      c.age += dt;
      if (c.age >= c.life) {
        this.retire(c);
        return false;
      }
      this.place(c);
      return true;
    });
  }

  clear(): void {
    this.live.forEach(c => this.retire(c));
    this.live = [];
  }

  private place({ text, x, y, age, life, size, tilt }: Live): void {
    const pose = calloutPose(age / life);
    text.position.set(x, y - pose.rise);
    text.scale.set(Math.max(0.01, pose.scale * size / 64));
    text.rotation = tilt;
    text.alpha = pose.alpha;
  }

  private retire({ text }: Live): void {
    text.visible = false;
    const list = this.spare.get(text.text);
    if (list) list.push(text);
    else this.spare.set(text.text, [text]);
  }

  private make(message: string): Text {
    const text = new Text({
      text: message,
      style: {
        fontFamily: FONT, fontWeight: '700', fontSize: 64, fill: WHITE, padding: 8,
        stroke: { color: INK, width: 14, join: 'round' },
      },
    });
    text.anchor.set(0.5);
    return text;
  }
}
