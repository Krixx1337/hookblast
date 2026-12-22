import { TUNING, type RoomWorld } from '@hookblast/momentum';
import type { DeviceKind } from './input';
import type { PlaytestStats } from './playtest';

const CONTROLS: Record<DeviceKind, readonly (readonly [key: string, action: string])[]> = {
  keyboard: [
    ['A D', 'move'], ['Space', 'jump'], ['Left click', 'blast'], ['Right click', 'hook, let go to throw'], ['R', 'restart'],
  ],
  gamepad: [
    ['Left stick', 'move'], ['Right stick', 'aim'], ['LB / A', 'jump'], ['RT', 'blast'],
    ['LT', 'hook, let go to throw'], ['Start', 'restart'],
  ],
};

function element(parent: HTMLElement, className: string, text = ''): HTMLElement {
  const node = document.createElement('div');
  node.className = className;
  node.textContent = text;
  parent.appendChild(node);
  return node;
}

/** Then the control list steps back, until the device changes. */
const CONTROLS_SECONDS = 25;

export class RoomHud {
  private readonly chain: HTMLElement;
  private readonly best: HTMLElement;
  private readonly speed: HTMLElement;
  private readonly speedBar: HTMLElement;
  private readonly charges: HTMLElement[];
  private readonly controls: HTMLElement;
  private readonly panel: HTMLElement;
  private device?: DeviceKind;
  private lastChain = 0;
  private panelAge = Infinity;
  private controlsAge = 0;

  constructor(host: HTMLElement) {
    const root = element(host, 'room-hud');
    const chainBox = element(root, 'room-chain');
    this.chain = element(chainBox, 'room-chain-count', '0');
    this.best = element(chainBox, 'room-chain-best');
    const speedBox = element(root, 'room-speed');
    const row = element(speedBox, 'room-speed-row');
    this.speed = element(row, 'room-speed-value', '0');
    const charges = element(row, 'room-charges');
    this.charges = Array.from({ length: TUNING.blast.charges }, () => element(charges, 'room-charge'));
    const track = element(speedBox, 'room-speed-track');
    this.speedBar = element(track, 'room-speed-bar');
    // The mark is where touching a drone starts to kill it.
    element(track, 'room-speed-mark').style.left = `${(TUNING.slam.playerSpeed / TUNING.player.maxSpeed) * 100}%`;
    this.controls = element(root, 'room-controls');
    this.panel = element(root, 'room-panel');
    this.panel.hidden = true;
  }

  togglePanel(): void {
    this.panel.hidden = !this.panel.hidden;
    this.panelAge = Infinity;
  }

  update(world: RoomWorld, bestChain: number, device: DeviceKind, stats: () => PlaytestStats, dt: number): void {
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
    this.charges.forEach((pip, index) => pip.classList.toggle('is-full', index < player.charges));
    if (device !== this.device) {
      this.device = device;
      this.controlsAge = 0;
      this.controls.replaceChildren();
      for (const [key, action] of CONTROLS[device]) {
        const item = element(this.controls, 'room-control');
        element(item, 'room-key', key);
        element(item, 'room-action', action);
      }
    }
    this.controlsAge += dt;
    this.controls.classList.toggle('is-quiet', this.controlsAge > CONTROLS_SECONDS);
    this.panelAge += dt;
    if (!this.panel.hidden && this.panelAge > 0.25) {
      this.panelAge = 0;
      setText(this.panel, describe(stats()));
    }
  }
}

function describe(stats: PlaytestStats): string {
  const { kills, minutes } = stats;
  return [
    `slam kills      ${kills.slam}`,
    `throw kills     ${kills.throw}`,
    `terrain kills   ${kills.terrain}`,
    `blast kills     ${kills.blast}`,
    `median speed    ${Math.round(stats.medianKillSpeed)}`,
    `best chain      ${stats.bestChain}`,
    `longest air     ${stats.longestAirTime.toFixed(1)} s`,
    `restarts        ${stats.restarts}`,
    `keyboard/mouse  ${minutes.keyboard.toFixed(1)} min`,
    `controller      ${minutes.gamepad.toFixed(1)} min`,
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
