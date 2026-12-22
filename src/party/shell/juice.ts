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
export function spritz(root: HTMLElement, target: Element, scale: number): void {
  const box = target.getBoundingClientRect();
  const stage = root.getBoundingClientRect();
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

const GLOW_FRAMES = 4;

/** Windows that aren't 16:9 get the arena's own colours, blurred, around it instead of black bars. */
export class Surroundings {
  private readonly paint;
  private frame = 0;

  constructor(private readonly glow: HTMLCanvasElement, private readonly arena: HTMLCanvasElement) {
    this.paint = glow.getContext('2d');
  }

  /** Call right after drawing, while the arena's picture is still there. */
  update(): void {
    this.frame += 1;
    const { clientWidth, clientHeight } = this.arena;
    if (this.frame % GLOW_FRAMES || (innerWidth - clientWidth < 4 && innerHeight - clientHeight < 4)) return;
    this.paint?.drawImage(this.arena, 0, 0, this.glow.width, this.glow.height);
  }
}
