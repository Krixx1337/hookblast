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
const dry = ({ round }: Moment): boolean => round.setup.event !== 'volley';
/** Someone who is still in and past the first seconds. */
const settled = (seconds: number) => ({ round, people }: Moment): boolean =>
  round.tick > round.startsAt + seconds * 60 && people.some((seat) => !round.players[seat].out);

const catching = ({ round }: Moment): boolean => round.setup.event === 'catch';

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

const HINTS: readonly Hint[] = [
  {
    id: 'bomb', text: 'You have the bomb! Bonk someone with <k fire>, fast',
    when: (moment) => tagging(moment) && moment.people.some((seat) => moment.round.bomb?.holder === seat),
    done: (event, people) => event.type === 'hit' && event.weapon === 'hammer' && people.includes(event.by),
  },
  { id: 'run', text: 'Only the bomb carrier has a hammer. Keep away!', when: (moment) => tagging(moment) && settled(0.5)(moment) },
  {
    id: 'caught', text: 'Caught! You’re free as soon as someone gets them',
    when: (moment) => catching(moment) && moment.people.some((seat) => moment.round.players[seat].caught),
  },
  { id: 'laser', text: 'One hit catches. Beams bounce off walls once', when: (moment) => catching(moment) && settled(0.5)(moment) },
  {
    id: 'duck', text: 'You’re a duck now! Lob balloons with <k fire>',
    // Alone, the offer to stay says it.
    when: ({ round, people }) => people.length > 1 && people.some((seat) => round.players[seat].out),
    done: (event, people) => event.type === 'blast' && event.weapon === 'balloon' && people.includes(event.owner),
  },
  {
    id: 'pickup', text: 'Walk over your boomerang, or hook it, to get it back',
    when: (moment) => settled(0)(moment) && thrown(moment, ({ resting }) => !!resting),
    done: (event, people) => did(event, people, 'pickup'),
  },
  {
    id: 'steal', text: 'A grey boomerang is anybody’s. Grab it!',
    when: (moment) => throwing(moment) && settled(0)(moment) && moment.round.shots.some(({ stray }) => stray),
    done: (event, people) => did(event, people, 'steal'),
  },
  {
    id: 'orbit', text: 'Keep <k fire> held as it comes back to spin it around you',
    when: (moment) => settled(12)(moment) && thrown(moment, ({ returning, orbiting }) => !!returning && !orbiting),
    done: (event, people) => did(event, people, 'orbit'),
  },
  {
    id: 'recall', text: 'Press <k fire> again to call it back',
    when: (moment) => settled(0)(moment) && thrown(moment, ({ age, returning, orbiting }) => age > 20 && !returning && !orbiting),
    done: (event, people) => did(event, people, 'recall'),
  },
  {
    id: 'charge', text: 'Hold <k fire> to wind up, let go to throw',
    when: (moment) => throwing(moment) && settled(0.5)(moment),
    done: (event, people) => event.type === 'fire' && (event.charge ?? 0) > 0.5 && by(event, people),
  },
  {
    id: 'slash', text: 'Tap <k fire> to slash whoever is close',
    when: (moment) => throwing(moment) && settled(5)(moment),
    done: (event, people) => event.type === 'slash' && by(event, people),
  },
  {
    id: 'parry', text: 'Slash a boomerang to send it back at them!',
    when: (moment) => throwing(moment) && settled(9)(moment) && attacked(moment),
    done: (event, people) => did(event, people, 'parry'),
  },
  { id: 'tide', text: 'Water’s coming up. So should you!', when: ({ round }) => round.events.some(({ type }) => type === 'tide') },
  { id: 'moon', text: 'Low gravity! Jump further, and aim lower', when: ({ round }) => round.events.some((event) => event.type === 'spell' && event.phase === 'start') },
  {
    id: 'crate', text: 'New toy! Touch the crate to grab it',
    when: (moment) => settled(0)(moment) && moment.round.crates.length > 0,
    done: (event, people) => event.type === 'pickup' && by(event, people),
  },
  {
    id: 'wobble', text: 'You’re wobbly. The next hit sends you much further!',
    when: ({ round, people }) => people.some((seat) => !round.players[seat].out && round.players[seat].wobble > 0.5),
  },
  {
    id: 'haul', text: 'Hold <k hook> on the ball to reel it in. Let go to fling it!',
    when: (moment) => moment.round.setup.event === 'football' && settled(0.2)(moment),
  },
  {
    id: 'smash', text: 'Bump the ball, or shoot it with <k fire> for a smash',
    when: (moment) => isTeamEvent(moment.round.setup.event) && settled(0.2)(moment),
    done: (event, people) => event.type === 'touch' && event.smash && by(event, people),
  },
  {
    id: 'paint', text: 'Blast <k fire> floors, walls and ceilings. Most colour wins!',
    when: (moment) => moment.round.paint !== undefined && settled(0.2)(moment),
  },
  {
    id: 'cake', text: 'Shoot the floor under them. Dark tiles take two hits',
    when: (moment) => layered(moment) && settled(1)(moment),
    done: (event, people) => event.type === 'break' && event.by !== undefined && people.includes(event.by),
  },
  {
    id: 'climb', text: 'Fell a floor? Hook or blast back up through a hole',
    when: (moment) => layered(moment) && settled(1)(moment) && moment.people.some((seat) => fellAFloor(moment.round, seat)),
  },
  {
    id: 'jump', text: '<k jump> to jump, again in the air for one more',
    when: settled(0.5),
    done: (event, people) => event.type === 'jump' && event.air && by(event, people),
  },
  {
    id: 'blast', text: 'Shoot the floor under you to blast off',
    when: (moment) => dry(moment) && !catching(moment) && !tagging(moment) && !throwing(moment) && settled(4)(moment),
    done: (event, people) => event.type === 'hit' && event.by === event.seat && by(event, people),
  },
  {
    id: 'hook', text: 'Hold <k hook> to swing. Let go to fly',
    when: (moment) => dry(moment) && settled(7)(moment),
    done: (event, people) => event.type === 'hook' && event.action === 'attach' && by(event, people),
  },
  {
    id: 'grab', text: 'Your hook grabs rivals too. Yank, then let go!',
    when: (moment) => dry(moment) && settled(10)(moment),
    done: (event, people) => event.type === 'grab' && by(event, people),
  },
];

const SHOWN_TICKS = 270;
const BETWEEN_TICKS = 100;

/** Shows one thing at a time, when it matters, until it's been done or seen. Call `watch` once per step. */
export class Hints {
  current?: { id: string; text: string };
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
      if (hint.done && !this.learned.includes(hint.id) && round.events.some((event) => hint.done!(event, people))) this.learn(hint.id);
    }
    if (this.current) {
      // Someone who just became a duck has no use for tips about staying dry.
      if (this.current.id !== 'duck' && people.length > 0 && people.every((seat) => round.players[seat].out)) this.current = undefined;
      else if (this.learned.includes(this.current.id) || round.over) this.hide(round);
      else if (round.tick - this.since > SHOWN_TICKS) this.learn(this.current.id);
      return;
    }
    if (round.tick < this.quietUntil || round.over) return;
    const next = HINTS.find(({ id, when }) => !this.learned.includes(id) && when({ round, people }));
    if (!next) return;
    this.current = next;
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
