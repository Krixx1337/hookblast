import type { Mood } from '../render/feelings';
import { isTeamEvent } from '../sim/rules';
import type { Difficulty } from '../sim/types';
import type { Award } from './awards';
import { castOf, GUMMY_IDS, lookOf, type Contender } from './cast';
import { buttonName, type PadStyle } from './controls/bindings';
import type { Human } from './couch';
import { GAUGES, shareOf, type Gauge } from './gauge';
import { tint } from './hud';
import type { Device } from './input';
import { POINTS_TO_WIN, type Contestant, type Fixture, type MatchMode, type Yard } from './match';
import { ICONS, IMPACT, LOGO, WAVES, wobbly } from './art';
import { portrait } from './portrait';
import { DIFFICULTIES, type Stats } from './profile';
import { cap, keyLabel, withCaps } from './prompts';
import { ACTION_NAMES, ACTIONS, BUTTON_ACTIONS, type Level, type Settings, type Toggle } from './settings';
import { ARENAS, DIFFICULTY_NAMES, EVENTS, GUMMIES, MIXES, MODES, TWISTS, YARD_NAMES } from './words';

/** Every screen as HTML. `data-do` names what a button does; app.ts decides what that means. */

const button = (action: string, label: string, look = '', value = '', style = ''): string =>
  `<button type="button" tabindex="-1" data-nav data-do="${action}" data-value="${value}" class="${look}" style="${style}">${label}</button>`;

const legend = (...entries: string[]): string => `<div class="legend">${entries.map((entry) => `<span>${withCaps(entry)}</span>`).join('')}</div>`;
const heading = (text: string, line = ''): string => `<h2 class="heading">${text}</h2>${line && `<p class="subheading">${line}</p>`}`;
const RING = '<i class="ring"></i>';
/** GitHub's mark, afloat like everybody else. */
const SOURCE = `<a class="source" href="https://github.com/Krixx1337/hookblast" target="_blank" rel="noopener noreferrer" tabindex="-1" data-nav aria-label="Hookblast is open source. See the code on GitHub">
  <span class="float"><svg viewBox="-2 -2 28 28" aria-hidden="true"><circle cx="12" cy="12" r="12.6"/><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg>${RING}</span>
  <b>Take it apart!<small>Open source on GitHub</small></b></a>`;

export function title(me: Contender, others: readonly Contender[], stats: Stats): string {
  const [victim, ...watching] = [others[2], others[0], others[1]];
  const swimmers = watching.map(({ look }, index) =>
    `<div class="swimmer" style="${tint(look)};--n:${index}">${portrait(look, index ? 'joy' : 'smug')}${RING}</div>`);
  const streak = stats.streak > 1 ? `<div class="sticker">${stats.streak} wins in a row!</div>`
    : stats.bestStreak > 1 ? `<div class="sticker">Best streak: ${stats.bestStreak}</div>` : '';
  return `<div class="title">${WAVES}<div class="pool">${swimmers.join('')}</div>
    <div class="swinger" style="${tint(me.look)}"><i class="rope"></i>${portrait(me.look, 'shout')}</div>
    <div class="victim" style="${tint(victim.look)}">${IMPACT}${portrait(victim.look, 'panic')}<i class="drop"></i><i class="drop"></i><i class="drop"></i></div>
    ${LOGO}${streak}
    ${button('play', 'Play', 'big play')}
    <div class="row">
      ${button('open', 'Events', 'pill pink', 'modes')}
      ${button('open', 'Couch party', 'pill green', 'couch')}
      ${button('open', 'My gummy', 'pill purple', 'gummy')}
      ${button('open', 'Settings', 'pill blue', 'settings')}
    </div>
    <nav class="older"><a href="/classic.html" tabindex="-1" data-nav>Play Classic</a></nav>
    ${SOURCE}
  </div>`;
}

export function modes(chosen: MatchMode, difficulty: Difficulty, humans: readonly Human[]): string {
  const cards = MODES.map(({ mode, name, line }) =>
    button('start', `<span class="art">${ICONS[mode]}</span><b>${name}</b><small>${line}</small>`, `card mode ${mode} ${mode === chosen ? 'first' : ''}`, mode)).join('');
  const crew = humans.length > 1
    ? `<div class="crew">${castOf(humans).slice(0, humans.length).map(({ look }) => `<span style="${tint(look)}">${portrait(look, 'joy')}${look.name}</span>`).join('')}</div>` : '';
  const levels = humans.length === 4 ? '' : `<div class="levels"><span>Bots</span>${DIFFICULTIES.map((level) =>
    button('difficulty', `<b>${DIFFICULTY_NAMES[level].name}</b><small>${DIFFICULTY_NAMES[level].line}</small>`, `level ${level} ${level === difficulty ? 'chosen' : ''}`, level)).join('')}</div>`;
  return `<div class="modes">${heading('Pick your splash')}${crew}<div class="cards">${cards}</div>${levels}
    ${legend('<k confirm> Dive in', '<k back> Back')}</div>`;
}

export function gummyPicker(chosen: string): string {
  const cards = GUMMY_IDS.map((gummy) => {
    const look = lookOf(gummy);
    return button('gummy', `<span class="art float">${portrait(look, gummy === chosen ? 'joy' : 'ready')}${RING}</span><b>${look.name}</b><small>${GUMMIES[gummy]}</small>`,
      `card gummy-card ${gummy === chosen ? 'first' : ''}`, gummy, tint(look));
  }).join('');
  return `<div class="gummies">${heading('Who are you?', 'The other three will be coming for you.')}<div class="cards">${cards}</div>
    ${legend('<k confirm> That’s me', '<k back> Back')}</div>`;
}

const deviceName = (device: Device): string => (typeof device === 'object' ? `Controller ${device.pad + 1}` : 'Keyboard + mouse');

export function couch(humans: readonly Human[], pads: number): string {
  const cast = castOf(humans);
  // There is only one keyboard, so once it's taken the empty seats ask for a controller.
  const join = humans.some(({ device }) => device === 'keyboard') ? '<kbd>A</kbd>' : cap('join');
  const slots = [0, 1, 2, 3].map((index) => {
    const { look } = cast[index];
    const human = humans[index];
    if (!human) {
      return `<div class="slot empty"><span class="art">${portrait(look)}</span>
        <b>${join} to join</b><small>or ${look.name} plays</small></div>`;
    }
    return `<div class="slot joined" style="${tint(look)}"><em>P${index + 1}</em><span class="art float">${portrait(look, 'joy')}${RING}</span>
      <b><i class="arrow">◀</i>${lookOf(human.gummy).name}<i class="arrow">▶</i></b><small>${deviceName(human.device)}</small></div>`;
  }).join('');
  const line = pads === 0 ? 'Plug in controllers and press a button on each.' : 'One on keyboard and mouse, the rest on controllers.';
  return `<div class="couch">${heading('Who’s playing?', line)}<div class="cards">${slots}</div>
    <button type="button" tabindex="-1" data-do="couch-ready" class="big ready" ${humans.length === 0 ? 'disabled' : ''}>Let’s go ${cap('start')}</button>
    ${legend('<k join> Join', '◀ ▶ Change gummy', '<k back> Leave')}</div>`;
}

const LEVEL_NAMES: Readonly<Record<Level, string>> = { master: 'Volume', music: 'Music', effects: 'Sounds', shake: 'Screen shake' };
export const LEVEL_STEPS = 10;

export function bubblesFor(value: number): string {
  return Array.from({ length: LEVEL_STEPS }, (_, index) => `<i data-step="${index + 1}" class="${index < Math.round(value * LEVEL_STEPS) ? 'on' : ''}"></i>`).join('');
}

/** `waiting` is the binding that takes the next press, like `key jump`. */
export function settingsScreen(settings: Readonly<Settings>, style: PadStyle, cast: readonly Contender[], waiting?: string): string {
  const slider = (level: Level) => `<div class="setting" data-nav data-do="level" data-range="${level}" data-value="${level}"><span>${LEVEL_NAMES[level]}</span><span class="bubbles">${bubblesFor(settings[level])}</span></div>`;
  const gauge = (id: Gauge) => `<div class="bind-row gauge-row" data-nav data-range="${id}"><span>${GAUGES[id].name}</span><span class="track" style="--at:${shareOf(id, settings[id])}"></span><b>${settings[id]}</b></div>`;
  const toggle = (key: Toggle, name: string, look = 'setting') =>
    button('toggle', `<span>${name}</span><span class="switch ${settings[key] ? 'on' : ''}"></span>`, look, key);
  const bind = (id: string, shown: string) =>
    button('bind', waiting === id ? '<em>Press one…</em>' : `<kbd>${shown}</kbd>`, `bind ${waiting === id ? 'waiting' : ''}`, id);
  const rows = ACTIONS.map((action) => {
    const padAction = BUTTON_ACTIONS.find((name) => name === action);
    return `<div class="bind-row"><span>${ACTION_NAMES[action]}</span>${bind(`key ${action}`, keyLabel(settings.keys[action][0]))}
      ${padAction ? bind(`pad ${padAction}`, buttonName(settings.buttons[padAction][0], style)) : '<span class="fixed"><kbd>Left stick</kbd></span>'}</div>`;
  }).join('');
  const loafer = (id: number, mood: Mood, place: string) => `<span class="loafer ${place}" style="${tint(cast[id].look)}">${portrait(cast[id].look, mood)}</span>`;
  return `<div class="settings">${WAVES}${heading(wobbly('Settings'))}<div class="columns">
    <section class="lilo pink">${loafer(0, settings.muted ? 'sulk' : 'joy', 'on-top')}${(['master', 'music', 'effects', 'shake'] as const).map(slider).join('')}
      ${toggle('muted', 'Mute everything')}${toggle('flashes', 'Bright flashes')}${toggle('followCamera', 'Follow camera (solo)')}${gauge('zoom')}</section>
    <section class="lilo yellow">${loafer(1, waiting ? 'panic' : 'smug', 'on-top right')}<div class="bind-row head"><span>Controls</span><span>Keyboard</span><span>Controller</span></div>${rows}
      ${(['mouseSens', 'mouseDistance'] as const).map(gauge).join('')}
      <div class="halves">${toggle('rawMouse', 'Raw mouse', 'setting half')}${toggle('showFps', 'Show FPS', 'setting half')}</div></section></div>
    <div class="row">${button('back', 'Done', 'big')}${button('reset', 'Reset all', 'pill blue')}</div></div>`;
}

export function pause(mode: MatchMode, points: readonly number[], cast: readonly Contender[], lost?: string, yard?: Yard): string {
  const scored = mode !== 'playground';
  const most = Math.max(...points);
  // Everyone floats about while they wait, whoever is ahead looking pleased about it.
  const floaters = cast.map(({ look }, id) => {
    const mood = scored && most > 0 && points[id] === most ? 'smug' : id === 0 ? 'phew' : 'ready';
    return `<div class="swimmer" style="${tint(look)};--n:${id}">${scored ? `<b class="tally">${points[id]}</b>` : ''}${portrait(look, mood)}${RING}</div>`;
  }).join('');
  return `<div class="break">${WAVES}<div class="pool">${floaters}</div>
    ${heading(wobbly(lost ? 'Controller’s gone!' : 'Paused'), lost)}
    ${button('resume', lost ? 'Carry on' : 'Back in!', 'big')}
    ${scored ? '' : `<div class="row yards">${(Object.keys(YARD_NAMES) as Yard[]).filter((id) => id !== yard).map((id) => button('yard', YARD_NAMES[id], 'pill purple', id)).join('')}</div>`}
    <div class="row">${mode === 'playground' ? button('again', 'Start over', 'pill green') : ''}${button('open', 'Settings', 'pill blue', 'settings')}${button('quit', 'Leave', 'pill pink')}</div>
    ${legend('<k jump> Jump', '<k fire> Fire', '<k hook> Hook')}</div>`;
}

/** `first` is the first time this event comes up in a match, which explains the goal. */
export function intro({ event, arena, seats, decider, twist, mix, variant }: Fixture, cast: readonly Contender[], points: readonly number[], first: boolean): string {
  const face = (id: Contestant) => `<span class="mini" style="${tint(cast[id].look)}">${portrait(cast[id].look, 'scheming')}<small>${cast[id].look.name}</small></span>`;
  const versus = '<em>vs</em>';
  const teamEvent = isTeamEvent(event);
  const close = points.flatMap((value, id) => (value === POINTS_TO_WIN - 1 ? [id] : []));
  let faces = close.length > 0 ? `<em class="alert">Match point</em>${close.map(face).join('')}` : '';
  if (decider) faces = decider.map(face).join(versus);
  else if (teamEvent) faces = `${seats.slice(0, 2).map(face).join('')}${versus}${seats.slice(2).map(face).join('')}`;
  const rival = cast[seats.find((id) => cast[id].human === undefined) ?? seats[seats.length - 1]];
  const heroes = teamEvent || faces ? '' : `<span class="hero-left">${portrait(cast[0].look, 'shout')}</span><span class="hero-right">${portrait(rival.look, 'scheming')}</span>`;
  const words = mix ? MIXES[mix] : EVENTS[event];
  const goal = decider ? 'All tied up! Whoever lasts longest takes it all.' : first ? words.goal : '';
  const change = variant ?? (twist && TWISTS[twist]);
  const badge = change ? `<div class="variant-badge"><b>★ ${change.name}</b><span>${change.line}</span></div>` : '';
  return `<div class="intro ${decider ? 'showdown' : mix ?? event}"><div class="banner">${heroes}<h2>${decider ? 'Showdown!' : words.name}</h2>
    ${goal && `<p>${goal}</p>`}${badge}${faces && `<div class="faces">${faces}</div>`}</div>
    <div class="place"><b>${ARENAS[arena].name}</b><span>${ARENAS[arena].twist}</span></div></div>`;
}

/** Swimming lanes. `before` and `after` are the points around this round. */
export function result(headline: string, line: string, cast: readonly Contender[], before: readonly number[], after: readonly number[]): string {
  const share = (value: number) => Math.min(1, value / POINTS_TO_WIN);
  const best = Math.max(...after);
  const winners = cast.filter((_, id) => after[id] > before[id]);
  const faces = winners.map(({ look }) => portrait(look, 'joy')).join('');
  const marks = Array.from({ length: POINTS_TO_WIN - 1 }, (_, i) =>
    `<i aria-hidden="true" style="left:${share(i + 1) * 100}%">${i + 1}</i>`).join('');
  const lanes = cast.map(({ look }, id) => {
    const gain = after[id] - before[id];
    const leader = best > 0 && after[id] === best;
    const crown = leader ? `<svg class="lead-crown" viewBox="0 0 32 26" role="img" aria-label="Match leader">
      <path d="M5 22 2 6l8 6 6-10 6 10 8-6-3 16Z" fill="#ffdf3d" stroke="#382253" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M7 18h18" stroke="#ff982d" stroke-width="3"/></svg>` : '';
    return `<div class="lane${gain ? ' gained' : ''}" style="${tint(look)};--from:${share(before[id])};--to:${share(after[id])}">
      <span class="who">${look.name}${crown}</span>
      <div class="water"><div class="course">${marks}
        <div class="swim"><span class="racer">${portrait(look, gain ? 'joy' : 'ready')}${RING}</span></div>
      </div></div>
      <b>${gain ? `<small>+${gain}</small>` : ''}${after[id]}</b></div>`;
  }).join('');
  return `<div class="result">
    <div class="round-cheer">${faces}<div><h2>${headline}</h2><p>${line}</p></div></div>
    <div class="race"><div class="goal">First to ${POINTS_TO_WIN}</div><div class="lanes">${lanes}</div></div>
    ${legend('<k confirm> Next')}</div>`;
}

interface PodiumInfo {
  cast: readonly Contender[];
  points: readonly number[];
  champion: Contestant;
  awards: readonly Award[];
  headline: string;
  line: string;
  /** A harder level to offer. */
  harder?: Difficulty;
}

const CONFETTI = `<div class="confetti">${Array.from({ length: 46 }, (_, index) =>
  `<i style="--x:${(index * 61.8) % 100};--d:${((index * 37) % 23) / 10}s;--h:${(index * 67) % 360}"></i>`).join('')}</div>`;

export function podium({ cast, points, champion, awards, headline, line, harder }: PodiumInfo): string {
  const others = cast.map((_, id) => id).filter((id) => id !== champion).sort((a, b) => points[b] - points[a]);
  const rank = (id: Contestant) => (id === champion ? 1 : 2 + others.findIndex((other) => points[other] === points[id]));
  const stands = [others[1], champion, others[0], others[2]].map((id) => {
    const { look } = cast[id];
    const mood = id === champion ? 'joy' : rank(id) === 2 ? 'smug' : 'sulk';
    return `<div class="stand r${rank(id)}" style="${tint(look)}"><span class="hero">${portrait(look, mood)}</span>
      <div class="block"><b>${rank(id)}</b><small>${look.name}</small></div></div>`;
  }).join('');
  const cards = awards.map((award, index) => `<li style="${tint(cast[award.winner].look)};--n:${index}">${portrait(cast[award.winner].look, 'joy')}
    <span><b>${award.title}</b><small>${award.line}</small></span></li>`).join('');
  return `<div class="podium">${CONFETTI}<h2>${headline}</h2><p>${line}</p>
    <div class="stands">${stands}</div><ul class="awards">${cards}</ul>
    <div class="row">${button('rematch', 'Rematch!', 'big')}${harder ? button('harder', `Try ${DIFFICULTY_NAMES[harder].name}`, 'pill pink', harder) : ''}
      ${button('open', 'Events', 'pill purple', 'modes')}${button('quit', 'Home', 'pill blue')}</div></div>`;
}
