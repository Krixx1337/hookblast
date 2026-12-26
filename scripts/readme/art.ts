/** The drawn pictures of the README. `build.mjs` opens this page and saves what `draw` returns. */
import { cardOf, type CardId } from '../../src/party/shell/variants';
import { ICONS } from '../../src/party/shell/art';
import type { MatchMode } from '../../src/party/shell/match';
import { GUMMIES, MODES } from '../../src/party/shell/words';
import styles from '../../src/party/style.css?raw';
import { CHARACTERS, type CharacterId } from '../../src/party/render/style';
import {
  backdrop, balloon, BLUE, boom, drops, duck, flash, GREEN, gummy, GUMMY, INK, label, letters, lines, pill, PINK, PURPLE, round, sheet, star, vinyl, WAVE_CSS, waves, weapon, widthOf, YELLOW,
  type Plate, type Theme, type Water,
} from './kit';

const WATER: Readonly<Record<Theme, Water>> = {
  day: { top: '#1fb0f2', deep: '#1586d8', foam: 'white' },
  night: { top: '#2f55d4', deep: '#1f2f96', foam: '#c9e2ff' },
};
/** Light mode is a match by day at the main pool, dark mode one at night at the carnival. */
const PLACE = { day: 'raft', night: 'swing' } as const;

/** The backdrop without the octopus's cheeks, for where its eyes are hidden and they would be two pink smudges. */
const faceless = (theme: Theme, look: { x: number; y: number }): string => backdrop(PLACE[theme], look).replace(/<[^<>]*#ff9ec4[^<>]*\/>/g, '');

/** The logo is the level: Zest shoots it from the top of the H, and Pip hangs off the k to hammer Taffy into next week. */
function hero(theme: Theme): Plate {
  const size = 214;
  const base = 322;
  const word = letters('Hookblast', size, 0);
  const whole = word[8].x + word[8].width / 2;
  const left = 640 - whole / 2;
  const lift = [4, -2, 5, -3, 3, -4, 2, -2, 5];
  const tilt = [-5, 3, -3, 2, -2, 4, -3, 3, 6];
  const logo = word.map(({ d, x }, i) => {
    const at = `translate(${round(left + x)} ${base + lift[i]}) rotate(${tilt[i]})`;
    const edge = `stroke="${INK}" stroke-width="30" stroke-linejoin="round"`;
    // The last three are where the grenade lands.
    return { shadow: `<g class="${i > 5 ? `hit h${i}` : `bob b${i}`}"><path transform="translate(0 15) ${at}" d="${d}" fill="${INK}" ${edge}/><path transform="${at}" d="${d}" fill="${INK}" ${edge}/></g>`, face: `<g class="${i > 5 ? `hit h${i}` : `bob b${i}`}"><path transform="${at}" d="${d}" fill="${i < 4 ? 'white' : YELLOW}"/></g>` };
  });
  const hook = { x: round(left + word[3].x + 26), y: base + 14 };
  const rope = 128;
  const top = left + word[0].x;
  const css = `${WAVE_CSS}
    .bob{animation:bob 2.4s ease-in-out infinite}${[0, 1, 2, 3, 4, 5].map((i) => `.b${i}{animation-delay:${round(-i * 0.3)}s}`).join('')}@keyframes bob{50%{transform:translateY(-5px)}}
    .swing{transform-origin:${hook.x}px ${hook.y}px;transform:rotate(-46deg);animation:swing 4.8s infinite}
    @keyframes swing{0%{transform:rotate(-24deg);animation-timing-function:ease-in-out}22%{transform:rotate(52deg);animation-timing-function:cubic-bezier(.6,0,.75,1)}44%,49%{transform:rotate(-52deg);animation-timing-function:ease-in-out}72%{transform:rotate(38deg);animation-timing-function:ease-in-out}100%{transform:rotate(-24deg)}}
    .off{animation:off 4.8s infinite}@keyframes off{0%,43%{transform:none;animation-timing-function:cubic-bezier(.2,.6,.5,1)}60%{transform:translate(420px,-210px);animation-timing-function:step-end}61%{transform:translate(0,-620px);animation-timing-function:cubic-bezier(.5,0,.9,.6)}80%{transform:none;animation-timing-function:ease-out}84%{transform:translateY(-22px);animation-timing-function:ease-in}88%,100%{transform:none}}
    .spin{transform-box:fill-box;transform-origin:center;animation:spin 4.8s infinite linear}@keyframes spin{0%,43%{transform:none}60%{transform:rotate(620deg)}61%,100%{transform:rotate(720deg)}}
    .calm{animation:calm 4.8s step-end infinite}@keyframes calm{0%{opacity:1}43%{opacity:0}82%{opacity:1}}
    .scared{opacity:0;animation:scared 4.8s step-end infinite}@keyframes scared{0%{opacity:0}43%{opacity:1}82%{opacity:0}}
    .fx{opacity:0;transform-box:fill-box;transform-origin:center;animation:fx 4.8s infinite}@keyframes fx{0%,42.9%{opacity:0;transform:scale(.3)}43%{opacity:1;transform:scale(.6)}46%{transform:scale(1.12)}53%{opacity:1;transform:scale(1)}58%,100%{opacity:0;transform:scale(1.2)}}
    .bang{animation-delay:-.58s}
    .shotx{animation:shotx 4.8s linear infinite;opacity:0}@keyframes shotx{0%,10.9%{opacity:0;transform:none}11%{opacity:1;transform:none}31%{opacity:1;transform:translateX(610px)}31.1%,100%{opacity:0;transform:translateX(610px)}}
    .shoty{animation:shoty 4.8s infinite}@keyframes shoty{0%,11%{transform:none;animation-timing-function:cubic-bezier(.2,.6,.5,1)}20%{transform:translateY(-52px);animation-timing-function:cubic-bezier(.5,0,.8,.5)}31%,100%{transform:translateY(46px)}}
    .kick{animation:kick 4.8s infinite}@keyframes kick{0%,10.9%{transform:none}12%{transform:translate(-14px,-6px) rotate(-1deg)}18%,100%{transform:none}}
    .hit{animation:hit 4.8s infinite}.h6{animation-delay:.06s}.h7{animation-delay:.02s}@keyframes hit{0%,31%{transform:none;animation-timing-function:cubic-bezier(.1,.7,.4,1)}36%{transform:translateY(-34px);animation-timing-function:cubic-bezier(.6,0,.9,.5)}42%{transform:translateY(6px)}45%{transform:translateY(-8px)}48%,100%{transform:none}}
    .float{animation:float 3.1s ease-in-out infinite}@keyframes float{50%{transform:translateY(9px) rotate(.6deg)}}
    .lobx{opacity:0;animation:lobx 4.8s linear infinite}@keyframes lobx{0%,63.9%{opacity:0;transform:none}64%{opacity:1}82%{opacity:1;transform:translateX(${round(top - 196)}px)}82.1%,100%{opacity:0;transform:translateX(${round(top - 196)}px)}}
    .loby{animation:loby 4.8s infinite}@keyframes loby{0%,64%{transform:none;animation-timing-function:cubic-bezier(.15,.6,.5,1)}82%,100%{transform:translateY(-400px)}}
    .wet{animation-delay:1.88s}
    .tag{transform-box:fill-box;transform-origin:center;animation:breathe 1.5s ease-in-out infinite}@keyframes breathe{50%{transform:scale(1.05,.97)}}
    .rattle{animation:rattle 4.8s infinite}@keyframes rattle{0%,47%{transform:none}50%{transform:translate(14px,-10px) rotate(9deg)}54%{transform:rotate(-7deg)}58%{transform:rotate(4deg)}62%,100%{transform:none}}`;
  const water = WATER[theme];
  return {
    width: 1280, height: 620, css,
    alt: 'Hookblast Party. The logo is the arena: a pink cat swings from the letter k and hammers a yellow candy off a floating platform while a green blob fires grenades at the letters and a purple bunny in a rubber duck throws water balloons.',
    body: `<g transform="translate(0 -62)">${faceless(theme, { x: 780, y: 420 })}</g>
      ${waves(1280, 536, 100, water, 1)}
      ${logo.map(({ shadow }) => shadow).join('')}${logo.map(({ face }) => face).join('')}
      <g class="kick">${gummy('blob', 'scheming', top + 2, 128, { size: 2.6, weapon: 'grenade', aim: -14 })}</g>
      <g transform="translate(${round(top + 98)} 106)"><g class="shotx"><g class="shoty"><circle r="13" fill="${GUMMY.blob}" stroke="${INK}" stroke-width="6"/><path d="M-9-3q9-6 18 0" stroke="${INK}" stroke-width="5" fill="none"/></g></g></g>
      <g transform="translate(1008 150)"><g class="fx bang">${boom(92)}</g></g>
      <g transform="translate(${round(top + 6)} 118)"><g class="fx wet"><path d="${star(14, 82, 50)}" fill="#8fe4ff" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><path d="${star(11, 56, 32, 0.3)}" fill="white"/></g></g>
      ${vinyl(806, 494, 212, 46, theme === 'day' ? '#ff8a24' : '#e8484e')}
      <g class="off"><g class="spin"><g class="calm">${gummy('candy', 'ready', 890, 444, { size: 2.55, flip: true })}</g><g class="scared">${gummy('candy', 'panic', 890, 444, { size: 2.55, flip: true, rotate: 18 })}</g></g></g>
      <g transform="translate(1052 372) rotate(7)"><g class="tag"><g class="rattle"><rect x="-112" y="-32" width="224" height="78" rx="24" fill="${INK}" stroke="${INK}" stroke-width="8"/><rect x="-112" y="-42" width="224" height="78" rx="24" fill="${PINK}" stroke="${INK}" stroke-width="8"/><path d="M-88-29H88" stroke="white" stroke-width="7" stroke-linecap="round" opacity=".45"/>${label('Party', 0, 18, 62, { edge: 0.18, drop: 0 })}</g></g></g>
      <g transform="translate(846 420)"><g class="fx">${flash(92, GUMMY.cat)}</g></g>
      <g class="swing"><path d="M${hook.x} ${hook.y}v${rope}" stroke="${INK}" stroke-width="15" stroke-linecap="round"/><path d="M${hook.x} ${hook.y}v${rope}" stroke="#ff8cc0" stroke-width="6" stroke-linecap="round"/>${gummy('cat', 'shout', hook.x, hook.y + rope + 26, { size: 2.7, rotate: 46, weapon: 'hammer', aim: -14 })}</g>
      <circle cx="${hook.x}" cy="${hook.y}" r="15" fill="#ffd42e" stroke="${INK}" stroke-width="6"/><circle cx="${hook.x}" cy="${hook.y}" r="4.5" fill="${INK}"/>
      <g class="float">${duck('bunny', 'joy', 190, 528, 2.5)}</g>
      <g transform="translate(196 474)"><g class="lobx"><g class="loby"><g transform="scale(2.4)">${balloon(GUMMY.bunny)}</g></g></g></g>
      ${waves(1280, 572, 60, water)}`,
  };
}

/** What the game is, in its own lettering. White with a thick edge reads on both themes. */
function tagline(): Plate {
  const [first, second] = ['Grapple your friends.', 'Throw them in the pool.'];
  const [size, gap] = [59, 26];
  const left = 640 - (widthOf(first, size) + gap + widthOf(second, size)) / 2;
  if (left < 8) throw new Error('The tagline is too long');
  return {
    width: 1280, height: 96, card: false, alt: `${first} ${second}`,
    body: `<g transform="rotate(-.7 640 48)">${label(first, left, 66, size, { anchor: 'start' })}${label(second, 1280 - left, 66, size, { anchor: 'end', fill: YELLOW })}</g>`,
  };
}

/** The button by itself, so that it can be one. */
const play = (text: string): Plate => ({
  width: 560, height: 158, card: false, alt: text,
  css: '.b{transform-origin:280px 74px;animation:b 1.5s ease-in-out infinite}@keyframes b{50%{transform:scale(1.03,.97)}}',
  body: `<g class="b">${pill(text, 280, 72, 520, 112, 66)}</g>`,
});

/** Headlines slam in between sections the way rounds do between fights. Whoever is on them has something to say about it. */
function sash(text: string, fill: string, who: CharacterId, mood: Parameters<typeof gummy>[1], other: CharacterId, reply: Parameters<typeof gummy>[1]): Plate {
  const size = 66;
  const half = Math.max(330, widthOf(text, size) / 2 + 150);
  if (half > 610) throw new Error(`"${text}" is too long for a sash`);
  const [a, b] = [640 - half, 640 + half];
  const seams = Array.from({ length: Math.floor(half * 2 / 118) }, (_, i) => a + 59 + i * 118);
  return {
    width: 1280, height: 236, card: false, alt: text,
    css: '.l,.r{animation:hop 1.1s ease-in-out infinite}.r{animation-delay:-.55s}@keyframes hop{50%{transform:translateY(-9px)}}',
    body: `<g transform="translate(0 58) rotate(-1.6 640 96)">
      <path d="M${a + 30} 70h-82l28 40-28 40h82zM${b - 30} 52h82l-28 44 28 44h-82z" fill="${fill}" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/><path d="M${a + 30} 70h-82l28 40-28 40h82zM${b - 30} 52h82l-28 44 28 44h-82z" fill="${INK}" opacity=".32"/>
      <g class="l">${gummy(who, mood, a + 64, 24, { size: who === 'bunny' ? 1.8 : 2.1, rotate: -8 })}</g><g class="r">${gummy(other, reply, b - 64, 24, { size: 2.1, flip: true, rotate: 8 })}</g>
      <rect x="${a}" y="58" width="${half * 2}" height="94" rx="14" fill="${INK}" stroke="${INK}" stroke-width="8"/>
      <rect x="${a}" y="50" width="${half * 2}" height="94" rx="14" fill="${fill}"/>
      ${seams.map((x) => `<path d="M${round(x)} 52v90" stroke="${INK}" stroke-width="3.5" opacity=".16"/><path d="M${round(x + 4)} 52v90" stroke="white" stroke-width="3" opacity=".2"/>`).join('')}
      <path d="M${a + 18} 61H${b - 18}" stroke="white" stroke-width="8" stroke-linecap="round" opacity=".45"/><path d="M${a + 14} 135H${b - 14}" stroke="${INK}" stroke-width="9" stroke-linecap="round" opacity=".14"/>
      <rect x="${a}" y="50" width="${half * 2}" height="94" rx="14" fill="none" stroke="${INK}" stroke-width="8"/>
      ${label(text, 640, 119, size)}</g>`,
  };
}

/** The whole game in three pictures. */
function how(theme: Theme): Plate {
  const night = theme === 'night';
  const water = WATER[theme];
  const colors = night ? ['#4b2f9c', '#a1265f', '#173f9e'] : ['#ffc52b', '#ff5fa0', '#3ec1fb'];
  const rays = (x: number, y: number, id: string) => `<g clip-path="url(#${id})"><g transform="translate(${x} ${y})"><g class="rays"><path fill="white" opacity="${night ? 0.09 : 0.22}" d="${Array.from({ length: 14 }, (_, i) => {
    const [from, to] = [i / 14 * Math.PI * 2, (i + 0.5) / 14 * Math.PI * 2];
    return `M0 0L${round(Math.cos(from) * 700)} ${round(Math.sin(from) * 700)}L${round(Math.cos(to) * 700)} ${round(Math.sin(to) * 700)}Z`;
  }).join('')}"/></g></g>`;
  const panels = ['M0 0H452L412 440H0Z', 'M452 0H868L828 440H412Z', 'M868 0H1280V440H828Z'];
  const step = (n: number, text: string, x: number) => `<g transform="translate(${x} 58) rotate(-3)"><circle cx="${round(-widthOf(text, 53) / 2 - 42)}" cy="-3" r="29" fill="white" stroke="${INK}" stroke-width="7"/>${label(String(n), -widthOf(text, 53) / 2 - 42, 11, 40, { fill: INK, edge: 0 })}${label(text, 4, 17, 53)}</g>`;
  return {
    width: 1280, height: 440,
    alt: 'Three comic panels. 1, hook them: the pink cat has a panicking yellow candy on the end of its hook. 2, whack them: the green blob hammers the yellow candy. 3, splash: the candy lands in the pool.',
    css: `${WAVE_CSS}.rays{animation:turn 50s linear infinite}@keyframes turn{to{transform:rotate(1turn)}}
      .yank{transform-origin:178px 326px;animation:yank 1.7s ease-in-out infinite alternate}@keyframes yank{from{transform:rotate(-7deg)}to{transform:rotate(9deg)}}.flail{transform-origin:334px 220px;animation:flail .34s ease-in-out infinite alternate}@keyframes flail{from{transform:rotate(-7deg)}to{transform:rotate(7deg)}}
      .bash{transform-origin:560px 330px;animation:bash 1.3s infinite}@keyframes bash{0%,100%{transform:rotate(-14deg);animation-timing-function:cubic-bezier(.5,0,.9,.5)}22%{transform:rotate(10deg)}45%{transform:rotate(6deg);animation-timing-function:ease-in-out}}
      .ow{transform-box:fill-box;transform-origin:center;animation:ow 1.3s infinite}@keyframes ow{0%,18%{opacity:0;transform:scale(.4)}22%{opacity:1;transform:scale(1.15)}48%{opacity:1;transform:scale(1)}56%,100%{opacity:0;transform:scale(1.15)}}
      .hurt{animation:hurt 1.3s infinite}@keyframes hurt{0%,20%{transform:none}28%{transform:translate(20px,-10px) rotate(1deg)}60%,100%{transform:none}}
      .up{animation:up 1.5s ease-in-out infinite}@keyframes up{50%{transform:translateY(-12px) scaleY(1.03)}}.up{transform-origin:1050px 380px}.sit{animation:sit 2.4s ease-in-out infinite}@keyframes sit{50%{transform:translateY(8px)}}`,
    body: `<defs>${panels.map((d, i) => `<clipPath id="p${i}"><path d="${d}"/></clipPath>`).join('')}</defs>
      ${panels.map((d, i) => `<path d="${d}" fill="${colors[i]}"/>`).join('')}
      ${rays(205, 260, 'p0')}</g>${rays(640, 270, 'p1')}</g>${rays(1050, 270, 'p2')}</g>
      <g clip-path="url(#p0)">${vinyl(-30, 384, 290, 80, '#24b4f0')}<g class="yank"><path d="M178 326 312 236" stroke="${INK}" stroke-width="18" stroke-linecap="round"/><path d="M178 326 312 236" stroke="#ff8cc0" stroke-width="7" stroke-linecap="round"/><g class="flail">${gummy('candy', 'panic', 334, 220, { size: 2.7, flip: true, rotate: 16 })}</g></g>${gummy('cat', 'scheming', 116, 332, { size: 3.2 })}<circle cx="178" cy="328" r="15" fill="${GUMMY.cat}" stroke="#5e1a53" stroke-width="7"/></g>
      <g clip-path="url(#p1)">${vinyl(400, 384, 480, 80, '#ff8a24')}<g class="hurt">${gummy('candy', 'ouch', 736, 328, { size: 3.5, flip: true, rotate: 10 })}</g><g transform="translate(664 292)"><g class="ow">${flash(82, GUMMY.blob)}</g></g><g class="bash">${gummy('blob', 'shout', 546, 328, { size: 3.5, weapon: 'hammer', aim: -10 })}</g></g>
      <g clip-path="url(#p2)">${waves(1280, 330, 120, water, 1)}<g class="up"><path d="M950 390Q968 268 920 226Q984 246 998 300Q1006 190 976 138Q1040 188 1050 290Q1064 188 1124 138Q1094 190 1102 300Q1116 246 1180 226Q1132 268 1150 390Z" fill="#dff6ff" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>${drops('#dff6ff', [[900, 196, 11, -24], [1200, 186, 13, 24], [1050, 148, 13, 0]])}</g><g class="sit">${gummy('candy', 'sulk', 1050, 330, { size: 3.4 })}</g>${waves(1280, 372, 80, water)}</g>
      <path d="M452-4 412 444M868-4 828 444" stroke="${INK}" stroke-width="11"/><path d="M452-4 412 444M868-4 828 444" stroke="white" stroke-width="0"/>
      ${step(1, 'Hook them', 236)}${step(2, 'Whack them', 684)}${step(3, 'Splash!', 1096)}`,
  };
}

/** Real cards, with the words they have in the game. */
function cards(): Plate {
  const hand: readonly { id: CardId; fill: string; art: string }[] = [
    { id: 'heavy-planet', fill: '#5a49e0', art: `<circle r="46" fill="#8d7bff" stroke="${INK}" stroke-width="7"/><path d="M-14 26q16-7 32-2" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round" opacity=".5"/><g transform="rotate(-16)"><ellipse rx="74" ry="17" fill="none" stroke="${INK}" stroke-width="18"/><ellipse rx="74" ry="17" fill="none" stroke="${YELLOW}" stroke-width="8"/><path d="M-46 0A46 46 0 0 1 46 0Z" fill="#8d7bff"/><path d="M-46-2A46 46 0 0 1 46-2" fill="none" stroke="${INK}" stroke-width="7"/><path d="M-24-25q12 7 28-1" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round" opacity=".45"/></g>` },
    { id: 'freeze-lasers', fill: '#2f9fe0', art: `<g transform="translate(-6 4) rotate(-18)">${weapon('laser', 0, 0, 2.7)}</g>` },
    { id: 'bomb-boomerang', fill: '#ff8a24', art: weapon('boomerang', 0, 0, 2.5, -20, 0xff3f95, 'bomb') },
    { id: 'hammers', fill: PINK, art: weapon('hammer', 0, 0, 3.1, -48) },
    { id: 'bounty', fill: PURPLE, art: `<path d="M-52 40-62-26-26 4 0-48 26 4 62-26 52 40Z" fill="${YELLOW}" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/><circle cy="18" r="9" fill="#ff3b5c" stroke="${INK}" stroke-width="4"/><circle cx="-30" cy="20" r="6" fill="#38b6ff"/><circle cx="30" cy="20" r="6" fill="#38b6ff"/>` },
  ];
  const [w, h] = [238, 372];
  const mid = (hand.length - 1) / 2;
  const one = ({ id, fill, art }: (typeof hand)[number], i: number) => {
    const { name, line } = cardOf(id);
    const off = i - mid;
    return `<g transform="translate(${640 + off * 249} ${round(216 + off * off * 9)}) rotate(${round(off * 2.6)})"><g class="c" style="animation-delay:${round(-i * 0.42)}s">
      <rect x="${-w / 2}" y="${-h / 2 + 9}" width="${w}" height="${h}" rx="28" fill="${INK}" stroke="${INK}" stroke-width="8"/><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="28" fill="white" stroke="${INK}" stroke-width="8"/>
      <rect x="${-w / 2 + 14}" y="${-h / 2 + 14}" width="${w - 28}" height="${h - 28}" rx="18" fill="${fill}"/><path d="M${-w / 2 + 32} ${-h / 2 + 26}H${w / 2 - 32}" stroke="white" stroke-width="7" stroke-linecap="round" opacity=".45"/>
      <g transform="translate(0 -76)"><path d="${star(16, 92, 66)}" fill="white" opacity=".26"/>${art}</g>
      ${lines(name, 0, 53, 33, w - 36, { edge: 0.19 })}
      ${lines(line, 0, 132, 20.5, w - 40, { edge: 0, soft: true })}</g></g>`;
  };
  return {
    width: 1280, height: 470, card: false,
    alt: `Five surprise cards: ${hand.map(({ id }) => `${cardOf(id).name}, ${cardOf(id).line}`).join(' ')}`,
    css: '.c{animation:c 3s ease-in-out infinite}@keyframes c{50%{transform:translateY(-9px) rotate(.8deg)}}',
    body: hand.map(one).join(''),
  };
}

const CAST: readonly { who: CharacterId; mood: Parameters<typeof gummy>[1] }[] = [{ who: 'cat', mood: 'smug' }, { who: 'blob', mood: 'scheming' }, { who: 'bunny', mood: 'joy' }, { who: 'candy', mood: 'terrified' }];

/** Everybody on their swim ring, as in the menu. */
function cast(theme: Theme): Plate {
  const water = WATER[theme];
  const ring = (color: string) => `<ellipse cy="4" rx="112" ry="27" fill="${INK}" stroke="${INK}" stroke-width="7"/><ellipse rx="112" ry="27" fill="white" stroke="${INK}" stroke-width="7"/><path d="M-84-17Q-98 0-84 17L-56 23Q-68 0-56-23ZM-22-26Q-30 0-22 26H8Q0 0 8-26ZM42-24Q38 0 42 24L70 20Q72 0 70-20ZM98-12Q104 0 98 12L112 2V-2Z" fill="${color}"/><ellipse rx="112" ry="27" fill="none" stroke="${INK}" stroke-width="7"/>`;
  return {
    width: 1280, height: 470,
    alt: `The four gummies on swim rings: ${CAST.map(({ who }) => `${CHARACTERS[who].name}, ${GUMMIES[who]}`).join('; ')}.`,
    css: `${WAVE_CSS}.g{animation:g 2.8s ease-in-out infinite}@keyframes g{50%{transform:translateY(13px) rotate(.5deg)}}`,
    body: `<g transform="translate(0 -150)">${backdrop(PLACE[theme], { x: 640, y: 640 })}</g>${waves(1280, 268, 220, water, 1)}
      ${CAST.map(({ who, mood }, i) => `<g class="g" style="animation-delay:${round(-i * 0.7)}s"><g transform="translate(${172 + i * 312} 292)">${gummy(who, mood, 0, -76, { size: 4, flip: i > 1 })}${ring(GUMMY[who])}</g></g>`).join('')}
      ${waves(1280, 330, 160, water)}
      ${CAST.map(({ who }, i) => `${label(CHARACTERS[who].name, 172 + i * 312, 398, 56)}${label(GUMMIES[who], 172 + i * 312, 438, 24, { edge: 0.17, drop: 0, max: 298 })}`).join('')}`,
  };
}

/** What the podium hands out. Titles and lines are the game's, with a number filled in. */
const AWARDS: readonly { who: CharacterId; mood: Parameters<typeof gummy>[1]; title: string; line: string }[] = [
  { who: 'candy', mood: 'dizzy', title: 'Human Piñata', line: 'Took 46 hits, still smiling' },
  { who: 'cat', mood: 'smug', title: 'Gummy Airlines', line: 'Flung someone 19 gummies far' },
  { who: 'blob', mood: 'sulk', title: 'Own Worst Enemy', line: 'Jumped in 3 times. Nobody asked' },
  { who: 'bunny', mood: 'joy', title: 'Clingy', line: '14 grabs. Just wanted a hug' },
  { who: 'blob', mood: 'scheming', title: 'Demolition Dept.', line: '58 floor tiles, gone' },
  { who: 'cat', mood: 'whee', title: 'Spring Chicken', line: '263 jumps. Sit down' },
];

function awards(): Plate {
  const [w, h] = [604, 122];
  return {
    width: 1280, height: 478, card: false,
    alt: `Six awards from the podium: ${AWARDS.map(({ title, line }) => `${title}, ${line}`).join('. ')}.`,
    css: '.a{transform-box:fill-box;transform-origin:center;animation:a 3.4s ease-in-out infinite}@keyframes a{50%{transform:rotate(.7deg) translateY(-4px)}}',
    body: AWARDS.map(({ who, mood, title, line }, i) => `<g transform="translate(${324 + (i % 2) * 632} ${84 + Math.floor(i / 2) * 152}) rotate(${[-1, 0.8, 0.7, -0.9, -0.6, 1][i]})"><g class="a" style="animation-delay:${round(-i * 0.6)}s">
      <rect x="${-w / 2}" y="${-h / 2 + 7}" width="${w}" height="${h}" rx="28" fill="${INK}" stroke="${INK}" stroke-width="7"/><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="28" fill="white"/>
      <path d="M${-w / 2 + 28} ${-h / 2}H${-w / 2 + 128}V${h / 2}H${-w / 2 + 28}A28 28 0 0 1 ${-w / 2} ${h / 2 - 28}V${-h / 2 + 28}A28 28 0 0 1 ${-w / 2 + 28} ${-h / 2}Z" fill="${GUMMY[who]}"/><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="28" fill="none" stroke="${INK}" stroke-width="7"/>
      ${gummy(who, mood, -w / 2 + 64, 8, { size: 2 })}
      ${label(title, -w / 2 + 156, -5, 40, { fill: INK, edge: 0, anchor: 'start', max: w - 176 })}${label(line, -w / 2 + 156, 34, 25, { fill: '#5d5180', edge: 0, anchor: 'start', soft: true, max: w - 176 })}</g></g>`).join(''),
  };
}

/** The end of the page is the bottom of the pool park, and you are in it. */
function finale(theme: Theme): Plate {
  const water = WATER[theme];
  return {
    width: 1280, height: 560,
    alt: 'You scrolled all the way down, so now you are in the pool. A pink cat labelled YOU sits in a rubber duck while the others laugh. A big button says Get me out.',
    css: `${WAVE_CSS}.you{animation:y 2.6s ease-in-out infinite}@keyframes y{50%{transform:translateY(12px) rotate(.6deg)}}.b{transform-origin:640px 236px;animation:b 1.5s ease-in-out infinite}@keyframes b{50%{transform:scale(1.03,.97)}}.ha{animation:ha .5s ease-in-out infinite}.ha2{animation-delay:-.2s}@keyframes ha{50%{transform:translateY(-7px)}}`,
    body: `<g transform="translate(0 -90)">${faceless(theme, { x: 640, y: 560 })}</g>
      ${waves(1280, 372, 200, water, 1)}
      ${vinyl(-30, 322, 330, 60, theme === 'day' ? '#24b4f0' : '#2fa89e')}${vinyl(930, 322, 380, 60, theme === 'day' ? '#24b4f0' : '#2fa89e')}
      <g class="ha">${gummy('blob', 'joy', 118, 268, { size: 2.9 })}</g><g class="ha ha2">${gummy('bunny', 'joy', 1046, 274, { size: 2.4, flip: true })}</g><g class="ha">${gummy('candy', 'joy', 1178, 274, { size: 2.3, flip: true })}</g>
      ${label('You scrolled all the way down.', 640, 76, 58, { max: 1160 })}${label("So now you're in the pool.", 640, 142, 58, { fill: YELLOW, max: 1160 })}
      <g class="b">${pill('Get me out!', 640, 240, 470, 108, 62)}</g>
      <g class="you">${duck('cat', 'sulk', 640, 442, 3)}<g transform="translate(500 366) rotate(-6)"><path d="M-52-27H52a16 16 0 0 1 16 16V-8L94 8 68 12a16 16 0 0 1-16 15H-52a16 16 0 0 1-16-16V-11a16 16 0 0 1 16-16Z" fill="${PINK}" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>${label('YOU', 0, 13, 38, { drop: 0 })}</g></g>
      ${waves(1280, 484, 100, water)}`,
  };
}

/** The colour a mode has in the menu. */
function colorOf(mode: MatchMode): string {
  const [, fill] = styles.match(new RegExp(`\\.mode\\.${mode} \\{ --fill: ([^ ]+) \\}`)) ?? [];
  if (!fill) throw new Error(`No colour for ${mode} in style.css`);
  return fill === 'var(--pink)' ? PINK : fill;
}

const ICON_CSS = `.ink{stroke:${INK};stroke-width:5;stroke-linejoin:round;stroke-linecap:round;fill:none}.ink.yellow{fill:${YELLOW}}.ink.white{fill:white}.ink.red{fill:#ff4557}.ink.blue{fill:#43b7ff}.ink.green{fill:#7ddb2b}.ink.dark{fill:#3b2d63}.spray{fill:none;stroke:white;stroke-width:6;stroke-linecap:round}.net{fill:none;stroke:${INK};stroke-width:3}`;

const entry = (mode: MatchMode) => MODES.find((one) => one.mode === mode)!;

/** The sign of a mode with its icon, as big as `size`. `x` is its left end, `y` its middle. */
function sign(mode: MatchMode, x: number, y: number, size: number, rotate = -2.5): { svg: string; width: number } {
  const { name } = entry(mode);
  const [h, icon] = [size * 1.56, size * 1.75];
  const width = icon + widthOf(name, size) + size * 0.95;
  const box = (dy: number, fill: string, edge = INK) => `<rect y="${round(-h / 2 + dy)}" width="${round(width)}" height="${round(h)}" rx="${round(size * 0.42)}" fill="${fill}" stroke="${edge}" stroke-width="${round(size * 0.15)}"/>`;
  return {
    width,
    svg: `<g transform="translate(${round(x)} ${round(y)}) rotate(${rotate})">${box(size * 0.16, INK)}${box(0, colorOf(mode))}<path d="M${round(size * 0.4)} ${round(-h / 2 + size * 0.2)}H${round(width - size * 0.4)}" stroke="white" stroke-width="${round(size * 0.11)}" stroke-linecap="round" opacity=".45"/>
      <g transform="translate(${round(size * 0.3)} ${round(-icon * 0.4)}) scale(${round(icon / 12) / 10})">${ICONS[mode].replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>${label(name, icon + size * 0.5, size * 0.34, size, { anchor: 'start', edge: 0.18 })}</g>`,
  };
}

/** What a clip gets around it. The film goes in the hole, which is `hole` in from the left and the top. */
export const FRAME = { hole: 12, width: 656, height: 368 };

/** A thick edge. `about` sticks the sign of the mode on it, and below that what the menu says about it. */
function frame(mode: MatchMode, about: 'all' | 'name' | 'nothing', scale = 1): string {
  const { hole } = FRAME;
  const [w, h] = [FRAME.width * scale, FRAME.height * scale];
  const line = about === 'all';
  const svg = about === 'nothing' ? '' : sign(mode, 6, hole + h - 12, 44).svg;
  const text = entry(mode).line;
  const tail = { all: 82, name: 46, nothing: hole + 8 }[about];
  return sheet({
    width: w + hole * 2, height: h + hole + tail, card: false, alt: '', css: ICON_CSS,
    body: `<path fill-rule="evenodd" fill="${INK}" d="M34 2H${w + hole * 2 - 34}a32 32 0 0 1 32 32V${h + hole - 14}a32 32 0 0 1-32 32H34a32 32 0 0 1-32-32V34A32 32 0 0 1 34 2ZM34 12a22 22 0 0 0-22 22V${h + hole - 22}a22 22 0 0 0 22 22H${w + hole * 2 - 34}a22 22 0 0 0 22-22V34a22 22 0 0 0-22-22Z"/>
      ${line ? `<g transform="translate(40 ${h + hole + 46}) rotate(-1)"><rect y="-22" width="${round(widthOf(text, 28, true) + 44)}" height="48" rx="16" fill="white" stroke="${INK}" stroke-width="6"/>${label(text, 22, 11, 28, { fill: INK, edge: 0, anchor: 'start', soft: true, max: w - 90 })}</g>` : ''}${svg}`,
  });
}

/** Photos of all the other modes, stuck on the page the way stickers end up on a fridge. */
function wall(photos: readonly { mode: MatchMode; src: string }[]): string {
  // However many modes there are: up to five in a row, and the longer rows in the middle.
  const lines = Math.ceil(photos.length / 5);
  const spare = photos.length % lines;
  const first = Math.floor((lines - spare) / 2);
  const rows = Array.from({ length: lines }, (_, row) => Math.floor(photos.length / lines) + Number(row >= first && row < first + spare));
  const [w, h] = [262, 168];
  let next = 0;
  const body = rows.map((count, row) => Array.from({ length: count }, (_, i) => {
    const { mode, src } = photos[next];
    const turn = [-2.2, 1.6, -1.2, 2.4, -1.8][(next * 3) % 5];
    next += 1;
    const step = count === 5 ? 251 : 312;
    const [x, y] = [640 + (i - (count - 1) / 2) * step, 118 + row * 220 + (i % 2) * 10];
    const { svg, width } = sign(mode, 0, 0, count === 5 ? 28 : 30, 0);
    const wide = count === 5 ? 236 : 288;
    return `<g transform="translate(${x} ${y}) rotate(${turn})"><rect x="${-wide / 2}" y="${-h / 2 + 7}" width="${wide}" height="${h}" rx="22" fill="${INK}" stroke="${INK}" stroke-width="8"/><clipPath id="w${next}"><rect x="${-wide / 2}" y="${-h / 2}" width="${wide}" height="${h}" rx="22"/></clipPath><image href="${src}" x="${-w * 0.6}" y="${-h / 2}" width="${w * 1.2}" height="${h}" preserveAspectRatio="xMidYMid slice" clip-path="url(#w${next})"/><rect x="${-wide / 2}" y="${-h / 2}" width="${wide}" height="${h}" rx="22" fill="none" stroke="${INK}" stroke-width="8"/><g transform="translate(${round(-width / 2)} ${h / 2 + 4}) rotate(-1.5)">${svg}</g></g>`;
  }).join('')).join('');
  return sheet({ width: 1280, height: 30 + rows.length * 220, card: false, alt: '', css: ICON_CSS, body });
}

const THEMED = { hero, how, cast, finale };
const PLAIN: Readonly<Record<string, () => Plate>> = {
  tagline,
  play: () => play('Play now'),
  cards,
  awards,
  'sash-how': () => sash('How to ruin a friendship', PINK, 'cat', 'scheming', 'candy', 'terrified'),
  'sash-modes': () => sash('10+ games in one', '#ff8a24', 'blob', 'shout', 'cat', 'whee'),
  'sash-cards': () => sash('Then the game cheats', PURPLE, 'bunny', 'smug', 'candy', 'panic'),
  'sash-duck': () => sash("Fell in? You're a duck now", BLUE, 'candy', 'sulk', 'cat', 'joy'),
  'sash-tricks': () => sash('By accident, then on purpose', '#159c8b', 'blob', 'whee', 'candy', 'dizzy'),
  'sash-manual': () => sash('The whole manual', '#5b52ee', 'bunny', 'smug', 'cat', 'fierce'),
  'sash-cast': () => sash('Pick your gummy', GREEN, 'cat', 'smug', 'candy', 'shout'),
  'sash-awards': () => sash('Everybody wins something', '#e0439f', 'candy', 'dizzy', 'cat', 'joy'),
};

const draw = (): Record<string, string> => Object.fromEntries([
  ...Object.entries(THEMED).flatMap(([name, make]) => (['day', 'night'] as const).map((theme) => [`${name}-${theme}`, sheet(make(theme))])),
  ...Object.entries(PLAIN).map(([name, make]) => [name, sheet(make())]),
]);

Object.assign(window, { draw, frame, wall, FRAME });
