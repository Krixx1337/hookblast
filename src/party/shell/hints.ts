import { isTeamEvent } from '../sim/rules';
import type { Round, RoundEvent, Seat, Shot } from '../sim/types';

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
  /** The player just did it, so there is nothing left to teach. */
  done?(event: RoundEvent, people: readonly Seat[]): boolean;
}

const by = (event: RoundEvent, people: readonly Seat[]): boolean => 'seat' in event && event.seat !== undefined && people.includes(event.seat);
/** Someone who is still in and past the first seconds. */
const settled = (seconds: number) => ({ round, people }: Moment): boolean =>
  round.tick > round.startsAt + seconds * 60 && people.some((seat) => !round.players[seat].out);

const tagging = ({ round }: Moment): boolean => round.setup.event === 'fuse';

const layered = ({ round }: Moment): boolean => round.setup.arena === 'cake';

/** What happened to the boomerang of someone playing: true if any of theirs is out there like this. */
const thrown = ({ round, people }: Moment, like: (shot: Shot) => boolean): boolean =>
  people.some((seat) => round.players[seat].weapon === 'boomerang' && round.shots.some((shot) => shot.kind === 'boomerang' && shot.owner === seat && like(shot)));
const did = (event: RoundEvent, people: readonly Seat[], ...actions: string[]): boolean =>
  event.type === 'boomerang' && actions.includes(event.action) && by(event, people);
const throwing = ({ round, people }: Moment): boolean => people.some((seat) => round.players[seat].weapon === 'boomerang');

/** A rival's boomerang is in the air. */
const attacked = ({ round, people }: Moment): boolean =>
  round.shots.some(({ kind, owner, sentBy = owner, resting }) => kind === 'boomerang' && !resting && !people.includes(sentBy));

/** Standing somewhere below a floor that is still partly there. */
const fellAFloor = ({ players, blocks }: Round, seat: Seat): boolean => {
  const { out, grounded, position } = players[seat];
  return !out && grounded && blocks.some(({ kind, broken, y, height }) => kind === 'brittle' && !broken && y + height < position.y - 40);
};

/** Hits with what somebody playing holds freeze. */
const icy = ({ round, people }: Moment): boolean => people.some((seat) => !round.players[seat].out && round.rules.freeze.by.includes(round.players[seat].weapon)) && round.rules.strike === 'throw';

const HINTS: readonly Hint[] = [
  {
    id: 'smash-ice', text: 'Frozen! Hit them again to launch them',
    when: ({ round, people }) => round.players.some(({ seat, ice, out }) => ice && !ice.smashed && !out && !people.includes(seat) && ice.by !== undefined && people.includes(ice.by)),
    done: (event, people) => event.type === 'smash' && people.includes(event.by),
  },
  {
    id: 'freeze', text: 'Hit someone with <k fire> to freeze them',
    when: (moment) => icy(moment) && settled(0.5)(moment),
    done: (event, people) => event.type === 'freeze' && event.by !== undefined && people.includes(event.by),
  },
  {
    id: 'bomb', text: 'Hit someone with <k fire> to pass the bomb',
    when: (moment) => tagging(moment) && moment.people.some((seat) => moment.round.bomb?.holder === seat),
    done: (event, people) => event.type === 'hit' && event.weapon !== 'body' && event.weapon !== 'balloon' && event.seat !== event.by && people.includes(event.by),
  },
  { id: 'run', text: 'Only the bomb carrier can hit', when: (moment) => tagging(moment) && settled(0.5)(moment) },
  {
    id: 'caught', text: 'You’re free when your captor gets caught',
    when: ({ round, people }) => people.some((seat) => round.players[seat].caught),
  },
  {
    id: 'laser', text: 'Lasers bounce once',
    when: (moment) => moment.round.rules.strike === 'catch' && settled(0.5)(moment) && moment.people.some((seat) => moment.round.players[seat].weapon === 'laser'),
  },
  {
    id: 'duck', text: 'Throw balloons with <k fire>',
    // Alone, the offer to stay says it.
    when: ({ round, people }) => people.length > 1 && people.some((seat) => round.players[seat].out),
    done: (event, people) => event.type === 'blast' && event.weapon === 'balloon' && people.includes(event.owner),
  },
  {
    id: 'pickup', text: 'Hook your boomerang back',
    when: (moment) => settled(0)(moment) && thrown(moment, ({ resting }) => !!resting),
    done: (event, people) => did(event, people, 'pickup'),
  },
  {
    id: 'steal', text: 'Anyone can take grey boomerangs',
    when: (moment) => throwing(moment) && settled(0)(moment) && moment.round.shots.some(({ stray }) => stray),
    done: (event, people) => did(event, people, 'steal'),
  },
  {
    id: 'orbit', text: 'Hold <k fire> on return to orbit',
    when: (moment) => settled(12)(moment) && thrown(moment, ({ returning, orbiting }) => !!returning && !orbiting),
    done: (event, people) => did(event, people, 'orbit'),
  },
  {
    id: 'recall', text: 'Press <k fire> again to recall',
    when: (moment) => settled(0)(moment) && thrown(moment, ({ age, returning, orbiting }) => age > 20 && !returning && !orbiting),
    done: (event, people) => did(event, people, 'recall'),
  },
  {
    id: 'charge', text: 'Hold <k fire> to charge, release to throw',
    when: (moment) => throwing(moment) && settled(0.5)(moment),
    done: (event, people) => event.type === 'fire' && (event.charge ?? 0) > 0.5 && by(event, people),
  },
  {
    id: 'slash', text: 'Tap <k fire> to slash',
    when: (moment) => throwing(moment) && settled(5)(moment),
    done: (event, people) => event.type === 'slash' && by(event, people),
  },
  {
    id: 'parry', text: 'Slash to deflect boomerangs',
    when: (moment) => throwing(moment) && settled(9)(moment) && attacked(moment),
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
    id: 'smash', text: 'Shoot the ball with <k fire> to smash',
    when: (moment) => isTeamEvent(moment.round.setup.event) && settled(0.2)(moment),
    done: (event, people) => event.type === 'touch' && (event.smash || event.weapon !== undefined) && by(event, people),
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
    for (const hint of HINTS) {
      if (!hint.done || (hint !== this.current && this.learned.includes(hint.id))) continue;
      if (!round.events.some((event) => hint.done!(event, people))) continue;
      if (hint === this.current) this.hide(round);
      else this.learn(hint.id);
    }
    if (this.current) {
      // Someone who just became a duck has no use for tips about staying dry.
      if (this.current.id !== 'duck' && people.length > 0 && people.every((seat) => round.players[seat].out)) this.current = undefined;
      else if (round.over || round.tick - this.since >= SHOWN_TICKS) this.hide(round);
      return;
    }
    if (round.tick < this.quietUntil || round.over) return;
    const next = HINTS.find(({ id, when }) => !this.learned.includes(id) && when({ round, people }));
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
