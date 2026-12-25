import { effectOf } from '../sim/mods';
import { physicsAt } from '../sim/physics';
import { finalCatch, isGone } from '../sim/queries';
import { hasWeapon } from '../sim/rules';
import { middleOf } from '../sim/sides';
import type { Round, RoundEvent, Seat, Shot, WeaponId } from '../sim/types';

interface Moment {
  round: Round;
  /** Seats played by people. */
  people: readonly Seat[];
}

interface Hint {
  id: string;
  /** `<k jump>` becomes the player's own key. */
  text: string;
  when(moment: Moment): boolean;
  /** A requirement that must still hold while the hint is visible. */
  available?(moment: Moment): boolean;
  /** The player just did it, so there is nothing left to teach. */
  done?(event: RoundEvent, people: readonly Seat[]): boolean;
}

const by = (event: RoundEvent, people: readonly Seat[]): boolean => 'seat' in event && event.seat !== undefined && people.includes(event.seat);
const active = (round: Round, seat: Seat): boolean => !round.players[seat].out && !round.players[seat].caught;
const armed = (round: Round, seat: Seat): boolean => active(round, seat) && hasWeapon(round, seat);
const using = ({ round, people }: Moment, weapon: WeaponId): boolean => people.some((seat) => armed(round, seat) && round.players[seat].weapon === weapon);

/** Someone who is still in and past the first seconds. */
const settled = (seconds: number) => ({ round, people }: Moment): boolean =>
  round.tick > round.startsAt + seconds * 60 && people.some((seat) => active(round, seat));

const layered = ({ round }: Moment): boolean => round.setup.arena === 'cake';

const holdingBoomerang = (round: Round, seat: Seat): boolean => active(round, seat) && round.players[seat].weapon === 'boomerang';
/** What happened to the boomerang of someone playing: true if any of theirs is out there like this. */
const thrown = ({ round, people }: Moment, like: (shot: Shot) => boolean): boolean =>
  people.some((seat) => holdingBoomerang(round, seat) && round.shots.some((shot) => shot.kind === 'boomerang' && shot.owner === seat && like(shot)));
const did = (event: RoundEvent, people: readonly Seat[], ...actions: string[]): boolean =>
  event.type === 'boomerang' && actions.includes(event.action) && by(event, people);
const throwing = (moment: Moment): boolean => using(moment, 'boomerang');

/** A rival's boomerang is in the air. */
const attacked = ({ round, people }: Moment): boolean =>
  round.shots.some(({ kind, owner, sentBy = owner, resting }) => kind === 'boomerang' && !resting && !people.includes(sentBy));

/** Standing somewhere below a floor that is still partly there. */
const fellAFloor = ({ players, blocks }: Round, seat: Seat): boolean => {
  const { out, grounded, position } = players[seat];
  return !out && grounded && blocks.some(({ kind, broken, y, height }) => kind === 'brittle' && !broken && y + height < position.y - 40);
};

/** Hits with what somebody playing holds freeze. */
const icy = ({ round, people }: Moment): boolean => {
  const { hurt, strike } = round.rules;
  return hurt && strike === 'throw' && people.some((seat) => armed(round, seat) && round.bomb?.holder !== seat && effectOf(round.players[seat].mod) === 'freeze');
};

const HINTS: readonly Hint[] = [
  {
    id: 'smash-ice', text: 'Frozen! Hit them again to launch them',
    when: ({ round, people }) => round.players.some(({ seat, ice, out }) => ice && !ice.smashed && !out && !people.includes(seat) && ice.by !== undefined && people.includes(ice.by)),
    done: (event, people) => event.type === 'smash' && people.includes(event.by),
  },
  {
    id: 'freeze', text: 'Hit someone with <k fire> to freeze them',
    when: settled(0.5),
    available: icy,
    done: (event, people) => event.type === 'freeze' && event.by !== undefined && people.includes(event.by),
  },
  {
    id: 'bomb', text: 'Hit someone with <k fire> to pass the bomb',
    when: ({ round, people }) => round.rules.hurt && round.rules.strike === 'throw' && people.some((seat) => round.bomb?.holder === seat && armed(round, seat)),
    done: (event, people) => event.type === 'tag' && event.by !== undefined && people.includes(event.by),
  },
  {
    id: 'run', text: 'Keep away from the bomb carrier',
    when: (moment) => {
      const { round, people } = moment;
      const { bomb } = round;
      return bomb !== undefined && settled(0.5)(moment) && people.some((seat) => seat !== bomb.holder && active(round, seat));
    },
  },
  {
    id: 'caught', text: 'You’re free when your captor gets caught',
    when: ({ round, people }) => people.some((seat) => round.players[seat].caught),
    available: ({ round }) => !finalCatch(round),
  },
  {
    id: 'laser', text: 'Lasers bounce off walls',
    when: settled(0.5),
    available: ({ round, people }) => people.some((seat) => {
      const { weapon, position, mod } = round.players[seat];
      return weapon === 'laser' && armed(round, seat) && physicsAt(round, position, mod).laser.bounces > 0;
    }),
  },
  {
    id: 'slow-runner', text: 'Hit other runners with <k fire>, never the bomb carrier',
    when: settled(0.5),
    available: ({ round, people }) => round.bomb !== undefined && round.rules.hurt && people.some((seat) => armed(round, seat) && seat !== round.bomb!.holder),
    done: (event, people) => event.type === 'hit' && event.by !== event.seat && people.includes(event.by),
  },
  {
    id: 'yank-now', text: 'Press <k fire> to yank right now',
    when: ({ round, people }) => people.some((seat) => active(round, seat) && round.shots.some(({ kind, owner, age, resting }) => kind === 'yank' && owner === seat && (resting || age > 15))),
    available: (moment) => using(moment, 'yank'),
    done: (event, people) => event.type === 'hit' && event.weapon === 'yank' && by(event, people),
  },
  {
    id: 'yank', text: 'Shoot an orb with <k fire> to pull rivals in',
    when: ({ round }) => round.rules.hurt,
    available: (moment) => using(moment, 'yank'),
    done: (event, people) => event.type === 'blast' && event.weapon === 'yank' && people.includes(event.owner),
  },
  {
    id: 'spear', text: 'Hold <k fire> for a harder spear throw',
    when: ({ round }) => round.rules.hurt,
    available: (moment) => using(moment, 'spear'),
    done: (event, people) => event.type === 'fire' && event.weapon === 'spear' && (event.charge ?? 0) > 0.5 && by(event, people),
  },
  {
    id: 'duck', text: 'Throw balloons with <k fire>',
    // Alone, the offer to stay says it.
    when: ({ round, people }) => round.water !== undefined && people.length > 1 && people.some((seat) => isGone(round.players[seat])),
    done: (event, people) => event.type === 'blast' && event.weapon === 'balloon' && people.includes(event.owner),
  },
  {
    id: 'pickup', text: 'Hook your boomerang back',
    when: (moment) => settled(0)(moment) && thrown(moment, ({ resting }) => !!resting),
    available: ({ round, people }) => people.some((seat) => holdingBoomerang(round, seat)),
    done: (event, people) => did(event, people, 'pickup'),
  },
  {
    id: 'steal', text: 'Anyone can take grey boomerangs',
    when: (moment) => settled(0)(moment) && moment.round.shots.some(({ stray }) => stray),
    available: throwing,
    done: (event, people) => did(event, people, 'steal'),
  },
  {
    id: 'orbit', text: 'Hold <k fire> on return to orbit',
    when: (moment) => settled(12)(moment) && thrown(moment, ({ returning, orbiting }) => !!returning && !orbiting),
    available: throwing,
    done: (event, people) => did(event, people, 'orbit'),
  },
  {
    id: 'recall', text: 'Press <k fire> again to recall',
    when: (moment) => settled(0)(moment) && thrown(moment, ({ age, returning, orbiting }) => age > 12 && !returning && !orbiting),
    available: throwing,
    done: (event, people) => did(event, people, 'recall'),
  },
  {
    id: 'charge', text: 'Hold <k fire> to charge, release to throw',
    when: settled(0.5),
    available: throwing,
    done: (event, people) => event.type === 'fire' && (event.charge ?? 0) > 0.5 && by(event, people),
  },
  {
    id: 'slash', text: 'Tap <k fire> to slash',
    when: settled(5),
    available: throwing,
    done: (event, people) => event.type === 'slash' && by(event, people),
  },
  {
    id: 'parry', text: 'Slash to deflect boomerangs',
    when: (moment) => settled(9)(moment) && attacked(moment),
    available: throwing,
    done: (event, people) => did(event, people, 'parry'),
  },
  {
    id: 'wobble', text: 'Wobbly! Hits launch you farther',
    when: ({ round, people }) => people.some((seat) => !round.players[seat].out && round.players[seat].wobble > 0.5),
  },
  {
    id: 'haul', text: 'Hold <k hook> to reel in, release to fling',
    when: (moment) => moment.round.setup.event === 'football' && settled(0.2)(moment),
  },
  {
    id: 'smash', text: 'Hit the ball with <k fire>',
    when: (moment) => moment.round.ball !== undefined && settled(0.2)(moment) && moment.people.some((seat) => armed(moment.round, seat)),
    done: (event, people) => event.type === 'touch' && event.weapon !== undefined && by(event, people),
  },
  {
    id: 'rope', text: 'Pull the ball with <k hook>, let go to throw',
    when: (moment) => {
      const { round, round: { setup, ball }, people } = moment;
      return setup.event === 'volley' && ball !== undefined && settled(0.2)(moment) && people.some((seat) => (ball.position.x < middleOf(round)) === (seat < 2));
    },
  },
  {
    id: 'pop', text: 'One good hit pops rivals in your colour',
    when: (moment) => moment.round.paint !== undefined && moment.round.rules.strike === 'out' && settled(0.2)(moment),
    done: (event, people) => event.type === 'splash' && event.by !== undefined && people.includes(event.by),
  },
  {
    id: 'paint', text: 'Paint walls and ceilings too',
    when: (moment) => moment.round.paint !== undefined && settled(0.2)(moment),
  },
  {
    id: 'cake', text: 'Dark tiles take two hits',
    when: (moment) => layered(moment) && settled(1)(moment),
    done: (event, people) => event.type === 'break' && event.by !== undefined && people.includes(event.by),
  },
  {
    id: 'climb', text: 'Hook up through a gap',
    when: (moment) => layered(moment) && settled(1)(moment) && moment.people.some((seat) => fellAFloor(moment.round, seat)),
  },
];

const SHOWN_TICKS = 120;
const BETWEEN_TICKS = 100;

/** Shows one thing at a time, when it matters, until it's been done or seen. Call `watch` once per step. */
export class Hints {
  current?: Hint;
  private since = 0;
  private quietUntil = 0;

  /** `learned` is the saved list, and is added to. */
  constructor(private readonly learned: string[], private readonly onLearned: () => void) {}

  startRound(): void {
    this.current = undefined;
    this.quietUntil = 0;
  }

  watch(round: Round, people: readonly Seat[]): void {
    const moment = { round, people };
    for (const hint of HINTS) {
      if (!hint.done || (hint !== this.current && this.learned.includes(hint.id))) continue;
      if (!round.events.some((event) => hint.done!(event, people))) continue;
      if (hint === this.current) this.hide(round);
      else this.learn(hint.id);
    }
    if (this.current) {
      // Someone who just became a duck has no use for tips about staying dry.
      if (this.current.id !== 'duck' && people.length > 0 && people.every((seat) => isGone(round.players[seat]))) this.current = undefined;
      else if (round.over || round.tick - this.since >= SHOWN_TICKS || this.current.available?.(moment) === false) this.hide(round);
      return;
    }
    if (round.tick < this.quietUntil || round.over) return;
    const next = HINTS.find(({ id, when, available }) => !this.learned.includes(id) && available?.(moment) !== false && when(moment));
    if (!next) return;
    this.current = next;
    this.learn(next.id);
    this.since = round.tick;
  }

  private learn(id: string): void {
    this.learned.push(id);
    this.onLearned();
  }

  private hide(round: Round): void {
    this.current = undefined;
    this.quietUntil = round.tick + BETWEEN_TICKS;
  }
}
