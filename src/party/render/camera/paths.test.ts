import type { Vec2 } from '@hookblast/physics';
import { expect, it } from 'vitest';
import { DEFAULTS, type ShotId } from './plans';
import { Rig } from './rig';
import type { Scene } from './shots';
import { REACH, View } from './view';

/** How the view moves in the three shots, written down so that nobody changes it by accident. Every tenth frame: x, y, zoom. */
type Take = Partial<Scene> & { drama?: number };

function film(width: number, id: ShotId, frames: number, take: (frame: number, rig: Rig) => Take): string {
  const view = new View();
  view.resize(width, 1080);
  const rig = new Rig(view);
  return Array.from({ length: frames }, (_, i) => {
    const { drama, ...what } = take(i, rig);
    rig.advance(1 / 60, id, { size: REACH, pane: view.pane, plan: DEFAULTS, close: 1, crowd: [], loose: [], ...what }, drama);
    const { focus: { x, y }, zoom } = view;
    return [x, y, zoom].map(value => Math.round(value * 1000) / 1000).join(' ');
  }).filter((_, i) => i % 10 === 0).join('\n');
}

const at = (x: number, y: number): Vec2 => ({ x, y });

it('follow: right on the player, every frame', () => {
  expect(film(2560, 'follow', 41, i => ({ you: at(300 + i * 12, 500 + i * i / 4) }))).toMatchInlineSnapshot(`
    "300 500 1
    420 525 1
    540 600 1
    660 725 1
    780 900 1"
  `);
});

it('group: out when they part, slowly back in, and still in between', () => {
  const size = { width: 5760, height: 1620 };
  expect(film(2560, 'group', 201, i => {
    const apart = i < 20 ? i * 3 : i < 100 ? 60 + (i - 20) * 25 : 200;
    return { crowd: [at(2600 - apart, 1300), undefined, at(2900 + apart, 900)], size };
  })).toMatchInlineSnapshot(`
    "2750 1080 1
    2750 1080 1
    2750 1080 1
    2750 1080 1
    2750 1080 1
    2750 1080 1
    2750 1048.506 0.945
    2750 966.962 0.827
    2750 868.862 0.719
    2750 765.067 0.632
    2750 688.651 0.58
    2750 823.728 0.678
    2750 903.338 0.753
    2750 954.314 0.811
    2750 988.708 0.855
    2750 1012.738 0.889
    2750 1029.942 0.915
    2750 1042.473 0.935
    2750 1051.717 0.95
    2750 1058.6 0.962
    2750 1063.76 0.971"
  `);
});

it('map: still, open to the side for whoever is out there, and closer on the last knockout', () => {
  expect(film(1920, 'map', 181, (i, rig) => {
    if (i === 90) rig.look(at(1700, 1000));
    return { drama: i < 90 || i >= 150 ? 0 : 1, loose: [at(900, 500), at(i > 10 && i < 60 ? -300 : 400, 700)] };
  })).toMatchInlineSnapshot(`
    "960 540 1
    960 540 1
    832.61 468.343 0.883
    792.94 446.029 0.852
    780.587 439.08 0.843
    776.74 436.916 0.84
    795.914 447.701 0.854
    908.903 511.258 0.949
    944.088 531.05 0.984
    976.082 549.046 1.017
    1068.528 601.047 1.127
    1087.076 611.481 1.153
    1091.192 613.795 1.158
    1092.13 614.323 1.16
    1092.347 614.445 1.16
    1076.186 605.354 1.138
    988.615 556.096 1.031
    966.536 543.677 1.007
    961.466 540.825 1.002"
  `);
});
