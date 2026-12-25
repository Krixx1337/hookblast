import type { Vec2 } from '@hookblast/physics';
import { expect, it } from 'vitest';
import { Camera } from '../camera';
import { frameFor } from '../frame';

/** How the view moves in the three shots, written down so that nobody changes it by accident. Every tenth frame: x, y, zoom. */
const wide = frameFor(2560, 1080);

function film(frames: number, advance: (camera: Camera, frame: number) => void): string {
  const camera = new Camera();
  return Array.from({ length: frames }, (_, i) => {
    advance(camera, i);
    const { focus: { x, y }, zoom } = camera;
    return [x, y, zoom].map(value => Math.round(value * 1000) / 1000).join(' ');
  }).filter((_, i) => i % 10 === 0).join('\n');
}

const at = (x: number, y: number): Vec2 => ({ x, y });

it('follow: right on the player, every frame', () => {
  expect(film(41, (camera, i) => camera.advance(1 / 60, 0, 1, wide, at(300 + i * 12, 500 + i * i / 4)))).toMatchInlineSnapshot(`
    "300 500 1
    420 525 1
    540 600 1
    660 725 1
    780 900 1"
  `);
});

it('group: out when they part, slowly back in, and still in between', () => {
  const size = { width: 5760, height: 1620 };
  expect(film(201, (camera, i) => {
    const apart = i < 20 ? i * 3 : i < 100 ? 60 + (i - 20) * 25 : 200;
    camera.advance(1 / 60, 0, 1, wide, undefined, [], { crowd: [at(2600 - apart, 1300), undefined, at(2900 + apart, 900)], size });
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
  const frame = frameFor(1920, 1080);
  expect(film(181, (camera, i) => {
    if (i === 90) camera.look(at(1700, 1000));
    camera.advance(1 / 60, i < 90 ? 0 : i < 150 ? 1 : 0, 1, frame, undefined, [at(900, 500), at(i > 10 && i < 60 ? -300 : 400, 700)]);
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
