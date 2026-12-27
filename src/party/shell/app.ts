import { createPartyRenderer, type CameraPlan, type Crosshair, type MotionChanges, type PartyRenderer } from '../render';
import { arenaLook } from '../render/arenas';
import { lookIn } from '../render/arenas/look';
import { madeOf } from '../render/materials';
import { createRound, pickKit, startAgain, step } from '../sim';
import { over, type Changes } from '../sim/rules';
import { isGone } from '../sim/queries';
import { TICK_RATE } from '../sim/tuning';
import type { ArenaId, Input, Round, RoundSetup, Seat, TwistId } from '../sim/types';
import { pickAwards } from './awards';
import { castOf, dummyOf, GUMMY_IDS, VOICES, type Contender } from './cast';
import { Clock } from './clock';
import { actionOf, PAUSE_KEY, rebind, type PadStyle } from './controls/bindings';
import { MenuNav } from './controls/nav';
import { SafeStore } from './controls/storage';
import { Couch, type Human } from './couch';
import { clampGauge, GAUGES, shareOf, valueAt, type Gauge } from './gauge';
import { matchHeadline, roundHeadline } from './headlines';
import { Hints } from './hints';
import { FpsCounter } from './fps';
import { Hud } from './hud';
import { PAD_PRESSES, picked, pressOf, type Press } from './kits';
import { connectedPads, mergePads, PlayerInputs, type Prompts } from './input';
import { spritz, Tide } from './juice';
import { createMatch, outcomeOf, targetFor, YARDS, type Fixture, type Match, type MatchMode, type Yard } from './match';
import { Excitement } from './mood';
import { Notes } from './notes';
import { FINALE, introSeconds, resultSeconds } from './pace';
import { PadPresses } from './padPresses';
import { countMatch, DIFFICULTIES, parseProfile, type Profile } from './profile';
import { fillPrompts } from './prompts';
import { resultCues, ringStack, takeDue, type Cue } from './ringStack';
import { rumblesFor } from './rumble';
import * as screens from './screens';
import { clampLevel, DEFAULT_SETTINGS, parseSettings, type Action, type ButtonAction, type Level, type Settings, type Toggle } from './settings';
import { PartyAudio } from './sound/audio';
import { BEACH_SONG, POOLSIDE_SONG, SHOWDOWN_SONG, SPLASH_SONG } from './sound/songs';
import { MatchTally } from './tally';
import { absenceOf, Waiting } from './waiting';
import { TWISTS } from './words';

const SETTINGS_KEY = 'hookblast-party-settings';
const PROFILE_KEY = 'hookblast-party-profile';

/** Seconds. Presses this soon after a screen appears were meant for the fight. */
const MASHING = 0.7;
const DEMO_PAUSE = 2.5;
const TWIST_IDS = Object.keys(TWISTS) as TwistId[];

type Screen = 'title' | 'modes' | 'gummy' | 'couch' | 'settings' | 'pause' | 'podium';
/** What runs behind any open screen. */
type Phase = 'demo' | 'intro' | 'play' | 'finale' | 'result' | 'over';

interface Game {
  match: Match;
  cast: readonly Contender[];
  tally: MatchTally;
  fixture: Fixture;
}

export class App {
  private readonly store = new SafeStore(() => localStorage);
  private readonly settings: Settings = parseSettings(this.store.read(SETTINGS_KEY));
  private readonly profile: Profile = parseProfile(this.store.read(PROFILE_KEY));
  private readonly audio = new PartyAudio(this.settings);
  private readonly hints = new Hints(this.profile.hints, () => this.saveProfile());
  private readonly excitement = new Excitement();
  /** Dev only: which rounds were fun. */
  private readonly notes = new Notes(this.store);
  private readonly rating = document.createElement('div');
  private readonly clock = new Clock();
  private readonly pads = new PadPresses();
  private readonly tide: Tide;
  private readonly hud: Hud;
  private readonly fps: FpsCounter;
  private readonly nav: MenuNav;
  private readonly inputs: PlayerInputs;

  private humans: Human[] = [];
  private couch = new Couch([], GUMMY_IDS);
  private mode: MatchMode = 'quick';
  /** What the playground is right now. */
  private yard: Yard = 'playground';
  private game?: Game;
  private round!: Round;
  private phase: Phase = 'demo';
  private timer = 0;
  /** Points before the round that just ended, and who gained one. */
  private finished = { before: [] as number[], gained: [] as number[] };
  /** What the result still has to play. */
  private cues: Cue[] = [];
  private podium = '';
  private readonly wait = new Waiting();
  private alpha = 0;
  /** Seat that knocked out the crowned player in a Bounty round. */
  private bountyBy?: Seat;

  private screen?: Screen;
  private readonly trail: Screen[] = [];
  /** Seconds until the open screen listens. */
  private deaf = 0;
  private waiting?: string;
  private lost?: string;
  private device: Prompts = 'keyboard';
  private lastStyle: PadStyle = 'xbox';
  /** A menu closed since the last frame. The press that closed it is not for the game. */
  private justClosed = false;
  private previous = performance.now();
  /** Dev only: what the next round should be. */
  private forced?: Partial<Fixture> & Pick<RoundSetup, 'standings'>;
  /** From `/party.html?twist=moon`: every round has it, whatever the mode. */
  private readonly twist = TWIST_IDS.find((id) => id === new URLSearchParams(location.search).get('twist'));

  constructor(
    private readonly root: HTMLElement, private readonly renderer: PartyRenderer, canvas: HTMLCanvasElement,
  ) {
    this.tide = new Tide(root);
    this.hud = new Hud(this.layer('hud'));
    this.fps = new FpsCounter(root.parentElement!);
    this.rating.className = 'rating';
    this.rating.hidden = true;
    root.parentElement!.append(this.rating);
    this.nav = new MenuNav({
      onHover: () => this.audio.ui('hover', 0.12),
      onBack: () => this.audio.ui('back'),
      onUnlockAudio: () => this.audio.unlock(),
    });
    this.inputs = new PlayerInputs({
      canvas, settings: () => this.settings, playing: () => this.playing && !this.justClosed,
      inMatch: () => this.game !== undefined && !this.screen && this.phase !== 'over',
      onPause: () => this.pause(), onMouseLost: () => this.pauseMatch(), onLost: () => this.loseController(),
    });
    canvas.addEventListener('webglcontextlost', () => this.pauseMatch());
    this.applySettings();
    this.playAlone();
    this.listen();
    this.startDemo();
    this.open('title');
    if (this.twist) this.startMatch('dry');
    requestAnimationFrame(this.frame);
  }

  // ---- Frame ----

  private get playing(): boolean { return this.phase === 'play' && !this.screen; }

  private readonly frame = (now: number): void => {
    requestAnimationFrame(this.frame);
    this.fps.tick(now);
    const seconds = Math.min(0.1, Math.max(0, (now - this.previous) / 1000));
    this.previous = now;
    this.justClosed = false;
    this.inputs.holdMouse();
    this.pollPads(now / 1000);
    const paused = this.screen !== undefined && this.phase !== 'demo' && this.phase !== 'over';
    if (!paused) this.advance(seconds);
    this.listenAgain(seconds);
    this.renderer.draw(this.round, this.alpha, paused ? 0 : seconds, this.aimPoints);
    if (this.game) this.audio.setMood(this.excitement.mood(this.round, paused));
    this.audio.update();
    fillPrompts(this.root, this.playing ? this.inputs.prompts(0) : this.device, this.settings);
    document.body.classList.toggle('on-pad', (this.playing ? this.inputs.prompts(0) : this.device) !== 'keyboard');
    document.body.classList.toggle('aiming', this.playing);
  };

  private advance(seconds: number): void {
    this.timer -= seconds;
    switch (this.phase) {
      case 'demo':
        if (this.round.over && this.timer <= 0) this.startDemo();
        else this.runSteps(seconds, () => this.stepDemo());
        break;
      case 'intro':
        if (this.timer <= 0) this.beginPlay();
        break;
      case 'play': this.play(seconds); break;
      case 'finale':
        // The result is in, but the last knockout still has to land.
        this.runEpilogue(seconds);
        if (this.timer <= 0) this.showResult();
        break;
      case 'result':
        // Skipped, it stays quiet.
        if (this.timer <= 0) this.leaveResult();
        else this.playCues();
        break;
      case 'over': break;
    }
  }

  /** `run` returns whether this frame may go on. */
  private runSteps(seconds: number, run: () => boolean | void, speed = 1): void {
    this.alpha = this.clock.advance(seconds, this.renderer.timeScale() * speed, () => run() !== false && !this.round.over);
  }

  private runEpilogue(seconds: number): void {
    this.alpha = this.clock.advance(seconds, this.renderer.timeScale(), () => {
      step(this.round, this.readInputs());
      this.renderer.observe(this.round);
      this.hear();
      return true;
    });
  }

  private play(seconds: number): void {
    if (this.inputs.poll()) {
      this.pause();
      return;
    }
    const people = this.peopleSeats();
    const speed = this.wait.update(seconds, {
      absence: absenceOf(this.round, people), alone: people.length === 1,
      duck: this.round.water !== undefined && people.some((seat) => isGone(this.round.players[seat])),
      jump: this.inputs.holding('jump'), fire: this.inputs.holding('fire'),
    });
    this.runSteps(seconds, () => {
      this.stepGame();
      return this.wait.carriesOn(absenceOf(this.round, people));
    }, speed);
    this.hud.update(this.round, this.hints.current, this.wait.offer, this.renderer.view);
    if (this.hud.counted) this.audio.ui(this.hud.counted === 'go' ? 'go' : 'count', 0.36);
    if (this.round.over) this.finishRound();
  }

  private stepGame(): void {
    const { round } = this;
    const { fixture, tally } = this.game!;
    step(round, this.readInputs());
    if (round.crown !== undefined && this.bountyBy === undefined) {
      for (const event of round.events) {
        if (event.type === 'splash' && event.seat === round.crown && event.by !== undefined && event.by !== event.seat) {
          this.bountyBy = event.by;
        }
      }
    }
    this.renderer.observe(round);
    this.hud.watch(round);
    tally.watch(round, fixture.seats);
    this.excitement.watch(round);
    this.hints.watch(round, this.peopleSeats());
    this.hear();
  }

  private readInputs(): (Input | undefined)[] {
    const { cast, fixture } = this.game!;
    return this.round.players.map(({ position, seat }) => {
      const human = cast[fixture.seats[seat]]?.human;
      return human === undefined ? undefined : this.inputs.read(human, position, this.renderer.view);
    });
  }

  private readonly aimPoints = (): (Crosshair | undefined)[] | undefined => {
    if (!this.game || !this.playing) return undefined;
    const { cast, fixture } = this.game;
    return this.round.players.map(({ seat }) => {
      const human = cast[fixture.seats[seat]]?.human;
      return human === undefined ? undefined : this.inputs.crosshair(human, this.renderer.view);
    });
  };

  /** What the last step sounds and feels like. */
  private hear(): void {
    const { round } = this;
    const { cast, fixture } = this.game!;
    const people = round.players.map(({ seat }) => cast[fixture.seats[seat]]?.human);
    const look = lookIn(round, arenaLook(round.setup.arena));
    this.audio.hear(round, {
      human: people.map((human) => human !== undefined), sight: this.renderer.view.sight, breaks: (block) => madeOf(block, look).breaks,
      voice: round.players.map(({ seat }) => VOICES[(cast[fixture.seats[seat]] ?? cast[cast.length - 1]).look.character]),
    });
    for (const { seat, strong, weak, milliseconds } of rumblesFor(round.events)) {
      if (people[seat] !== undefined) this.inputs.rumble(people[seat], strong, weak, milliseconds);
    }
  }

  private peopleSeats(): number[] {
    const { cast, fixture } = this.game!;
    return this.round.players.flatMap(({ seat }) => (cast[fixture.seats[seat]]?.human === undefined ? [] : [seat]));
  }

  // ---- Practice ----

  private get practising(): boolean { return this.playing && this.round.rules.practice; }

  /** Somebody trades their weapon, or puts everybody back to the start. */
  private practise(human: number, press: Press | 'again'): void {
    if (press === 'again') {
      startAgain(this.round);
      this.audio.ui('stroke', 0.4);
      return;
    }
    const seat = this.game!.fixture.seats.indexOf(human);
    const kit = seat < 0 ? undefined : picked(this.round.players[seat].own, press, this.round.rules);
    if (!kit) return;
    pickKit(this.round, seat, kit);
    this.audio.ui('hover', 0.3);
  }

  // ---- Matches ----

  /** Gummies having a go behind the menus. */
  private startDemo(): void {
    this.game = undefined;
    this.rating.hidden = true;
    this.phase = 'demo';
    this.timer = 0;
    const { arena } = createMatch('dry', Math.floor(Math.random() * 1e9)).next();
    const cast = castOf([]);
    this.begin(createRound({
      event: 'dry', arena, seed: Math.floor(Math.random() * 1e9), drivers: cast.map(({ driver }) => driver), difficulty: 'normal',
    }), cast);
    this.audio.playSong(POOLSIDE_SONG);
    this.audio.setMood({ heat: 0.5, tension: 0, muffled: false });
  }

  private stepDemo(): void {
    step(this.round, []);
    this.renderer.observe(this.round);
    if (this.round.over) this.timer = DEMO_PAUSE;
  }

  private startMatch(mode: MatchMode): void {
    this.mode = mode;
    this.yard = (Object.keys(YARDS) as Yard[]).find((id) => YARDS[id].arena === this.forced?.arena) ?? 'playground';
    const opening = this.profile.stats.matches === 0 && mode !== 'playground' ? 'raft' : undefined;
    const vary = this.forced === undefined && this.twist === undefined;
    const match = createMatch(mode, Math.floor(Math.random() * 0x7fffffff), opening, vary ? this.profile.turns : {}, vary, targetFor(this.humans.length, this.profile.stats.matches));
    this.game = { match, cast: castOf(this.humans), tally: new MatchTally(), fixture: undefined as unknown as Fixture };
    this.inputs.assign(this.humans.map(({ device }) => device));
    this.nextRound();
  }

  private nextRound(): void {
    const game = this.game!;
    const seen = game.match.fixtures.map(({ mix, event }) => mix ?? event);
    const next = game.match.next();
    const { standings, ...forced } = this.forced ?? {};
    game.fixture = Object.assign(next, this.mode === 'playground' && YARDS[this.yard], this.twist && { twist: this.twist }, forced, forced.rules && { rules: over(this.mode === 'playground' ? YARDS[this.yard].rules : next.rules, forced.rules) });
    this.saveProfile();
    this.forced = undefined;
    const { cast, match, fixture } = game;
    const { event, arena, seed } = fixture;
    // The playground needs no bots, just someone to bully. With a ball it is only people.
    const practice = this.mode === 'playground';
    const seats = practice ? fixture.seats.slice(0, this.humans.length + (event === 'playground' ? 1 : 0)) : fixture.seats;
    const seated = seats.map((id) => cast[id]);
    const crew = practice ? seated.map((contender) => (contender.human === undefined ? dummyOf(contender) : contender)) : seated;
    // Someone may have paused while the wave rolled in.
    if (this.screen !== 'pause') this.closeScreen();
    this.bountyBy = undefined;
    this.begin(createRound({
      event, arena, seed, difficulty: this.profile.difficulty,
      drivers: crew.map(({ driver }) => driver), standings: standings ?? seats.map((id) => match.points[id]),
      twist: fixture.twist, rules: fixture.rules,
    }), crew);
    this.rating.hidden = true;
    game.tally.startRound();
    this.hints.startRound();
    this.excitement.startRound();
    this.hud.startRound(cast, fixture, match);
    this.wait.reset();
    this.phase = 'intro';
    const first = !seen.includes(fixture.mix ?? event);
    this.timer = practice ? 0.6 : introSeconds(fixture, first);
    this.deaf = 0.25;
    this.show('card', practice ? '' : screens.intro(fixture, cast, match, first));
    this.layer('hud').hidden = true;
    const close = fixture.decider || Math.max(...match.points) === match.target - 1;
    this.audio.playSong(close ? SHOWDOWN_SONG : event === 'volley' ? BEACH_SONG : SPLASH_SONG);
    this.audio.ui('stroke', 0.5);
  }

  /** Big changes of scene happen under a wave. */
  private sweep(change: () => void): void {
    if (!this.tide.rolling) this.audio.ui('splash', 0.3, 1.25);
    this.tide.sweep(change);
  }

  private begin(round: Round, crew: readonly Contender[]): void {
    this.round = round;
    this.clock.reset();
    this.alpha = 0;
    this.renderer.start(round, crew.map(({ look }) => look));
  }

  private beginPlay(): void {
    this.show('card', '');
    this.layer('hud').hidden = false;
    this.phase = 'play';
    this.clock.reset();
    this.inputs.reset();
    // Unplugged before the match, or between rounds.
    if (this.inputs.missing().length > 0) this.loseController();
  }

  private finishRound(): void {
    const { match, fixture, cast, tally } = this.game!;
    const before = [...match.points];
    const gained = match.finish(outcomeOf(this.round, this.bountyBy));
    this.finished = { before, gained };
    this.phase = 'finale';
    this.timer = FINALE;
    this.askRating('Fun round? <kbd>G</kbd> Good <kbd>B</kbd> Bad');
    const won = gained.some((id) => cast[id].human !== undefined);
    this.audio.sting(won ? 'clear' : 'lose');
    if (this.humans.length > 1) return;
    const { stats } = this.profile;
    stats.rounds += 1;
    if (won) stats.roundWins += 1;
    if (match.champion === undefined || !fixture) return;
    stats.knockouts += tally.players[0].knockouts;
    stats.splashes += tally.players[0].splashes;
    countMatch(stats, match.champion === 0);
    this.saveProfile();
  }

  private askRating(text: string): void {
    if (!import.meta.env.DEV) return;
    this.rating.innerHTML = text;
    this.rating.hidden = false;
  }

  /** Until the next round starts, the last one can be rated. */
  private rate(good: boolean): void {
    if (!import.meta.env.DEV || this.rating.hidden || this.screen && this.screen !== 'podium') return;
    const saved = this.notes.rate(this.game!.fixture, (this.round.tick - this.round.startsAt) / TICK_RATE, good, this.round.setup.standings);
    this.askRating(!saved ? 'Could not save that' : good ? '👍 Noted as good' : '👎 Noted as bad');
  }

  private showResult(): void {
    const { match, cast, fixture } = this.game!;
    this.layer('hud').hidden = true;
    const hunter = this.bountyBy === undefined || fixture.decider ? undefined : fixture.seats[this.bountyBy];
    const bounty = hunter === undefined ? undefined : { hunter, points: match.points[hunter] - this.finished.before[hunter] };
    const { headline, line } = roundHeadline(cast, this.finished.gained, fixture, bounty);
    this.phase = 'result';
    this.timer = resultSeconds(match.champion !== undefined);
    // Not before the points are in.
    this.deaf = MASHING + 0.3;
    this.show('card', ringStack(headline, line, cast, this.finished.before, match.points, match.target));
    this.audio.ui('stroke', 0.55);
    this.cues = resultCues(this.finished.before, match.points);
  }

  /** On the clock of the picture, so a slow frame can't part them. Without motion everything has landed already. */
  private playCues(): void {
    if (this.cues.length === 0) return;
    const [motion] = this.layer('card').querySelector('.stander')?.getAnimations() ?? [];
    const now = motion ? Number(motion.currentTime) / 1000 : Infinity;
    for (const { sound } of takeDue(this.cues, now)) this.audio.ui(sound, 0.45);
  }

  private leaveResult(): void {
    this.sweep(() => (this.game!.match.champion === undefined ? this.nextRound() : this.showPodium()));
  }

  private showPodium(): void {
    const { match, cast, tally } = this.game!;
    const { stats, difficulty } = this.profile;
    const champion = match.champion!;
    const alone = this.humans.length === 1;
    const won = cast[champion].human !== undefined;
    this.show('card', '');
    this.phase = 'over';
    this.audio.sting(won ? 'win' : 'lose');
    this.audio.ui('cheer', won ? 0.6 : 0.3);
    this.audio.playSong(POOLSIDE_SONG, 1.6);
    const harder = alone && won ? DIFFICULTIES[DIFFICULTIES.indexOf(difficulty) + 1] : undefined;
    this.podium = screens.podium({
      cast, champion, points: match.points, awards: pickAwards(tally.players), harder,
      ...matchHeadline(cast, champion, match, alone ? stats.streak : 0),
    });
    this.open('podium');
    this.deaf = MASHING + 0.3;
  }

  // ---- Screens ----

  private open(screen: Screen): void {
    if (this.screen && this.screen !== screen) this.trail.push(this.screen);
    this.screen = screen;
    this.deaf = 0;
    this.waiting = undefined;
    this.renderScreen();
    // Only a newly opened screen makes an entrance, not every small change on it.
    this.layer('screen').firstElementChild?.classList.add('enter');
  }

  private closeScreen(): void {
    this.screen = undefined;
    this.trail.length = 0;
    this.lost = undefined;
    this.nav.unmount();
    this.show('screen', '');
  }

  /** Draws the open screen again, keeping the same thing in focus. */
  private renderScreen(focus?: string): void {
    const root = this.layer('screen');
    this.show('screen', this.screenHtml());
    root.dataset.screen = this.screen;
    for (const row of root.querySelectorAll<HTMLElement>('.gauge-row')) this.bindGauge(row);
    for (const range of root.querySelectorAll<HTMLElement>('.setting[data-range]')) {
      range.addEventListener('nav-step', (event) => this.changeLevel(range, (event as CustomEvent<number>).detail));
    }
    this.mount(focus ?? '.first');
  }

  private mount(focus: string): void {
    if (this.screen === 'couch') this.nav.unmount();
    else this.nav.mount(this.layer('screen'), () => this.back(), focus, mergePads(connectedPads()));
  }

  private screenHtml(): string {
    const { profile, settings } = this;
    switch (this.screen) {
      case 'title': {
        const [me, ...others] = castOf(this.humans);
        return screens.title(me, others, profile.stats);
      }
      case 'modes': return screens.modes(this.mode, profile.difficulty, this.humans);
      case 'gummy': return screens.gummyPicker(this.humans[0].gummy);
      case 'couch': return screens.couch(this.couch.humans, connectedPads().length);
      case 'settings': return screens.settingsScreen(settings, this.padStyle, castOf(this.humans), this.waiting);
      case 'pause': return screens.pause(this.mode, this.game!.match.points, this.game!.cast, this.lost, this.yard);
      case 'podium': return this.podium;
      default: return '';
    }
  }

  private back(): void {
    if (this.screen === 'title' || this.tide.rolling) return;
    this.waiting = undefined;
    if (this.screen === 'pause') {
      this.resume();
      return;
    }
    if (this.screen === 'podium') {
      this.goHome();
      return;
    }
    this.screen = this.trail.pop() ?? 'title';
    if (this.screen === 'title') this.playAlone();
    // Leaving the podium for the menus ends that match.
    if (this.screen === 'podium') this.goHome();
    else this.renderScreen();
  }

  private goHome(): void {
    this.closeScreen();
    this.show('card', '');
    this.layer('hud').hidden = true;
    this.playAlone();
    this.startDemo();
    this.open('title');
  }

  /** Something interrupted the match, between rounds included. */
  private pauseMatch(): void {
    if (this.game && this.phase !== 'over') this.pause();
  }

  private pause(): void {
    if (this.screen) return;
    this.audio.ui('back');
    this.open('pause');
  }

  private resume(): void {
    this.closeScreen();
    this.justClosed = true;
    this.clock.reset();
    if (this.phase === 'play') this.inputs.reset();
  }

  /** On to another round from the pause menu, which would stay open otherwise. */
  private leavePause(): void {
    this.closeScreen();
    this.nextRound();
  }

  private loseController(): void {
    if (!this.game || this.phase === 'over' || (this.screen && this.screen !== 'pause')) return;
    this.lost = this.humans.length === 1 ? 'Plug it back in, or carry on with keyboard and mouse.' : this.missingText();
    this.open('pause');
  }

  private missingText(): string | undefined {
    const missing = this.inputs.missing().map((human) => `P${human + 1}`);
    return missing.length ? `${missing.join(' and ')}: plug it back in, or press a button on a spare one.` : undefined;
  }

  /** What a button's `data-do` means. */
  private act(action: string, value: string, target: HTMLElement): void {
    if (this.tide.rolling) return;
    this.audio.ui('click', 0.32);
    if (action !== 'level') spritz(this.root, target.closest('[data-do]')!);
    switch (action) {
      case 'play': this.sweep(() => this.startMatch('quick')); break;
      case 'open': {
        if (value === 'couch') this.couch = new Couch([], GUMMY_IDS);
        this.open(value as Screen);
        break;
      }
      case 'start': this.sweep(() => this.startMatch(value as MatchMode)); break;
      case 'difficulty':
        this.profile.difficulty = value as Profile['difficulty'];
        this.saveProfile();
        this.renderScreen(`[data-value="${value}"]`);
        break;
      case 'gummy':
        this.profile.gummies[0] = value;
        this.saveProfile();
        this.playAlone();
        this.audio.ui('join', 0.4, VOICES[this.humans[0].gummy]);
        this.back();
        break;
      case 'couch-ready': this.leaveCouch(); break;
      case 'level': {
        const step = (target.closest('[data-step]') as HTMLElement | null)?.dataset.step;
        const range = target.closest<HTMLElement>('[data-range]')!;
        if (step) this.setLevel(range, Number(step) / screens.LEVEL_STEPS);
        break;
      }
      case 'toggle':
        this.settings[value as Toggle] = !this.settings[value as Toggle];
        this.applySettings();
        this.renderScreen(`[data-value="${value}"]`);
        break;
      case 'bind': void this.bind(value); break;
      case 'reset':
        Object.assign(this.settings, DEFAULT_SETTINGS);
        this.applySettings();
        this.renderScreen('[data-do="reset"]');
        break;
      case 'back': this.back(); break;
      case 'resume': this.resume(); break;
      case 'again': this.sweep(() => this.leavePause()); break;
      case 'yard':
        this.sweep(() => {
          this.yard = value as Yard;
          this.leavePause();
        });
        break;
      case 'quit': this.sweep(() => this.goHome()); break;
      case 'harder':
        this.profile.difficulty = value as Profile['difficulty'];
        this.saveProfile();
        this.sweep(() => this.startMatch(this.mode));
        break;
      case 'rematch': this.sweep(() => this.startMatch(this.mode)); break;
    }
  }

  // ---- People ----

  private playAlone(): void {
    const gummy = GUMMY_IDS.find((id) => id === this.profile.gummies[0]) ?? GUMMY_IDS[0];
    this.humans = [{ device: 'any', gummy }];
  }

  private pressCouch(device: Human['device'], press: Parameters<Couch['press']>[1] | 'start'): void {
    if (press === 'start') {
      if (this.couch.humans.length === 0) this.couch.press(device, 'join', this.profile.gummies);
      this.leaveCouch();
      return;
    }
    if (press === 'leave' && !this.couch.press(device, 'leave')) {
      // A controller that never joined can't throw everyone else out.
      if (typeof device === 'object' && this.couch.humans.length > 0) return;
      this.audio.ui('back');
      this.back();
      return;
    }
    if (press !== 'leave' && !this.couch.press(device, press, this.profile.gummies)) return;
    this.audio.ui(press === 'join' ? 'join' : press === 'leave' ? 'back' : 'hover', 0.35);
    this.renderScreen();
  }

  private leaveCouch(): void {
    const { humans } = this.couch;
    if (humans.length === 0) return;
    humans.forEach(({ gummy }, index) => { this.profile.gummies[index] = gummy; });
    this.saveProfile();
    // Alone on the couch is just playing alone.
    this.humans = humans.length === 1 ? [{ device: 'any', gummy: humans[0].gummy }] : [...humans];
    this.audio.ui('click');
    this.open('modes');
  }

  // ---- Settings ----

  private applySettings(): void {
    this.audio.setLevels(this.settings);
    this.renderer.options.shake = this.settings.shake;
    this.renderer.options.flashes = this.settings.flashes;
    this.renderer.options.followCamera = this.settings.followCamera;
    this.fps.shown = this.settings.showFps;
    this.renderer.options.zoom = this.settings.zoom / 100;
    this.store.write(SETTINGS_KEY, this.settings);
  }

  private saveProfile(): void { this.store.write(PROFILE_KEY, this.profile); }

  private changeLevel(range: HTMLElement, step: number): void {
    this.setLevel(range, this.settings[range.dataset.range as Level] + step / screens.LEVEL_STEPS);
  }

  /** The wheel is for hitting an exact number. */
  private bindGauge(row: HTMLElement): void {
    const gauge = row.dataset.range as Gauge;
    const track = row.querySelector<HTMLElement>('.track')!;
    const slide = ({ clientX }: PointerEvent) => {
      const { left, width } = track.getBoundingClientRect();
      this.setGauge(row, valueAt(gauge, (clientX - left) / width));
    };
    track.addEventListener('pointerdown', (event) => {
      track.setPointerCapture(event.pointerId);
      slide(event);
    });
    track.addEventListener('pointermove', (event) => { if (track.hasPointerCapture(event.pointerId)) slide(event); });
    row.addEventListener('wheel', (event) => {
      event.preventDefault();
      if (event.deltaY) this.changeGauge(row, -Math.sign(event.deltaY));
    }, { passive: false });
    row.addEventListener('nav-step', (event) => this.changeGauge(row, (event as CustomEvent<number>).detail));
  }

  private changeGauge(row: HTMLElement, steps: number): void {
    const gauge = row.dataset.range as Gauge;
    this.setGauge(row, clampGauge(gauge, this.settings[gauge] + steps * GAUGES[gauge].step));
  }

  private setGauge(row: HTMLElement, value: number): void {
    const gauge = row.dataset.range as Gauge;
    this.settings[gauge] = value;
    row.querySelector<HTMLElement>('.track')!.style.setProperty('--at', `${shareOf(gauge, value)}`);
    row.querySelector('b')!.textContent = `${value}`;
    this.applySettings();
  }

  private setLevel(range: HTMLElement, value: number): void {
    const level = range.dataset.range as Level;
    this.settings[level] = clampLevel(value);
    range.querySelector('.bubbles')!.innerHTML = screens.bubblesFor(this.settings[level]);
    this.applySettings();
  }

  private async bind(id: string): Promise<void> {
    const [kind, action] = id.split(' ');
    this.waiting = id;
    const focus = `[data-value="${id}"]`;
    this.renderScreen(focus);
    if (kind === 'key') {
      const code = await this.nav.captureKey();
      if (code) this.settings.keys = rebind(this.settings.keys, action as Action, code);
    } else {
      const button = await this.nav.capturePad(mergePads(connectedPads()));
      if (button !== undefined) this.settings.buttons = rebind(this.settings.buttons, action as ButtonAction, button);
    }
    // Left the screen, or started another one.
    if (this.waiting !== id) return;
    this.waiting = undefined;
    this.applySettings();
    if (this.screen === 'settings') this.renderScreen(focus);
  }

  // ---- Devices ----

  private get padStyle(): PadStyle { return this.device === 'keyboard' ? this.lastStyle : this.device; }

  private listen(): void {
    const screen = this.layer('screen');
    // Buttons never take the browser's focus, or Space would press them a second time.
    screen.addEventListener('mousedown', (event) => event.preventDefault());
    screen.addEventListener('click', (event) => {
      const target = event.target as HTMLElement;
      const found = target.closest<HTMLElement>('[data-do]');
      if (found && this.deaf <= 0) this.act(found.dataset.do!, found.dataset.value ?? '', target);
    });
    window.addEventListener('keydown', (event) => {
      this.audio.unlock();
      this.device = 'keyboard';
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.code === 'KeyM' && !this.waiting && !Object.values(this.settings.keys).flat().includes('KeyM')) this.toggleMute();
      if (event.code === 'KeyG' || event.code === 'KeyB') this.rate(event.code === 'KeyG');
      // Whoever moved an action to one of these keys wants that instead.
      const press = this.practising && !Object.values(this.settings.keys).flat().includes(event.code) ? pressOf(event.code) : undefined;
      const human = this.inputs.assigned.findIndex((device) => typeof device !== 'object');
      if (press && human >= 0) this.practise(human, press);
      if (this.screen === 'couch') this.couchKey(event);
      else if (event.defaultPrevented) return;
      else if (!this.screen && event.code === 'Escape' && this.phase !== 'play') this.pause();
      else if (event.code === PAUSE_KEY && !actionOf(this.settings.keys, PAUSE_KEY)) {
        if (this.screen === 'pause') this.back();
        else this.pauseMatch();
      }
      else if (event.code === 'Space' || event.code === 'Enter') this.skipCard();
    });
    window.addEventListener('mousedown', () => {
      this.audio.unlock();
      this.device = 'keyboard';
      this.skipCard();
    });
    window.addEventListener('mousemove', ({ movementX, movementY }) => {
      if (Math.hypot(movementX, movementY) > 3) this.device = 'keyboard';
    });
    window.addEventListener('gamepadconnected', () => {
      if (this.screen === 'pause' && this.humans.length > 1) this.lost = this.missingText();
      if (this.screen === 'couch' || this.screen === 'pause') this.renderScreen();
    });
    window.addEventListener('gamepaddisconnected', ({ gamepad: { index } }) => {
      if (this.screen !== 'couch') return;
      this.couch.press({ pad: index }, 'leave');
      this.renderScreen();
    });
    window.addEventListener('blur', () => this.pauseMatch());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.pauseMatch(); });
  }

  private toggleMute(): void {
    this.settings.muted = !this.settings.muted;
    this.applySettings();
    if (this.screen === 'settings') this.renderScreen('[data-value="muted"]');
  }

  private couchKey(event: KeyboardEvent): void {
    const presses: Record<string, Parameters<App['pressCouch']>[1]> = {
      Space: 'join', Enter: 'start', Escape: 'leave', Backspace: 'leave',
      ArrowLeft: 'previous', KeyA: 'previous', ArrowRight: 'next', KeyD: 'next',
    };
    const press = presses[event.code];
    if (!press) return;
    event.preventDefault();
    this.pressCouch('keyboard', press);
  }

  /** Any press moves on from the intro and the standings, unless it was left over from the fight. */
  private skipCard(): void {
    if (!this.screen && this.deaf <= 0 && (this.phase === 'intro' || this.phase === 'result')) this.timer = 0;
  }

  private pollPads(now: number): void {
    const pads = connectedPads();
    for (const { pad, press, button } of this.pads.read(pads)) {
      this.audio.unlock();
      this.device = this.lastStyle = pad.style;
      if (this.screen === 'couch') {
        const presses = { confirm: 'join', back: 'leave', start: 'start', left: 'previous', right: 'next', other: undefined } as const;
        const meaning = presses[press];
        if (meaning) this.pressCouch({ pad: pad.index }, meaning);
        // Whatever screen that led to starts with this press already used.
        return;
      }
      const [human] = this.screen === 'pause' ? this.inputs.missing() : [];
      if (human !== undefined && !this.inputs.assigned.some((device) => typeof device === 'object' && device.pad === pad.index)) {
        this.inputs.replace(human, pad.index);
        this.humans[human].device = { pad: pad.index };
        this.lost = this.missingText();
        // This press took a seat. It doesn't also press the button in focus.
        this.renderScreen();
        return;
      }
      if (this.screen) continue;
      const practice = button === undefined || Object.values(this.settings.buttons).flat().includes(button) ? undefined : PAD_PRESSES[button];
      if (practice && this.practising) {
        const player = this.inputs.assigned.findIndex((device) => device === 'any' || typeof device === 'object' && device.pad === pad.index);
        if (player >= 0) this.practise(player, practice);
      } else if (press === 'start' && this.phase !== 'play') this.pause();
      else if (press === 'confirm') this.skipCard();
    }
    if (this.screen && this.deaf <= 0) this.nav.pollPads(mergePads(pads), now);
  }

  /** The podium ignores presses at first, then puts Rematch in focus. */
  private listenAgain(seconds: number): void {
    if (this.deaf <= 0) return;
    this.deaf -= seconds;
    this.layer('screen').classList.toggle('deaf', this.deaf > 0 && this.screen !== undefined);
    if (this.screen === undefined) return;
    if (this.deaf > 0) this.nav.unmount();
    else this.mount('[data-do="rematch"]');
  }

  private layer(name: 'hud' | 'card' | 'screen'): HTMLElement { return this.root.querySelector<HTMLElement>(`#${name}`)!; }

  private show(layer: 'card' | 'screen', html: string): void {
    const element = this.layer(layer);
    element.innerHTML = html;
    element.hidden = html === '';
  }

  /** For checking screens by hand. Only dev builds expose it. */
  get dev() {
    return {
      app: this,
      state: () => ({ phase: this.phase, screen: this.screen, mode: this.mode, points: this.game?.match.points, fixture: this.game?.fixture, round: this.round, profile: this.profile }),
      open: (screen: Screen) => this.open(screen),
      /** Straight into one round of a mode, with any map and rules: `party.start('dry', 'raft', 7, { loadout: ['hammer'], endless: true, crates: false })`. */
      start: (mode: Exclude<MatchMode, 'quick'> = 'dry', arena?: ArenaId, seed?: number, rules?: Changes, twist?: TwistId, standings?: RoundSetup['standings']) => {
        this.forced = {
          ...(arena && { arena }), ...(seed !== undefined && { seed }), ...(rules && { rules }), ...(twist && { twist }),
          ...(twist === 'bounty' && standings && { standings: [...standings] }),
        };
        this.startMatch(mode);
      },
      /** Ends the running round for these contestants. 0 is the first person. */
      win: (...contestants: number[]) => {
        this.round.over = true;
        this.round.winners = contestants.map((id) => this.game!.fixture.seats.indexOf(id));
        this.finishRound();
      },
      points: (...points: number[]) => points.forEach((value, id) => { this.game!.match.points[id] = value; }),
      home: () => this.goHome(),
      /** Shows or hides the tile lines and what you really collide with. Red is off the lines. */
      grid: () => (this.renderer.options.grid = !this.renderer.options.grid),
      /** Films the game another way until the page reloads, for example `party.camera({ shared: 'group', zoom: [0.5, 1.25] })`. Each call starts over, so an empty one goes back to normal. */
      camera: (plan: Partial<CameraPlan> = {}) => (this.renderer.options.camera = plan),
      /** Tries other numbers for how speed shows, also mid round: `party.motion({ stretch: { most: 0.5 } })`. Each call starts over, as above. */
      motion: (changes: MotionChanges = {}) => (this.renderer.options.motion = changes),
      /** Every round rated with G or B, each with the line that plays it again. `copy(party.notes())` to hand them on. */
      notes: () => this.notes.list(),
    };
  }
}

export async function startApp(root: HTMLElement, canvas: HTMLCanvasElement): Promise<App> {
  // Without its font the game looks plainer, but it still plays.
  await Promise.all(['500', '700'].map((weight) => document.fonts.load(`${weight} 20px Fredoka`).catch(() => [])));
  return new App(root, await createPartyRenderer(canvas), canvas);
}
