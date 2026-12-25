import type { Player, Round, RoundEvent, Seat } from '../sim/types';

export type Mood =
  | 'ready' | 'fierce' | 'whee' | 'shout' | 'scheming' | 'smug' | 'phew' | 'joy' | 'sulk'
  | 'ouch' | 'panic' | 'terrified' | 'woozy' | 'dizzy';

/** Speed added by a hit that throws the body around rather than just pushing it. */
const LAUNCH = 430;
/** Fast enough for a big grin, and how slow it takes to lose that again. */
const WHEE = { on: 900, off: 700 };
/** Ticks a gummy keeps its war face after shooting or being shot at. */
const COOL_DOWN = 75;

/** What one gummy is going through. Counts simulation ticks, so slow motion holds the face too. */
export class Feelings {
  launched = false;
  /** Launched off a hook, not by a hit. Happens all the time, so it gets less of a show. */
  flung = false;
  /** Really quick through the air, by their own doing. */
  private zooming = false;
  private launchedFor = 0;
  private ouch = 0;
  private smug = 0;
  private phew = 0;
  private shout = 0;
  private actedAt = -999;

  constructor(private readonly seat: Seat) {}

  react(event: RoundEvent): void {
    const { seat } = this;
    switch (event.type) {
      case 'hit':
        if (event.seat !== seat || event.by === seat || event.weapon === 'balloon') return;
        this.ouch = 16;
        this.smug = 0;
        if (event.power > LAUNCH) this.launch();
        break;
      case 'bang':
        if (!event.thrown.some(({ seat: who, power }) => who === seat && power > LAUNCH)) return;
        this.ouch = 16;
        this.launch();
        break;
      case 'fling':
        if (event.victim === seat && event.speed > LAUNCH) this.launch(true);
        break;
      case 'fire': if (event.seat === seat) this.shout = 9; break;
      case 'caught': if (event.by === seat) this.smug = 80; break;
      case 'splash': if (event.by === seat && event.seat !== seat) this.smug = 100; break;
      case 'save': if (event.seat === seat) this.phew = 60; break;
      case 'point': if (event.seat === seat) this.smug = 100; break;
    }
  }

  advance(player: Player, tick: number): void {
    if (this.shout || this.ouch) this.actedAt = tick;
    this.launchedFor += 1;
    const speed = Math.hypot(player.velocity.x, player.velocity.y);
    if (this.launchedFor > 6 && (player.grounded || speed < 260 || player.hook.phase === 'attached')) this.launched = false;
    this.zooming = !player.grounded && !this.launched && speed > (this.zooming ? WHEE.off : WHEE.on);
    this.ouch = Math.max(0, this.ouch - 1);
    this.smug = Math.max(0, this.smug - 1);
    this.phew = Math.max(0, this.phew - 1);
    this.shout = Math.max(0, this.shout - 1);
  }

  mood(player: Player, round: Round): Mood {
    if (round.over && round.winners.includes(player.seat)) return 'joy';
    if (player.out) return this.smug || this.shout ? 'scheming' : 'sulk';
    if (player.caught) return 'sulk';
    if (player.heldBy !== undefined || player.ice) return 'terrified';
    if (this.ouch > 6) return 'ouch';
    const doomed = round.water !== undefined && player.velocity.y > 380 && round.water - player.position.y < 170;
    if (this.launched || doomed) return 'panic';
    if (this.phew) return 'phew';
    if (this.smug) return 'smug';
    if (this.shout) return 'shout';
    if (player.holding !== undefined) return 'scheming';
    if (player.wobble >= 0.8) return 'dizzy';
    if (player.wobble >= 0.5) return 'woozy';
    if (this.zooming || player.hook.phase === 'attached' && !player.grounded) return 'whee';
    if (round.tick - this.actedAt < COOL_DOWN) return 'fierce';
    return 'ready';
  }

  private launch(flung = false): void {
    this.launched = true;
    this.flung = flung;
    this.launchedFor = 0;
  }
}
