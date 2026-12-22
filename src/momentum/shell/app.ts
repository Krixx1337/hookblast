import {
  available, createRun, dailyOptions, dateKey, newProfile, parseProfile, PLAYER_COLORS,
  PLAYER_TRAILS, recordRun, setLoadout, UNLOCKS,
  type GameMode, type HeistEvent, type Profile, type RecordedRun, type Run, type WeaponId,
} from '@hookblast/momentum';
import { RoomAudio } from '../audio';
import { bindKeyboardMouse, readPads, type MouseCapture } from '../devices';
import { InputHub } from '../input';
import { FixedLoop } from '../loop';
import { GameRenderer } from '../render';
import { DEFAULT_KEYS, DEFAULT_PAD, rebind, type PadStyle } from './bindings';
import { Hud } from './hud';
import { escapeSong, SONGS } from './music/songs';
import { MenuNav } from './nav';
import {
  renderCollection, renderControls, renderDraft, renderPause, renderResults, renderSettings,
  renderSetup, renderTitle,
  type CollectionTab, type ControlsTab, type ScreenActions, type ScreenContext, type ScreenHandle, type ScreenId,
} from './screens';
import { parseSettings, type Settings } from './settings';
import { SafeStore } from './storage';

const PROFILE_KEY = 'hookblast.profile.v1';
const SETTINGS_KEY = 'hookblast.settings.v1';
const OUTRO_SECONDS = 0.75;

export interface DevHandle {
  readonly screen: ScreenId;
  readonly profile: Profile;
  readonly settings: Settings;
  readonly run: Run | undefined;
  readonly world: Run['world'] | undefined;
  readonly audio: RoomAudio;
  goto(screen: ScreenId): void;
  startMode(mode: GameMode, options?: { heat?: number; startWeapon?: WeaponId; seed?: number }): void;
  resetProfile(): void;
  unlockAll(): void;
}

declare global {
  interface Window {
    __hookblast?: DevHandle;
  }
}

export class App {
  private readonly store = new SafeStore(() => window.localStorage);
  private readonly hub = new InputHub();
  private readonly loop = new FixedLoop();
  private readonly audio = new RoomAudio();
  private readonly uiRoot: HTMLElement;
  private readonly hud: Hud;
  private readonly nav: MenuNav;
  private readonly capture: MouseCapture & { resume(): void };

  private profile: Profile;
  private settings: Settings;
  private padStyle: PadStyle = 'xbox';
  private screen: ScreenId = 'title';
  private backTarget: ScreenId = 'title';
  private setupMode: GameMode = 'heist';
  private collectionTab: CollectionTab = 'unlocks';
  private controlsTab: ControlsTab = 'keys';

  private run?: Run;
  private dailyDateKey?: string;
  private recorded?: RecordedRun;
  private runRecorded = false;
  private outroLeft = 0;
  private screenHandle?: ScreenHandle;
  private lastFrameTime?: number;
  private escapeMusicStarted = false;
  private captureToken = 0;

  static async start(host: HTMLElement): Promise<App> {
    const renderer = await GameRenderer.create(host);
    return new App(host, renderer);
  }

  private constructor(
    private readonly host: HTMLElement,
    private readonly renderer: GameRenderer,
  ) {
    this.profile = parseProfile(this.store.read(PROFILE_KEY));
    this.settings = parseSettings(this.store.read(SETTINGS_KEY));

    this.hud = new Hud(host);
    this.uiRoot = document.createElement('div');
    this.uiRoot.className = 'hb-ui';
    host.appendChild(this.uiRoot);

    this.nav = new MenuNav({
      onHover: () => this.audio.playUi('hover'),
      onClick: () => this.audio.playUi('click'),
      onBack: () => this.audio.playUi('back'),
      onUnlockAudio: () => this.audio.unlock(),
      onIntercept: () => Boolean(this.screenHandle?.interceptInput()),
      onPadStyle: (style) => { this.padStyle = style; },
    });

    this.capture = bindKeyboardMouse({
      hub: this.hub,
      canvas: this.renderer.canvas,
      playerScreen: this.renderer.playerScreen,
      settings: () => this.settings,
      playing: () => this.screen === 'playing' && this.outroLeft <= 0,
      onPause: () => this.pause(),
    });

    // Unlock Web Audio on first user gesture anywhere.
    const unlockOnce = () => this.audio.unlock();
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });

    this.applySettings();
    this.applyStyle();
    this.installDevHandle();
    this.showScreen('title');

    requestAnimationFrame(this.frame);
  }

  private readonly actions: ScreenActions = {
    goto: (screen) => {
      if (screen === 'settings' || screen === 'controls') {
        if (this.screen === 'title' || this.screen === 'paused') this.backTarget = this.screen;
      }
      this.showScreen(screen);
    },
    openSetup: (mode) => {
      this.setupMode = mode;
      this.showScreen('setup');
    },
    launchRun: (mode) => this.startMode(mode),
    resumeRun: () => this.resume(),
    restartRun: () => {
      if (!this.run) return;
      this.recordCurrentRun();
      this.startMode(this.run.options.mode);
    },
    quitToTitle: () => {
      this.recordCurrentRun();
      this.run = undefined;
      this.recorded = undefined;
      this.outroLeft = 0;
      this.capture.release();
      this.hud.show(false);
      this.showScreen('title');
    },
    updateLoadout: (picks) => {
      this.profile = setLoadout(this.profile, picks);
      this.saveProfile();
      this.applyStyle();
      this.rerenderCurrentScreen();
    },
    updateSetting: (key, value, rerender = true) => {
      this.settings = { ...this.settings, [key]: value };
      this.saveSettings();
      this.applySettings();
      if (rerender) {
        this.rerenderCurrentScreen(`[data-range="${String(key)}"], [data-toggle="${String(key)}"], [data-cycle="${String(key)}"]`);
      }
    },
    rebindKey: (action, buttonEl) => {
      const token = ++this.captureToken;
      const target = buttonEl.querySelector('.hb-bind-keys');
      if (target) target.innerHTML = '<span class="hb-listening">PRESS KEY OR CLICK…</span>';
      void this.nav.captureKey().then((code) => {
        if (token !== this.captureToken) return;
        if (code) {
          this.settings = { ...this.settings, keys: rebind(this.settings.keys, action, code) };
          this.saveSettings();
          this.applySettings();
          this.audio.playUi('buy');
        }
        this.rerenderCurrentScreen(`[data-bind-key="${action}"]`);
      });
    },
    rebindPad: (action, buttonEl) => {
      const token = ++this.captureToken;
      const target = buttonEl.querySelector('.hb-bind-keys');
      if (target) target.innerHTML = '<span class="hb-listening">PRESS PAD BUTTON…</span>';
      void this.nav.capturePad(readPads()).then((button) => {
        if (token !== this.captureToken) return;
        if (button !== undefined) {
          this.settings = { ...this.settings, pad: rebind(this.settings.pad, action, button) };
          this.saveSettings();
          this.applySettings();
          this.audio.playUi('buy');
        }
        this.rerenderCurrentScreen(`[data-bind-pad="${action}"]`);
      });
    },
    resetControls: (tab) => {
      this.settings = tab === 'keys'
        ? { ...this.settings, keys: DEFAULT_KEYS }
        : { ...this.settings, pad: DEFAULT_PAD };
      this.saveSettings();
      this.applySettings();
      this.audio.playUi('click');
      this.rerenderCurrentScreen();
    },
    draftChoose: (relicId) => {
      if (!this.run || this.run.phase !== 'draft') return;
      this.audio.playUi('buy');
      this.run.choose(relicId);
      this.beginCurrentLevel();
    },
    draftReroll: () => {
      if (!this.run || !this.run.reroll()) return;
      this.audio.playUi('reroll');
      this.showScreen('draft', '[data-act="reroll"]', true);
    },
    draftHeal: () => {
      if (!this.run || !this.run.heal()) return;
      this.audio.playUi('buy');
      this.showScreen('draft', undefined, true);
    },
    setCollectionTab: (tab) => {
      this.collectionTab = tab;
      this.showScreen('collection', `[data-tab="${tab}"]`);
    },
    setControlsTab: (tab) => {
      this.controlsTab = tab;
      this.showScreen('controls', `[data-tab="${tab}"]`);
    },
    playUi: (kind) => this.audio.playUi(kind),
  };

  private startMode(
    mode: GameMode,
    override?: { heat?: number; startWeapon?: WeaponId; seed?: number },
  ): void {
    this.audio.unlock();
    const own = available(this.profile);
    this.recorded = undefined;
    this.runRecorded = false;
    this.outroLeft = 0;

    if (mode === 'daily') {
      this.dailyDateKey = dateKey(new Date());
      this.run = createRun(dailyOptions(this.dailyDateKey));
    } else {
      this.dailyDateKey = undefined;
      const seed = override?.seed ?? Math.floor(Math.random() * 2 ** 32);
      const heat = mode === 'heist' ? (override?.heat ?? this.profile.loadout.heat) : 0;
      const startWeapon = override?.startWeapon ?? (this.profile.loadout.weapon as WeaponId);
      this.run = createRun({
        mode,
        seed,
        heat,
        startWeapon: mode === 'training' ? 'grenade' : startWeapon,
        relicPool: own.relics,
      });
    }
    this.beginCurrentLevel();
  }

  private beginCurrentLevel(): void {
    if (!this.run) return;
    const { world } = this.run;
    this.escapeMusicStarted = false;
    this.outroLeft = 0;
    this.renderer.startLevel(world);
    this.hub.start(world.weapons, world.player.weapon, readPads());
    this.loop.reset();
    this.hud.resetLevel();
    this.showScreen('playing');
    this.capture.request();
    this.audio.playMusic(SONGS[world.level.theme] ?? SONGS.depot, 0.08);
  }

  private pause(): void {
    if (this.screen !== 'playing' || this.outroLeft > 0) return;
    this.hub.releaseAll();
    this.capture.release();
    this.backTarget = 'paused';
    this.showScreen('paused');
  }

  private resume(): void {
    if (!this.run || this.run.phase !== 'level') return;
    this.hub.start(this.run.world.weapons, this.run.world.player.weapon, readPads());
    this.capture.resume();
    this.showScreen('playing');
    this.capture.request();
  }

  private showScreen(screen: ScreenId, focusSelector?: string, skipDraftCountUp = false): void {
    const prevScreen = this.screen;
    this.captureToken += 1;
    this.screen = screen;
    this.screenHandle = undefined;
    this.uiRoot.innerHTML = '';
    const playing = screen === 'playing';
    this.host.classList.toggle('is-playing', playing);
    this.hud.show(playing || screen === 'paused');

    if (playing) {
      this.nav.unmount();
      return;
    }

    const ctx = this.screenContext();
    let el: HTMLElement | undefined;
    let onBack: (() => void) | undefined;

    switch (screen) {
      case 'title':
        el = renderTitle(ctx, this.actions);
        this.audio.playMusic(SONGS.menu, 0.08);
        break;
      case 'setup':
        el = renderSetup(ctx, this.actions);
        onBack = () => this.showScreen('title');
        break;
      case 'collection':
        el = renderCollection(ctx, this.actions);
        onBack = () => this.showScreen('title');
        break;
      case 'settings':
        el = renderSettings(ctx, this.actions);
        onBack = () => this.showScreen(this.backTarget);
        break;
      case 'controls':
        el = renderControls(ctx, this.actions);
        onBack = () => this.showScreen(this.backTarget);
        break;
      case 'paused':
        this.screenHandle = renderPause(ctx, this.actions, prevScreen !== 'playing');
        el = this.screenHandle.element;
        onBack = () => this.resume();
        break;
      case 'draft':
        if (!this.run?.draft) {
          this.showScreen('title');
          return;
        }
        this.screenHandle = renderDraft(ctx, this.actions, skipDraftCountUp);
        el = this.screenHandle.element;
        this.audio.playMusic(SONGS.draft, 0.12);
        break;
      case 'results':
        if (!this.run) {
          this.showScreen('title');
          return;
        }
        this.screenHandle = renderResults(ctx, this.actions);
        el = this.screenHandle.element;
        this.audio.playMusic(SONGS.menu, 0.25);
        break;
    }

    if (el) {
      this.uiRoot.appendChild(el);
      this.nav.mount(el, onBack, focusSelector, readPads());
    }
  }

  private rerenderCurrentScreen(focusSelector?: string): void {
    if (this.screen === 'playing') return;
    const prevScrolls = [...this.uiRoot.querySelectorAll<HTMLElement>('.hb-scroll')].map((el) => el.scrollTop);
    this.showScreen(this.screen, focusSelector);
    if (prevScrolls.length > 0) {
      this.uiRoot.querySelectorAll<HTMLElement>('.hb-scroll').forEach((el, i) => {
        if (i < prevScrolls.length) el.scrollTop = prevScrolls[i];
      });
    }
    if (focusSelector) {
      this.uiRoot.querySelector<HTMLElement>(focusSelector)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
  }

  private screenContext(): ScreenContext {
    return {
      profile: this.profile,
      settings: this.settings,
      padStyle: this.padStyle,
      setupMode: this.setupMode,
      collectionTab: this.collectionTab,
      controlsTab: this.controlsTab,
      run: this.run,
      dailyDateKey: this.dailyDateKey,
      recorded: this.recorded,
      backTarget: this.backTarget,
    };
  }

  private applySettings(): void {
    const s = this.settings;
    this.audio.setVolumes(s.master, s.effects, s.music);
    const prefersReduced = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const reducedMotion = s.motion === 'reduced' || (s.motion === 'system' && prefersReduced);
    this.renderer.setQuality({ shake: s.shake, flashes: s.flashes, reducedMotion });
    this.host.classList.toggle('is-reduced-motion', reducedMotion);
    this.hud.setScale(s.hudScale);
    this.hud.invalidateBindings();
    this.hub.padConfig.bindings = s.pad;
    this.hub.padConfig.aimDeadzone = s.aimDeadzone;
    this.hub.padConfig.aimAssist = s.aimAssist;
  }

  private applyStyle(): void {
    const color = PLAYER_COLORS.find((c) => c.id === this.profile.loadout.color)?.color ?? PLAYER_COLORS[0].color;
    const trail = Math.max(0, PLAYER_TRAILS.findIndex((t) => t.id === this.profile.loadout.trail));
    this.renderer.setPlayerStyle({ color, trail });
  }

  private saveProfile(): void {
    this.store.write(PROFILE_KEY, this.profile);
  }

  private saveSettings(): void {
    this.store.write(SETTINGS_KEY, this.settings);
  }

  private recordCurrentRun(): void {
    if (!this.run || this.runRecorded) return;
    this.runRecorded = true;
    const recorded = recordRun(this.profile, this.run, this.dailyDateKey);
    this.profile = recorded.profile;
    this.recorded = recorded;
    this.saveProfile();
    if (recorded.unlocked.length > 0) this.audio.musicSting('unlock');
  }

  private handleEvents(world: Run['world'], events: readonly HeistEvent[], speed: number, fallSpeed: number): void {
    for (const ev of events) {
      const chainKill = ev.type === 'kill' && ev.kind !== 'crate';
      this.audio.play(ev, { speed, fallSpeed, chainKill }, world.player.position);

      if (ev.type === 'pickup' && ev.kind === 'weapon' && ev.weapon) {
        this.hub.ownWeapons(world.weapons);
        this.hub.pickWeapon(ev.weapon);
      } else if (ev.type === 'core-grabbed' && !this.escapeMusicStarted) {
        this.escapeMusicStarted = true;
        this.loop.freeze(0.09);
        this.loop.slow(0.35, 0.45);
        this.audio.musicImpact(0.65);
        this.audio.playMusic(escapeSong(world.level.theme), 0.72);
      } else if (ev.type === 'boss-phase') {
        this.loop.freeze(0.08);
        this.loop.slow(0.45, 0.35);
      } else if (ev.type === 'hurt') {
        this.loop.freeze(0.06);
      } else if (ev.type === 'kill' && (ev.source === 'slam' || ev.kind === 'warden' || ev.kind === 'bruiser')) {
        this.loop.freeze(ev.kind === 'warden' ? 0.12 : 0.025);
      } else if (ev.type === 'finished') {
        this.renderer.outro(ev.outcome);
        this.outroLeft = OUTRO_SECONDS;
        this.capture.release();
        if (ev.outcome === 'died') this.audio.musicSting('lose');
        else if (this.run?.phase === 'won') this.audio.musicSting('win');
        else this.audio.musicSting('clear');
      }
    }
  }

  private updateMusicMood(): void {
    if (this.screen === 'paused' || this.screen === 'settings' || this.screen === 'controls') {
      this.audio.setMood({ heat: 0.2, tension: 0, muffled: this.run !== undefined });
      return;
    }
    if (this.screen !== 'playing' || !this.run) {
      this.audio.setMood({ heat: 0.15, tension: 0, muffled: false });
      return;
    }
    const { world } = this.run;
    const speed = Math.hypot(world.player.velocity.x, world.player.velocity.y);
    const chainHeat = Math.min(1, world.stats.chain / 10);
    const speedHeat = Math.min(1, Math.max(0, (speed - 500) / 1100));
    const alarmHeat = world.state.alarm;
    const heat = Math.min(1, Math.max(chainHeat, speedHeat * 0.85, alarmHeat, world.state.overdrive ? 0.85 : 0));
    const tension = world.state.collapse
      ? Math.max(0.2, Math.min(1, 1 - world.state.collapse.gap / 650))
      : world.state.timeLeft !== undefined
        ? Math.max(0, Math.min(1, (30 - world.state.timeLeft) / 30))
        : world.state.alarm * 0.4;
    this.audio.setMood({ heat, tension, muffled: false });
  }

  private readonly tick = (): void => {
    if (!this.run || this.run.phase !== 'level') return;
    const { world } = this.run;
    const { x, y } = world.player.velocity;
    const speed = Math.hypot(x, y);
    const events = this.run.step(this.hub.nextTick(world.player.weapon));
    this.hub.ownWeapons(world.weapons);
    this.renderer.afterTick(world, events, { speed, fallSpeed: y });
    this.hud.onTick(world, events);
    this.handleEvents(world, events, speed, y);
  };

  private readonly frame = (nowMs: number): void => {
    requestAnimationFrame(this.frame);
    const elapsed = this.lastFrameTime === undefined ? 0 : Math.max(0, nowMs - this.lastFrameTime) / 1000;
    this.lastFrameTime = nowMs;
    const dt = Math.min(elapsed, 0.1);
    const now = nowMs / 1000;
    const pads = readPads();

    this.updateMusicMood();
    this.audio.update(this.run?.world, this.screen !== 'playing');

    if (this.screen !== 'playing') {
      this.nav.pollPads(pads, now);
      this.screenHandle?.tick(dt);

      if (this.run && (this.screen === 'paused' || this.screen === 'settings' || this.screen === 'controls' || this.screen === 'draft' || this.screen === 'results')) {
        this.renderer.render(this.run.world, this.hub.active, 1, 0);
      } else {
        this.renderer.renderIdle(dt);
      }
      return;
    }

    // Playing state
    this.hub.updatePads(pads, now);
    this.hub.keyboard.followCursor(this.renderer.playerScreen);
    if (this.hub.takePause()) {
      this.pause();
      return;
    }

    if (this.outroLeft > 0) {
      this.outroLeft -= dt;
      if (this.run) this.renderer.render(this.run.world, this.hub.active, 1, dt);
      if (this.outroLeft <= 0 && this.run) {
        if (this.run.phase === 'draft') {
          this.showScreen('draft');
        } else {
          this.recordCurrentRun();
          this.showScreen('results');
        }
      }
      return;
    }

    const alpha = this.loop.advance(elapsed, this.tick);
    if (this.run) {
      this.renderer.render(this.run.world, this.hub.active, alpha, dt * this.loop.rate);
      this.hud.update(this.run, this.settings, this.hub.active.kind, this.padStyle, this.hub.unsupportedPad);
      // Fallback if phase transitioned without a 'finished' event.
      if (this.run.phase !== 'level' && this.outroLeft <= 0) {
        if (this.run.phase === 'draft') this.showScreen('draft');
        else {
          this.recordCurrentRun();
          this.showScreen('results');
        }
      }
    }
  };

  private installDevHandle(): void {
    const app = this;
    window.__hookblast = {
      get screen() { return app.screen; },
      get profile() { return app.profile; },
      get settings() { return app.settings; },
      get run() { return app.run; },
      get world() { return app.run?.world; },
      get audio() { return app.audio; },
      goto: (screen) => app.showScreen(screen),
      startMode: (mode, options) => app.startMode(mode, options),
      resetProfile: () => {
        app.profile = newProfile();
        app.saveProfile();
        app.applyStyle();
        app.rerenderCurrentScreen();
      },
      unlockAll: () => {
        app.profile = { ...app.profile, unlocked: UNLOCKS.map((u) => u.id) };
        app.saveProfile();
        app.rerenderCurrentScreen();
      },
    };
  }
}
