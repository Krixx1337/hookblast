import {
  activeHeatRules, available, clearGoals, clock, combosWith, DAILY_HEAT, dailyOptions, dailyStreak,
  dateKey, GRADE_RULES, HEAT_RULES, heatMultiplier, MAX_HEAT, nextUnlock, PLAYER_COLORS, PLAYER_TRAILS,
  RELICS, shareText, SKIP_LOOT, UNLOCKS, WEAPONS,
  type GameMode, type Profile, type RecordedRun, type Run, type WeaponId,
} from '@hookblast/momentum';
import {
  ACTION_NAMES, buttonName, KEY_ACTIONS, keyName, PAD_ACTIONS,
  type KeyAction, type PadAction, type PadStyle,
} from './bindings';
import { clampSetting, RANGES, type RangeSetting, type Settings } from './settings';

export type ScreenId =
  | 'title'
  | 'setup'
  | 'collection'
  | 'settings'
  | 'controls'
  | 'playing'
  | 'paused'
  | 'draft'
  | 'results';

export type CollectionTab = 'unlocks' | 'relics' | 'style';
export type ControlsTab = 'keys' | 'pad';

export interface ScreenActions {
  goto(screen: ScreenId): void;
  openSetup(mode: GameMode): void;
  launchRun(mode: GameMode): void;
  resumeRun(): void;
  restartRun(): void;
  quitToTitle(): void;
  updateLoadout(picks: Partial<Profile['loadout']>): void;
  updateSetting<K extends keyof Settings>(key: K, value: Settings[K], rerender?: boolean): void;
  rebindKey(action: KeyAction, buttonEl: HTMLElement): void;
  rebindPad(action: PadAction, buttonEl: HTMLElement): void;
  resetControls(tab: ControlsTab): void;
  draftChoose(relicId: string | undefined): void;
  draftReroll(): void;
  draftHeal(): void;
  setCollectionTab(tab: CollectionTab): void;
  setControlsTab(tab: ControlsTab): void;
  playUi(kind: 'hover' | 'click' | 'buy' | 'reroll' | 'back' | 'grade' | 'tick'): void;
}

export interface ScreenContext {
  profile: Profile;
  settings: Settings;
  padStyle: PadStyle;
  setupMode: GameMode;
  collectionTab: CollectionTab;
  controlsTab: ControlsTab;
  run?: Run;
  dailyDateKey?: string;
  recorded?: RecordedRun;
  backTarget: ScreenId;
}

const WEAPON_NAMES = new Map(WEAPONS.map((w) => [w.id, w.name]));

function esc(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function grouped(value: number): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+$)/g, ',');
}

function hexColor(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}

const LOGO_SVG = `
<svg class="hb-logo" viewBox="0 0 420 84" aria-label="HOOKBLAST">
  <g transform="translate(8,8)">
    <rect x="4" y="4" width="60" height="60" rx="10" fill="#140a2e"/>
    <rect x="0" y="0" width="60" height="60" rx="10" fill="#ffd21f" stroke="#140a2e" stroke-width="4"/>
    <circle cx="28" cy="34" r="16" fill="#140a2e"/>
    <circle cx="25" cy="30" r="5" fill="#2ff3ff"/>
    <path d="M36 18 L47 9" stroke="#140a2e" stroke-width="5" stroke-linecap="round"/>
    <polygon points="48,2 51,9 58,10 52,14 54,21 48,17 42,21 44,14 38,10 45,9" fill="#ff2d42" stroke="#140a2e" stroke-width="2"/>
  </g>
  <text x="86" y="56" font-family="'Chakra Petch', sans-serif" font-weight="700" font-size="50" letter-spacing="2" fill="#140a2e">HOOKBLAST</text>
  <text x="82" y="52" font-family="'Chakra Petch', sans-serif" font-weight="700" font-size="50" letter-spacing="2" fill="#fff0c9" stroke="#140a2e" stroke-width="3" paint-order="stroke">HOOKBLAST</text>
  <rect x="84" y="62" width="134" height="16" fill="#2ff3ff" stroke="#140a2e" stroke-width="2"/>
  <text x="92" y="74" font-family="'Chakra Petch', sans-serif" font-weight="700" font-size="11" letter-spacing="2" fill="#140a2e">THE HEIST</text>
</svg>`;

export function renderTitle(ctx: ScreenContext, actions: ScreenActions): HTMLElement {
  const el = document.createElement('section');
  el.className = 'hb-screen hb-title';
  const today = dateKey(new Date());
  const streak = dailyStreak(ctx.profile, today);
  const dailyMeta = streak > 0 ? `${today} · ${streak}d streak` : today;
  const trainingBadge = ctx.profile.trainingDone ? '✓ DONE' : 'START HERE';
  const unlockCount = ctx.profile.unlocked.length;

  el.innerHTML = `
    <div class="hb-title-card">
      ${LOGO_SVG}
      <p class="hb-tagline">Smash in. Grab the core. Get out before it all comes down.</p>
      <div class="hb-menu-list">
        <button class="hb-btn hb-btn-primary" data-nav data-act="heist">
          <span>PLAY HEIST</span><small>6 vaults + boss · Heat 0–${available(ctx.profile).maxHeat}</small>
        </button>
        <button class="hb-btn" data-nav data-act="daily">
          <span>DAILY HEIST</span><small>${esc(dailyMeta)}</small>
        </button>
        <button class="hb-btn" data-nav data-act="rush">
          <span>RUSH</span><small>3-minute chain arena</small>
        </button>
        <button class="hb-btn" data-nav data-act="training">
          <span>TRAINING</span><small>${trainingBadge}</small>
        </button>
        <div class="hb-menu-row">
          <button class="hb-btn" data-nav data-act="collection">COLLECTION <small>${unlockCount}/${UNLOCKS.length}</small></button>
          <button class="hb-btn" data-nav data-act="settings">SETTINGS</button>
          <button class="hb-btn" data-nav data-act="controls">CONTROLS</button>
        </div>
      </div>
      <div class="hb-title-foot">
        <a class="hb-link" href="classic.html" data-nav>Classic Online Arena &rarr;</a>
        <span class="hb-foot-hint">WASD / Arrows / Pad &middot; Enter / A to select</span>
      </div>
    </div>
  `;

  el.querySelector('[data-act="heist"]')?.addEventListener('click', () => actions.openSetup('heist'));
  el.querySelector('[data-act="daily"]')?.addEventListener('click', () => actions.openSetup('daily'));
  el.querySelector('[data-act="rush"]')?.addEventListener('click', () => actions.openSetup('rush'));
  el.querySelector('[data-act="training"]')?.addEventListener('click', () => actions.launchRun('training'));
  el.querySelector('[data-act="collection"]')?.addEventListener('click', () => actions.goto('collection'));
  el.querySelector('[data-act="settings"]')?.addEventListener('click', () => actions.goto('settings'));
  el.querySelector('[data-act="controls"]')?.addEventListener('click', () => actions.goto('controls'));
  return el;
}

export function renderSetup(ctx: ScreenContext, actions: ScreenActions): HTMLElement {
  const el = document.createElement('section');
  el.className = 'hb-screen hb-panel-screen';
  const own = available(ctx.profile);
  const mode = ctx.setupMode;
  const today = dateKey(new Date());
  const daily = dailyOptions(today);
  const streak = dailyStreak(ctx.profile, today);
  const todayEntry = ctx.profile.daily.history.find((h) => h.date === today);

  const heatSection = mode === 'heist' ? `
    <div class="hb-block">
      <div class="hb-block-head">
        <h3>HEAT LEVEL</h3>
        <span class="hb-pill">SCORE &times;${heatMultiplier(ctx.profile.loadout.heat).toFixed(2).replace(/\.00$/, '')}</span>
      </div>
      <div class="hb-chip-row">
        ${Array.from({ length: MAX_HEAT + 1 }, (_, h) => {
          const locked = h > own.maxHeat;
          const selected = ctx.profile.loadout.heat === h;
          return `<button class="hb-chip ${selected ? 'is-selected' : ''} ${locked ? 'is-locked' : ''}" data-nav data-heat="${h}" ${locked ? 'disabled' : ''}>
            ${locked ? `🔒 ${h}` : `HEAT ${h}`}
          </button>`;
        }).join('')}
      </div>
      <ul class="hb-rule-list">
        ${ctx.profile.loadout.heat === 0
          ? '<li class="hb-muted">Standard heist. Win to unlock Heat 1.</li>'
          : activeHeatRules(ctx.profile.loadout.heat).map((r) => `<li><strong>H${r.heat} ${esc(r.name)}:</strong> ${esc(r.text)}</li>`).join('')}
      </ul>
    </div>
  ` : '';

  const weaponSection = mode === 'heist' || mode === 'rush' ? `
    <div class="hb-block">
      <div class="hb-block-head"><h3>START WEAPON</h3></div>
      <div class="hb-chip-row">
        ${WEAPONS.map((w) => {
          const unlocked = own.weapons.includes(w.id);
          const selected = ctx.profile.loadout.weapon === w.id;
          const req = UNLOCKS.find((u) => u.reward.weapon === w.id);
          const title = unlocked ? w.name : `Unlock: ${req?.how ?? 'Locked'}`;
          return `<button class="hb-chip ${selected ? 'is-selected' : ''} ${!unlocked ? 'is-locked' : ''}" data-nav data-weapon="${w.id}" title="${esc(title)}" ${!unlocked ? 'disabled' : ''}>
            ${unlocked ? esc(w.name) : `🔒 ${esc(w.name)}`}
          </button>`;
        }).join('')}
      </div>
    </div>
  ` : '';

  const dailySection = mode === 'daily' ? `
    <div class="hb-block">
      <div class="hb-block-head">
        <h3>DAILY WORK ORDER &middot; ${esc(today)}</h3>
        <span class="hb-pill">HEAT ${DAILY_HEAT} &middot; ALL RELICS</span>
      </div>
      <div class="hb-kv-grid">
        <div><span>SEED</span><strong>#${daily.seed >>> 0}</strong></div>
        <div><span>START WEAPON</span><strong>${esc(WEAPON_NAMES.get(daily.startWeapon) ?? daily.startWeapon)}</strong></div>
        <div><span>STREAK</span><strong>${streak} day${streak === 1 ? '' : 's'}</strong></div>
        <div><span>TODAY&apos;S BEST</span><strong>${todayEntry ? `$${grouped(todayEntry.score)}` : 'Not played yet'}</strong></div>
      </div>
      <p class="hb-muted">Same vault sequence, seed, and full relic pool for everyone today. ${esc(HEAT_RULES[0].name)}: ${esc(HEAT_RULES[0].text)}</p>
    </div>
  ` : '';

  const rushSection = mode === 'rush' ? `
    <div class="hb-block">
      <div class="hb-block-head"><h3>RUSH ARENA</h3><span class="hb-pill">3:00 TIMER</span></div>
      <p class="hb-muted">One arena, three minutes. Staying airborne builds your chain multiplier, and every kill adds time.</p>
      <div class="hb-kv-grid">
        <div><span>BEST SCORE</span><strong>$${grouped(ctx.profile.bests.rush.score)}</strong></div>
        <div><span>BEST CHAIN</span><strong>&times;${ctx.profile.bests.rush.chain}</strong></div>
      </div>
    </div>
  ` : '';

  el.innerHTML = `
    <div class="hb-paper">
      <div class="hb-paper-head">
        <h2>WORK ORDER // RUN SETUP</h2>
        <div class="hb-tabs">
          ${(['heist', 'daily', 'rush'] as const).map((m) => `
            <button class="hb-tab ${mode === m ? 'is-active' : ''}" data-nav data-tab="${m}">${m.toUpperCase()}</button>
          `).join('')}
        </div>
      </div>
      ${dailySection}
      ${rushSection}
      ${heatSection}
      ${weaponSection}
      <div class="hb-actions">
        <button class="hb-btn" data-nav data-act="back">&larr; BACK</button>
        <button class="hb-btn hb-btn-primary" data-nav data-act="launch">LAUNCH ${mode.toUpperCase()} &rarr;</button>
      </div>
    </div>
  `;

  el.querySelectorAll<HTMLElement>('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => actions.openSetup(btn.dataset.tab as GameMode));
  });
  el.querySelectorAll<HTMLElement>('[data-heat]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      if (e.isTrusted) actions.playUi('click');
      actions.updateLoadout({ heat: Number(btn.dataset.heat) });
    });
  });
  el.querySelectorAll<HTMLElement>('[data-weapon]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      if (e.isTrusted) actions.playUi('click');
      actions.updateLoadout({ weapon: btn.dataset.weapon as WeaponId });
    });
  });
  el.querySelector('[data-act="back"]')?.addEventListener('click', () => actions.goto('title'));
  el.querySelector('[data-act="launch"]')?.addEventListener('click', () => actions.launchRun(mode));
  return el;
}

export function renderCollection(ctx: ScreenContext, actions: ScreenActions): HTMLElement {
  const el = document.createElement('section');
  el.className = 'hb-screen hb-panel-screen';
  const own = available(ctx.profile);
  const tab = ctx.collectionTab;

  let body = '';
  if (tab === 'unlocks') {
    body = `<div class="hb-grid hb-scroll">
      ${UNLOCKS.map((u) => {
        const done = ctx.profile.unlocked.includes(u.id);
        const count = Math.min(u.goal, Math.floor(u.count(ctx.profile)));
        const pct = Math.round(u.progress(ctx.profile) * 100);
        return `
          <div class="hb-card ${done ? 'is-done' : ''}" data-nav tabindex="0">
            <div class="hb-card-head">
              <strong>${esc(u.name)}</strong>
              <span class="hb-badge">${done ? 'UNLOCKED' : `${count}/${u.goal}`}</span>
            </div>
            <div class="hb-card-sub">${esc(u.how)}</div>
            <div class="hb-card-reward">Reward: ${esc(u.gives)}</div>
            <div class="hb-prog"><div style="width:${done ? 100 : pct}%"></div></div>
          </div>`;
      }).join('')}
    </div>`;
  } else if (tab === 'relics') {
    const seen = new Set(ctx.profile.seenRelics);
    body = `<div class="hb-grid hb-scroll">
      ${RELICS.map((r) => {
        const isSeen = seen.has(r.id);
        const isUnlocked = own.relics.includes(r.id);
        return `
          <div class="hb-card is-${r.rarity} ${isSeen ? '' : 'is-unseen'}" data-nav tabindex="0">
            <div class="hb-card-head">
              <strong>${isSeen ? esc(r.name) : '???'}</strong>
              <span class="hb-badge">${r.cursed ? 'CURSED · ' : ''}${r.rarity.toUpperCase()}</span>
            </div>
            <div class="hb-card-sub">${isSeen ? esc(r.text) : isUnlocked ? 'Not seen in a run yet.' : 'Locked — complete unlocks to add to pool.'}</div>
            ${r.needs ? `<div class="hb-card-reward">Requires ${esc(WEAPON_NAMES.get(r.needs) ?? r.needs)}</div>` : ''}
          </div>`;
      }).join('')}
    </div>`;
  } else {
    body = `
      <div class="hb-block">
        <div class="hb-block-head"><h3>PLAYER COLOUR</h3></div>
        <div class="hb-chip-row">
          ${PLAYER_COLORS.map((c) => {
            const unlocked = own.colors.some((o) => o.id === c.id);
            const selected = ctx.profile.loadout.color === c.id;
            const req = UNLOCKS.find((u) => u.reward.color === c.id);
            return `<button class="hb-swatch-btn ${selected ? 'is-selected' : ''} ${!unlocked ? 'is-locked' : ''}" data-nav data-color="${c.id}" ${!unlocked ? 'disabled' : ''} title="${esc(unlocked ? c.name : `Unlock: ${req?.how ?? 'Locked'}`)}">
              <span class="hb-swatch" style="background:${hexColor(c.color)}"></span>
              <span>${unlocked ? esc(c.name) : `🔒 ${esc(c.name)}`}</span>
            </button>`;
          }).join('')}
        </div>
      </div>
      <div class="hb-block">
        <div class="hb-block-head"><h3>SPEED TRAIL</h3></div>
        <div class="hb-chip-row">
          ${PLAYER_TRAILS.map((t) => {
            const unlocked = own.trails.some((o) => o.id === t.id);
            const selected = ctx.profile.loadout.trail === t.id;
            const req = UNLOCKS.find((u) => u.reward.trail === t.id);
            const grad = t.colors.length > 0
              ? `linear-gradient(90deg, ${t.colors.map(hexColor).join(', ')})`
              : hexColor(PLAYER_COLORS.find((c) => c.id === ctx.profile.loadout.color)?.color ?? 0x35e0ff);
            return `<button class="hb-swatch-btn ${selected ? 'is-selected' : ''} ${!unlocked ? 'is-locked' : ''}" data-nav data-trail="${t.id}" ${!unlocked ? 'disabled' : ''} title="${esc(unlocked ? t.name : `Unlock: ${req?.how ?? 'Locked'}`)}">
              <span class="hb-swatch hb-swatch-wide" style="background:${grad}"></span>
              <span>${unlocked ? esc(t.name) : `🔒 ${esc(t.name)}`}</span>
            </button>`;
          }).join('')}
        </div>
      </div>
    `;
  }

  el.innerHTML = `
    <div class="hb-paper hb-paper-wide">
      <div class="hb-paper-head">
        <h2>COLLECTION</h2>
        <div class="hb-tabs">
          <button class="hb-tab ${tab === 'unlocks' ? 'is-active' : ''}" data-nav data-tab="unlocks">UNLOCKS (${ctx.profile.unlocked.length}/${UNLOCKS.length})</button>
          <button class="hb-tab ${tab === 'relics' ? 'is-active' : ''}" data-nav data-tab="relics">RELICS (${ctx.profile.seenRelics.length}/${RELICS.length})</button>
          <button class="hb-tab ${tab === 'style' ? 'is-active' : ''}" data-nav data-tab="style">STYLE</button>
        </div>
      </div>
      ${body}
      <div class="hb-actions">
        <button class="hb-btn" data-nav data-act="back">&larr; BACK</button>
      </div>
    </div>
  `;

  el.querySelectorAll<HTMLElement>('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => actions.setCollectionTab(btn.dataset.tab as CollectionTab));
  });
  el.querySelectorAll<HTMLElement>('[data-color]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      if (e.isTrusted) actions.playUi('click');
      actions.updateLoadout({ color: btn.dataset.color! });
    });
  });
  el.querySelectorAll<HTMLElement>('[data-trail]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      if (e.isTrusted) actions.playUi('click');
      actions.updateLoadout({ trail: btn.dataset.trail! });
    });
  });
  el.querySelector('[data-act="back"]')?.addEventListener('click', () => actions.goto('title'));
  return el;
}

export function renderSettings(ctx: ScreenContext, actions: ScreenActions): HTMLElement {
  const el = document.createElement('section');
  el.className = 'hb-screen hb-panel-screen';
  const s = ctx.settings;

  const slider = (key: RangeSetting, label: string, fmt: (v: number) => string) => {
    const [min, max, step] = RANGES[key];
    const val = s[key];
    const pct = Math.round(((val - min) / (max - min)) * 100);
    return `
      <div class="hb-setting-row" data-nav data-range="${key}" tabindex="0">
        <span class="hb-setting-label">${esc(label)}</span>
        <div class="hb-slider-wrap">
          <input type="range" min="${min}" max="${max}" step="${step}" value="${val}" data-input="${key}" aria-label="${esc(label)}"/>
          <div class="hb-slider-bar"><div style="width:${pct}%"></div></div>
        </div>
        <span class="hb-setting-val" data-val="${key}">${esc(fmt(val))}</span>
      </div>`;
  };

  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const formatters: Record<RangeSetting, (v: number) => string> = {
    master: pct,
    music: pct,
    effects: pct,
    shake: pct,
    hudScale: pct,
    mouseSensitivity: (v) => `${v.toFixed(1)}×`,
    aimDeadzone: pct,
  };

  el.innerHTML = `
    <div class="hb-paper">
      <div class="hb-paper-head"><h2>SETTINGS</h2><span class="hb-muted">&larr;/&rarr; adjusts sliders</span></div>
      <div class="hb-settings-list hb-scroll">
        ${slider('master', 'Master volume', pct)}
        ${slider('music', 'Music volume', pct)}
        ${slider('effects', 'SFX volume', pct)}
        ${slider('shake', 'Screen shake', pct)}
        <button class="hb-setting-row" data-nav data-toggle="flashes">
          <span class="hb-setting-label">Screen flashes</span>
          <span class="hb-pill">${s.flashes ? 'ON' : 'OFF'}</span>
        </button>
        <button class="hb-setting-row" data-nav data-cycle="motion">
          <span class="hb-setting-label">Motion</span>
          <span class="hb-pill">${s.motion.toUpperCase()}</span>
        </button>
        ${slider('hudScale', 'HUD scale', pct)}
        <button class="hb-setting-row" data-nav data-cycle="aimMode">
          <span class="hb-setting-label">Mouse aim</span>
          <span class="hb-pill">${s.aimMode === 'locked' ? 'LOCKED CURSOR' : 'FREE CURSOR'}</span>
        </button>
        ${slider('mouseSensitivity', 'Mouse sensitivity', (v) => `${v.toFixed(1)}×`)}
        ${slider('aimDeadzone', 'Controller aim deadzone', pct)}
        <button class="hb-setting-row" data-nav data-toggle="aimAssist">
          <span class="hb-setting-label">Controller hook aim assist</span>
          <span class="hb-pill">${s.aimAssist ? 'ON' : 'OFF'}</span>
        </button>
      </div>
      <div class="hb-actions">
        <button class="hb-btn" data-nav data-act="back">&larr; BACK</button>
      </div>
    </div>
  `;

  el.querySelectorAll<HTMLElement>('[data-range]').forEach((row) => {
    const key = row.dataset.range as RangeSetting;
    const [min, max, step] = RANGES[key];
    const input = row.querySelector<HTMLInputElement>('input')!;
    const fill = row.querySelector<HTMLElement>('.hb-slider-bar > div');
    const valEl = row.querySelector<HTMLElement>(`[data-val="${key}"]`);
    let current = ctx.settings[key];
    const apply = (raw: number) => {
      const next = clampSetting(key, raw);
      current = next;
      input.value = String(next);
      if (fill) fill.style.width = `${Math.round(((next - min) / (max - min)) * 100)}%`;
      if (valEl) valEl.textContent = formatters[key](next);
      actions.updateSetting(key, next, false);
    };
    input.addEventListener('input', () => apply(Number(input.value)));
    row.addEventListener('nav-step', (e) => {
      const dir = (e as CustomEvent<number>).detail;
      apply(current + dir * step);
    });
  });

  el.querySelector('[data-toggle="flashes"]')?.addEventListener('click', () => {
    actions.updateSetting('flashes', !ctx.settings.flashes);
  });
  el.querySelector('[data-toggle="aimAssist"]')?.addEventListener('click', () => {
    actions.updateSetting('aimAssist', !ctx.settings.aimAssist);
  });
  el.querySelector('[data-cycle="motion"]')?.addEventListener('click', () => {
    const order = ['system', 'full', 'reduced'] as const;
    const next = order[(order.indexOf(ctx.settings.motion) + 1) % order.length];
    actions.updateSetting('motion', next);
  });
  el.querySelector('[data-cycle="aimMode"]')?.addEventListener('click', () => {
    actions.updateSetting('aimMode', ctx.settings.aimMode === 'locked' ? 'free' : 'locked');
  });
  el.querySelector('[data-act="back"]')?.addEventListener('click', () => actions.goto(ctx.backTarget));
  return el;
}

export function renderControls(ctx: ScreenContext, actions: ScreenActions): HTMLElement {
  const el = document.createElement('section');
  el.className = 'hb-screen hb-panel-screen';
  const tab = ctx.controlsTab;

  const rows = tab === 'keys'
    ? KEY_ACTIONS.map((action) => `
      <button class="hb-bind-row" data-nav data-bind-key="${action}">
        <span>${esc(ACTION_NAMES[action])}</span>
        <span class="hb-bind-keys">${ctx.settings.keys[action].map((c) => `<kbd class="hb-kbd">${esc(keyName(c))}</kbd>`).join(' ')}</span>
      </button>`).join('')
    : PAD_ACTIONS.map((action) => `
      <button class="hb-bind-row" data-nav data-bind-pad="${action}">
        <span>${esc(ACTION_NAMES[action])}</span>
        <span class="hb-bind-keys">${ctx.settings.pad[action].map((b) => `<kbd class="hb-kbd">${esc(buttonName(b, ctx.padStyle))}</kbd>`).join(' ')}</span>
      </button>`).join('');

  el.innerHTML = `
    <div class="hb-paper">
      <div class="hb-paper-head">
        <h2>CONTROLS</h2>
        <div class="hb-tabs">
          <button class="hb-tab ${tab === 'keys' ? 'is-active' : ''}" data-nav data-tab="keys">KEYBOARD &amp; MOUSE</button>
          <button class="hb-tab ${tab === 'pad' ? 'is-active' : ''}" data-nav data-tab="pad">CONTROLLER (${ctx.padStyle === 'playstation' ? 'PS' : 'XBOX'})</button>
        </div>
      </div>
      <p class="hb-muted">Click or press Enter on any action to rebind. Conflicts swap automatically. Escape cancels.</p>
      <div class="hb-binds-list hb-scroll">${rows}</div>
      <div class="hb-actions">
        <button class="hb-btn" data-nav data-act="back">&larr; BACK</button>
        <button class="hb-btn" data-nav data-act="reset">RESET DEFAULTS</button>
      </div>
    </div>
  `;

  el.querySelectorAll<HTMLElement>('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => actions.setControlsTab(btn.dataset.tab as ControlsTab));
  });
  el.querySelectorAll<HTMLElement>('[data-bind-key]').forEach((btn) => {
    btn.addEventListener('click', () => actions.rebindKey(btn.dataset.bindKey as KeyAction, btn));
  });
  el.querySelectorAll<HTMLElement>('[data-bind-pad]').forEach((btn) => {
    btn.addEventListener('click', () => actions.rebindPad(btn.dataset.bindPad as PadAction, btn));
  });
  el.querySelector('[data-act="reset"]')?.addEventListener('click', () => actions.resetControls(tab));
  el.querySelector('[data-act="back"]')?.addEventListener('click', () => actions.goto(ctx.backTarget));
  return el;
}

export const INPUT_LOCK_SECONDS = 0.45;
export const PAUSE_LOCK_SECONDS = 0.25;

export interface ScreenHandle {
  element: HTMLElement;
  /** Call every frame with dt in seconds to advance timers and animations. */
  tick(dt: number): void;
  /** Returns true if menu input should be ignored or consumed. */
  interceptInput(): boolean;
}

export type DraftScreenHandle = ScreenHandle;

export function renderPause(ctx: ScreenContext, actions: ScreenActions, skipLock = false): ScreenHandle {
  const el = document.createElement('section');
  el.className = 'hb-screen hb-overlay';
  const run = ctx.run;
  const sub = run
    ? `${run.world.level.name.toUpperCase()} · Score $${grouped(run.score + Math.round(run.world.state.loot * run.scoreMultiplier))} · ${run.relics.length} relic${run.relics.length === 1 ? '' : 's'}`
    : 'PAUSED';

  el.innerHTML = `
    <div class="hb-paper hb-paper-narrow">
      <div class="hb-paper-head"><h2>PAUSED</h2></div>
      <p class="hb-muted">${esc(sub)}</p>
      <div class="hb-menu-list">
        <button class="hb-btn hb-btn-primary" data-nav data-act="resume">RESUME</button>
        <button class="hb-btn" data-nav data-act="restart">RESTART RUN</button>
        <button class="hb-btn" data-nav data-act="settings">SETTINGS</button>
        <button class="hb-btn" data-nav data-act="controls">CONTROLS</button>
        <button class="hb-btn hb-btn-danger" data-nav data-act="quit">QUIT TO TITLE</button>
      </div>
    </div>
  `;

  let elapsed = skipLock ? PAUSE_LOCK_SECONDS : 0;
  const guardAction = (fn: () => void) => {
    if (elapsed < PAUSE_LOCK_SECONDS) return;
    fn();
  };

  el.querySelector('[data-act="resume"]')?.addEventListener('click', () => guardAction(() => actions.resumeRun()));
  el.querySelector('[data-act="restart"]')?.addEventListener('click', () => guardAction(() => actions.restartRun()));
  el.querySelector('[data-act="settings"]')?.addEventListener('click', () => guardAction(() => actions.goto('settings')));
  el.querySelector('[data-act="controls"]')?.addEventListener('click', () => guardAction(() => actions.goto('controls')));
  el.querySelector('[data-act="quit"]')?.addEventListener('click', () => guardAction(() => actions.quitToTitle()));

  return {
    element: el,
    tick(dt: number) {
      elapsed += dt;
    },
    interceptInput(): boolean {
      return elapsed < PAUSE_LOCK_SECONDS;
    },
  };
}

export function renderDraft(ctx: ScreenContext, actions: ScreenActions, skipCountUp = false): DraftScreenHandle {
  const el = document.createElement('section');
  el.className = 'hb-screen hb-panel-screen';
  const run = ctx.run!;
  const draft = run.draft!;
  const result = run.results.at(-1);
  const goals = result ? clearGoals(result) : [];
  const ownedIds = run.relics.map((r) => r.id);

  // IMPORTANT: show run.health / run.maxHealth, NOT world.state.health!
  const heartsHtml = Array.from({ length: run.maxHealth }, (_, i) =>
    `<span class="hb-heart ${i < run.health ? 'is-full' : 'is-empty'}">♥</span>`).join('');

  const offersHtml = draft.offers.map((relic) => {
    const combos = combosWith(relic.id, ownedIds);
    const comboHtml = combos.length > 0
      ? `<div class="hb-combo">⚡ SYNERGY: ${combos.map((c) => esc(c.name)).join(', ')}</div>`
      : '';
    return `
      <button class="hb-offer is-${relic.rarity}" data-nav data-offer="${esc(relic.id)}">
        <div class="hb-offer-top">
          <span class="hb-badge">${relic.cursed ? 'CURSED · ' : ''}${relic.rarity.toUpperCase()}</span>
          ${relic.hearts ? `<span class="hb-badge">${relic.hearts > 0 ? `+${relic.hearts}` : relic.hearts} ♥</span>` : ''}
        </div>
        <h3>${esc(relic.name)}</h3>
        <p>${esc(relic.text)}</p>
        ${comboHtml}
      </button>`;
  }).join('');

  const canReroll = run.wallet >= draft.rerollCost;
  const canHeal = draft.healCost !== undefined && run.wallet >= draft.healCost;

  el.innerHTML = `
    <div class="hb-paper hb-paper-wide hb-draft">
      <div class="hb-paper-head">
        <div>
          <h2>PAYDAY // ${esc(result?.name.toUpperCase() ?? 'VAULT CLEARED')}</h2>
          <div class="hb-draft-meta">
            <span class="hb-hearts-inline">${heartsHtml}</span>
            <span class="hb-pill">WALLET $${grouped(run.wallet)}</span>
            <span class="hb-muted">Vault ${run.levelIndex + 1}/${run.levelCount - 1}</span>
          </div>
        </div>
        ${result ? `<div class="hb-grade-stamp is-hidden is-grade-${result.grade}" data-grade title="${esc(GRADE_RULES[result.grade])}">${result.grade}</div>` : ''}
      </div>

      ${result ? `
      <div class="hb-payday-summary">
        <div class="hb-kv-grid">
          <div><span>TIME</span><strong>${clock(result.seconds)} / ${clock(result.parSeconds)}</strong></div>
          <div><span>VAULT LOOT</span><strong data-count-loot>$0</strong></div>
          <div><span>GOAL BONUS</span><strong data-count-bonus>$0</strong></div>
          <div><span>BEST CHAIN</span><strong>&times;${result.bestChain}</strong></div>
        </div>
        <div class="hb-goals">
          ${goals.map((g) => `<span class="hb-goal ${g.met ? 'is-met' : ''}">${g.met ? '✓' : '✕'} ${esc(g.text)}${g.met && g.loot > 0 ? ` (+$${g.loot})` : ''}</span>`).join('')}
        </div>
      </div>` : ''}

      <div class="hb-draft-pick-head">
        <h3>PICK 1 RELIC</h3>
        <span class="hb-muted" data-count-hint>Counting payday…</span>
      </div>
      <div class="hb-offers">${offersHtml}</div>

      <div class="hb-actions">
        <button class="hb-btn" data-nav data-act="reroll" ${canReroll ? '' : 'disabled'}>REROLL ($${draft.rerollCost})</button>
        ${draft.healCost !== undefined
          ? `<button class="hb-btn" data-nav data-act="heal" ${canHeal ? '' : 'disabled'}>BUY HEART ($${draft.healCost})</button>`
          : ''}
        <button class="hb-btn" data-nav data-act="skip">SKIP (+$${SKIP_LOOT} LOOT)</button>
      </div>
    </div>
  `;

  const lootEl = el.querySelector<HTMLElement>('[data-count-loot]');
  const bonusEl = el.querySelector<HTMLElement>('[data-count-bonus]');
  const gradeEl = el.querySelector<HTMLElement>('[data-grade]');
  const hintEl = el.querySelector<HTMLElement>('[data-count-hint]');

  const targetLoot = result?.loot ?? 0;
  const targetBonus = result?.bonus ?? 0;
  let elapsed = skipCountUp ? 1 : 0;
  let finished = !result || skipCountUp;
  let lastTickStep = -1;

  const finishCountUp = (playStamp: boolean) => {
    if (finished) return;
    finished = true;
    if (lootEl) lootEl.textContent = `$${grouped(targetLoot)}`;
    if (bonusEl) bonusEl.textContent = `+$${grouped(targetBonus)}`;
    if (gradeEl) gradeEl.classList.remove('is-hidden');
    if (hintEl) hintEl.textContent = 'Choose a relic or skip for loot';
    if (playStamp) actions.playUi('grade');
  };

  if (finished) {
    if (lootEl) lootEl.textContent = `$${grouped(targetLoot)}`;
    if (bonusEl) bonusEl.textContent = `+$${grouped(targetBonus)}`;
    if (gradeEl) gradeEl.classList.remove('is-hidden');
    if (hintEl) hintEl.textContent = 'Choose a relic or skip for loot';
  }

  const guardAction = (fn: () => void) => {
    // Ignore input for 0.45s, one press ends count-up, next picks.
    if (elapsed < INPUT_LOCK_SECONDS) return;
    if (!finished) {
      finishCountUp(true);
      return;
    }
    fn();
  };

  el.querySelectorAll<HTMLElement>('[data-offer]').forEach((btn) => {
    btn.addEventListener('click', () => guardAction(() => actions.draftChoose(btn.dataset.offer!)));
  });
  el.querySelector('[data-act="reroll"]')?.addEventListener('click', () => guardAction(() => actions.draftReroll()));
  el.querySelector('[data-act="heal"]')?.addEventListener('click', () => guardAction(() => actions.draftHeal()));
  el.querySelector('[data-act="skip"]')?.addEventListener('click', () => guardAction(() => actions.draftChoose(undefined)));

  return {
    element: el,
    tick(dt: number) {
      elapsed += dt;
      if (finished) return;
      const duration = 0.85;
      const t = Math.min(1, elapsed / duration);
      if (lootEl) lootEl.textContent = `$${grouped(targetLoot * t)}`;
      if (bonusEl) bonusEl.textContent = `+$${grouped(targetBonus * t)}`;
      const step = Math.floor(t * 10);
      if (step !== lastTickStep && t < 1) {
        lastTickStep = step;
        actions.playUi('tick');
      }
      if (t >= 1) finishCountUp(true);
    },
    interceptInput(): boolean {
      if (elapsed < INPUT_LOCK_SECONDS) return true;
      if (!finished) {
        finishCountUp(true);
        return true;
      }
      return false;
    },
  };
}

export function renderResults(ctx: ScreenContext, actions: ScreenActions, skipLock = false): ScreenHandle {
  const el = document.createElement('section');
  el.className = 'hb-screen hb-panel-screen';
  const run = ctx.run!;
  const won = run.phase === 'won';
  const totalSeconds = run.results.reduce((s, r) => s + r.seconds, 0);
  const bestChain = Math.max(0, ...run.results.map((r) => r.bestChain));
  const topSpeed = Math.round(Math.max(0, ...run.results.map((r) => r.topSpeed)));
  const totalKills = run.results.reduce((s, r) => s + r.kills, 0);
  const recorded = ctx.recorded;
  const nudge = nextUnlock(ctx.profile);
  const isDaily = run.options.mode === 'daily';

  const gradesHtml = run.results.map((r, i) => `
    <span class="hb-grade-chip is-grade-${r.outcome === 'died' ? 'X' : r.grade}" title="${esc(r.name)}">
      ${i + 1}: ${r.outcome === 'died' ? '✕' : r.grade}
    </span>`).join('');

  const recordsHtml = recorded && recorded.records.length > 0
    ? `<div class="hb-callouts">${recorded.records.map((rec) => `<span class="hb-pill is-cyan">NEW BEST ${rec.kind.toUpperCase()}</span>`).join('')}</div>`
    : '';

  const unlocksHtml = recorded && recorded.unlocked.length > 0
    ? `<div class="hb-block">
        <div class="hb-block-head"><h3>NEW UNLOCKS</h3></div>
        <div class="hb-callouts">
          ${recorded.unlocked.map((u) => `<div class="hb-unlock-chip"><strong>${esc(u.name)}</strong> &mdash; ${esc(u.gives)}</div>`).join('')}
        </div>
      </div>`
    : nudge
      ? `<div class="hb-nudge">Next unlock: <strong>${esc(nudge.name)}</strong> (${esc(nudge.how)}) &mdash; ${Math.floor(nudge.count(ctx.profile))}/${nudge.goal}</div>`
      : '';

  const relicsHtml = run.relics.length > 0
    ? `<div class="hb-block">
        <div class="hb-block-head"><h3>RELICS (${run.relics.length})</h3></div>
        <div class="hb-chip-row">${run.relics.map((r) => `<span class="hb-badge is-${r.rarity}" title="${esc(r.text)}">${esc(r.name)}</span>`).join('')}</div>
      </div>`
    : '';

  el.innerHTML = `
    <div class="hb-paper hb-paper-wide">
      <div class="hb-paper-head">
        <div>
          <h2 class="${won ? 'is-win' : 'is-loss'}">${won ? 'CLEAN GETAWAY' : run.results.at(-1)?.outcome === 'time-up' ? 'TIME UP' : 'BUSTED'}</h2>
          <p class="hb-muted">${run.options.mode.toUpperCase()} &middot; Heat ${run.options.heat} (&times;${run.scoreMultiplier})</p>
        </div>
        <div class="hb-score-big">$${grouped(run.score)}</div>
      </div>

      ${recordsHtml}

      <div class="hb-kv-grid">
        <div><span>VAULTS</span><strong>${run.results.filter((r) => r.outcome !== 'died').length}/${run.levelCount}</strong></div>
        <div><span>TIME</span><strong>${clock(totalSeconds)}</strong></div>
        <div><span>BEST CHAIN</span><strong>&times;${bestChain}</strong></div>
        <div><span>TOP SPEED</span><strong>${topSpeed}</strong></div>
        <div><span>KILLS</span><strong>${totalKills}</strong></div>
      </div>

      ${gradesHtml ? `<div class="hb-grades-row">${gradesHtml}</div>` : ''}
      ${unlocksHtml}
      ${relicsHtml}

      <div class="hb-actions">
        ${isDaily ? '<button class="hb-btn" data-nav data-act="share">COPY SHARE CARD</button>' : ''}
        <button class="hb-btn hb-btn-primary" data-nav data-act="again">PLAY AGAIN</button>
        <button class="hb-btn" data-nav data-act="title">TITLE</button>
      </div>
    </div>
  `;

  let elapsed = skipLock ? INPUT_LOCK_SECONDS : 0;
  const guardAction = (fn: () => void) => {
    if (elapsed < INPUT_LOCK_SECONDS) return;
    fn();
  };

  const shareBtn = el.querySelector<HTMLButtonElement>('[data-act="share"]');
  shareBtn?.addEventListener('click', () => guardAction(() => {
    const text = shareText(run, ctx.dailyDateKey ?? dateKey(new Date()));
    void navigator.clipboard?.writeText(text).then(() => {
      shareBtn.textContent = 'COPIED!';
      actions.playUi('buy');
    }).catch(() => {
      shareBtn.textContent = 'COPY FAILED';
    });
  }));
  el.querySelector('[data-act="again"]')?.addEventListener('click', () => guardAction(() => actions.restartRun()));
  el.querySelector('[data-act="title"]')?.addEventListener('click', () => guardAction(() => actions.quitToTitle()));

  return {
    element: el,
    tick(dt: number) {
      elapsed += dt;
    },
    interceptInput(): boolean {
      return elapsed < INPUT_LOCK_SECONDS;
    },
  };
}
