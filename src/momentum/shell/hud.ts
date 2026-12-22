import {
  clock, TUNING, WEAPONS, type HeistEvent, type HeistWorld, type Run, type WeaponId,
} from '@hookblast/momentum';
import { buttonName, keyName, type KeyAction, type PadAction, type PadStyle } from './bindings';
import type { Settings } from './settings';
import { shownReload, weaponLook } from '../weapons';

const WEAPON_NAMES = new Map(WEAPONS.map((w) => [w.id, w.name]));

function weaponSvg(id: WeaponId): string {
  const { shape } = weaponLook(id);
  const polys = shape.map((pts) => {
    const pairs: string[] = [];
    for (let i = 0; i < pts.length; i += 2) pairs.push(`${pts[i]},${pts[i + 1]}`);
    return `<polygon points="${pairs.join(' ')}"/>`;
  }).join('');
  return `<svg viewBox="4 -14 40 28" aria-hidden="true">${polys}</svg>`;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function formatHintText(raw: string, settings: Readonly<Settings>, device: 'keyboard' | 'gamepad', padStyle: PadStyle): string {
  return escapeHtml(raw).replace(/\{(\w+)\}/g, (_, token: string) => {
    let label = token;
    if (device === 'gamepad') {
      if (token === 'left' || token === 'right') label = 'Left Stick';
      else if (token in settings.pad) {
        const btn = settings.pad[token as PadAction][0];
        if (btn !== undefined) label = buttonName(btn, padStyle);
      }
    } else if (token in settings.keys) {
      const code = settings.keys[token as KeyAction][0];
      if (code) label = keyName(code);
    }
    return `<kbd class="hb-kbd">${escapeHtml(label)}</kbd>`;
  });
}

function grouped(value: number): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+$)/g, ',');
}

/** Live in-game HUD. Minimal DOM writes each frame. */
export class Hud {
  readonly root: HTMLElement;
  private readonly vaultEl: HTMLElement;
  private readonly heartsEl: HTMLElement;
  private readonly lootEl: HTMLElement;
  private readonly clockEl: HTMLElement;
  private readonly statusEl: HTMLElement;
  private readonly overdriveEl: HTMLElement;
  private readonly bossBarEl: HTMLElement;
  private readonly bossFillEl: HTMLElement;
  private readonly chainEl: HTMLElement;
  private readonly chainNumEl: HTMLElement;
  private readonly chainBarEl: HTMLElement;
  private readonly relicsEl: HTMLElement;
  private readonly speedValEl: HTMLElement;
  private readonly speedBarEl: HTMLElement;
  private readonly weaponsEl: HTMLElement;
  private readonly hintEl: HTMLElement;
  private readonly toastEl: HTMLElement;
  private readonly padWarnEl: HTMLElement;

  private groundTicks = 0;
  private lastChain = 0;
  private lastWeaponsKey = '';
  private lastRelicsKey = '';
  private lastHeartsKey = '';
  private lastHintText = '';
  private toastUntil = 0;

  constructor(host: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'hb-hud';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="hb-hud-tl">
        <div class="hb-vault"></div>
        <div class="hb-hearts"></div>
        <div class="hb-loot"></div>
      </div>
      <div class="hb-hud-tc">
        <div class="hb-clock"></div>
        <div class="hb-status"></div>
        <div class="hb-overdrive" hidden>OVERDRIVE &middot; 2&times; RELOAD &middot; UNBREAKABLE CHAIN</div>
        <div class="hb-boss" hidden>
          <span class="hb-boss-label">THE WARDEN</span>
          <div class="hb-boss-track"><div class="hb-boss-fill"></div></div>
        </div>
      </div>
      <div class="hb-hud-tr">
        <div class="hb-chain">
          <div class="hb-chain-head">CHAIN</div>
          <div class="hb-chain-num">0</div>
          <div class="hb-chain-track"><div class="hb-chain-bar"></div></div>
        </div>
        <div class="hb-hud-relics"></div>
      </div>
      <div class="hb-hud-bl">
        <div class="hb-speed-row"><span>SPEED</span><span class="hb-speed-val">0</span></div>
        <div class="hb-speed-track">
          <div class="hb-speed-bar"></div>
          <div class="hb-speed-mark" style="left:${Math.round((TUNING.slam.playerSpeed / 2200) * 100)}%"></div>
        </div>
      </div>
      <div class="hb-weapons"></div>
      <div class="hb-hint" hidden></div>
      <div class="hb-toast" hidden></div>
      <div class="hb-pad-warn" hidden>Controller layout not recognised &mdash; standard XInput/PlayStation pads are supported.</div>
    `;
    host.appendChild(this.root);

    this.vaultEl = this.root.querySelector('.hb-vault')!;
    this.heartsEl = this.root.querySelector('.hb-hearts')!;
    this.lootEl = this.root.querySelector('.hb-loot')!;
    this.clockEl = this.root.querySelector('.hb-clock')!;
    this.statusEl = this.root.querySelector('.hb-status')!;
    this.overdriveEl = this.root.querySelector('.hb-overdrive')!;
    this.bossBarEl = this.root.querySelector('.hb-boss')!;
    this.bossFillEl = this.root.querySelector('.hb-boss-fill')!;
    this.chainEl = this.root.querySelector('.hb-chain')!;
    this.chainNumEl = this.root.querySelector('.hb-chain-num')!;
    this.chainBarEl = this.root.querySelector('.hb-chain-bar')!;
    this.relicsEl = this.root.querySelector('.hb-hud-relics')!;
    this.speedValEl = this.root.querySelector('.hb-speed-val')!;
    this.speedBarEl = this.root.querySelector('.hb-speed-bar')!;
    this.weaponsEl = this.root.querySelector('.hb-weapons')!;
    this.hintEl = this.root.querySelector('.hb-hint')!;
    this.toastEl = this.root.querySelector('.hb-toast')!;
    this.padWarnEl = this.root.querySelector('.hb-pad-warn')!;
  }

  setScale(scale: number): void {
    this.root.style.setProperty('--hud-scale', String(scale));
  }

  show(visible: boolean): void {
    this.root.hidden = !visible;
  }

  invalidateBindings(): void {
    this.lastWeaponsKey = '';
    this.lastHintText = '';
  }

  resetLevel(): void {
    this.groundTicks = 0;
    this.lastChain = 0;
    this.lastWeaponsKey = '';
    this.lastRelicsKey = '';
    this.lastHeartsKey = '';
    this.lastHintText = '';
    this.toastUntil = 0;
    this.toastEl.hidden = true;
    this.hintEl.hidden = true;
  }

  onTick(world: HeistWorld, events: readonly HeistEvent[]): void {
    if (world.player.grounded && world.stats.chain > 0 && !world.state.overdrive) {
      this.groundTicks = Math.min(TUNING.chain.groundTicks, this.groundTicks + 1);
    } else {
      this.groundTicks = 0;
    }

    for (const ev of events) {
      if (ev.type === 'core-grabbed') this.toast('CORE GRABBED — GET BACK TO THE EXIT!', 'accent', 3.2);
      else if (ev.type === 'exit-open') this.toast('EXIT OPEN — ESCAPE NOW!', 'accent', 3.0);
      else if (ev.type === 'alarm') this.toast('ALARM TRIPPED — HUNTERS INCOMING!', 'danger', 2.8);
      else if (ev.type === 'pickup' && ev.kind === 'weapon' && ev.weapon) {
        this.toast(`ACQUIRED ${(WEAPON_NAMES.get(ev.weapon) ?? ev.weapon).toUpperCase()}`, 'cyan', 2.4);
      } else if (ev.type === 'boss-phase') {
        this.toast(`WARDEN PHASE ${ev.phase + 1}!`, 'danger', 2.2);
      } else if (ev.type === 'weapons-reloaded') {
        this.weaponsEl.classList.remove('is-reloaded');
        void this.weaponsEl.offsetWidth;
        this.weaponsEl.classList.add('is-reloaded');
      } else if (ev.type === 'relic' && ev.effect === 'second-wind') {
        this.toast('SECOND WIND!', 'cyan', 2.0);
      }
    }
  }

  toast(message: string, tone: 'accent' | 'danger' | 'cyan' = 'accent', seconds = 2.4): void {
    this.toastEl.textContent = message;
    this.toastEl.dataset.tone = tone;
    this.toastEl.hidden = false;
    this.toastUntil = performance.now() / 1000 + seconds;
  }

  update(
    run: Run,
    settings: Readonly<Settings>,
    device: 'keyboard' | 'gamepad',
    padStyle: PadStyle,
    unsupportedPad: boolean,
  ): void {
    const { world } = run;
    const { state, player, stats, level } = world;

    // Top-left: vault label, hearts, loot
    const heatTag = run.options.heat > 0 ? ` · HEAT ${run.options.heat}` : '';
    const depthLabel = level.kind === 'vault'
      ? `VAULT ${run.levelIndex + 1}/${run.levelCount - 1} · ${level.name.toUpperCase()}${heatTag}`
      : `${level.name.toUpperCase()}${heatTag}`;
    if (this.vaultEl.textContent !== depthLabel) this.vaultEl.textContent = depthLabel;

    const heartsKey = `${state.health}/${state.maxHealth}/${state.invulnerable > 0 ? 1 : 0}`;
    if (heartsKey !== this.lastHeartsKey) {
      this.lastHeartsKey = heartsKey;
      let html = '';
      for (let i = 0; i < state.maxHealth; i += 1) {
        const filled = i < state.health;
        html += `<span class="hb-heart ${filled ? 'is-full' : 'is-empty'}">♥</span>`;
      }
      this.heartsEl.innerHTML = html;
      this.heartsEl.classList.toggle('is-invuln', state.invulnerable > 0);
      this.heartsEl.classList.toggle('is-low', state.health <= 1);
    }

    const totalLoot = run.wallet + Math.round(state.loot);
    this.lootEl.textContent = `$${grouped(totalLoot)}`;

    // Top-center: timer, collapse/alarm/rush, overdrive, boss
    if (level.kind === 'rush' && state.timeLeft !== undefined) {
      this.clockEl.textContent = clock(Math.max(0, state.timeLeft));
      this.clockEl.classList.toggle('is-danger', state.timeLeft <= 20);
      this.statusEl.textContent = 'RUSH · KEEP THE CHAIN ALIVE';
      this.statusEl.dataset.tone = state.timeLeft <= 20 ? 'danger' : 'normal';
    } else {
      this.clockEl.textContent = `${clock(state.time)} / ${clock(level.parSeconds)}`;
      this.clockEl.classList.toggle('is-danger', state.time > level.parSeconds);
      if (state.collapse) {
        const gapM = Math.max(0, Math.round(state.collapse.gap / 10));
        this.statusEl.textContent = state.collapse.gap <= 0 ? 'COLLAPSE CATCHING UP!' : `ESCAPE! COLLAPSE ${gapM}m`;
        this.statusEl.dataset.tone = state.collapse.gap < 180 ? 'danger' : 'accent';
      } else if (state.alarm >= 1) {
        this.statusEl.textContent = 'ALARM ACTIVE · HUNTERS INCOMING';
        this.statusEl.dataset.tone = 'danger';
      } else if (state.alarm > 0.5) {
        this.statusEl.textContent = `ALARM ${Math.round(state.alarm * 100)}%`;
        this.statusEl.dataset.tone = 'warn';
      } else if (level.kind === 'boss') {
        this.statusEl.textContent = state.exitOpen ? 'EXIT OPEN — ESCAPE!' : 'DEFEAT THE WARDEN';
        this.statusEl.dataset.tone = state.exitOpen ? 'accent' : 'normal';
      } else {
        this.statusEl.textContent = 'BREAK IN · FIND THE CORE';
        this.statusEl.dataset.tone = 'normal';
      }
    }

    this.overdriveEl.hidden = !state.overdrive;

    if (state.boss) {
      this.bossBarEl.hidden = false;
      const pct = Math.max(0, Math.min(100, (state.boss.health / Math.max(1, state.boss.maxHealth)) * 100));
      this.bossFillEl.style.width = `${pct}%`;
    } else {
      this.bossBarEl.hidden = true;
    }

    // Top-right: chain + ground-time bar + relics
    this.chainEl.classList.toggle('is-live', stats.chain > 0);
    this.chainEl.classList.toggle('is-overdrive', state.overdrive);
    if (stats.chain !== this.lastChain) {
      this.chainNumEl.textContent = `×${stats.chain}`;
      if (stats.chain > this.lastChain) {
        this.chainNumEl.classList.remove('is-bumped');
        void this.chainNumEl.offsetWidth;
        this.chainNumEl.classList.add('is-bumped');
      }
      this.lastChain = stats.chain;
    }
    const groundRemain = state.overdrive
      ? 1
      : stats.chain > 0
        ? Math.max(0, 1 - this.groundTicks / TUNING.chain.groundTicks)
        : 0;
    this.chainBarEl.style.transform = `scaleX(${groundRemain})`;

    const relicsKey = run.relics.map((r) => r.id).join(',');
    if (relicsKey !== this.lastRelicsKey) {
      this.lastRelicsKey = relicsKey;
      this.relicsEl.innerHTML = run.relics
        .map((r) => `<span class="hb-hud-relic is-${r.rarity}" title="${escapeHtml(r.name)}: ${escapeHtml(r.text)}">${escapeHtml(r.name)}</span>`)
        .join('');
    }

    // Bottom-left: speed
    const speed = Math.round(Math.hypot(player.velocity.x, player.velocity.y));
    this.speedValEl.textContent = String(speed);
    this.speedValEl.classList.toggle('is-slamming', player.slamming);
    this.speedBarEl.classList.toggle('is-slamming', player.slamming);
    this.speedBarEl.style.transform = `scaleX(${Math.min(1, speed / 2200)})`;

    // Bottom-center: owned weapons strip
    const weaponsKey = `${world.weapons.join(',')}|${device}|${padStyle}`;
    if (weaponsKey !== this.lastWeaponsKey) {
      this.lastWeaponsKey = weaponsKey;
      this.weaponsEl.innerHTML = world.weapons.map((id, idx) => {
        const slotKey = `slot${idx + 1}` as KeyAction;
        const bind = device === 'gamepad'
          ? (slotKey in settings.pad && settings.pad[slotKey as PadAction][0] !== undefined
            ? buttonName(settings.pad[slotKey as PadAction][0], padStyle)
            : String(idx + 1))
          : (settings.keys[slotKey]?.[0] ? keyName(settings.keys[slotKey][0]) : String(idx + 1));
        return `
          <div class="hb-weapon" data-weapon="${id}">
            <div class="hb-weapon-fill"></div>
            <span class="hb-weapon-bind">${escapeHtml(bind)}</span>
            ${weaponSvg(id)}
            <span class="hb-weapon-name">${escapeHtml(WEAPON_NAMES.get(id) ?? id)}</span>
          </div>`;
      }).join('');
    }
    const cards = this.weaponsEl.children;
    for (let i = 0; i < world.weapons.length; i += 1) {
      const id = world.weapons[i];
      const card = cards[i] as HTMLElement | undefined;
      if (!card) continue;
      const prog = shownReload(id, player.reload[id] ?? 1);
      card.classList.toggle('is-current', player.weapon === id);
      card.classList.toggle('is-ready', prog >= 0.999);
      const fill = card.firstElementChild as HTMLElement | null;
      if (fill) fill.style.transform = `scaleY(${prog})`;
    }

    // Contextual hints (Training & levels with hints)
    const px = player.position.x;
    const py = player.position.y;
    const activeHint = level.hints.find(
      ({ area }) => px >= area.x && px <= area.x + area.width && py >= area.y && py <= area.y + area.height,
    );
    const hintKey = activeHint ? `${activeHint.text}|${device}|${padStyle}` : '';
    if (hintKey !== this.lastHintText) {
      this.lastHintText = hintKey;
      if (activeHint) {
        this.hintEl.innerHTML = formatHintText(activeHint.text, settings, device, padStyle);
        this.hintEl.hidden = false;
      } else {
        this.hintEl.hidden = true;
      }
    }

    // Toast timeout
    if (!this.toastEl.hidden && performance.now() / 1000 > this.toastUntil) {
      this.toastEl.hidden = true;
    }

    this.padWarnEl.hidden = !unsupportedPad;
  }
}
