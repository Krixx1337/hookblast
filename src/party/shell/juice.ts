/** Menus and scores are laid out for 1280 × 720, blown up to fit, and spread out over whatever room is left. */
export function fitInterface(root: HTMLElement, width: number, height: number): void {
  const scale = Math.min(width / 1280, height / 720);
  root.style.scale = String(scale);
  root.style.width = `${width / scale}px`;
  root.style.height = `${height / scale}px`;
}

const HALF = 300;

/** A wave sweeps over the screen, and `change` happens while everything is under water. */
export class Tide {
  private readonly wave: HTMLElement;
  private busy = false;

  constructor(root: HTMLElement) {
    this.wave = document.createElement('div');
    this.wave.className = 'wipe';
    this.wave.innerHTML = '<i></i><i></i><i></i>';
    root.append(this.wave);
  }

  get rolling(): boolean { return this.busy; }

  /** Ignored while one is already rolling. */
  sweep(change: () => void): void {
    if (this.busy) return;
    this.busy = true;
    this.wave.className = 'wipe in';
    setTimeout(() => {
      change();
      this.busy = false;
      this.wave.className = 'wipe out';
    }, HALF);
  }
}

/** Droplets fly off whatever was just pressed. */
export function spritz(root: HTMLElement, target: Element): void {
  const box = target.getBoundingClientRect();
  const stage = root.getBoundingClientRect();
  const scale = stage.width / root.offsetWidth;
  const x = (box.left + box.width / 2 - stage.left) / scale;
  const y = (box.top + box.height / 2 - stage.top) / scale;
  const count = 14;
  for (let index = 0; index < count; index += 1) {
    const drop = document.createElement('i');
    drop.className = 'droplet';
    const angle = (index / count) * Math.PI * 2 + Math.random() * 0.3;
    const from = { x: x + Math.cos(angle) * box.width / scale / 2.2, y: y + Math.sin(angle) * box.height / scale / 2.2 };
    const reach = 60 + Math.random() * 90;
    const size = 0.5 + Math.random() * 0.9;
    root.append(drop);
    drop.animate([
      { transform: `translate(${from.x}px, ${from.y}px) scale(${size})` },
      { transform: `translate(${from.x + Math.cos(angle) * reach}px, ${from.y + Math.sin(angle) * reach + 60}px) scale(0)` },
    ], { duration: 380 + Math.random() * 220, easing: 'cubic-bezier(.2, .7, .5, 1)' }).onfinish = () => drop.remove();
  }
}
