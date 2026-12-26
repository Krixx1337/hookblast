import type { Vec2 } from '@hookblast/physics';
import type { View } from '../render';
import type { SeatLook } from '../render/style';
import { MOD_COLORS } from '../render/weapons';
import { MODS } from '../sim/mods';
import { isGone } from '../sim/queries';
import { rulesOf } from '../sim/rules';
import { TICK_RATE } from '../sim/tuning';
import type { Round, Seat } from '../sim/types';
import type { Contender } from './cast';
import { modsOf, WEAPON_IDS, WEAPON_NAMES } from './kits';
import type { Contestant, Fixture, Match } from './match';
import { portrait, weaponIcon } from './portrait';
import { withCaps } from './prompts';
import { markOf, readoutsOf, type Mark, type Readouts } from './readouts';
import type { Offer } from './waiting';

export const hex = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;
export const tint = ({ color, shade }: SeatLook): string => `--gummy:${hex(color)};--shade:${hex(shade)}`;

/** How close, in interface pixels, something has to come to a panel. */
const NEAR = 22;
/** Where tips are, unless what is in the middle reaches further down. */
const HINT = 88;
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

/** Everything drawn over the arena during play. It stays along the edges. */
export class Hud {
  /** The countdown step that appeared this frame. */
  counted?: 'number' | 'go';
  private badges: HTMLElement[] = [];
  private readonly bar: HTMLElement;
  private readonly middle: HTMLElement;
  private readonly parts: Readonly<Record<'line' | 'us' | 'time' | 'them' | 'counts' | 'shares' | 'bomb' | 'rising', HTMLElement>>;
  /** By seat: their part of `counts` and of `shares`. */
  private chips: { count: HTMLElement; share: HTMLElement }[] = [];
  private readonly count: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly skip: HTMLElement;
  private readonly pickers: HTMLElement;
  private shownCount = '';
  private panels: readonly HTMLElement[] = [];
  private shownHint?: string;
  private offered?: Offer['kind'];
  private seats: readonly Contestant[] = [];
  private looks: readonly SeatLook[] = [];
  /** By seat: who knocked them out. */
  private takers: (Seat | undefined)[] = [];

  constructor(private readonly root: HTMLElement) {
    root.innerHTML = `<div class="badges"></div><div class="middle">
        <div class="line"><b class="us"></b><span class="clock time"></span><b class="them"></b></div>
        <span class="counts"></span><span class="shares"></span><span class="clock bomb"></span><span class="rising"></span>
      </div><div class="count"></div>
      <div class="hint"></div><div class="skip"><p></p><i></i></div><div class="pickers"></div>`;
    const find = (name: string) => root.querySelector<HTMLElement>(`.${name}`)!;
    this.bar = find('badges');
    this.middle = find('middle');
    this.parts = { line: find('line'), us: find('us'), time: find('time'), them: find('them'), counts: find('counts'), shares: find('shares'), bomb: find('bomb'), rising: find('rising') };
    this.count = find('count');
    this.hint = find('hint');
    this.skip = find('skip');
    this.pickers = find('pickers');
  }

  startRound(cast: readonly Contender[], fixture: Fixture, { points, target }: Pick<Match, 'points' | 'target'>): void {
    const { seats } = fixture;
    const { practice, teams } = rulesOf(fixture);
    this.seats = seats;
    this.takers = [];
    this.looks = cast.map(({ look }) => look);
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
    // The counts go like the badges, and the bar like the seats.
    const { counts, shares } = this.parts;
    const chips = (ids: readonly Contestant[]) => ids.map((id) => `<i style="${tint(cast[id].look)}"><b></b></i>`).join('');
    counts.innerHTML = chips(order);
    shares.innerHTML = chips(seats);
    shares.classList.toggle('teams', teams);
    this.chips = seats.map((id, seat) => ({ count: counts.children[order.indexOf(id)] as HTMLElement, share: shares.children[seat] as HTMLElement }));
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
    if (round.rules.practice) this.updatePickers(round);
    const readouts = readoutsOf(round);
    this.updateMiddle(readouts, round);
    this.stepAside(round, view);
    for (const badge of this.badges) {
      const seat = this.seats.indexOf(Number(badge.dataset.id));
      const player = round.players[seat];
      if (!player) continue;
      this.updateBadge(badge, seat, markOf(round, player, this.takers[seat]));
      badge.classList.toggle('leads', !!(readouts.counts ?? readouts.shares)?.[seat].leads);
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

  /** Every part shows whenever there is something for it to say, below the ones before it. */
  private updateMiddle({ clock, score, counts, shares, bomb, rising }: Readouts, { players }: Round): void {
    const { parts } = this;
    parts.line.hidden = !clock && !score;
    parts.us.hidden = parts.them.hidden = !score;
    parts.time.hidden = !clock;
    parts.counts.hidden = !counts;
    parts.shares.hidden = !shares;
    parts.bomb.hidden = !bomb;
    parts.rising.hidden = !rising;
    if (score) {
      setText(parts.us, String(score[0]));
      setText(parts.them, String(score[1]));
    }
    if (clock) {
      setText(parts.time, clock.text);
      parts.time.classList.toggle('hurry', clock.hurry);
    }
    counts?.forEach(({ count, leads }, seat) => {
      const { count: chip } = this.chips[seat];
      setText(chip.firstElementChild as HTMLElement, String(count));
      chip.classList.toggle('leads', leads);
    });
    shares?.forEach(({ part, text, leads }, seat) => {
      const { share } = this.chips[seat];
      const width = `${part * 100}%`;
      if (share.dataset.width !== width) share.style.width = share.dataset.width = width;
      setText(share.firstElementChild as HTMLElement, text);
      share.classList.toggle('leads', leads);
    });
    if (bomb) {
      // Only people have a tag. With more of them on one screen, "you" could be anybody.
      const { tag } = this.lookOf(bomb.holder);
      const alone = players.filter(({ driver }) => driver.kind === 'human').length === 1;
      setText(parts.bomb, `${!tag ? 'BOMB' : alone ? 'YOU’RE IT!' : `${tag} HAS IT!`} ${bomb.seconds.toFixed(1)}s`);
      parts.bomb.classList.toggle('mine', !!tag);
      parts.bomb.classList.toggle('hurry', bomb.hurry);
    }
    if (rising) setText(parts.rising, rising === 'frost' ? 'Frost rising' : 'Water rising');
  }

  private updateBadge(badge: HTMLElement, seat: Seat, { away, bomb, holds, kit }: Mark): void {
    const find = (name: string) => badge.querySelector<HTMLElement>(`.${name}`)!;
    /** Pictures are only drawn again when what they show has changed. */
    const changed = (key: 'away' | 'holds' | 'kit', state: string) => (badge.dataset[key] ?? '') !== state && (badge.dataset[key] = state, true);
    badge.classList.toggle('has-bomb', bomb);
    // Whoever is out of play sulks, next to who did it, until they are back in.
    if (changed('away', away ? `by ${away.by ?? 'nobody'}` : '')) {
      badge.classList.toggle('out', !!away);
      find('face').innerHTML = portrait(this.lookOf(seat), away && 'sulk');
      find('taker').innerHTML = away?.by === undefined || away.by === seat ? '' : portrait(this.lookOf(away.by), 'smug');
    }
    if (changed('holds', holds.join())) {
      find('toy').innerHTML = holds.length ? `${holds.map((other) => portrait(this.lookOf(other), 'sulk')).join('')}<b>${holds.length}/${this.seats.length - 1}</b>` : '';
    }
    find('kit').classList.toggle('gone', !!kit?.gone);
    if (changed('kit', kit ? `${kit.weapon}/${kit.mod ?? ''}/${kit.ammo ?? ''}/${kit.spares}` : '')) {
      const look = this.lookOf(seat);
      find('kit').innerHTML = kit ? `${weaponIcon(kit.weapon, look, kit.mod)}${weaponIcon(kit.weapon, look).repeat(kit.spares)}${'<i></i>'.repeat(kit.ammo ?? 0)}${
        kit.mod ? `<span class="mod-badge" style="--mod:${hex(MOD_COLORS[kit.mod])}">${MODS[kit.mod].name}</span>` : ''}` : '';
    }
  }

  private lookOf(seat: Seat): SeatLook { return this.looks[this.seats[seat]]; }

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
    // Tips make room when a lot is going on.
    const under = `${Math.max(HINT, this.middle.offsetTop + this.middle.offsetHeight + 8)}px`;
    if (this.hint.style.top !== under) this.hint.style.top = under;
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
