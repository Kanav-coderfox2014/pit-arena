import { arenaAudio } from './audio';
import {
  DEFAULT_SAVE_DATA,
  OVERLORD_HANDLE,
  RIG_DEFINITIONS,
  RIVAL_TEMPLATES,
  ROUND_DURATION_SECONDS,
} from './constants';
import { clamp, computeDerivedRigStats, getStratum } from './rules';
import type {
  DerivedRigStats,
  GamePhase,
  HeuristicProfile,
  HudLiveState,
  PlayerSaveData,
  RigId,
  RivalFighter,
  StratumDefinition,
} from './types';

type ActionKind = 'idle' | 'strike' | 'kick' | 'dash' | 'parry' | 'stunned' | 'ko';

interface FighterActor {
  isPlayer: boolean;
  handle: string;
  title: string;
  rigId: RigId;
  stats: DerivedRigStats;
  accentHex: string;
  cyberTier: 0 | 1 | 2 | 3;
  scarsCount: number;
  isBoss: boolean;
  isOverlord: boolean;

  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  wasGrounded: boolean;
  coyoteTimer: number;

  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;

  action: ActionKind;
  actionTimer: number;
  actionDuration: number;
  hitDidConnect: boolean;
  attackCooldown: number;
  parrySuccessFlash: number;

  hitFlashTimer: number;
  scaleX: number;
  scaleY: number;
  walkCycle: number;
  comboHits: number;
  comboWindow: number;
  damageDealt: number;
  parriesLanded: number;
  lastHitMethod: 'strike' | 'kick' | 'hazard' | 'parry_counter';

  // AI specific timers
  aiDecisionTimer: number;
  aiMoveDir: -1 | 0 | 1;
  aiWantJump: boolean;
  heuristic: HeuristicProfile;
}

interface PooledParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: 'spark' | 'dust' | 'ring' | 'afterimage';
}

interface FloatingCallout {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface ReplayActorSnapshot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  hp: number;
  maxHp: number;
  action: ActionKind;
  actionProgress: number;
  hitFlash: boolean;
  scaleX: number;
  scaleY: number;
  walkCycle: number;
  accentHex: string;
  cyberTier: 0 | 1 | 2 | 3;
  scarsCount: number;
  isBoss: boolean;
  isOverlord: boolean;
  handle: string;
}

interface ReplayFrameSnapshot {
  player: ReplayActorSnapshot;
  opponent: ReplayActorSnapshot;
  camX: number;
  camY: number;
  camZoom: number;
  trauma: number;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudLiveState) => void;
  onMatchEnd: (summary: {
    won: boolean;
    durationSec: number;
    playerHpRemaining: number;
    playerMaxHp: number;
    damageDealt: number;
    parriesLanded: number;
    koMethod: 'strike' | 'kick' | 'hazard' | 'parry_counter' | 'timeout';
    matchHeuristics: Partial<HeuristicProfile>;
  }) => void;
  onPauseToggle: () => void;
}

const ARENA_HALF_W = 460;
const GRAVITY_BASE = 1650;
const PLATFORM_Y = -118;
const PLATFORM_LEFT_X = -230;
const PLATFORM_RIGHT_X = 230;
const PLATFORM_HALF_W = 86;
const PARTICLE_POOL_SIZE = 240;
const CALLOUT_POOL_SIZE = 20;
const REPLAY_BUFFER_MAX = 210; // ~3.5 seconds at 60Hz

export class ArenaEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: EngineCallbacks;

  private phase: GamePhase = 'title';
  private stratum: StratumDefinition = getStratum(1);
  private player!: FighterActor;
  private opponent!: FighterActor;

  private particles: PooledParticle[] = [];
  private particleCursor = 0;
  private callouts: FloatingCallout[] = [];
  private calloutCursor = 0;

  // Replay circular buffer
  private replayFrames: ReplayFrameSnapshot[] = [];
  private replayPlaying = false;
  private replayIndex = 0;
  private replayAccum = 0;

  // Camera & Juice
  private camX = 0;
  private camY = -110;
  private camZoom = 1;
  private trauma = 0;
  private hitstopTimer = 0;
  private matchTimeRemaining = ROUND_DURATION_SECONDS;
  private matchElapsed = 0;
  private koFinishDelay = 0;
  private matchResolved = false;

  // Hazard timers
  private hazardTimer = 0;
  private hazardActiveWindow = 0;

  // Crowd simulation
  private crowdWatching = 48;
  private crowdBackingChallenger = 52;
  private combatBanner: string | null = null;
  private combatBannerTimer = 0;

  // Input state (held vs edge-triggered)
  private heldKeys = new Set<string>();
  private jumpBufferTimer = 0;
  private strikeBufferTimer = 0;
  private kickBufferTimer = 0;
  private dashBufferTimer = 0;
  private parryBufferTimer = 0;
  private prevJumpHeld = false;

  // Heuristic sampler for Shadow AI learning
  private sampleFrames = 0;
  private sampleApproachFrames = 0;
  private sampleJumps = 0;
  private sampleStrikes = 0;
  private sampleKicks = 0;
  private sampleDashes = 0;
  private sampleParries = 0;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private hudEmitAccum = 0;
  private viewWidth = 1280;
  private viewHeight = 720;
  private dpr = 1;
  private resizeObserver: ResizeObserver | null = null;
  private suspendedForModal = false;
  private cachedBgGrad: CanvasGradient | null = null;
  private cachedBgStratumId = -1;
  private cachedBgHeight = -1;
  private lastHudKey = '';
  private needsFrozenRender = true;

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;
    this.callbacks = callbacks;

    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 1,
        size: 3,
        color: '#F59E0B',
        kind: 'spark',
      });
    }
    for (let i = 0; i < CALLOUT_POOL_SIZE; i++) {
      this.callouts.push({
        active: false,
        x: 0,
        y: 0,
        vy: 0,
        text: '',
        color: '#F59E0B',
        life: 0,
        maxLife: 0.7,
      });
    }

    this.initExhibitionDuel();
    this.bindEvents();
    this.updateCanvasSize();
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleVisibility);
    this.canvas.addEventListener('mousedown', this.handleMouseDown);
    this.canvas.addEventListener('contextmenu', this.handleContextMenu);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.updateCanvasSize());
      this.resizeObserver.observe(this.canvas);
    }
    window.addEventListener('resize', this.updateCanvasSize);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    this.canvas.removeEventListener('mousedown', this.handleMouseDown);
    this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
    window.removeEventListener('resize', this.updateCanvasSize);
    this.resizeObserver?.disconnect();
  }

  private updateCanvasSize = (): void => {
    const rect = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.viewWidth = Math.max(320, Math.round(rect.width || window.innerWidth));
    this.viewHeight = Math.max(240, Math.round(rect.height || window.innerHeight));
    this.canvas.width = Math.round(this.viewWidth * this.dpr);
    this.canvas.height = Math.round(this.viewHeight * this.dpr);
    this.cachedBgGrad = null;
  };

  public setSuspendedForModal(suspended: boolean): void {
    this.suspendedForModal = suspended;
  }

  private handleBlur = (): void => {
    this.clearInputs();
  };

  private handleVisibility = (): void => {
    if (document.hidden) {
      this.clearInputs();
    }
  };

  public clearInputs(): void {
    this.heldKeys.clear();
    this.jumpBufferTimer = 0;
    this.strikeBufferTimer = 0;
    this.kickBufferTimer = 0;
    this.dashBufferTimer = 0;
    this.parryBufferTimer = 0;
    this.prevJumpHeld = false;
  }

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if (this.phase !== 'playing' || this.replayPlaying) return;
    if (e.button === 0) {
      this.strikeBufferTimer = 0.14;
    } else if (e.button === 2) {
      this.kickBufferTimer = 0.14;
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    // Allow typing in handle input fields if any modal input is focused
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
      return;
    }

    if (this.phase === 'playing') {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        this.callbacks.onPauseToggle();
        return;
      }

      if (!e.repeat) {
        if (e.code === 'KeyW' || e.code === 'ArrowUp') {
          this.jumpBufferTimer = 0.14;
        } else if (e.code === 'KeyJ' || e.code === 'KeyZ') {
          this.strikeBufferTimer = 0.14;
        } else if (e.code === 'KeyK' || e.code === 'KeyX') {
          this.kickBufferTimer = 0.14;
        } else if (e.code === 'KeyL' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
          this.dashBufferTimer = 0.14;
        } else if (e.code === 'Space') {
          e.preventDefault();
          this.parryBufferTimer = 0.14;
        }
      }
      this.heldKeys.add(e.code);
    } else if (this.phase === 'paused' && (e.code === 'Escape' || e.code === 'KeyP')) {
      e.preventDefault();
      this.callbacks.onPauseToggle();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
  };

  public setPhase(phase: GamePhase): void {
    this.phase = phase;
    this.needsFrozenRender = true;
    if (phase === 'playing') {
      this.replayPlaying = false;
      this.clearInputs();
    }
    if (phase === 'title') {
      this.replayPlaying = false;
      this.initExhibitionDuel();
    }
  }

  public initExhibitionDuel(): void {
    this.stratum = getStratum(1);
    const leftTemplate = RIVAL_TEMPLATES[0];
    const rightTemplate = RIVAL_TEMPLATES[2];
    this.player = this.createActor({
      isPlayer: false,
      handle: leftTemplate.handle,
      title: leftTemplate.title,
      rigId: leftTemplate.rigId,
      tuning: leftTemplate.tuning,
      accentHex: leftTemplate.accentColor,
      cyberTier: 1,
      scarsCount: 2,
      isBoss: false,
      isOverlord: false,
      x: -200,
      facing: 1,
      hpRatio: 1,
      heuristic: leftTemplate.heuristic,
    });
    this.opponent = this.createActor({
      isPlayer: false,
      handle: rightTemplate.handle,
      title: rightTemplate.title,
      rigId: rightTemplate.rigId,
      tuning: rightTemplate.tuning,
      accentHex: rightTemplate.accentColor,
      cyberTier: 2,
      scarsCount: 3,
      isBoss: false,
      isOverlord: false,
      x: 200,
      facing: -1,
      hpRatio: 1,
      heuristic: rightTemplate.heuristic,
    });
    this.clearParticles();
    this.camX = 0;
    this.camY = -110;
    this.camZoom = 1.05;
    this.trauma = 0;
    this.hitstopTimer = 0;
  }

  public startMatch(save: PlayerSaveData, rival: RivalFighter): void {
    this.stratum = getStratum(save.currentStratum);
    this.phase = 'playing';
    this.replayPlaying = false;
    this.replayFrames = [];
    this.matchTimeRemaining = ROUND_DURATION_SECONDS;
    this.matchElapsed = 0;
    this.koFinishDelay = 0;
    this.matchResolved = false;
    this.hazardTimer = 2.8;
    this.hazardActiveWindow = 0;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.clearInputs();
    this.clearParticles();

    // Reset heuristic samplers
    this.sampleFrames = 0;
    this.sampleApproachFrames = 0;
    this.sampleJumps = 0;
    this.sampleStrikes = 0;
    this.sampleKicks = 0;
    this.sampleDashes = 0;
    this.sampleParries = 0;

    this.player = this.createActor({
      isPlayer: true,
      handle: save.handle,
      title: RIG_DEFINITIONS[save.rigId].name,
      rigId: save.rigId,
      tuning: save.tuning,
      accentHex: RIG_DEFINITIONS[save.rigId].accentHex,
      cyberTier: save.lineage.cyberLimbTier,
      scarsCount: save.lineage.scarsCount,
      isBoss: false,
      isOverlord: save.spireRank === 1,
      x: -230,
      facing: 1,
      hpRatio: save.carriedHpRatio,
      heuristic: save.heuristic,
    });

    this.opponent = this.createActor({
      isPlayer: false,
      handle: rival.handle,
      title: rival.title,
      rigId: rival.rigId,
      tuning: rival.tuning,
      accentHex: rival.accentColor,
      cyberTier: rival.cyberLimbTier,
      scarsCount: rival.scarsCount,
      isBoss: Boolean(rival.isBoss),
      isOverlord: rival.handle === OVERLORD_HANDLE,
      x: 230,
      facing: -1,
      hpRatio: 1,
      heuristic: rival.heuristic,
    });

    this.crowdWatching = Math.round(
      36 + save.currentStratum * 48 + save.currentStreak * 34 + (rival.isBoss ? 140 : 0)
    );
    this.crowdBackingChallenger = clamp(
      Math.round(45 + save.currentStreak * 8 + (rival.isBoss ? 18 : 0)),
      22,
      86
    );
    this.showBanner(
      rival.isBoss
        ? `BOSS CONTRACT: ${rival.handle}`
        : rival.isFriendChallenge
        ? `GHOST CHALLENGE: ${rival.handle}`
        : `STRATUM ${this.stratum.id} · FIGHT`,
      1.6
    );

    arenaAudio.playBell();
    this.emitHud();
  }

  public startSlowMoReplay(): boolean {
    if (this.replayFrames.length < 15) return false;
    this.replayPlaying = true;
    this.replayIndex = 0;
    this.replayAccum = 0;
    this.emitHud();
    return true;
  }

  public stopSlowMoReplay(): void {
    this.replayPlaying = false;
    this.emitHud();
  }

  private createActor(cfg: {
    isPlayer: boolean;
    handle: string;
    title: string;
    rigId: RigId;
    tuning: { centerOfGravity: number; limbMass: number; dashImpulse: number };
    accentHex: string;
    cyberTier: 0 | 1 | 2 | 3;
    scarsCount: number;
    isBoss: boolean;
    isOverlord: boolean;
    x: number;
    facing: 1 | -1;
    hpRatio: number;
    heuristic: HeuristicProfile;
  }): FighterActor {
    const stats = computeDerivedRigStats(cfg.rigId, cfg.tuning, this.stratum.id);
    const maxHp = stats.maxHp;
    return {
      isPlayer: cfg.isPlayer,
      handle: cfg.handle,
      title: cfg.title,
      rigId: cfg.rigId,
      stats,
      accentHex: cfg.accentHex,
      cyberTier: cfg.cyberTier,
      scarsCount: cfg.scarsCount,
      isBoss: cfg.isBoss,
      isOverlord: cfg.isOverlord,

      x: cfg.x,
      y: 0,
      vx: 0,
      vy: 0,
      facing: cfg.facing,
      grounded: true,
      wasGrounded: true,
      coyoteTimer: 0.11,

      hp: Math.max(15, Math.round(maxHp * cfg.hpRatio)),
      maxHp,
      stamina: 100,
      maxStamina: 100,

      action: 'idle',
      actionTimer: 0,
      actionDuration: 0,
      hitDidConnect: false,
      attackCooldown: 0,
      parrySuccessFlash: 0,

      hitFlashTimer: 0,
      scaleX: 1,
      scaleY: 1,
      walkCycle: 0,
      comboHits: 0,
      comboWindow: 0,
      damageDealt: 0,
      parriesLanded: 0,
      lastHitMethod: 'strike',

      aiDecisionTimer: 0.15,
      aiMoveDir: 0,
      aiWantJump: false,
      heuristic: cfg.heuristic,
    };
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      if (!this.suspendedForModal) {
        const isFrozen =
          (this.phase === 'paused' || this.phase === 'gameover') && !this.replayPlaying;
        if (!isFrozen) {
          this.update(dt);
          this.render();
          this.needsFrozenRender = true;
        } else if (this.needsFrozenRender) {
          this.render();
          this.needsFrozenRender = false;
        }
      }

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private update(dt: number): void {
    // Handle Slow-Mo KO Replay mode
    if (this.replayPlaying && this.replayFrames.length > 0) {
      this.replayAccum += dt * 0.36; // 0.36x cinematic slow-motion
      const frameStep = 1 / 60;
      while (this.replayAccum >= frameStep) {
        this.replayAccum -= frameStep;
        this.replayIndex++;
        if (this.replayIndex >= this.replayFrames.length) {
          this.replayIndex = 0; // loop smoothly while inspecting
        }
      }
      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.05) {
        this.hudEmitAccum = 0;
        this.emitHud();
      }
      return;
    }

    if (this.phase === 'paused' || this.phase === 'gameover') {
      return;
    }

    // Visual trauma & flashes decay in real dt even during hitstop
    this.trauma = Math.max(0, this.trauma - dt * 2.4);
    this.player.hitFlashTimer = Math.max(0, this.player.hitFlashTimer - dt);
    this.opponent.hitFlashTimer = Math.max(0, this.opponent.hitFlashTimer - dt);
    this.player.parrySuccessFlash = Math.max(0, this.player.parrySuccessFlash - dt);
    this.opponent.parrySuccessFlash = Math.max(0, this.opponent.parrySuccessFlash - dt);
    this.updateParticles(dt);
    this.updateCallouts(dt);

    if (this.combatBannerTimer > 0) {
      this.combatBannerTimer -= dt;
      if (this.combatBannerTimer <= 0) {
        this.combatBanner = null;
      }
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    // Exhibition mode on Title screen: keep fighters regenerating & clashing endlessly
    if (this.phase === 'title') {
      this.updateAI(this.player, this.opponent, dt);
      this.updateAI(this.opponent, this.player, dt);
      this.stepActor(this.player, this.opponent, dt);
      this.stepActor(this.opponent, this.player, dt);
      if (this.player.hp < 35) this.player.hp = 100;
      if (this.opponent.hp < 35) this.opponent.hp = 100;
      this.updateCamera(dt, true);
      return;
    }

    // Active Playing Match
    if (this.koFinishDelay > 0) {
      // Dramatic 0.55s slow-mo KO collapse beat before Outcome modal
      const slowDt = dt * 0.35;
      this.stepActor(this.player, this.opponent, slowDt);
      this.stepActor(this.opponent, this.player, slowDt);
      this.recordReplaySnapshot();
      this.updateCamera(dt, false);
      this.koFinishDelay -= dt;
      if (this.koFinishDelay <= 0 && !this.matchResolved) {
        this.finalizeMatch();
      }
      return;
    }

    this.matchElapsed += dt;
    this.matchTimeRemaining = Math.max(0, this.matchTimeRemaining - dt);

    // Process Player Input
    this.processPlayerInput(dt);
    // Process Shadow AI Opponent
    this.updateAI(this.opponent, this.player, dt);

    // Step physics & combat
    this.stepActor(this.player, this.opponent, dt);
    this.stepActor(this.opponent, this.player, dt);
    this.resolveActorPushApart();
    this.updateStratumHazards(dt);
    this.updateCamera(dt, false);
    this.recordReplaySnapshot();

    // Check KO or Timeout
    if (this.player.hp <= 0 || this.opponent.hp <= 0) {
      this.triggerKOBeat();
    } else if (this.matchTimeRemaining <= 0 && !this.matchResolved) {
      this.finalizeMatch(true);
    }

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.05) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private processPlayerInput(dt: number): void {
    const p = this.player;
    this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    this.strikeBufferTimer = Math.max(0, this.strikeBufferTimer - dt);
    this.kickBufferTimer = Math.max(0, this.kickBufferTimer - dt);
    this.dashBufferTimer = Math.max(0, this.dashBufferTimer - dt);
    this.parryBufferTimer = Math.max(0, this.parryBufferTimer - dt);

    if (p.action === 'ko' || p.action === 'stunned') return;

    const left = this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft');
    const right = this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight');
    const jumpHeld = this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp');
    const moveDir: -1 | 0 | 1 = left && !right ? -1 : right && !left ? 1 : 0;

    // Heuristic tracking
    this.sampleFrames++;
    if (
      moveDir !== 0 &&
      Math.sign(this.opponent.x - p.x) === moveDir
    ) {
      this.sampleApproachFrames++;
    }

    // Movement (when not locked in dash/parry)
    if (p.action === 'idle' || p.action === 'strike' || p.action === 'kick') {
      const control = p.grounded ? 1 : p.stats.airControl;
      const targetVx = moveDir * p.stats.moveSpeed;
      const accel = (this.stratum.hazard === 'neon_ice' ? 8.5 : 16) * control;
      p.vx += (targetVx - p.vx) * Math.min(1, accel * dt);

      if (moveDir !== 0 && p.action === 'idle') {
        p.facing = moveDir;
      }
    }

    // Variable jump height cut when jump key released early while ascending
    if (this.prevJumpHeld && !jumpHeld && p.vy < -180) {
      p.vy *= 0.48;
    }
    this.prevJumpHeld = jumpHeld;

    // Jump with coyote time & input buffer
    if (this.jumpBufferTimer > 0 && (p.grounded || p.coyoteTimer > 0) && p.action !== 'dash') {
      this.jumpBufferTimer = 0;
      p.vy = -p.stats.jumpForce;
      p.grounded = false;
      p.coyoteTimer = 0;
      p.scaleX = 0.82;
      p.scaleY = 1.2;
      this.sampleJumps++;
      this.spawnDustBurst(p.x, p.y, 5);
      arenaAudio.playJump();
    }

    // Combat actions from buffered triggers
    if (this.parryBufferTimer > 0 && p.action === 'idle' && p.stamina >= 20) {
      this.parryBufferTimer = 0;
      this.startParry(p);
      this.sampleParries++;
    } else if (this.dashBufferTimer > 0 && p.action === 'idle' && p.stamina >= 22) {
      this.dashBufferTimer = 0;
      const dir = moveDir !== 0 ? moveDir : p.facing;
      this.startDash(p, dir);
      this.sampleDashes++;
    } else if (
      this.kickBufferTimer > 0 &&
      p.action === 'idle' &&
      p.attackCooldown <= 0
    ) {
      this.kickBufferTimer = 0;
      this.startAttack(p, 'kick');
      this.sampleKicks++;
    } else if (
      this.strikeBufferTimer > 0 &&
      p.action === 'idle' &&
      p.attackCooldown <= 0
    ) {
      this.strikeBufferTimer = 0;
      this.startAttack(p, 'strike');
      this.sampleStrikes++;
    }
  }

  private updateAI(ai: FighterActor, target: FighterActor, dt: number): void {
    if (ai.action === 'ko' || ai.action === 'stunned') return;

    const dx = target.x - ai.x;
    const dist = Math.abs(dx);
    const dirToTarget: 1 | -1 = dx >= 0 ? 1 : -1;

    ai.aiDecisionTimer -= dt;
    if (ai.aiDecisionTimer <= 0) {
      ai.aiDecisionTimer = 0.14 + Math.random() * 0.14;
      const h = ai.heuristic;

      // Reaction parry if opponent is actively winding up nearby
      if (
        dist < 135 &&
        (target.action === 'strike' || target.action === 'kick') &&
        ai.action === 'idle' &&
        ai.stamina >= 24 &&
        Math.random() < h.parryReflex
      ) {
        this.startParry(ai);
        return;
      }

      // Movement decision based on aggression & spacing
      if (dist > 110) {
        ai.aiMoveDir = Math.random() < h.aggression + 0.15 ? dirToTarget : 0;
      } else if (dist < 52) {
        ai.aiMoveDir = Math.random() < 0.45 ? (dirToTarget === 1 ? -1 : 1) : 0;
      } else {
        ai.aiMoveDir = Math.random() < h.aggression * 0.7 ? dirToTarget : 0;
      }

      // Jump decision
      ai.aiWantJump =
        ai.grounded &&
        (target.y < -50 || Math.random() < h.jumpRate * 0.35);

      // Dash gap closer or retreat
      if (
        dist > 155 &&
        dist < 320 &&
        ai.action === 'idle' &&
        ai.stamina >= 28 &&
        Math.random() < h.dashFrequency * 0.35
      ) {
        this.startDash(ai, dirToTarget);
        return;
      }

      // Attack in range
      if (dist < 118 && ai.action === 'idle' && ai.attackCooldown <= 0) {
        ai.facing = dirToTarget;
        const kind = Math.random() < h.kickRatio ? 'kick' : 'strike';
        this.startAttack(ai, kind);
      }
    }

    if (ai.action === 'idle' || ai.action === 'strike' || ai.action === 'kick') {
      const control = ai.grounded ? 1 : ai.stats.airControl;
      const targetVx = ai.aiMoveDir * ai.stats.moveSpeed * 0.94;
      ai.vx += (targetVx - ai.vx) * Math.min(1, 12 * control * dt);
      if (dist > 12 && ai.action === 'idle') {
        ai.facing = dirToTarget;
      }
    }

    if (ai.aiWantJump && (ai.grounded || ai.coyoteTimer > 0) && ai.action !== 'dash') {
      ai.aiWantJump = false;
      ai.vy = -ai.stats.jumpForce;
      ai.grounded = false;
      ai.coyoteTimer = 0;
      ai.scaleX = 0.84;
      ai.scaleY = 1.18;
      this.spawnDustBurst(ai.x, ai.y, 4);
    }
  }

  private startAttack(actor: FighterActor, kind: 'strike' | 'kick'): void {
    actor.action = kind;
    actor.actionTimer = 0;
    actor.hitDidConnect = false;
    if (kind === 'strike') {
      actor.actionDuration = actor.stats.strikeWindup + 0.17;
      actor.attackCooldown = 0.24;
      actor.vx += actor.facing * 95;
      arenaAudio.playWhoosh(false);
    } else {
      actor.actionDuration = actor.stats.strikeWindup * 1.45 + 0.24;
      actor.attackCooldown = 0.38;
      actor.vx += actor.facing * 135;
      if (!actor.grounded) {
        actor.vy = Math.min(actor.vy + 140, 280);
      }
      arenaAudio.playWhoosh(true);
    }
  }

  private startDash(actor: FighterActor, dir: 1 | -1): void {
    actor.stamina = Math.max(0, actor.stamina - 22);
    actor.facing = dir;
    actor.action = 'dash';
    actor.actionTimer = 0;
    actor.actionDuration = 0.17;
    actor.vx = dir * actor.stats.dashSpeed;
    actor.vy *= 0.25;
    actor.scaleX = 1.24;
    actor.scaleY = 0.82;
    this.spawnBurst(actor.x, actor.y - 36, 7, actor.accentHex, 'afterimage');
    arenaAudio.playDash();
  }

  private startParry(actor: FighterActor): void {
    actor.stamina = Math.max(0, actor.stamina - 20);
    actor.action = 'parry';
    actor.actionTimer = 0;
    actor.actionDuration = actor.stats.parryWindow + 0.12;
    actor.vx *= 0.35;
  }

  private stepActor(actor: FighterActor, defender: FighterActor, dt: number): void {
    actor.attackCooldown = Math.max(0, actor.attackCooldown - dt);
    actor.comboWindow = Math.max(0, actor.comboWindow - dt);
    if (actor.comboWindow <= 0) actor.comboHits = 0;

    if (actor.action === 'idle') {
      actor.stamina = Math.min(actor.maxStamina, actor.stamina + actor.stats.staminaRegen * dt);
    }

    // Damped squash & stretch back to (1, 1)
    actor.scaleX += (1 - actor.scaleX) * Math.min(1, 14 * dt);
    actor.scaleY += (1 - actor.scaleY) * Math.min(1, 14 * dt);

    // Distance-synced walk cycle
    if (actor.grounded && Math.abs(actor.vx) > 25) {
      actor.walkCycle += (Math.abs(actor.vx) * dt) / 28;
    }

    // Action state progression
    if (actor.action !== 'idle' && actor.action !== 'ko') {
      actor.actionTimer += dt;

      // Active hitbox frames for strike/kick
      if (
        (actor.action === 'strike' || actor.action === 'kick') &&
        !actor.hitDidConnect
      ) {
        const windup =
          actor.action === 'strike'
            ? actor.stats.strikeWindup
            : actor.stats.strikeWindup * 1.45;
        const activeEnd = windup + 0.095;
        if (actor.actionTimer >= windup && actor.actionTimer <= activeEnd) {
          this.checkHit(actor, defender, actor.action);
        }
      }

      if (actor.action === 'dash' && Math.random() < 0.55) {
        this.spawnBurst(actor.x, actor.y - 38, 1, actor.accentHex, 'afterimage');
      }

      if (actor.actionTimer >= actor.actionDuration) {
        actor.action = 'idle';
        actor.actionTimer = 0;
      }
    }

    // Gravity & Integration
    const prevY = actor.y;
    actor.vy += GRAVITY_BASE * actor.stats.gravityScale * dt;
    actor.x += actor.vx * dt;
    actor.y += actor.vy * dt;

    // Ground & Elevated Platform Collisions
    actor.wasGrounded = actor.grounded;
    actor.grounded = false;

    // Main Arena Floor (y = 0)
    if (actor.y >= 0) {
      actor.y = 0;
      if (!actor.wasGrounded && actor.vy > 220) {
        actor.scaleX = 1.22;
        actor.scaleY = 0.78;
        this.spawnDustBurst(actor.x, 0, 5);
      }
      actor.vy = 0;
      actor.grounded = true;
      actor.coyoteTimer = 0.11;
    } else if (actor.vy >= 0) {
      // One-way elevated flank platforms
      const onLeft =
        Math.abs(actor.x - PLATFORM_LEFT_X) <= PLATFORM_HALF_W &&
        prevY <= PLATFORM_Y + 6 &&
        actor.y >= PLATFORM_Y;
      const onRight =
        Math.abs(actor.x - PLATFORM_RIGHT_X) <= PLATFORM_HALF_W &&
        prevY <= PLATFORM_Y + 6 &&
        actor.y >= PLATFORM_Y;
      if (onLeft || onRight) {
        actor.y = PLATFORM_Y;
        if (!actor.wasGrounded && actor.vy > 180) {
          actor.scaleX = 1.18;
          actor.scaleY = 0.82;
          this.spawnDustBurst(actor.x, PLATFORM_Y, 4);
        }
        actor.vy = 0;
        actor.grounded = true;
        actor.coyoteTimer = 0.11;
      }
    }

    if (!actor.grounded) {
      actor.coyoteTimer = Math.max(0, actor.coyoteTimer - dt);
    } else if (actor.action === 'ko' || actor.action === 'stunned') {
      actor.vx *= Math.pow(0.05, dt);
    }

    // Arena Side Wall Collisions & Stratum Wall Hazards
    if (actor.x < -ARENA_HALF_W || actor.x > ARENA_HALF_W) {
      const hitLeft = actor.x < -ARENA_HALF_W;
      actor.x = hitLeft ? -ARENA_HALF_W : ARENA_HALF_W;
      const impactSpeed = Math.abs(actor.vx);

      if (this.stratum.hazard === 'mag_walls' && impactSpeed > 180) {
        actor.vx = (hitLeft ? 1 : -1) * Math.max(360, impactSpeed * 0.92);
        actor.vy = -210;
        this.spawnBurst(actor.x, actor.y - 40, 12, '#38BDF8', 'spark');
        this.trauma = Math.min(1, this.trauma + 0.25);
        arenaAudio.playParry();
      } else if (this.stratum.hazard === 'laser_walls' && actor.action !== 'ko') {
        actor.vx = (hitLeft ? 1 : -1) * 420;
        actor.vy = -240;
        actor.hp = Math.max(0, actor.hp - 9);
        actor.hitFlashTimer = 0.08;
        actor.lastHitMethod = 'hazard';
        this.spawnBurst(actor.x, actor.y - 40, 14, '#F43F5E', 'spark');
        this.spawnCallout(actor.x, actor.y - 88, 'LASER -9', '#F43F5E');
        this.trauma = Math.min(1, this.trauma + 0.35);
        arenaAudio.playHit(true);
      } else {
        actor.vx *= -0.35;
      }
    }
  }

  private checkHit(
    attacker: FighterActor,
    defender: FighterActor,
    kind: 'strike' | 'kick'
  ): void {
    if (defender.action === 'ko') return;
    // Dash grants brief early evasion frames
    if (defender.action === 'dash' && defender.actionTimer < 0.11) return;

    const reach = kind === 'kick' ? 104 : 84;
    const dx = defender.x - attacker.x;
    const dy = Math.abs(defender.y - attacker.y);

    if (Math.sign(dx || attacker.facing) !== attacker.facing) return;
    if (Math.abs(dx) > reach || dy > 82) return;

    attacker.hitDidConnect = true;

    // Check Parry Guard!
    if (
      defender.action === 'parry' &&
      defender.actionTimer <= defender.stats.parryWindow
    ) {
      defender.parriesLanded += 1;
      defender.parrySuccessFlash = 0.26;
      defender.stamina = Math.min(defender.maxStamina, defender.stamina + 35);
      attacker.action = 'stunned';
      attacker.actionTimer = 0;
      attacker.actionDuration = 0.68;
      attacker.vx = -attacker.facing * 320;
      attacker.vy = -120;
      attacker.hp = Math.max(0, attacker.hp - 8);
      attacker.lastHitMethod = 'parry_counter';

      this.hitstopTimer = 0.072;
      this.trauma = Math.min(1, this.trauma + 0.55);
      this.spawnBurst(
        (attacker.x + defender.x) / 2,
        defender.y - 46,
        22,
        '#38BDF8',
        'spark'
      );
      this.spawnRing((attacker.x + defender.x) / 2, defender.y - 46, '#38BDF8');
      this.spawnCallout(defender.x, defender.y - 102, 'PARRY!', '#38BDF8');
      arenaAudio.playParry();
      return;
    }

    // Direct Hit Connects!
    const isHeavy = kind === 'kick' || attacker.comboHits >= 2;
    const baseDmg =
      kind === 'kick' ? attacker.stats.kickDamage : attacker.stats.strikeDamage;
    const stunBonus = defender.action === 'stunned' ? 1.35 : 1.0;
    const dmg = Math.round(baseDmg * stunBonus);

    defender.hp = Math.max(0, defender.hp - dmg);
    defender.hitFlashTimer = 0.065;
    defender.lastHitMethod = attacker.action === 'stunned' ? 'parry_counter' : kind;
    attacker.damageDealt += dmg;
    attacker.comboHits += 1;
    attacker.comboWindow = 1.4;

    // Physics Knockback scaled by attacker knockbackPower / defender knockbackResist
    const kbScale = attacker.stats.knockbackPower / defender.stats.knockbackResist;
    const horizKb = (isHeavy ? 470 : 250) * kbScale;
    const vertKb = (isHeavy ? -310 : -140) * kbScale;
    defender.vx = attacker.facing * horizKb;
    defender.vy = vertKb;
    defender.grounded = false;
    defender.scaleX = 0.78;
    defender.scaleY = 1.24;

    if (isHeavy) {
      defender.action = 'stunned';
      defender.actionTimer = 0;
      defender.actionDuration = 0.24;
    }

    // Weight-scaled juice: hitstop, camera shake, spark burst, callout, audio
    this.hitstopTimer = isHeavy ? 0.058 : 0.032;
    this.trauma = Math.min(1, this.trauma + (isHeavy ? 0.48 : 0.22));
    const impactX = (attacker.x + defender.x) / 2;
    const impactY = Math.min(attacker.y, defender.y) - 44;
    this.spawnBurst(
      impactX,
      impactY,
      isHeavy ? 20 : 10,
      isHeavy ? '#F59E0B' : '#F8FAFC',
      'spark'
    );
    if (isHeavy) {
      this.spawnRing(impactX, impactY, attacker.accentHex);
    }
    this.spawnCallout(
      defender.x,
      defender.y - 95,
      isHeavy ? `${dmg}!` : `${dmg}`,
      isHeavy ? '#F59E0B' : '#F1F5F9'
    );
    arenaAudio.playHit(isHeavy);
  }

  private resolveActorPushApart(): void {
    const dx = this.opponent.x - this.player.x;
    const dy = Math.abs(this.opponent.y - this.player.y);
    if (Math.abs(dx) < 36 && dy < 65) {
      const push = (36 - Math.abs(dx)) * 0.5;
      const sign = dx >= 0 ? 1 : -1;
      this.player.x -= sign * push;
      this.opponent.x += sign * push;
    }
  }

  private updateStratumHazards(dt: number): void {
    if (this.stratum.hazard === 'steam_vents') {
      this.hazardTimer -= dt;
      if (this.hazardTimer <= 0) {
        this.hazardTimer = 4.5;
        this.hazardActiveWindow = 0.9;
      }
      if (this.hazardActiveWindow > 0) {
        this.hazardActiveWindow -= dt;
        // Launch anyone standing near center vent (x in [-70, 70])
        if (Math.random() < 0.7) {
          this.spawnBurst((Math.random() - 0.5) * 90, -4, 2, '#E2E8F0', 'dust');
        }
        for (const actor of [this.player, this.opponent]) {
          if (Math.abs(actor.x) < 62 && actor.y > -35 && actor.vy >= -120) {
            actor.vy = -560;
            actor.grounded = false;
            this.spawnDustBurst(actor.x, actor.y, 6);
          }
        }
      }
    } else if (this.stratum.hazard === 'apex_shock') {
      this.hazardTimer -= dt;
      if (this.hazardTimer <= 0) {
        this.hazardTimer = 5.5;
        this.hazardActiveWindow = 0.65;
        this.spawnRing(0, -14, '#FBBF24');
        for (const actor of [this.player, this.opponent]) {
          if (actor.grounded && Math.abs(actor.x) < 130) {
            actor.vy = -340;
            actor.vx += (actor.x >= 0 ? 1 : -1) * 280;
            actor.grounded = false;
            actor.hp = Math.max(0, actor.hp - 6);
            this.spawnCallout(actor.x, actor.y - 90, 'SHOCK -6', '#FBBF24');
          }
        }
      }
    }
  }

  private triggerKOBeat(): void {
    const loser = this.player.hp <= 0 ? this.player : this.opponent;
    const winner = loser === this.player ? this.opponent : this.player;
    loser.action = 'ko';
    loser.vx = winner.facing * 420;
    loser.vy = -340;
    loser.grounded = false;

    this.hitstopTimer = 0.075;
    this.trauma = 0.85;
    this.koFinishDelay = 0.65;
    this.spawnBurst(loser.x, loser.y - 45, 28, '#EF4444', 'spark');
    this.spawnRing(loser.x, loser.y - 45, '#F59E0B');
    this.showBanner('KNOCKOUT', 1.2);
    arenaAudio.playKO(winner === this.player);
  }

  private finalizeMatch(isTimeout = false): void {
    if (this.matchResolved) return;
    this.matchResolved = true;

    const pPct = this.player.hp / this.player.maxHp;
    const oPct = this.opponent.hp / this.opponent.maxHp;
    const won = isTimeout ? pPct >= oPct : this.opponent.hp <= 0;

    if (isTimeout) {
      arenaAudio.playKO(won);
    }

    const totalActions = Math.max(
      1,
      this.sampleStrikes + this.sampleKicks + this.sampleParries + this.sampleDashes
    );
    const frames = Math.max(1, this.sampleFrames);
    const matchHeuristics: Partial<HeuristicProfile> = {
      aggression: clamp(this.sampleApproachFrames / frames + 0.25, 0.15, 0.95),
      jumpRate: clamp((this.sampleJumps / (this.matchElapsed + 1)) * 0.65, 0.08, 0.9),
      kickRatio: clamp(this.sampleKicks / Math.max(1, this.sampleStrikes + this.sampleKicks), 0.1, 0.9),
      parryReflex: clamp(this.sampleParries / totalActions, 0.1, 0.9),
      dashFrequency: clamp(this.sampleDashes / totalActions, 0.1, 0.9),
    };

    this.emitHud();
    this.callbacks.onMatchEnd({
      won,
      durationSec: Math.max(1, Math.round(this.matchElapsed)),
      playerHpRemaining: Math.round(this.player.hp),
      playerMaxHp: this.player.maxHp,
      damageDealt: Math.round(this.player.damageDealt),
      parriesLanded: this.player.parriesLanded,
      koMethod: isTimeout ? 'timeout' : this.opponent.lastHitMethod,
      matchHeuristics,
    });
  }

  private showBanner(text: string, duration: number): void {
    this.combatBanner = text;
    this.combatBannerTimer = duration;
  }

  private emitHud(): void {
    const pHp = Math.round(this.player.hp);
    const oHp = Math.round(this.opponent.hp);
    const pStm = Math.round(this.player.stamina / 4) * 4;
    const parryReady = this.player.stamina >= 20;
    const timer = Math.ceil(this.matchTimeRemaining);
    const replayPct =
      this.replayFrames.length > 0
        ? Math.round((this.replayIndex / this.replayFrames.length) * 100)
        : 0;
    const key = `${pHp}|${oHp}|${pStm}|${parryReady}|${timer}|${this.player.comboHits}|${this.combatBanner ?? ''}|${this.replayPlaying}|${replayPct}`;
    if (key === this.lastHudKey) return;
    this.lastHudKey = key;

    this.callbacks.onHudUpdate({
      playerHp: pHp,
      playerMaxHp: this.player.maxHp,
      playerStamina: Math.round(this.player.stamina),
      playerParryReady: parryReady,
      opponentHp: oHp,
      opponentMaxHp: this.opponent.maxHp,
      opponentStamina: Math.round(this.opponent.stamina),
      opponentHandle: this.opponent.handle,
      opponentTitle: this.opponent.title,
      opponentIsBoss: this.opponent.isBoss,
      roundTimeRemaining: timer,
      crowdWatching: this.crowdWatching,
      crowdBackingChallengerPct: this.crowdBackingChallenger,
      comboCount: this.player.comboHits,
      combatBanner: this.combatBanner,
      isReplayMode: this.replayPlaying,
      replayProgress:
        this.replayFrames.length > 0
          ? this.replayIndex / this.replayFrames.length
          : 0,
    });
  }

  private updateCamera(dt: number, isTitle: boolean): void {
    const midX = (this.player.x + this.opponent.x) * 0.5;
    const midY = (this.player.y + this.opponent.y) * 0.5 - 95;
    const span = Math.abs(this.player.x - this.opponent.x);

    // On Title screen, frame the live duel cleanly into the right side and slightly higher so the bottom control hint sits over calm dark pit
    const targetX = isTitle ? midX * 0.45 - 150 : midX * 0.65;
    const targetY = isTitle ? -70 : clamp(midY, -210, -85);
    const targetZoom = isTitle ? 0.94 : clamp(1.18 - span / 1550, 0.78, 1.14);

    this.camX += (targetX - this.camX) * Math.min(1, 7 * dt);
    this.camY += (targetY - this.camY) * Math.min(1, 7 * dt);
    this.camZoom += (targetZoom - this.camZoom) * Math.min(1, 5 * dt);
  }

  private recordReplaySnapshot(): void {
    const toSnap = (a: FighterActor): ReplayActorSnapshot => ({
      x: a.x,
      y: a.y,
      vx: a.vx,
      vy: a.vy,
      facing: a.facing,
      grounded: a.grounded,
      hp: a.hp,
      maxHp: a.maxHp,
      action: a.action,
      actionProgress: a.actionDuration > 0 ? clamp(a.actionTimer / a.actionDuration, 0, 1) : 0,
      hitFlash: a.hitFlashTimer > 0,
      scaleX: a.scaleX,
      scaleY: a.scaleY,
      walkCycle: a.walkCycle,
      accentHex: a.accentHex,
      cyberTier: a.cyberTier,
      scarsCount: a.scarsCount,
      isBoss: a.isBoss,
      isOverlord: a.isOverlord,
      handle: a.handle,
    });

    this.replayFrames.push({
      player: toSnap(this.player),
      opponent: toSnap(this.opponent),
      camX: this.camX,
      camY: this.camY,
      camZoom: this.camZoom,
      trauma: this.trauma,
    });
    if (this.replayFrames.length > REPLAY_BUFFER_MAX) {
      this.replayFrames.shift();
    }
  }

  private clearParticles(): void {
    for (let i = 0; i < this.particles.length; i++) {
      this.particles[i].active = false;
    }
    for (let i = 0; i < this.callouts.length; i++) {
      this.callouts[i].active = false;
    }
  }

  private spawnBurst(
    x: number,
    y: number,
    count: number,
    color: string,
    kind: PooledParticle['kind']
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
      const angle = Math.random() * Math.PI * 2;
      const speed = kind === 'afterimage' ? 20 : 120 + Math.random() * 340;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 10;
      p.y = y + (Math.random() - 0.5) * 10;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed - (kind === 'spark' ? 90 : 20);
      p.life = 0;
      p.maxLife = kind === 'afterimage' ? 0.16 : 0.25 + Math.random() * 0.25;
      p.size = kind === 'afterimage' ? 8 : 2.5 + Math.random() * 3;
      p.color = color;
      p.kind = kind;
    }
  }

  private spawnDustBurst(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 18;
      p.y = y - 2;
      p.vx = (Math.random() - 0.5) * 160;
      p.vy = -25 - Math.random() * 65;
      p.life = 0;
      p.maxLife = 0.24 + Math.random() * 0.16;
      p.size = 4 + Math.random() * 4;
      p.color = '#94A3B8';
      p.kind = 'dust';
    }
  }

  private spawnRing(x: number, y: number, color: string): void {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = 0;
    p.vy = 0;
    p.life = 0;
    p.maxLife = 0.28;
    p.size = 12;
    p.color = color;
    p.kind = 'ring';
  }

  private spawnCallout(x: number, y: number, text: string, color: string): void {
    const c = this.callouts[this.calloutCursor];
    this.calloutCursor = (this.calloutCursor + 1) % CALLOUT_POOL_SIZE;
    c.active = true;
    c.x = x + (Math.random() - 0.5) * 18;
    c.y = y;
    c.vy = -55;
    c.text = text;
    c.color = color;
    c.life = 0;
    c.maxLife = 0.65;
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      if (p.kind === 'ring') {
        p.size += 260 * dt;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === 'spark') {
          p.vy += 680 * dt;
        }
      }
    }
  }

  private updateCallouts(dt: number): void {
    for (let i = 0; i < CALLOUT_POOL_SIZE; i++) {
      const c = this.callouts[i];
      if (!c.active) continue;
      c.life += dt;
      if (c.life >= c.maxLife) {
        c.active = false;
        continue;
      }
      c.y += c.vy * dt;
      c.vy *= 0.94;
    }
  }

  private render(): void {
    const ctx = this.ctx;
    const w = this.viewWidth;
    const h = this.viewHeight;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // 1. Cached Stratum Industrial Background Gradient
    if (
      !this.cachedBgGrad ||
      this.cachedBgStratumId !== this.stratum.id ||
      this.cachedBgHeight !== h
    ) {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, this.stratum.bgTopHex);
      grad.addColorStop(1, this.stratum.bgBottomHex);
      this.cachedBgGrad = grad;
      this.cachedBgStratumId = this.stratum.id;
      this.cachedBgHeight = h;
    }
    ctx.fillStyle = this.cachedBgGrad;
    ctx.fillRect(0, 0, w, h);

    // Choose live frame vs replay frame
    let pSnap: ReplayActorSnapshot;
    let oSnap: ReplayActorSnapshot;
    let camX = this.camX;
    let camY = this.camY;
    let camZoom = this.camZoom;
    let trauma = this.trauma;

    if (this.replayPlaying && this.replayFrames.length > 0) {
      const snap = this.replayFrames[this.replayIndex] ?? this.replayFrames[0];
      pSnap = snap.player;
      oSnap = snap.opponent;
      camX = snap.camX;
      camY = snap.camY;
      camZoom = snap.camZoom * 1.12; // Slightly tighter zoom in slow-mo replay
      trauma = snap.trauma;
    } else {
      pSnap = {
        x: this.player.x,
        y: this.player.y,
        vx: this.player.vx,
        vy: this.player.vy,
        facing: this.player.facing,
        grounded: this.player.grounded,
        hp: this.player.hp,
        maxHp: this.player.maxHp,
        action: this.player.action,
        actionProgress:
          this.player.actionDuration > 0
            ? clamp(this.player.actionTimer / this.player.actionDuration, 0, 1)
            : 0,
        hitFlash: this.player.hitFlashTimer > 0,
        scaleX: this.player.scaleX,
        scaleY: this.player.scaleY,
        walkCycle: this.player.walkCycle,
        accentHex: this.player.accentHex,
        cyberTier: this.player.cyberTier,
        scarsCount: this.player.scarsCount,
        isBoss: this.player.isBoss,
        isOverlord: this.player.isOverlord,
        handle: this.player.handle,
      };
      oSnap = {
        x: this.opponent.x,
        y: this.opponent.y,
        vx: this.opponent.vx,
        vy: this.opponent.vy,
        facing: this.opponent.facing,
        grounded: this.opponent.grounded,
        hp: this.opponent.hp,
        maxHp: this.opponent.maxHp,
        action: this.opponent.action,
        actionProgress:
          this.opponent.actionDuration > 0
            ? clamp(this.opponent.actionTimer / this.opponent.actionDuration, 0, 1)
            : 0,
        hitFlash: this.opponent.hitFlashTimer > 0,
        scaleX: this.opponent.scaleX,
        scaleY: this.opponent.scaleY,
        walkCycle: this.opponent.walkCycle,
        accentHex: this.opponent.accentHex,
        cyberTier: this.opponent.cyberTier,
        scarsCount: this.opponent.scarsCount,
        isBoss: this.opponent.isBoss,
        isOverlord: this.opponent.isOverlord,
        handle: this.opponent.handle,
      };
    }

    // Parallax Spire Structural Ribs
    this.renderParallaxSpireStructure(ctx, w, h, camX);

    // Camera Transform with decaying trauma*trauma shake
    const shakeMag = trauma * trauma * 16;
    const shakeX = (Math.random() * 2 - 1) * shakeMag;
    const shakeY = (Math.random() * 2 - 1) * shakeMag;
    const responsiveScale = Math.min(w / 1060, h / 620) * camZoom;

    ctx.save();
    ctx.translate(w * 0.5 + shakeX, h * 0.68 + shakeY);
    ctx.scale(responsiveScale, responsiveScale);
    ctx.translate(-camX, -camY);

    // 2. Arena Geometry & Stratum Hazards
    this.renderArenaGeometry(ctx);

    // 3. Fighters
    this.renderFighter(ctx, oSnap, false);
    this.renderFighter(ctx, pSnap, true);

    // 4. Pooled Particles & Callouts (when not in replay, or keep crisp)
    this.renderParticles(ctx);
    this.renderCallouts(ctx);

    ctx.restore();

    // 5. Slow-Motion Replay Cinematic Frame Overlay
    if (this.replayPlaying) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
      ctx.fillRect(0, 0, w, 54);
      ctx.fillRect(0, h - 54, w, 54);
      ctx.fillStyle = '#F59E0B';
      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText('SLOW-MO KO REPLAY · 0.36x', 24, 32);
      ctx.fillStyle = '#E2E8F0';
      ctx.textAlign = 'right';
      ctx.fillText(
        `${pSnap.handle} VS ${oSnap.handle} · STRATUM ${this.stratum.id}`,
        w - 24,
        32
      );
    }

    // Subtle critical low-HP peripheral vignette in active combat
    if (this.phase === 'playing' && !this.replayPlaying && this.player.hp <= 28) {
      const pulse = 0.14 + Math.sin(performance.now() * 0.008) * 0.06;
      const vig = ctx.createRadialGradient(w / 2, h / 2, h * 0.25, w / 2, h / 2, w * 0.72);
      vig.addColorStop(0, 'rgba(239, 68, 68, 0)');
      vig.addColorStop(1, `rgba(239, 68, 68, ${pulse.toFixed(3)})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.restore();
  }

  private renderParallaxSpireStructure(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    camX: number
  ): void {
    const parallax = -camX * 0.18;
    ctx.save();
    // Distant structural vertical girders of The Spire
    ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
    for (let i = -3; i <= 3; i++) {
      const gx = w * 0.5 + i * 240 + parallax;
      ctx.fillRect(gx - 18, 0, 36, h);
    }
    // Cross trusses
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let y = 80; y < h; y += 160) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  private renderArenaGeometry(ctx: CanvasRenderingContext2D): void {
    const accent = this.stratum.accentHex;

    // Main Pit Deck
    ctx.fillStyle = this.stratum.floorHex;
    ctx.fillRect(-ARENA_HALF_W - 40, 0, (ARENA_HALF_W + 40) * 2, 160);

    // Top steel trim line
    ctx.fillStyle = accent;
    ctx.fillRect(-ARENA_HALF_W, 0, ARENA_HALF_W * 2, 4);

    // Deck grid markings
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let x = -400; x <= 400; x += 80) {
      ctx.moveTo(x, 4);
      ctx.lineTo(x, 44);
    }
    ctx.stroke();

    // Center Ring Marker
    ctx.strokeStyle = `${accent}55`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-75, 2);
    ctx.lineTo(75, 2);
    ctx.stroke();

    // Elevated Flanking Platforms
    for (const px of [PLATFORM_LEFT_X, PLATFORM_RIGHT_X]) {
      ctx.fillStyle = '#1E2430';
      ctx.fillRect(px - PLATFORM_HALF_W, PLATFORM_Y, PLATFORM_HALF_W * 2, 12);
      ctx.fillStyle = accent;
      ctx.fillRect(px - PLATFORM_HALF_W, PLATFORM_Y, PLATFORM_HALF_W * 2, 3);
      // Support struts
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fillRect(px - PLATFORM_HALF_W + 12, PLATFORM_Y + 12, 8, -PLATFORM_Y - 12);
      ctx.fillRect(px + PLATFORM_HALF_W - 20, PLATFORM_Y + 12, 8, -PLATFORM_Y - 12);
    }

    // Perimeter Arena Boundary Pillars / Hazard Walls
    for (const side of [-1, 1]) {
      const wx = side * ARENA_HALF_W;
      ctx.fillStyle = '#141820';
      ctx.fillRect(side === -1 ? wx - 36 : wx, -320, 36, 320);

      if (this.stratum.hazard === 'mag_walls') {
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(side === -1 ? wx - 4 : wx, -280, 4, 280);
      } else if (this.stratum.hazard === 'laser_walls') {
        ctx.fillStyle = '#F43F5E';
        ctx.fillRect(side === -1 ? wx - 5 : wx, -260, 5, 260);
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.fillRect(side === -1 ? wx - 2 : wx, -260, 2, 260);
      }
    }

    // Steam Vent Telegraph on Stratum 2
    if (this.stratum.hazard === 'steam_vents') {
      const warning = this.hazardTimer < 0.8 || this.hazardActiveWindow > 0;
      ctx.fillStyle = warning ? '#FB923C' : '#334155';
      ctx.fillRect(-52, -3, 104, 5);
    }

    // Apex Shockwave Telegraph on Stratum 7
    if (this.stratum.hazard === 'apex_shock' && this.hazardTimer < 0.9) {
      ctx.strokeStyle = '#FBBF24';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-125, -2);
      ctx.lineTo(125, -2);
      ctx.stroke();
    }
  }

  private renderFighter(
    ctx: CanvasRenderingContext2D,
    f: ReplayActorSnapshot,
    isPlayerSide: boolean
  ): void {
    ctx.save();
    ctx.translate(f.x, f.y);

    // Ground shadow
    const shadowScale = clamp(1 - Math.abs(f.y) / 280, 0.35, 1);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(0, 2, 24 * shadowScale, 5 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Scale for squash-and-stretch + facing
    ctx.scale(f.facing * f.scaleX, f.scaleY);

    // KO topple rotation
    if (f.action === 'ko') {
      ctx.translate(0, -18);
      ctx.rotate(-Math.PI * 0.48);
      ctx.translate(0, 18);
    }

    const bodyColor = f.hitFlash
      ? '#FFFFFF'
      : f.action === 'stunned'
      ? '#94A3B8'
      : isPlayerSide
      ? '#E2E8F0'
      : '#CBD5E1';
    const accent = f.hitFlash ? '#FFFFFF' : f.accentHex;
    const lean = clamp(f.vx * 0.0007, -0.22, 0.22);

    ctx.rotate(lean);

    // Dynamic stride angles
    const stride = f.grounded ? Math.sin(f.walkCycle) * 0.55 : 0.35;
    const isStriking = f.action === 'strike';
    const isKicking = f.action === 'kick';
    const isParry = f.action === 'parry';

    // Hip & Shoulder joints
    const hipY = -36;
    const shoulderY = -66;

    // Back Leg
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = bodyColor;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-3, hipY);
    ctx.lineTo(-10 - stride * 18, -18);
    ctx.lineTo(-12 - stride * 24, -2);
    ctx.stroke();

    // Front Leg (or High Kick extension!)
    ctx.strokeStyle = f.cyberTier >= 2 ? accent : bodyColor;
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    ctx.moveTo(3, hipY);
    if (isKicking) {
      const kickExt = Math.sin(clamp(f.actionProgress * 1.4, 0, 1) * Math.PI);
      ctx.lineTo(20 + kickExt * 24, hipY - 10 - kickExt * 14);
      ctx.lineTo(34 + kickExt * 42, hipY - 12 - kickExt * 26);
    } else {
      ctx.lineTo(8 + stride * 18, -18);
      ctx.lineTo(10 + stride * 24, -2);
    }
    ctx.stroke();

    // Torso Chassis
    ctx.strokeStyle = bodyColor;
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(0, hipY);
    ctx.lineTo(2, shoulderY);
    ctx.stroke();

    // Core Reactor / Chest Plate Accent
    ctx.fillStyle = accent;
    ctx.fillRect(-3, shoulderY + 7, 10, 12);

    // Back Arm
    ctx.strokeStyle = bodyColor;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-2, shoulderY + 3);
    ctx.lineTo(-14, shoulderY + 18);
    ctx.lineTo(-6, shoulderY + 28);
    ctx.stroke();

    // Head & Visor
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.arc(3, shoulderY - 15, 11.5, 0, Math.PI * 2);
    ctx.fill();

    // Cyber Visor Eye slit
    ctx.fillStyle = accent;
    ctx.fillRect(4, shoulderY - 18, 9, 4);

    // Scars rendered visually on helmet/chassis ("Scars Over Cutscenes")
    if (f.scarsCount > 0 && !f.hitFlash) {
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-2, shoulderY - 22);
      ctx.lineTo(3, shoulderY - 13);
      if (f.scarsCount >= 3) {
        ctx.moveTo(-4, shoulderY + 12);
        ctx.lineTo(5, shoulderY + 20);
      }
      ctx.stroke();
    }

    // Overlord / Boss Crown Silhouette
    if (f.isOverlord || f.isBoss) {
      ctx.fillStyle = f.isOverlord ? '#FBBF24' : accent;
      ctx.beginPath();
      ctx.moveTo(-6, shoulderY - 26);
      ctx.lineTo(-2, shoulderY - 35);
      ctx.lineTo(3, shoulderY - 27);
      ctx.lineTo(8, shoulderY - 36);
      ctx.lineTo(11, shoulderY - 26);
      ctx.closePath();
      ctx.fill();
    }

    // Front Striking Arm + Cybernetic Gauntlet
    ctx.strokeStyle = f.cyberTier >= 1 ? accent : bodyColor;
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(4, shoulderY + 3);
    if (isStriking) {
      const punchExt = Math.sin(clamp(f.actionProgress * 1.5, 0, 1) * Math.PI);
      const reachX = 18 + punchExt * 44;
      ctx.lineTo(14 + punchExt * 16, shoulderY + 4);
      ctx.lineTo(reachX, shoulderY + 2);
      ctx.stroke();

      // Heavy Gauntlet Fist
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(reachX + 3, shoulderY + 2, 6 + f.cyberTier, 0, Math.PI * 2);
      ctx.fill();
    } else if (isParry) {
      ctx.lineTo(16, shoulderY + 12);
      ctx.lineTo(18, shoulderY - 2);
      ctx.stroke();

      // Illuminated Kinetic Parry Shield Arc
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(12, shoulderY + 8, 28, -Math.PI * 0.42, Math.PI * 0.42);
      ctx.stroke();
    } else {
      ctx.lineTo(14, shoulderY + 15);
      ctx.lineTo(20, shoulderY + 6);
      ctx.stroke();

      if (f.cyberTier >= 1) {
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(21, shoulderY + 5, 4.5 + f.cyberTier * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();

    // Subtle overhead player/boss tag in combat (kept crisp & unboxed)
    if (this.phase === 'playing' && !this.replayPlaying) {
      ctx.save();
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = isPlayerSide ? '#F59E0B' : 'rgba(226, 232, 240, 0.72)';
      ctx.fillText(isPlayerSide ? 'YOU' : f.handle, f.x, f.y - 102);
      ctx.restore();
    }
  }

  private renderParticles(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      const alpha = clamp(1 - p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3 * alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'dust') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.3 - alpha * 0.4), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'afterimage') {
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - 4, p.y - 26, 8, 48);
      } else {
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
      }
      ctx.restore();
    }
  }

  private renderCallouts(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < CALLOUT_POOL_SIZE; i++) {
      const c = this.callouts[i];
      if (!c.active) continue;
      const alpha = clamp(1 - c.life / c.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '800 18px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#0B0D11';
      ctx.strokeText(c.text, c.x, c.y);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, c.x, c.y);
      ctx.restore();
    }
  }
}
