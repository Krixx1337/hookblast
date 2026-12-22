import { TUNING, WEAPONS, type RoomWorld } from '@hookblast/momentum';
import { AIR_MODES, type AirModeId, type AirStats } from './airMode';
import { PAD_SLOT_LABELS, type DeviceKind } from './input';
import type { DeviceStats, PlaytestStats } from './playtest';
import { shownReload, weaponLook } from './weapons';

const CONTROLS: Record<DeviceKind, readonly (readonly [key: string, action: string])[]> = {
  keyboard: [
    ['A D', 'move'], ['Space', 'jump'], ['Left click', 'fire, hold to keep firing'], ['Right click', 'hook, let go to throw'], [`1-${WEAPONS.length} / wheel`, 'weapon'], ['Q', 'last weapon'], ['T', 'air mode'], ['R', 'restart'],
  ],
  gamepad: [
    ['Left stick', 'move'], ['Right stick', 'aim'], ['LB / A', 'jump'], ['RT', 'fire, hold to keep firing'],
    ['LT', 'hook, let go to throw'], ['RB / D-pad', 'weapon'], ['Y', 'last weapon'], ['View', 'air mode'], ['Start', 'restart'],
  ],
};

/** The weapon's in-hand shape, as an icon. */
function weaponIcon(weapon: string): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '6 -13 34 26');
  svg.setAttribute('aria-hidden', 'true');
  for (const polygon of weaponLook(weapon).shape) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
    node.setAttribute('points', polygon.join(' '));
    svg.appendChild(node);
  }
  return svg;
}

function element(parent: HTMLElement, className: string, text = ''): HTMLElement {
  const node = document.createElement('div');
  node.className = className;
  node.textContent = text;
  parent.appendChild(node);
  return node;
}

/** Then the control list steps back, until the device changes. */
const CONTROLS_SECONDS = 25;
const NOTICE_SECONDS = 8;

export class RoomHud {
  private readonly chain: HTMLElement;
  private readonly best: HTMLElement;
  private readonly speed: HTMLElement;
  private readonly speedBar: HTMLElement;
  private readonly air: HTMLElement;
  private readonly weaponBar: HTMLElement;
  private readonly weapons: { slot: HTMLElement; fill: HTMLElement; label: HTMLElement }[];
  private readonly controls: HTMLElement;
  private readonly panel: HTMLElement;
  private device?: DeviceKind;
  private lastChain = 0;
  private panelAge = Infinity;
  private controlsAge = 0;
  private readonly notice: HTMLElement;
  private noticeAge = 0;

  constructor(host: HTMLElement) {
    const root = element(host, 'room-hud');
    const chainBox = element(root, 'room-chain');
    this.chain = element(chainBox, 'room-chain-count', '0');
    this.best = element(chainBox, 'room-chain-best');
    const speedBox = element(root, 'room-speed');
    const row = element(speedBox, 'room-speed-row');
    this.speed = element(row, 'room-speed-value', '0');
    const track = element(speedBox, 'room-speed-track');
    this.speedBar = element(track, 'room-speed-bar');
    // The mark is where touching a drone starts to kill it.
    element(track, 'room-speed-mark').style.left = `${(TUNING.slam.playerSpeed / TUNING.player.maxSpeed) * 100}%`;
    this.air = element(speedBox, 'room-air');
    this.weaponBar = element(root, 'room-weapons');
    this.weapons = WEAPONS.map(({ id, name }, index) => {
      const slot = element(this.weaponBar, 'room-weapon');
      const fill = element(slot, 'room-weapon-fill');
      const label = element(slot, 'room-weapon-number', String(index + 1));
      slot.appendChild(weaponIcon(id));
      element(slot, 'room-weapon-name', name);
      return { slot, fill, label };
    });
    this.controls = element(root, 'room-controls');
    this.notice = element(root, 'room-notice', "This controller isn't supported. Try its Xbox mode, or another one.");
    this.notice.hidden = true;
    this.panel = element(root, 'room-panel');
    this.panel.hidden = true;
  }

  setAir(label: string): void {
    // The first label is just the starting state.
    if (this.air.textContent) replay(this.air, 'is-changed');
    setText(this.air, label);
  }

  /** Every weapon is ready at once. */
  flashWeapons(): void { replay(this.weaponBar, 'is-reloaded'); }

  togglePanel(): void {
    this.panel.hidden = !this.panel.hidden;
    this.panelAge = Infinity;
  }

  update(world: RoomWorld, bestChain: number, device: DeviceKind, unsupportedPad: boolean, stats: () => PlaytestStats & { air: AirStats }, dt: number): void {
    const { player } = world;
    const { chain } = world.stats;
    if (chain !== this.lastChain) {
      setText(this.chain, String(chain));
      this.chain.classList.toggle('is-live', chain > 0);
      if (chain > this.lastChain) replay(this.chain, 'is-bumped');
      this.lastChain = chain;
    }
    setText(this.best, `best ${bestChain}`);
    const speed = Math.hypot(player.velocity.x, player.velocity.y);
    setText(this.speed, String(Math.round(speed / 10) * 10));
    this.speedBar.style.transform = `scaleX(${Math.min(1, speed / TUNING.player.maxSpeed).toFixed(3)})`;
    this.speedBar.classList.toggle('is-slamming', player.slamming);
    this.speed.classList.toggle('is-slamming', player.slamming);
    WEAPONS.forEach(({ id }, index) => {
      const { slot, fill } = this.weapons[index];
      const reload = shownReload(id, player.reload[id]);
      slot.classList.toggle('is-current', id === player.weapon);
      slot.classList.toggle('is-ready', reload >= 1);
      fill.style.transform = `scaleY(${reload.toFixed(2)})`;
    });
    if (device !== this.device) {
      this.device = device;
      this.controlsAge = 0;
      this.controls.replaceChildren();
      this.weapons.forEach(({ label }, index) => {
        setText(label, device === 'gamepad' ? PAD_SLOT_LABELS[index] ?? '' : String(index + 1));
      });
      for (const [key, action] of CONTROLS[device]) {
        const item = element(this.controls, 'room-control');
        element(item, 'room-key', key);
        element(item, 'room-action', action);
      }
    }
    this.noticeAge = unsupportedPad ? this.noticeAge + dt : 0;
    this.notice.hidden = !unsupportedPad || this.noticeAge > NOTICE_SECONDS;
    this.controlsAge += dt;
    this.controls.classList.toggle('is-quiet', this.controlsAge > CONTROLS_SECONDS);
    this.panelAge += dt;
    if (!this.panel.hidden && this.panelAge > 0.25) {
      this.panelAge = 0;
      setText(this.panel, describe(stats()));
    }
  }
}

const row = (label: string, keyboard: string | number, gamepad: string | number): string =>
  label.padEnd(20) + String(keyboard).padStart(9) + String(gamepad).padStart(12);

function describe({ keyboard, gamepad, air }: PlaytestStats & { air: AirStats }): string {
  const line = (label: string, pick: (stats: DeviceStats) => string | number) => row(label, pick(keyboard), pick(gamepad));
  return [
    row('', 'keyboard', 'controller'),
    line('minutes played', (stats) => stats.minutes.toFixed(1)),
    line('slam kills', (stats) => stats.kills.slam),
    line('throw kills', (stats) => stats.kills.throw),
    line('terrain kills', (stats) => stats.kills.terrain),
    line('blast kills', (stats) => stats.kills.blast),
    line('shot kills', (stats) => stats.kills.shot),
    line('median slam speed', (stats) => Math.round(stats.medianSlamSpeed)),
    line('best chain', (stats) => stats.bestChain),
    line('longest air (s)', (stats) => stats.longestAirTime.toFixed(1)),
    line('restarts', (stats) => stats.restarts),
    line('switched shots/min', (stats) => stats.switchedShotsPerMinute.toFixed(1)),
    '',
    ...(Object.keys(AIR_MODES) as AirModeId[]).map((mode) =>
      row(`min. air ${AIR_MODES[mode]}`, air[mode].keyboard.toFixed(1), air[mode].gamepad.toFixed(1))),
    '',
    'shots / kills',
    ...WEAPONS.map(({ id, name }) => line(name.toLowerCase(), ({ weapons }) => `${weapons[id].shots} / ${weapons[id].kills}`)),
  ].join('\n');
}

function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

/** Restarts a CSS animation that may still be running. */
function replay(node: HTMLElement, className: string): void {
  node.classList.remove(className);
  void node.offsetWidth;
  node.classList.add(className);
}
