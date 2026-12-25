import type { Vec2 } from '@hookblast/physics';
import { Container, Text } from 'pixi.js';
import { ART } from './frame';
import type { Frame } from './camera/view';
import { INK, WHITE } from './style';

export const FONT = 'Fredoka';

export const words = {
  blast: ['SPLASH!', 'KABOOSH!', 'BYE-BYE!', 'YEETED!', 'SENT IT!', 'SPLOOSH!'],
  hook: ['HOOKED!', 'YOINK!', 'GONE FISHING!', 'COME HERE!', 'REELED IN!'],
  floor: ['MIND THE GAP!', 'WHERE FLOOR?', 'TRAPDOOR!', 'NO FLOOR 4 U!'],
  slip: ['OOPS!', 'BUTTERFEET!', 'NOBODY SAW!', 'WHOOPSIE!', 'SELF-OWN!'],
  tide: ['GLUB GLUB!', 'SOGGY!', 'BATH TIME!', 'TIDE TAX!'],
  cut: ['SLICED!', 'HALVED!', 'JELLY SPLIT!', 'TWO FOR ONE!'],
  burst: ['POPPED!', 'DIRECT HIT!', 'BULLSEYE!', 'SPLAT!'],
  crush: ['TIMBER!', 'SQUASHED!', 'FLAT AS A PANCAKE!'],
  slash: ['CHOP CHOP!', 'SNICKER-SNACK!', 'UP CLOSE!', 'EN GARDE!'],
  parry: ['RETURN TO SENDER!', 'NO THANKS!', 'REFUNDED!'],
  bank: ['BANK SHOT!', 'OFF THE WALL!', 'ALL ANGLES!'],
  curve: ['CURVEBALL!', 'ROUND THE BEND!', 'BENT IT!'],
  orbit: ['BUZZSAW!', 'LAWNMOWER!', 'BLENDED!'],
  back: ['IT CAME BACK!', 'BEHIND YOU!', 'RETURN TICKET!'],
  save: ['SAVE!', 'PHEW!', 'NOT TODAY!', 'STILL DRY!'],
  smash: ['SMASH!', 'BOOM!', 'SPIKED!'],
  body: ['STRIKE!', 'BOWLED OVER!', 'DOMINO!', 'BODY SLAM!', 'INCOMING!'],
  hit: ['BONK!', 'POW!', 'WHAM!', 'BOING!'],
  caught: ['CAUGHT!', 'GOTCHA!', 'BAGGED!', 'NABBED!'],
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

export interface Callout {
  word: string;
  /** A smaller line under the word. */
  line?: string;
  at: Vec2;
  color: number;
  size: number;
  life: number;
  /** 0 may be dropped when the place is busy or out of view, 2 always shows and clears lesser ones out of its way. */
  rank: 0 | 1 | 2;
}

export interface Box { x: number; y: number; w: number; h: number }

const overlap = (a: Box, b: Box): number =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** Steps away from where a word wants to be, nearest first: up is best, sideways next. */
const SPOTS = [[0, 0], [0, -1], [-0.7, -0.5], [0.7, -0.5], [0, -2], [-1.1, 0], [1.1, 0], [-0.9, -1.6], [0.9, -1.6], [0, 2.4], [0, -3.2]] as const;

/**
 * The nearest place for a word of this size that covers nobody and no other word. `clear` says whether
 * it found one; otherwise it is the least bad place.
 */
export function findSpot(want: Box, busy: readonly Box[], edges: Frame): { x: number; y: number; clear: boolean } {
  let best = { x: want.x, y: want.y, covered: Infinity };
  for (const [stepX, stepY] of SPOTS) {
    const x = Math.max(edges.left, Math.min(edges.right - want.w, want.x + stepX * want.w));
    const y = Math.max(edges.top, Math.min(edges.bottom - want.h, want.y + stepY * want.h));
    const covered = busy.reduce((sum, box) => sum + overlap({ ...want, x, y }, box), 0);
    if (covered < best.covered) best = { x, y, covered };
    if (covered === 0) break;
  }
  return { x: best.x, y: best.y, clear: best.covered < want.w * want.h * 0.04 };
}

interface Live { word: Text; line?: Text; box: Box; age: number; life: number; size: number; tilt: number; rank: number }

const LIMIT = 4;
/** Words start up to this far above what they are about. */
const ABOVE = 110;
const LINE = 16 * ART;
/** Words start below the score. */
const SCORES = 84 * ART;
/** A gummy with its ears and name tag, around its position. */
const GUMMY = { x: -32, y: -56, w: 64, h: 72 };

export class Callouts {
  readonly view = new Container();
  readonly pick = createPicker();
  private live: Live[] = [];
  /** Text is slow to rasterise, so each phrase keeps its picture for reuse. */
  private readonly spare = new Map<string, Text[]>();

  /** Words stay inside `sight`, also while it moves. */
  constructor(private readonly sight: Readonly<Frame>) {}

  /** `around` is everyone it must not cover. */
  show({ word: message, line: small, at, color, size, life, rank }: Callout, around: readonly Vec2[]): void {
    const tall = size * ART * 0.58;
    const word = this.take(message);
    const line = small === undefined ? undefined : this.take(small);
    const width = (text: Text, high: number) => text.width / text.scale.x * high / 64;
    const w = Math.max(width(word, tall), line ? width(line, LINE) : 0) + 8;
    const h = tall * 1.25 + (line ? LINE * 1.3 : 0);
    const people = around.map(({ x, y }) => ({ ...GUMMY, x: x + GUMMY.x, y: y + GUMMY.y }));
    const others = this.live.filter(other => other.rank >= rank).map(({ box }) => box);
    const spot = findSpot({ x: at.x - w / 2, y: at.y - h / 2, w, h }, [...people, ...others], this.edges);
    const { left, top, right, bottom } = this.sight;
    const unseen = at.x < left || at.x > right || at.y < top - ABOVE || at.y > bottom;
    if (rank === 0 && (unseen || !spot.clear || this.live.length >= LIMIT)) {
      for (const text of [word, line]) if (text) this.store(text);
      return;
    }
    const box = { x: spot.x, y: spot.y, w, h };
    this.live = this.live.filter(other => {
      const stays = other.rank >= rank || overlap(other.box, box) === 0;
      if (!stays) this.retire(other);
      return stays;
    });
    word.tint = color;
    if (line) line.tint = WHITE;
    for (const text of [word, line]) if (text) this.view.addChild(text).visible = true;
    const callout: Live = {
      word, line, box, age: 0, life, size: tall, rank, tilt: line ? 0 : Math.random() * 0.16 - 0.08,
    };
    this.live.push(callout);
    this.place(callout);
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

  /** Clear of the score, and of the sides of the window. */
  private get edges(): Frame {
    const { left, top, right, bottom } = this.sight;
    return { left: left + 12, top: top + SCORES, right: right - 12, bottom };
  }

  private place({ word, line, box, age, life, size, tilt }: Live): void {
    const pose = calloutPose(age / life);
    const { left, top, right, bottom } = this.edges;
    const x = Math.max(left, Math.min(right - box.w, box.x)) + box.w / 2;
    const y = Math.max(top, Math.min(bottom - box.h, box.y)) + size * 0.62;
    word.position.set(x, y - pose.rise);
    word.scale.set(Math.max(0.01, pose.scale * size / 64));
    word.rotation = tilt;
    word.alpha = pose.alpha;
    if (!line) return;
    line.position.set(x, y - pose.rise + size * 0.6 + LINE * 0.6);
    line.scale.set(Math.max(0.01, pose.scale * LINE / 64));
    line.alpha = pose.alpha;
  }

  private retire({ word, line }: Live): void {
    this.store(word);
    if (line) this.store(line);
  }

  private take(message: string): Text {
    return this.spare.get(message)?.pop() ?? this.make(message);
  }

  private store(text: Text): void {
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
