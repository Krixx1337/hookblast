import type { Vec2 } from '@hookblast/physics';
import type { View } from '../render';
import type { SeatLook } from '../render/style';
import { emptyHanded, MOD_COLORS } from '../render/weapons';
import { isStuck } from '../sim/ice';
import { MODS } from '../sim/mods';
import { finalCatch, isGone } from '../sim/queries';
import { borrowed, hasWeapon, rulesOf, sameKit, tallyOf } from '../sim/rules';
import { TICK_RATE } from '../sim/tuning';
import type { Player, Round, Seat } from '../sim/types';
import type { Contender } from './cast';
import { modsOf, WEAPON_IDS, WEAPON_NAMES } from './kits';
import type { Contestant, Fixture, Match } from './match';
import { showCatches } from './catches';
import { portrait, weaponIcon } from './portrait';
import { withCaps } from './prompts';
import type { Offer } from './waiting';

export const hex = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;
export const tint = ({ color, shade }: SeatLook): string => `--gummy:${hex(color)};--shade:${hex(shade)}`;

/** How close, in interface pixels, something has to come to a panel. */
const NEAR = 22;
/** Below this there are no panels. */
const LOWEST = 160;

/** Everything that moves up where the panels are, in interface pixels. The interface is `across` of them wide. */
export function behindPanels({ players, crates, blocks, ball }: Pick<Round, 'players' | 'crates' | 'blocks' | 'ball'>, view: View, across: number): Vec2[] {
  const size = across / (view.pane.width * view.pane.scale);
  return [
    ...players.filter(({ out }) => !out).map(({ position }) => position), ...crates.map(({ position }) => position), ...(ball ? [ball.position] : []),
    // Weights, but not what they hang from: that never moves, so the score would never come back.
    ...blocks.flatMap(({ pivot, x, y, width, height }) => (pivot ? [{ x: x + width / 2, y: y + height / 2 }] : [])),
  ].map(at => view.toScreen(at)).map(({ x, y }) => ({ x: x * size, y: y * size })).filter(({ y }) => y < LOWEST && y > -NEAR);
}

/** Writes only real changes, as this runs every frame. */
function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}

const minutes = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** The clock, and once it is at 0 with the round still going, what ends it. */
function clockText(round: Round): string {
  if (round.clock === undefined) return '';
  if (round.clock > 0 || round.over) return minutes(Math.ceil(round.clock / TICK_RATE));
  if (round.rules.goal.counts !== 'goals') return 'Next one wins!';
  if (round.setup.event === 'football') return 'Golden goal!';
  // A rally that began in time is played out, and may only make it level.
  return round.score[0] === round.score[1] ? 'Next point wins!' : 'Time’s up!';
}

/** Out of play, maybe only until somebody frees them, and who did it. `taker` is whoever knocked them out. */
function awayBy(round: Round, player: Player, taker?: Seat): { by?: Seat } | undefined {
  if (isGone(player)) return { by: taker };
  if (player.caught) return { by: player.caught.by };
  return isStuck(round, player) ? { by: player.ice!.by } : undefined;
}

/** Everything drawn over the arena during play. It stays along the edges. */
export class Hud {
  /** The countdown step that appeared this frame. */
  counted?: 'number' | 'go';
  private badges: HTMLElement[] = [];
  private readonly bar: HTMLElement;
  private readonly middle: HTMLElement;
  private readonly count: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly skip: HTMLElement;
  private readonly pickers: HTMLElement;
  private versus = false;
  private shownCount = '';
  private panels: readonly HTMLElement[] = [];
  private shownHint?: string;
  private offered?: Offer['kind'];
  private seats: readonly Contestant[] = [];
  private looks: readonly SeatLook[] = [];
  /** By seat: who knocked them out. */
  private takers: (Seat | undefined)[] = [];

  constructor(private readonly root: HTMLElement) {
    root.innerHTML = `<div class="badges"></div><div class="middle"></div><div class="count"></div>
      <div class="hint"></div><div class="skip"><p></p><i></i></div><div class="pickers"></div>`;
    const find = (name: string) => root.querySelector<HTMLElement>(`.${name}`)!;
    this.bar = find('badges');
    this.middle = find('middle');
    this.count = find('count');
    this.hint = find('hint');
    this.skip = find('skip');
    this.pickers = find('pickers');
  }

  startRound(cast: readonly Contender[], fixture: Fixture, { points, target }: Pick<Match, 'points' | 'target'>): void {
    const { event, seats } = fixture;
    const { practice, teams, goal: { counts, seconds } } = rulesOf(fixture);
    this.seats = seats;
    this.takers = [];
    this.looks = cast.map(({ look }) => look);
    // Two numbers, one for each team.
    this.versus = counts === 'goals' || counts === 'splashes' && teams;
    const clock = '<span class="clock"></span>';
    const parts = (name: string, whose = seats) => `${clock}<span class="${name}">${whose.map((id) => `<i style="${tint(cast[id].look)}"><b></b></i>`).join('')}</span>`;
    // Partners stand together, in volley on their side of the net.
    const order = teams ? seats : [...seats].sort((a, b) => a - b);
    this.bar.innerHTML = practice ? '' : order.map((id) => {
      const pips = Array.from({ length: target }, (_, index) => `<i class="${index < points[id] ? 'on' : ''}"></i>`).join('');
      const matchPoint = (fixture.decider ? fixture.decider.includes(id) : points[id] === target - 1) ? 'match-point' : '';
      const team = teams ? `team-${seats.indexOf(id) < 2 ? 0 : 1}` : '';
      return `<div class="badge ${matchPoint} ${team}" data-id="${id}" style="${tint(cast[id].look)}">
        <span class="face">${portrait(cast[id].look)}</span><span class="taker"></span>
        <span class="info"><b>${cast[id].look.name}</b><span class="pips">${pips}</span></span><b class="score">${points[id]}</b>
        <span class="equipment"><span class="toy"></span><span class="kit"></span></span></div>`;
    }).join('');
    this.badges = [...this.root.querySelectorAll<HTMLElement>('.badge')];
    this.middle.innerHTML = practice ? '' : this.versus ? `<b>0</b>${clock}<b>0</b>` : counts === 'paint' ? parts(`shares ${teams ? 'teams' : ''}`)
      : counts === 'splashes' ? parts('splashes', order) : event === 'fuse' || seconds ? clock : '<span class="tide">Water rising</span>';
    this.middle.className = `middle ${this.versus ? 'volley' : counts === 'splashes' ? 'splashes' : event}`;
    const people = practice ? seats.filter((id) => cast[id].human !== undefined) : [];
    this.pickers.innerHTML = people.map((id) => `<div class="picker" data-id="${id}" style="${tint(cast[id].look)}"></div>`).join('');
    this.panels = [...this.badges, this.middle, this.hint, this.skip];
    this.shownCount = '';
    this.count.className = 'count';
  }

  /** Once per simulation step. */
  watch(round: Round): void {
    const { counts } = round.rules.goal;
    for (const event of round.events) {
      if (event.type === 'tide') this.middle.classList.add('rising');
      if (event.type !== 'splash') continue;
      if (isGone(round.players[event.seat])) this.takers[event.seat] = event.by;
      else if (counts !== 'splashes') continue;
      if (event.by === undefined || event.by === event.seat) continue;
      const winner = this.badgeOf(this.seats[event.by]);
      winner.classList.remove('cheer');
      // Restarts the animation for a second knockout in a row.
      void winner.offsetWidth;
      winner.classList.add('cheer');
    }
  }

  /** Once per frame. `offer` is for people who are out. */
  update(round: Round, hint: { id: string; text: string } | undefined, offer: Offer | undefined, view: View): void {
    this.updateCount(round);
    this.stepAside(round, view);
    if (round.rules.practice) this.updatePickers(round);
    else if (this.versus) {
      const [us, , them] = tallyOf(round);
      const [left, clock, right] = this.middle.children as unknown as HTMLElement[];
      setText(left, String(us));
      setText(right, String(them));
      setText(clock, clockText(round));
      clock.classList.toggle('hurry', (round.clock ?? Infinity) <= 10 * TICK_RATE);
    } else if (round.setup.event === 'fuse') {
      const [clock] = this.middle.children as unknown as HTMLElement[];
      if (clock) {
        const left = round.bomb ? round.bomb.fuse / 60 : 0;
        const holder = round.bomb ? round.players[round.bomb.holder] : undefined;
        // Only people have a tag. With more of them on one screen, "you" could be anybody.
        const tag = holder && this.looks[this.seats[holder.seat]].tag;
        const alone = round.players.filter(({ driver }) => driver.kind === 'human').length === 1;
        setText(clock, round.bomb ? `${!tag ? 'BOMB' : alone ? 'YOU’RE IT!' : `${tag} HAS IT!`} ${left.toFixed(1)}s` : '');
        clock.classList.toggle('mine', !!tag);
        clock.classList.toggle('hurry', left > 0 && left <= 3);
      }
    }
    const { goal, practice } = round.rules;
    if (goal.counts === 'paint') this.updateShares(round);
    else if (goal.seconds && !practice && !this.versus && round.setup.event !== 'fuse') {
      const [clock] = this.middle.children as unknown as HTMLElement[];
      setText(clock, clockText(round));
      clock.classList.toggle('hurry', goal.counts === 'held' ? finalCatch(round) : (round.clock ?? Infinity) <= 10 * TICK_RATE);
      if (goal.counts === 'splashes') this.updateSplashes(round);
    }
    for (const badge of this.badges) {
      const seat = this.seats.indexOf(Number(badge.dataset.id));
      const player = round.players[seat];
      if (!player) continue;
      const { weapon, mod, ammo, hand = 1 } = player;
      const { event } = round.setup;
      this.showAway(badge, round, player);
      if (event === 'catch') showCatches(badge, round, seat, other => this.looks[this.seats[other]]);
      badge.classList.toggle('has-bomb', round.bomb?.holder === seat && !player.out);
      const finite = Number.isFinite(ammo);
      const spares = weapon === 'boomerang' ? Math.max(0, hand - 1) : 0;
      // Who holds what matters once players start with different kits.
      const varied = round.players.some(({ own }) => !sameKit(own, round.players[0].own));
      const show = !player.out && hasWeapon(round, seat) && (mod || varied || borrowed(player) || event !== 'catch' && (weapon !== 'grenade' || finite));
      const held = show ? `${weapon}/${mod ?? ''}/${finite ? ammo : ''}/${spares}` : '';
      const kit = badge.querySelector<HTMLElement>('.kit')!;
      kit.classList.toggle('gone', held !== '' && (emptyHanded(round, player) || !!player.caught));
      if ((badge.dataset.kit ?? '') === held) continue;
      badge.dataset.kit = held;
      const look = this.looks[this.seats[seat]];
      const name = mod ? `<span class="mod-badge" style="--mod:${hex(MOD_COLORS[mod])}">${MODS[mod].name}</span>` : '';
      kit.innerHTML = held && `${weaponIcon(weapon, look, mod)}${weaponIcon(weapon, look).repeat(spares)}${finite ? '<i></i>'.repeat(ammo) : ''}${name}`;
    }
    if (this.shownHint !== hint?.id) {
      this.shownHint = hint?.id;
      if (hint) this.hint.innerHTML = withCaps(hint.text);
      this.hint.classList.toggle('on', hint !== undefined);
    }
    this.skip.classList.toggle('on', offer !== undefined);
    this.skip.style.setProperty('--held', String(offer?.kind === 'skip' ? offer.held : 0));
    if (offer && offer.kind !== this.offered) {
      this.offered = offer.kind;
      this.skip.firstElementChild!.innerHTML = withCaps(offer.kind === 'stay' ? '<k fire> <span>Stay and throw balloons</span>' : '<k jump> <span>Hold to skip</span>');
    }
  }

  /** Whoever is out of play sulks, next to who did it, until they are back in. */
  private showAway(badge: HTMLElement, round: Round, player: Player): void {
    const away = awayBy(round, player, this.takers[player.seat]);
    const state = away ? `by ${away.by ?? 'nobody'}` : '';
    if ((badge.dataset.away ?? '') === state) return;
    badge.dataset.away = state;
    badge.classList.toggle('out', !!away);
    const lookOf = (seat: Seat) => this.looks[this.seats[seat]];
    badge.querySelector('.face')!.innerHTML = portrait(lookOf(player.seat), away && 'sulk');
    badge.querySelector('.taker')!.innerHTML = away?.by === undefined || away.by === player.seat ? '' : portrait(lookOf(away.by), 'smug');
  }

  /** Practice: every weapon as a toy, and for a moment after a switch what it is and what fits it. With more people there is only room for what each one holds. */
  private updatePickers(round: Round): void {
    const pickers = [...this.pickers.children] as HTMLElement[];
    for (const picker of pickers) {
      const seat = this.seats.indexOf(Number(picker.dataset.id));
      const { weapon, mod } = round.players[seat].own;
      const held = `${weapon}/${mod ?? ''}`;
      if (picker.dataset.kit === held) continue;
      const switched = picker.dataset.kit !== undefined;
      picker.dataset.kit = held;
      const look = this.looks[this.seats[seat]];
      const alone = pickers.length === 1;
      const mods = alone ? modsOf(weapon, round.rules) : [mod];
      const chips = mods.length > 1 || mod ? mods.map((id) =>
        `<span class="mod-badge ${id === mod ? 'on' : ''}" style="--mod:${id ? hex(MOD_COLORS[id]) : 'white'}">${id ? MODS[id].name : 'Plain'}</span>`).join('') : '';
      const toys = (alone ? WEAPON_IDS : [weapon]).map((id, index) => (id === weapon
        ? `<span class="on ${mod ? 'special' : ''}" style="${mod ? `--mod:${hex(MOD_COLORS[mod])}` : ''}">${weaponIcon(id, look, mod)}${alone ? `<kbd>${index + 1}</kbd>` : ''}</span>`
        : `<span>${weaponIcon(id, look)}<kbd>${index + 1}</kbd></span>`)).join('');
      picker.innerHTML = `${switched ? `<div class="mods"><b>${WEAPON_NAMES[weapon]}</b>${chips}</div>` : ''}<div class="toys">${alone ? '' : `<b>${look.name}</b>`}${toys}</div>`;
    }
  }

  private updateSplashes(round: Round): void {
    const most = Math.max(1, ...round.splashes);
    round.splashes.forEach((count, seat) => {
      // In the order of the badges, which without teams is by contestant.
      const part = this.middle.children[1].children[this.seats[seat]] as HTMLElement;
      setText(part.firstElementChild as HTMLElement, String(count));
      part.classList.toggle('leads', count === most);
      this.badgeOf(this.seats[seat]).classList.toggle('leads', count === most);
    });
  }

  /** Everyone's part of the whole place, and what is still bare. */
  private updateShares(round: Round): void {
    const { paint, clock = 0, rules } = round;
    const { edges, counts } = paint!;
    const shares = tallyOf(round);
    const seconds = Math.ceil(clock / 60);
    const [timer, bar] = this.middle.children as unknown as HTMLElement[];
    setText(timer, `0:${String(seconds).padStart(2, '0')}`);
    timer.classList.toggle('hurry', seconds <= 10);
    const most = Math.max(1, ...shares);
    // Partners share one number, on the bigger of their two parts.
    const speaks = (seat: number) => !rules.teams || counts[seat] > counts[seat ^ 1] || counts[seat] === counts[seat ^ 1] && seat % 2 === 0;
    counts.forEach((count, seat) => {
      const part = bar.children[seat] as HTMLElement;
      const percent = Math.round(shares[seat] / edges.length * 100);
      const shown = `${count}/${shares[seat]}`;
      if (part.dataset.count !== shown) {
        part.dataset.count = shown;
        part.style.width = `${count / edges.length * 100}%`;
        setText(part.firstElementChild as HTMLElement, percent < 5 || !speaks(seat) ? '' : `${percent}%`);
      }
      part.classList.toggle('leads', shares[seat] === most);
      this.badgeOf(this.seats[seat]).classList.toggle('leads', shares[seat] === most);
    });
  }

  /** Panels turn see-through while something is going on behind them. */
  private stepAside(round: Round, view: View): void {
    const things = behindPanels(round, view, this.root.offsetWidth);
    const { bar } = this;
    for (const panel of this.panels) {
      const { offsetLeft: left, offsetWidth: width, offsetHeight: height } = panel;
      // Badges are measured from their bar. That and the middle ones hang from their own centre.
      const inBar = panel.parentElement === bar;
      const start = inBar ? bar.offsetLeft - bar.offsetWidth / 2 + left : panel === this.skip ? left : left - width / 2;
      const top = panel.offsetTop + (inBar ? bar.offsetTop : 0);
      panel.classList.toggle('see-through', things.some(({ x, y }) =>
        x > start - NEAR && x < start + width + NEAR && y > top - NEAR && y < top + height + NEAR));
    }
  }

  private badgeOf(id: Contestant): HTMLElement {
    return this.badges.find(({ dataset }) => dataset.id === String(id))!;
  }

  private updateCount({ startsAt, tick }: Round): void {
    this.counted = undefined;
    const left = startsAt - tick;
    const text = startsAt === 0 || left < -36 ? '' : left <= 0 ? 'Go!' : String(Math.min(3, Math.ceil((left * 3) / startsAt)));
    if (text === this.shownCount) return;
    this.shownCount = text;
    this.count.textContent = text;
    this.count.className = 'count';
    if (!text) return;
    this.counted = text === 'Go!' ? 'go' : 'number';
    this.count.style.setProperty('--beat', `${startsAt / 3 / TICK_RATE}s`);
    void this.count.offsetWidth;
    this.count.className = `count on ${this.counted}`;
  }
}
