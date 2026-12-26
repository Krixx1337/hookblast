import type { Vec2 } from '@hookblast/physics';
import type { Breaks } from '../../render/materials';
import { spellKind } from '../../render/spells';
import type { Block, Round, RoundEvent, Seat } from '../../sim/types';
import type { Sound } from './synth';

/** Recordings in `/audio/`, and how many takes there are. Layered under the synths for weight. */
export const TAKES = { explosion: 3, 'player-hit': 3 } as const;
export type Take = keyof typeof TAKES;

export interface Cue {
  sound: Sound | Take;
  volume: number;
  rate: number;
  /** Where it is heard, −1 to 1. */
  pan: number;
  /** When too much happens at once, lower ones go first. */
  priority: number;
  /** Starts this many seconds late. */
  delay: number;
  /** Fewest seconds between two of these. */
  gap: number;
}

export interface Listeners {
  /** By seat. What happens to people matters more than what happens to bots. */
  human: readonly boolean[];
  /** By seat: how high each gummy squeaks. */
  voice: readonly number[];
  /** From where to where the screen goes, in the world: what you see on the left is heard on the left. */
  sight: { left: number; right: number };
  /** What a block sounds like as it breaks, which depends on the map. */
  breaks(block: Block): Breaks;
}

const share = (value: number, low: number, high: number): number => Math.max(0, Math.min(1, (value - low) / (high - low)));

/** From one side of the screen to the other, −0.65 to 0.65. */
const panOf = (x: number, { left, right }: Listeners['sight']): number => share(x, left, right) * 1.3 - 0.65;

type Loose = Partial<Omit<Cue, 'sound'>>;

/** What one event sounds like. */
export function cuesFor(event: RoundEvent, round: Round, { human, voice, sight, breaks }: Listeners): Cue[] {
  /** 1 with a person involved, less for bots among themselves. */
  const closeness = (...seats: (Seat | undefined)[]): number => (seats.some((seat) => seat !== undefined && human[seat]) ? 1 : 0.55);
  const place = (seat: Seat): Vec2 => round.players[seat].position;
  const cue = (sound: Cue['sound'], volume: number, at: Vec2 | undefined, more: Loose = {}): Cue => ({
    sound, volume, rate: 1, pan: at ? panOf(at.x, sight) : 0, priority: 1, delay: 0, gap: 0.04, ...more,
  });
  const say = (sound: Sound, seat: Seat, volume: number, more: Loose = {}): Cue =>
    cue(sound, volume * closeness(seat), place(seat), { rate: voice[seat], priority: 2, ...more });

  switch (event.type) {
    case 'jump': return [cue(event.air ? 'flip' : 'jump', 0.2 * closeness(event.seat), place(event.seat), { priority: 0, rate: 0.6 + voice[event.seat] * 0.4 })];
    case 'land': {
      const force = share(event.speed, 260, 1400);
      return force > 0 ? [cue('land', (0.1 + 0.3 * force) * closeness(event.seat), place(event.seat), { priority: 0, rate: 1.2 - force * 0.4 })] : [];
    }
    case 'fire': {
      const near = closeness(event.seat);
      if (event.weapon === 'hammer') return [cue('whoosh', 0.62 * near, event.position, { priority: 2, rate: 1.25 })];
      if (event.weapon === 'boomerang') {
        const { charge = 0 } = event;
        return [cue('whirl', (0.4 + 0.4 * charge) * near, event.position, { priority: 2, rate: 1.35 - 0.4 * charge })];
      }
      // The beam has its own.
      if (event.weapon === 'laser') return [];
      if (event.weapon === 'spear') {
        const { charge = 0 } = event;
        return [
          cue('swish', (0.4 + 0.3 * charge) * near, event.position, { priority: 2, rate: 1 - 0.35 * charge }),
          ...(charge > 0.5 ? [cue('whoosh', 0.5 * charge * near, event.position, { priority: 2, rate: 0.8 })] : []),
        ];
      }
      return round.players[event.seat].out
        ? [cue('squeak', 0.24 * near, event.position, { rate: 1.3 })]
        : [cue('pop', 0.42 * near, event.position)];
    }
    case 'hook': {
      const near = closeness(event.seat);
      if (event.action === 'launch') return [cue('zip', 0.16 * near, event.position, { priority: 0 })];
      if (event.action === 'attach') return [cue('suction', 0.4 * near, event.position)];
      return [];
    }
    case 'grab': return [
      cue('squeak', 0.5 * closeness(event.seat, event.victim), place(event.victim), { priority: 2 }),
      say('yelp', event.victim, 0.34, { delay: 0.06, gap: 0.2 }),
    ];
    case 'fling': {
      const force = share(event.speed, 350, 1500);
      if (force === 0) return [];
      return [
        cue('whistle', (0.14 + 0.24 * force) * closeness(event.seat, event.victim), place(event.victim), { rate: 1.25 - 0.4 * force, priority: 2 }),
        ...(force > 0.45 ? [say('wail', event.victim, 0.4, { delay: 0.08, gap: 0.6 })] : []),
      ];
    }
    case 'blast': {
      if (event.weapon === 'balloon') return [cue('splat', 0.42, event.position, { rate: 1.1 })];
      const near = 0.7 + 0.3 * closeness(event.owner);
      return [
        cue('boom', 0.62 * near, event.position, { priority: 2, gap: 0.05 }),
        cue('explosion', 0.2 * near, event.position, { rate: 1.2, gap: 0.05 }),
      ];
    }
    case 'hit': {
      const force = share(event.power, 120, 1100);
      const near = closeness(event.seat, event.by);
      if (event.weapon === 'balloon') return [cue('bonk', 0.3 * near, place(event.seat), { rate: 1.3 })];
      if (event.weapon === 'body') return [
        cue('strike', (0.45 + 0.35 * force) * near, place(event.seat), { rate: 1.1 - 0.2 * force, priority: 3, gap: 0.12 }),
        say('yelp', event.seat, 0.4, { delay: 0.06, gap: 0.35 }),
      ];
      if (event.weapon === 'hammer') return [
        cue('strike', 0.85 * near, place(event.seat), { rate: 0.85, priority: 3, gap: 0.08 }),
        cue('bonk', 0.65 * near, place(event.seat), { rate: 0.78, priority: 3, gap: 0.08 }),
        cue('player-hit', 0.32 * near, place(event.seat), { rate: 0.8 }),
        ...(event.by !== event.seat ? [say('wail', event.seat, 0.5, { delay: 0.05, gap: 0.35 })] : []),
      ];
      return [
        cue(force > 0.5 ? 'slap' : 'bonk', (0.25 + 0.5 * force) * near, place(event.seat), { rate: 1.25 - 0.45 * force, priority: 2 + force }),
        ...(force > 0.5 ? [cue('player-hit', 0.24 * near, place(event.seat), { rate: 0.9 })] : []),
        ...(event.weapon === 'spear' && force > 0.65 ? [cue('thud', 0.6 * force * near, place(event.seat), { priority: 3, rate: 0.75, gap: 0.06 })] : []),
        ...(event.by !== event.seat && force > 0.25 ? [say(force > 0.75 ? 'wail' : 'yelp', event.seat, 0.3 + 0.2 * force, { delay: 0.05, gap: 0.35 })] : []),
      ];
    }
    case 'break': {
      const weight = share(event.blocks.length, 0, 8);
      // A floor that falls by itself goes tile after tile, so each one is softer.
      const loud = event.by === undefined ? 0.6 : 1;
      // One sound for the lot, also where two materials go at once.
      const first = round.blocks.find(({ id }) => id === event.blocks[0]);
      if (!first) return [];
      const { sound, volume, rate } = breaks(first);
      return [cue(sound, (0.25 + 0.3 * weight) * loud * volume, event.position, { rate: (1.15 - 0.35 * weight) * rate, gap: event.by === undefined ? 0.09 : 0.05 })];
    }
    case 'boomerang': {
      const near = closeness(event.seat);
      switch (event.action) {
        case 'catch': return [cue('snatch', 0.6 * near, event.position, { priority: 2 })];
        case 'pickup': return [cue('snatch', 0.36 * near, event.position, { rate: 0.85 })];
        case 'recall': return [cue('fetch', 0.26 * near, place(event.seat), { rate: 0.8 + 0.2 * voice[event.seat], gap: 0.12 })];
        case 'bounce': return [cue('tock', 0.34 * near, event.position, { gap: 0.06 })];
        case 'drop': return [cue('tock', 0.4 * near, event.position, { rate: 0.68, gap: 0.06 })];
        case 'clash': return [cue('clang', 0.5, event.position, { priority: 3, gap: 0.1 })];
        case 'lost': return [cue('plop', 0.4 * near, event.position)];
        case 'parry': return [
          cue('parry', 0.45 + 0.25 * near, event.position, { priority: 4, gap: 0.08 }),
          cue('whirl', 0.4 * near, event.position, { priority: 2, rate: 1.3, delay: 0.09 }),
        ];
        case 'orbit': return [cue('whirl', 0.34 * near, event.position, { rate: 1.6 })];
        case 'fling': return [cue('whirl', 0.72 * near, event.position, { priority: 2, rate: 0.85 })];
        case 'stray': return [cue('tock', 0.24 * near, event.position, { priority: 0, rate: 0.45 })];
        case 'steal': return [cue('snatch', 0.6 * near, event.position, { priority: 2, rate: 1.25 }), say('giggle', event.seat, 0.4, { delay: 0.1 })];
      }
    }
    case 'crack': {
      const weight = share(event.blocks.length, 0, 8);
      return [cue('crack', 0.3 + 0.2 * weight, event.position, { rate: 1.1 - 0.2 * weight, gap: 0.06 })];
    }
    case 'crumble': {
      // One rattle for the lot, however many start to shake.
      const first = round.blocks.find(({ id }) => id === event.blocks[0]);
      return [cue('rattle', 0.26, first, { priority: 2, gap: 0.35 })];
    }
    case 'regrow': {
      // One soft pop for the lot.
      const first = round.blocks.find(({ id }) => id === event.blocks[0]);
      return [cue('plop', 0.16, first, { priority: 0, rate: 1.5, gap: 0.35 })];
    }
    case 'bounce': {
      const force = share(event.strength, 100, 1200);
      return [cue('boing', 0.22 + 0.3 * force, event.position, { rate: 1.25 - 0.35 * force, gap: 0.07 })];
    }
    case 'geyser': {
      const geyser = round.geysers.find(({ id }) => id === event.id);
      const at = geyser && { x: geyser.x, y: geyser.y };
      return [event.phase === 'warning' ? cue('gurgle', 0.36, at, { priority: 2 }) : cue('whoosh', 0.62, at, { priority: 2 })];
    }
    case 'crate': {
      if (event.action === 'drop') return [cue('jingle', 0.34, event.position, { priority: 2 })];
      if (event.action === 'land') return [cue('thud', 0.4, event.position)];
      return [cue('plop', 0.35, event.position)];
    }
    case 'slash': return [cue('swish', 0.42 * closeness(event.seat), event.position, { priority: 2 })];
    case 'timber': {
      if (event.phase === 'creak') return [cue('creak', 0.62, event.position, { priority: 3, gap: 0.2 })];
      if (event.phase === 'fall') return [cue('whoosh', 0.42, event.position, { priority: 2, rate: 0.7, gap: 0.2 })];
      return [cue('crash', 0.85, event.position, { priority: 4, gap: 0.12 })];
    }
    case 'pickup': return [cue(event.mod ? 'special' : 'treasure', 0.5 * closeness(event.seat), place(event.seat), { priority: 2 })];
    case 'splash': {
      const { seat, by } = event;
      const loud = 0.55 + 0.35 * closeness(seat, by);
      return [
        // Sliced in the air, the halves only reach the water a moment later.
        ...(event.how === 'cut'
          ? [cue('slice', loud, event.position, { priority: 4, gap: 0 }), cue('plop', 0.45, event.position, { priority: 3, delay: 0.85, gap: 0 })]
          : event.how === 'burst'
          ? [cue('pop', loud, event.position, { priority: 4, gap: 0, rate: 0.7 }), cue('splat', loud * 0.8, event.position, { priority: 4, gap: 0 })]
          // Flat first, and in the water once it has peeled off.
          : event.how === 'crush'
          ? [cue('splat', loud, event.position, { priority: 4, gap: 0, rate: 0.75 }), cue('plop', 0.45, event.position, { priority: 3, delay: 1.25, gap: 0 })]
          : [cue('splash', loud, event.position, { priority: 4, gap: 0 })]),
        ...(by !== undefined && by !== seat ? [say('giggle', by, 0.5, { delay: 0.3, priority: 3 })] : []),
        // The duck.
        ...(round.players[seat].out?.back === undefined ? [say('quack', seat, 0.4, { delay: 0.65, priority: 3, rate: 0.7 + voice[seat] * 0.3 })] : []),
      ];
    }
    case 'save': return [
      cue('save', 0.34 * closeness(event.seat), place(event.seat), { priority: 2 }),
      say('phew', event.seat, 0.4, { delay: 0.12 }),
    ];
    case 'tide': return [event.phase === 'warning' ? cue('horn', 0.5, undefined, { priority: 4 }) : cue(event.frost ? 'freeze' : 'gurgle', 0.6, undefined, { priority: 3, rate: 0.7 })];
    case 'spell': {
      if (event.phase === 'warning') return [cue('horn', 0.4, undefined, { priority: 4, rate: 1.35 })];
      // Up as it comes and down as it goes. Heavy is the other way around.
      const up = (event.phase === 'start') === (spellKind(round) !== 'heavy');
      return [cue(up ? 'floaty' : 'sinking', 0.5, undefined, { priority: 4 })];
    }
    case 'tag': return event.by !== undefined && human[event.by] && !human[event.seat]
      ? [
          cue('swish', 0.6, event.position, { priority: 3, rate: 0.8 }),
          cue('treasure', 0.55, event.position, { priority: 4, rate: 1.25, gap: 0.08 }),
          say('giggle', event.by, 0.5, { delay: 0.2, priority: 3 }),
        ]
      : human[event.seat]
      ? [
          cue('horn', 0.45, event.position, { priority: 4, rate: 1.45, gap: 0.08 }),
          cue('smash', 0.7, event.position, { priority: 3, rate: 1.15 }),
          say('yelp', event.seat, 0.55, { delay: 0.04, gap: 0.2 }),
        ]
      : [cue('bop', 0.45, event.position, { priority: 2, rate: 1.1 })];
    case 'touch': {
      const force = share(event.power, 200, 1200);
      // The football has none.
      const { heat = 0.5 } = event;
      return event.smash
        // In a hot rally it cracks higher and louder, and the hottest one booms.
        ? [
            cue('smash', 0.6 + 0.3 * heat, event.position, { priority: 3, rate: 1.1 - force * 0.2 + heat * 0.3 }),
            ...(heat === 1 ? [cue('boom', 0.3, event.position, { priority: 3, rate: 1.2 })] : []),
          ]
        : [cue('bop', 0.35 + 0.25 * force, event.position, { priority: 2, rate: 1.1 - force * 0.15 })];
    }
    case 'ball-bounce': return [cue('bop', 0.14 + 0.3 * share(event.power, 80, 900), event.position, { rate: 0.85, gap: 0.06 })];
    case 'serve': return [cue('referee', 0.17, undefined, { priority: 2 })];
    case 'point': return [
      cue('referee', 0.2, undefined, { priority: 4, rate: 0.9 }),
      cue('thud', 0.6, event.position, { priority: 4 }),
      cue('point', 0.42, event.position, { delay: 0.1, priority: 4 }),
      cue('cheer', 0.3, undefined, { delay: 0.05, priority: 3 }),
    ];
    case 'bang': {
      const { force, position, thrown } = event;
      // One that trickled in only lets its air out.
      if (force < 0.15) return [cue('squeak', 0.4, position, { priority: 4, rate: 0.55 }), cue('pop', 0.3, position, { priority: 4, rate: 1.3 })];
      return [
        cue('pop', 0.75, position, { priority: 5, rate: 1.15 - 0.5 * force }),
        cue('boom', 0.35 + 0.45 * force, position, { priority: 5, rate: 1.25 - 0.45 * force }),
        ...(force > 0.5 ? [cue('explosion', 0.3 * force, position, { priority: 4, rate: 0.9 })] : []),
        ...thrown.filter(({ power }) => power > 450).map(({ seat }) => say('wail', seat, 0.4, { delay: 0.1, gap: 0.2 })),
      ];
    }
    case 'paint': return event.how === 'touch' ? []
      : [cue('splat', (0.16 + 0.24 * share(event.edges.length, 0, 14)) * closeness(event.seat), event.position, { rate: 1.15 - 0.3 * share(event.edges.length, 0, 14) })];
    case 'hurry': return [event.seconds > 3 || event.seconds === 0
      ? cue('horn', 0.5, undefined, { priority: 4 })
      : cue('bop', 0.5, undefined, { priority: 4, rate: 1.6 - event.seconds * 0.15 })];
    case 'beam': return [
      cue('zip', 0.55 * closeness(event.seat), event.points[0], { priority: 2, rate: 1.7 }),
      cue('cannon', 0.22 * closeness(event.seat), event.points[0], { priority: 1, rate: 2.2 }),
    ];
    case 'lodge': {
      const near = closeness(event.seat);
      const { charge } = event;
      if (event.victim === undefined) return [
        cue('tock', 0.4 * near, event.position, { rate: 0.8 - 0.25 * charge, gap: 0.06 }),
        ...(charge > 0.5 ? [cue('thud', 0.45 * charge * near, event.position, { priority: 2, rate: 0.75, gap: 0.06 })] : []),
      ];
      return [cue('thud', 0.7 * near, event.position, { priority: 3 }), cue('tock', 0.5 * near, event.position, { priority: 2, rate: 0.6 })];
    }
    case 'caught': return [
      cue('strike', 0.7 * closeness(event.seat, event.by), event.position, { priority: 4, rate: 1.2 }),
      cue('pop', 0.6 * closeness(event.seat, event.by), event.position, { priority: 3, rate: 0.8 }),
      say('yelp', event.seat, 0.45, { delay: 0.06, gap: 0.2 }),
      say('giggle', event.by, 0.4, { delay: 0.3 }),
    ];
    case 'freed': return [
      cue('boing', 0.45 * closeness(event.seat), event.position, { priority: 3, rate: 1.3 }),
      say('phew', event.seat, 0.4, { delay: 0.15 }),
    ];
    case 'freeze': return [cue('freeze', 0.6 * closeness(event.seat, event.by), event.position, { priority: 3, gap: 0.08 })];
    case 'smash': return [cue('shatter', 0.7 * closeness(event.seat), event.position, { priority: 4, gap: 0.08 })];
    case 'thaw': return [cue('shatter', 0.22 * closeness(event.seat), event.position, { rate: 1.35, gap: 0.08 })];
    case 'over': return [cue('cheer', 0.55, undefined, { delay: 0.1, priority: 5 })];
  }
}

/** How close a rival's boomerang has to fly to be heard, in world pixels. */
const EARSHOT = 230;

/** Once per step: the flutter of a boomerang that comes near a person. */
export function passing(round: Round, { human, sight }: Listeners): Cue[] {
  const { players, shots } = round;
  let nearest = EARSHOT;
  let at: Vec2 | undefined;
  for (const { kind, owner, sentBy = owner, position, resting, orbiting } of shots) {
    if (kind !== 'boomerang' || resting || orbiting) continue;
    for (const { seat, out, position: ear } of players) {
      if (!human[seat] || out || seat === sentBy) continue;
      const away = Math.hypot(position.x - ear.x, position.y - ear.y);
      if (away < nearest) [nearest, at] = [away, position];
    }
  }
  if (!at) return [];
  const close = 1 - nearest / EARSHOT;
  return [{ sound: 'flutter', volume: 0.12 + 0.34 * close, rate: 0.9 + 0.4 * close, pan: panOf(at.x, sight), priority: 1, delay: 0, gap: 0.11 }];
}

/** Ticks between two turns of a circling boomerang, and until it sounds its highest. */
const TURN = 9;
const FULL_SPEED = 100;

/** The whirr of boomerangs that circle their owners. It climbs for as long as somebody holds on. */
export class Whirrs {
  /** By boomerang: for how many ticks it has been circling. */
  private readonly spinning = new Map<number, number>();

  /** Once per step. */
  listen(round: Round, { human, sight }: Listeners): Cue[] {
    const { shots } = round;
    const cues: Cue[] = [];
    for (const id of this.spinning.keys()) if (!shots.some((shot) => shot.id === id && shot.orbiting)) this.spinning.delete(id);
    for (const { id, owner, position, orbiting } of shots) {
      if (!orbiting) continue;
      const ticks = this.spinning.get(id) ?? 0;
      this.spinning.set(id, ticks + 1);
      if (ticks % TURN) continue;
      const speed = Math.min(1, ticks / FULL_SPEED);
      cues.push({ sound: 'whirr', volume: (0.16 + 0.12 * speed) * (human[owner] ? 1 : 0.6), rate: 0.8 + 0.8 * speed, pan: panOf(position.x, sight), priority: 1, delay: 0, gap: 0.05 });
    }
    return cues;
  }
}

export interface Playing { priority: number; volume: number }

/** Which sound makes room for a new one: the least important, then the quietest. None if all matter more. */
export function makeRoom<T extends Playing>(playing: readonly T[], priority: number): T | undefined {
  let least: T | undefined;
  for (const voice of playing) {
    if (voice.priority > priority) continue;
    if (!least || voice.priority < least.priority || (voice.priority === least.priority && voice.volume < least.volume)) least = voice;
  }
  return least;
}
