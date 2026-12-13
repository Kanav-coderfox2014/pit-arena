import { arenaAudio } from './audio';
import {
  ARMOR_DEFINITIONS,
  DEFAULT_APPEARANCE,
  INVISIBILITY_CLOAK_DURATION,
  OVERLORD_HANDLE,
  RIG_DEFINITIONS,
  RIVAL_TEMPLATES,
  ROUND_DURATION_SECONDS,
} from './constants';
import {
  drawArticulatedFighter,
  type FighterActionKind,
  type RenderableFighterPose,
} from './fighterRenderer';
import { clamp, computeDerivedRigStats, getStratum } from './rules';
import type {
  ArmorId,
  ArmorSkinId,
  AuraId,
  BackAccessoryId,
  CustomSkinDesign,
  DerivedRigStats,
  FaceAccessoryId,
  FighterAppearance,
  FighterGender,
  GamePhase,
  HairStyleId,
  HeadAccessoryId,
  HeuristicProfile,
  HudLiveState,
  OnlineCombatInput,
  OnlineFighterSnapshot,
  OnlineMatchSnapshot,
  PetId,
  PlayerSaveData,
  PremadeSkinId,
  RigId,
  RivalFighter,
  StratumDefinition,
  TacticalRelicId,
  TutorialActionKey,
  WeaponFxId,
} from './types';

interface FighterActor {
  isPlayer: boolean;
  handle: string;
  title: string;
  rigId: RigId;
  stats: DerivedRigStats;
  chassisColor: string;
  accentHex: string;
  headgear: HeadAccessoryId;
  backGear: BackAccessoryId;
  aura: AuraId;
  armorSkin: ArmorSkinId;
  hairStyle: HairStyleId;
  faceGear: FaceAccessoryId;
  pet: PetId;
  weaponFx: WeaponFxId;
  armorId: ArmorId;
  armorBroken: boolean;
  gender: FighterGender;
  premadeSkin: PremadeSkinId;
  customSkin?: CustomSkinDesign;
  customSkinEquipped: boolean;
  cloakEquipped: boolean;
  cloakUsed: boolean;
  cloakTimer: number;
  equippedRelic: TacticalRelicId;
  relicUsed: boolean;
  relicTimer: number;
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
  dropThroughTimer: number;
  portalCooldown: number;

  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;

  action: FighterActionKind;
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

  aiDecisionTimer: number;
  aiMoveDir: -1 | 0 | 1;
  aiWantJump: boolean;
  aiWantDrop: boolean;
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

interface HealPickup {
  x: number;
  y: number;
  amount: number;
  life: number;
  maxLife: number;
}

interface ReplayFrameSnapshot {
  player: RenderableFighterPose;
  opponent: RenderableFighterPose;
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
    isLocal2P?: boolean;
  }) => void;
  onPauseToggle: () => void;
  onOnlineInput?: (matchId: string, input: OnlineCombatInput) => void;
  onTutorialAction?: (action: TutorialActionKey) => void;
}

const ARENA_HALF_W = 540;
const GRAVITY_BASE = 1650;
const PARTICLE_POOL_SIZE = 240;
const CALLOUT_POOL_SIZE = 20;
const REPLAY_BUFFER_MAX = 210;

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

  private replayFrames: ReplayFrameSnapshot[] = [];
  private replayPlaying = false;
  private replayIndex = 0;
  private replayAccum = 0;

  private camX = 0;
  private camY = -110;
  private camZoom = 1;
  private trauma = 0;
  private hitstopTimer = 0;
  private matchTimeRemaining = ROUND_DURATION_SECONDS;
  private matchElapsed = 0;
  private koFinishDelay = 0;
  private matchResolved = false;
  private animClock = 0;
  private arenaTransitionAlpha = 0.75;
  private portalFlashAlpha = 0;
  private portalFlashColor = '#38BDF8';

  private hazardTimer = 0;
  private hazardActiveWindow = 0;

  private healPickups: HealPickup[] = [];
  private healSpawnTimer = 6.5;

  private crowdWatching = 48;
  private crowdBackingChallenger = 52;
  private combatBanner: string | null = null;
  private combatBannerTimer = 0;
  private countdownTimer = 0;
  private lastCountdownStep = 4;

  private heldKeys = new Set<string>();
  private jumpBufferTimer = 0;
  private strikeBufferTimer = 0;
  private kickBufferTimer = 0;
  private dashBufferTimer = 0;
  private parryBufferTimer = 0;
  private prevJumpHeld = false;

  private p2JumpBufferTimer = 0;
  private p2StrikeBufferTimer = 0;
  private p2KickBufferTimer = 0;
  private p2DashBufferTimer = 0;
  private p2ParryBufferTimer = 0;
  private p2PrevJumpHeld = false;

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
  private lastTitleRenderAt = 0;

  private onlineMode = false;
  private tutorialMode = false;
  private local2pMode = false;
  private preferredGender: FighterGender = 'boy';
  private onlineMatchId: string | null = null;
  private onlineYouPlayerId: string | null = null;
  private onlineLastEventSeq = 0;
  private onlineInputSendAccum = 0;
  private onlinePrevInputKey = '';
  private onlinePendingEdges = {
    jumpPressed: false,
    dropPressed: false,
    strikePressed: false,
    kickPressed: false,
    dashPressed: false,
    parryPressed: false,
    cloakPressed: false,
  };
  private onlinePendingResult: {
    won: boolean;
    durationSec: number;
    koMethod: 'strike' | 'kick' | 'hazard' | 'parry_counter' | 'timeout';
  } | null = null;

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
    window.addEventListener('orientationchange', this.updateCanvasSize);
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
    window.removeEventListener('orientationchange', this.updateCanvasSize);
    this.resizeObserver?.disconnect();
  }

  private updateCanvasSize = (): void => {
    // Use clientWidth/clientHeight first because CSS rotate(90deg) swaps getBoundingClientRect() axes
    const layoutW = this.canvas.clientWidth;
    const layoutH = this.canvas.clientHeight;
    const rect = layoutW && layoutH ? null : this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.viewWidth = Math.max(320, Math.round(layoutW || rect?.width || window.innerWidth));
    this.viewHeight = Math.max(240, Math.round(layoutH || rect?.height || window.innerHeight));
    this.canvas.width = Math.round(this.viewWidth * this.dpr);
    this.canvas.height = Math.round(this.viewHeight * this.dpr);
    this.cachedBgGrad = null;
    this.needsFrozenRender = true;
  };

  public forceResize(): void {
    this.updateCanvasSize();
  }

  public setSuspendedForModal(suspended: boolean): void {
    this.suspendedForModal = suspended;
    if (suspended && this.needsFrozenRender) {
      this.render();
      this.needsFrozenRender = false;
    }
  }

  public updatePlayerAppearance(appearance: FighterAppearance): void {
    if (!this.player || !this.player.isPlayer) return;
    this.player.chassisColor = appearance.chassisColor;
    this.player.accentHex = appearance.accentColor;
    this.player.headgear = appearance.headgear;
    this.player.backGear = appearance.backGear;
    this.player.aura = appearance.aura;
    this.player.armorSkin = appearance.armorSkin ?? 'none';
    this.player.hairStyle = appearance.hairStyle ?? 'none';
    this.player.faceGear = appearance.faceGear ?? 'none';
    this.player.pet = appearance.pet ?? 'none';
    this.player.weaponFx = appearance.weaponFx ?? 'none';
    this.needsFrozenRender = true;
  }

  public updatePlayerSkinProfile(profile: {
    gender: FighterGender;
    premadeSkin: PremadeSkinId;
    customSkin?: CustomSkinDesign;
    customSkinEquipped: boolean;
  }): void {
    this.preferredGender = profile.gender;
    if (this.phase === 'title') {
      if (this.player) this.player.gender = profile.gender;
      if (this.opponent) this.opponent.gender = profile.gender;
      this.needsFrozenRender = true;
      return;
    }
    if (!this.player || !this.player.isPlayer) return;
    this.player.gender = profile.gender;
    this.player.premadeSkin = profile.premadeSkin;
    this.player.customSkin = profile.customSkin;
    this.player.customSkinEquipped = profile.customSkinEquipped;
    this.needsFrozenRender = true;
  }

  public updatePlayerCloak(cloakEquipped: boolean): void {
    if (!this.player || !this.player.isPlayer) return;
    this.player.cloakEquipped = cloakEquipped;
    if (cloakEquipped) {
      this.player.equippedRelic = 'cloak';
    } else if (this.player.equippedRelic === 'cloak') {
      this.player.equippedRelic = 'none';
    }
    this.needsFrozenRender = true;
    this.emitHud();
  }

  public updatePlayerRelic(relicId: TacticalRelicId): void {
    if (!this.player || !this.player.isPlayer) return;
    this.player.equippedRelic = relicId;
    this.player.cloakEquipped = relicId === 'cloak';
    this.needsFrozenRender = true;
    this.emitHud();
  }

  public updatePlayerArmor(armorId: ArmorId): void {
    if (!this.player || !this.player.isPlayer) return;
    const prevMax = this.player.maxHp;
    this.player.armorId = armorId;
    const nextStats = computeDerivedRigStats(
      this.player.rigId,
      { centerOfGravity: 50, limbMass: 50, dashImpulse: 50 },
      this.stratum.id,
      armorId
    );
    this.player.maxHp = nextStats.maxHp;
    const delta = nextStats.maxHp - prevMax;
    this.player.hp = clamp(this.player.hp + delta, 1, nextStats.maxHp);
    this.player.armorBroken = false;
    this.needsFrozenRender = true;
    this.emitHud();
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
    this.p2JumpBufferTimer = 0;
    this.p2StrikeBufferTimer = 0;
    this.p2KickBufferTimer = 0;
    this.p2DashBufferTimer = 0;
    this.p2ParryBufferTimer = 0;
    this.p2PrevJumpHeld = false;
  }

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private isCountdownLocked(): boolean {
    if (this.countdownTimer > 0) return true;
    if (
      this.onlineMode &&
      (this.combatBanner === '3' || this.combatBanner === '2' || this.combatBanner === '1')
    ) {
      return true;
    }
    return false;
  }

  private handleMouseDown = (e: MouseEvent): void => {
    if (
      this.phase !== 'playing' ||
      this.replayPlaying ||
      this.isCountdownLocked() ||
      this.local2pMode
    ) {
      return;
    }
    if (this.onlineMode) {
      if (e.button === 0) {
        this.onlinePendingEdges.strikePressed = true;
        this.flushOnlineInput(true);
      } else if (e.button === 2) {
        this.onlinePendingEdges.kickPressed = true;
        this.flushOnlineInput(true);
      }
      return;
    }
    if (e.button === 0) {
      this.strikeBufferTimer = 0.14;
    } else if (e.button === 2) {
      this.kickBufferTimer = 0.14;
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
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

      if (this.isCountdownLocked()) {
        if (
          e.code === 'Space' ||
          e.code === 'ArrowUp' ||
          e.code === 'ArrowDown' ||
          e.code === 'Enter'
        ) {
          e.preventDefault();
        }
        return;
      }

      if (this.onlineMode) {
        if (!e.repeat) {
          if (e.code === 'KeyW' || e.code === 'ArrowUp') {
            this.onlinePendingEdges.jumpPressed = true;
          } else if (e.code === 'KeyS' || e.code === 'ArrowDown') {
            this.onlinePendingEdges.dropPressed = true;
          } else if (e.code === 'KeyJ' || e.code === 'KeyZ') {
            this.onlinePendingEdges.strikePressed = true;
          } else if (e.code === 'KeyK' || e.code === 'KeyX') {
            this.onlinePendingEdges.kickPressed = true;
          } else if (e.code === 'KeyL' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
            this.onlinePendingEdges.dashPressed = true;
          } else if (e.code === 'KeyE') {
            this.onlinePendingEdges.cloakPressed = true;
          } else if (e.code === 'Space') {
            e.preventDefault();
            this.onlinePendingEdges.parryPressed = true;
          }
        }
        this.heldKeys.add(e.code);
        this.flushOnlineInput(true);
        return;
      }

      if (this.local2pMode) {
        if (
          e.code === 'ArrowUp' ||
          e.code === 'ArrowDown' ||
          e.code === 'ArrowLeft' ||
          e.code === 'ArrowRight' ||
          e.code === 'Space' ||
          e.code === 'Enter'
        ) {
          e.preventDefault();
        }
        if (!e.repeat) {
          // Player 1 (Left): A/D move, W jump, S drop, F strike, G kick, H/ShiftLeft dash, Space parry, E relic
          if (e.code === 'KeyW') {
            this.jumpBufferTimer = 0.14;
          } else if (e.code === 'KeyS') {
            if (this.player && this.player.y < -5 && this.player.grounded) {
              this.player.dropThroughTimer = 0.22;
              this.player.grounded = false;
              this.player.y += 4;
            }
          } else if (e.code === 'KeyF') {
            this.strikeBufferTimer = 0.14;
          } else if (e.code === 'KeyG') {
            this.kickBufferTimer = 0.14;
          } else if (e.code === 'KeyH' || e.code === 'ShiftLeft') {
            this.dashBufferTimer = 0.14;
          } else if (e.code === 'Space') {
            this.parryBufferTimer = 0.14;
          } else if (e.code === 'KeyE') {
            this.tryActivateRelic(this.player, this.opponent);
          }

          // Player 2 (Right): ArrowLeft/Right move, ArrowUp jump, ArrowDown drop,
          // J/Comma/Numpad1 strike, K/Period/Numpad2 kick, L/ShiftRight/Numpad3 dash,
          // Enter/Slash/Numpad0 parry, I/Backslash/NumpadDecimal relic
          if (e.code === 'ArrowUp') {
            this.p2JumpBufferTimer = 0.14;
          } else if (e.code === 'ArrowDown') {
            if (this.opponent && this.opponent.y < -5 && this.opponent.grounded) {
              this.opponent.dropThroughTimer = 0.22;
              this.opponent.grounded = false;
              this.opponent.y += 4;
            }
          } else if (e.code === 'KeyJ' || e.code === 'Comma' || e.code === 'Numpad1') {
            this.p2StrikeBufferTimer = 0.14;
          } else if (e.code === 'KeyK' || e.code === 'Period' || e.code === 'Numpad2') {
            this.p2KickBufferTimer = 0.14;
          } else if (
            e.code === 'KeyL' ||
            e.code === 'ShiftRight' ||
            e.code === 'Numpad3'
          ) {
            this.p2DashBufferTimer = 0.14;
          } else if (e.code === 'Enter' || e.code === 'Slash' || e.code === 'Numpad0') {
            this.p2ParryBufferTimer = 0.14;
          } else if (
            e.code === 'KeyI' ||
            e.code === 'Backslash' ||
            e.code === 'NumpadDecimal'
          ) {
            this.tryActivateRelic(this.opponent, this.player);
          }
        }
        this.heldKeys.add(e.code);
        return;
      }

      if (!e.repeat) {
        if (e.code === 'KeyW' || e.code === 'ArrowUp') {
          this.jumpBufferTimer = 0.14;
        } else if (e.code === 'KeyS' || e.code === 'ArrowDown') {
          if (this.player && this.player.y < -5 && this.player.grounded) {
            this.player.dropThroughTimer = 0.22;
            this.player.grounded = false;
            this.player.y += 4;
            if (this.tutorialMode) this.callbacks.onTutorialAction?.('drop');
          }
        } else if (e.code === 'KeyJ' || e.code === 'KeyZ') {
          this.strikeBufferTimer = 0.14;
        } else if (e.code === 'KeyK' || e.code === 'KeyX') {
          this.kickBufferTimer = 0.14;
        } else if (e.code === 'KeyL' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
          this.dashBufferTimer = 0.14;
        } else if (e.code === 'KeyE') {
          this.tryActivateRelic(this.player, this.opponent);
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
    if (this.onlineMode && this.phase === 'playing') {
      this.flushOnlineInput(false);
    }
  };

  public setVirtualHold(control: 'left' | 'right' | 'jump', pressed: boolean): void {
    const code = control === 'left' ? 'KeyA' : control === 'right' ? 'KeyD' : 'KeyW';
    if (this.isCountdownLocked()) {
      this.heldKeys.delete(code);
      return;
    }
    const wasPressed = this.heldKeys.has(code);
    if (pressed) {
      this.heldKeys.add(code);
      if (control === 'jump' && !wasPressed) {
        this.triggerVirtualAction('jump');
        return;
      }
    } else {
      this.heldKeys.delete(code);
    }
    if (this.onlineMode && this.phase === 'playing') {
      this.flushOnlineInput(true);
    }
  }

  public triggerVirtualAction(
    action: 'jump' | 'drop' | 'strike' | 'kick' | 'dash' | 'parry' | 'cloak'
  ): void {
    if (this.phase !== 'playing' || this.replayPlaying || this.isCountdownLocked()) return;
    if (this.onlineMode) {
      if (action === 'jump') this.onlinePendingEdges.jumpPressed = true;
      else if (action === 'drop') this.onlinePendingEdges.dropPressed = true;
      else if (action === 'strike') this.onlinePendingEdges.strikePressed = true;
      else if (action === 'kick') this.onlinePendingEdges.kickPressed = true;
      else if (action === 'dash') this.onlinePendingEdges.dashPressed = true;
      else if (action === 'parry') this.onlinePendingEdges.parryPressed = true;
      else if (action === 'cloak') this.onlinePendingEdges.cloakPressed = true;
      this.flushOnlineInput(true);
      return;
    }

    if (action === 'jump') {
      this.jumpBufferTimer = 0.14;
    } else if (action === 'drop') {
      if (this.player && this.player.y < -5 && this.player.grounded) {
        this.player.dropThroughTimer = 0.22;
        this.player.grounded = false;
        this.player.y += 4;
      }
    } else if (action === 'strike') {
      this.strikeBufferTimer = 0.14;
    } else if (action === 'kick') {
      this.kickBufferTimer = 0.14;
    } else if (action === 'dash') {
      this.dashBufferTimer = 0.14;
    } else if (action === 'parry') {
      this.parryBufferTimer = 0.14;
    } else if (action === 'cloak') {
      this.tryActivateRelic(this.player, this.opponent);
    }
  }

  public setPhase(phase: GamePhase): void {
    this.phase = phase;
    this.needsFrozenRender = true;
    if (phase === 'playing') {
      this.replayPlaying = false;
      this.clearInputs();
    }
    if (phase === 'title') {
      this.onlineMode = false;
      this.tutorialMode = false;
      this.local2pMode = false;
      this.onlineMatchId = null;
      this.onlinePendingResult = null;
      this.replayPlaying = false;
      this.initExhibitionDuel();
    }
  }

  public initExhibitionDuel(stratumId = 1, gender?: FighterGender): void {
    this.onlineMode = false;
    this.local2pMode = false;
    this.onlineMatchId = null;
    if (gender) {
      this.preferredGender = gender;
    }
    this.stratum = getStratum(stratumId);
    const leftTemplate = RIVAL_TEMPLATES[0];
    const rightTemplate = RIVAL_TEMPLATES[2];
    this.player = this.createActor({
      isPlayer: false,
      handle: leftTemplate.handle,
      title: leftTemplate.title,
      rigId: leftTemplate.rigId,
      gender: this.preferredGender,
      tuning: leftTemplate.tuning,
      appearance: leftTemplate.appearance ?? DEFAULT_APPEARANCE,
      cyberTier: 1,
      scarsCount: 2,
      isBoss: false,
      isOverlord: false,
      x: -220,
      facing: 1,
      hpRatio: 1,
      heuristic: leftTemplate.heuristic,
    });
    this.opponent = this.createActor({
      isPlayer: false,
      handle: rightTemplate.handle,
      title: rightTemplate.title,
      rigId: rightTemplate.rigId,
      gender: this.preferredGender,
      tuning: rightTemplate.tuning,
      appearance: rightTemplate.appearance ?? DEFAULT_APPEARANCE,
      cyberTier: 2,
      scarsCount: 3,
      isBoss: false,
      isOverlord: false,
      x: 220,
      facing: -1,
      hpRatio: 1,
      heuristic: rightTemplate.heuristic,
    });
    this.clearParticles();
    this.camX = 0;
    this.camY = -110;
    this.camZoom = 0.94;
    this.trauma = 0;
    this.hitstopTimer = 0;
    this.needsFrozenRender = true;
  }

  public startMatch(save: PlayerSaveData, rival: RivalFighter): void {
    this.onlineMode = false;
    this.tutorialMode = false;
    this.local2pMode = false;
    this.preferredGender = save.gender === 'girl' ? 'girl' : 'boy';
    this.onlineMatchId = null;
    this.onlinePendingResult = null;
    const matchStratumId =
      rival.isOnlineHuman || rival.isDisguisedOnlineBot || rival.isFriendChallenge
        ? rival.stratumId
        : save.currentStratum;
    this.stratum = getStratum(matchStratumId);
    this.phase = 'playing';
    this.replayPlaying = false;
    this.replayFrames = [];
    this.matchTimeRemaining = ROUND_DURATION_SECONDS;
    this.matchElapsed = 0;
    this.koFinishDelay = 0;
    this.matchResolved = false;
    this.hazardTimer = 2.8;
    this.hazardActiveWindow = 0;
    this.healPickups = [];
    this.healSpawnTimer = 6.0;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.arenaTransitionAlpha = 0.85;
    this.portalFlashAlpha = 0;
    this.lastHudKey = '';
    this.clearInputs();
    this.clearParticles();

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
      armorId: save.armorId ?? 'none',
      gender: save.gender ?? 'boy',
      premadeSkin: save.premadeSkin ?? 'none',
      customSkin: save.customSkin,
      customSkinEquipped: Boolean(save.customSkinEquipped),
      equippedRelic:
        save.equippedRelic && save.equippedRelic !== 'none'
          ? save.equippedRelic
          : save.hasInvisibilityCloak && save.cloakEquipped
          ? 'cloak'
          : 'none',
      cloakEquipped: Boolean(
        save.equippedRelic === 'cloak' || (save.hasInvisibilityCloak && save.cloakEquipped)
      ),
      tuning: save.tuning,
      appearance: save.appearance ?? DEFAULT_APPEARANCE,
      cyberTier: save.lineage.cyberLimbTier,
      scarsCount: save.lineage.scarsCount,
      isBoss: false,
      isOverlord: save.spireRank === 1,
      x: -265,
      facing: 1,
      hpRatio: save.carriedHpRatio,
      heuristic: save.heuristic,
    });

    const rivalAppearance: FighterAppearance = rival.appearance ?? {
      chassisColor: '#CBD5E1',
      accentColor: rival.accentColor,
      headgear: rival.isBoss ? 'spire_crown' : 'none',
      backGear: rival.isBoss ? 'spiked_mantle' : 'none',
      aura: 'none',
    };

    this.opponent = this.createActor({
      isPlayer: false,
      handle: rival.handle,
      title: rival.title,
      rigId: rival.rigId,
      armorId: rival.armorId ?? 'none',
      gender: rival.gender ?? 'boy',
      premadeSkin: rival.premadeSkin ?? 'none',
      customSkin: rival.customSkin,
      customSkinEquipped: Boolean(rival.customSkinEquipped),
      tuning: rival.tuning,
      appearance: rivalAppearance,
      cyberTier: rival.cyberLimbTier,
      scarsCount: rival.scarsCount,
      isBoss: Boolean(rival.isBoss),
      isOverlord: rival.handle === OVERLORD_HANDLE,
      x: 265,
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
    this.countdownTimer = 3.0;
    this.lastCountdownStep = 3;
    this.showBanner('3', 1.15);
    arenaAudio.playCountdownBeep(3);
    this.emitHud();
  }

  public startLocal2PMatch(save: PlayerSaveData): void {
    this.onlineMode = false;
    this.tutorialMode = false;
    this.local2pMode = true;
    this.preferredGender = save.gender === 'girl' ? 'girl' : 'boy';
    this.onlineMatchId = null;
    this.onlinePendingResult = null;
    this.stratum = getStratum(save.currentStratum || 1);
    this.phase = 'playing';
    this.replayPlaying = false;
    this.replayFrames = [];
    this.matchTimeRemaining = ROUND_DURATION_SECONDS;
    this.matchElapsed = 0;
    this.koFinishDelay = 0;
    this.matchResolved = false;
    this.hazardTimer = 2.8;
    this.hazardActiveWindow = 0;
    this.healPickups = [];
    this.healSpawnTimer = 6.0;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.arenaTransitionAlpha = 0.85;
    this.portalFlashAlpha = 0;
    this.lastHudKey = '';
    this.clearInputs();
    this.clearParticles();

    const p1Appearance = save.appearance ?? DEFAULT_APPEARANCE;
    const p1Relic: TacticalRelicId =
      save.equippedRelic && save.equippedRelic !== 'none'
        ? save.equippedRelic
        : save.hasInvisibilityCloak && save.cloakEquipped
        ? 'cloak'
        : 'none';

    this.player = this.createActor({
      isPlayer: true,
      handle: save.handle,
      title: `P1 · ${RIG_DEFINITIONS[save.rigId].name}`,
      rigId: save.rigId,
      armorId: save.armorId ?? 'none',
      gender: save.gender ?? 'boy',
      premadeSkin: save.premadeSkin ?? 'none',
      customSkin: save.customSkin,
      customSkinEquipped: Boolean(save.customSkinEquipped),
      equippedRelic: p1Relic,
      cloakEquipped: p1Relic === 'cloak',
      tuning: save.tuning,
      appearance: p1Appearance,
      cyberTier: save.lineage.cyberLimbTier,
      scarsCount: save.lineage.scarsCount,
      isBoss: false,
      isOverlord: false,
      x: -265,
      facing: 1,
      hpRatio: 1,
      heuristic: save.heuristic,
    });

    const p2Accent =
      p1Appearance.accentColor.toUpperCase() === '#38BDF8' ? '#F43F5E' : '#38BDF8';
    const p2Chassis =
      p1Appearance.chassisColor.toUpperCase() === '#475569' ? '#E2E8F0' : '#475569';

    this.opponent = this.createActor({
      isPlayer: false,
      handle: 'PLAYER 2',
      title: `P2 · ${RIG_DEFINITIONS[save.rigId].name}`,
      rigId: save.rigId,
      armorId: save.armorId ?? 'none',
      gender: save.gender ?? 'boy',
      equippedRelic: p1Relic,
      cloakEquipped: p1Relic === 'cloak',
      tuning: save.tuning,
      appearance: {
        chassisColor: p2Chassis,
        accentColor: p2Accent,
        headgear: p1Appearance.headgear,
        backGear: p1Appearance.backGear,
        aura: p1Appearance.aura,
        armorSkin: p1Appearance.armorSkin,
        hairStyle: p1Appearance.hairStyle,
        faceGear: p1Appearance.faceGear,
        pet: p1Appearance.pet,
        weaponFx: p1Appearance.weaponFx,
      },
      cyberTier: save.lineage.cyberLimbTier,
      scarsCount: 0,
      isBoss: false,
      isOverlord: false,
      x: 265,
      facing: -1,
      hpRatio: 1,
      heuristic: save.heuristic,
    });

    this.crowdWatching = 2;
    this.crowdBackingChallenger = 50;
    this.countdownTimer = 3.0;
    this.lastCountdownStep = 3;
    this.showBanner('3', 1.15);
    arenaAudio.playCountdownBeep(3);
    this.emitHud();
  }

  public startTutorialMatch(save: PlayerSaveData): void {
    this.onlineMode = false;
    this.tutorialMode = true;
    this.local2pMode = false;
    const matchedGender: FighterGender = save.gender === 'girl' ? 'girl' : 'boy';
    this.preferredGender = matchedGender;
    this.onlineMatchId = null;
    this.onlinePendingResult = null;
    this.stratum = getStratum(1);
    this.phase = 'playing';
    this.replayPlaying = false;
    this.replayFrames = [];
    this.matchTimeRemaining = 180;
    this.matchElapsed = 0;
    this.koFinishDelay = 0;
    this.matchResolved = false;
    this.hazardTimer = 99;
    this.hazardActiveWindow = 0;
    this.healPickups = [];
    this.healSpawnTimer = 4.0;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.arenaTransitionAlpha = 0.85;
    this.portalFlashAlpha = 0;
    this.lastHudKey = '';
    this.countdownTimer = 0;
    this.clearInputs();
    this.clearParticles();

    this.player = this.createActor({
      isPlayer: true,
      handle: save.handle,
      title: 'Spire Initiate',
      rigId: save.rigId,
      armorId: save.armorId ?? 'none',
      gender: matchedGender,
      premadeSkin: save.premadeSkin ?? 'none',
      customSkin: save.customSkin,
      customSkinEquipped: Boolean(save.customSkinEquipped),
      equippedRelic: save.equippedRelic ?? 'none',
      cloakEquipped: Boolean(save.cloakEquipped),
      tuning: save.tuning,
      appearance: save.appearance ?? DEFAULT_APPEARANCE,
      cyberTier: save.lineage.cyberLimbTier,
      scarsCount: 0,
      isBoss: false,
      isOverlord: false,
      x: -200,
      facing: 1,
      hpRatio: 1,
      heuristic: save.heuristic,
    });

    this.opponent = this.createActor({
      isPlayer: false,
      handle: '@TRAINER_AI',
      title: 'AI Combat Coach',
      rigId: 'striker',
      armorId: 'none',
      gender: matchedGender,
      tuning: { centerOfGravity: 45, limbMass: 25, dashImpulse: 45 },
      appearance: {
        chassisColor: '#CBD5E1',
        accentColor: '#38BDF8',
        headgear: 'halo_ring',
        backGear: 'none',
        aura: 'arc_static',
      },
      cyberTier: 1,
      scarsCount: 0,
      isBoss: false,
      isOverlord: false,
      x: 185,
      facing: -1,
      hpRatio: 1,
      heuristic: {
        aggression: 0.25,
        jumpRate: 0.12,
        kickRatio: 0.25,
        parryReflex: 0.05,
        dashFrequency: 0.15,
        matchesSampled: 1,
      },
    });

    this.crowdWatching = 1;
    this.crowdBackingChallenger = 100;
    this.showBanner('AI TRAINING', 1.3);
    arenaAudio.playBell();
    this.emitHud();
  }

  public startOnlineMatch(youPlayerId: string, initialState: OnlineMatchSnapshot): void {
    this.onlineMode = true;
    this.local2pMode = false;
    this.onlineMatchId = initialState.matchId;
    this.onlineYouPlayerId = youPlayerId;
    this.onlineLastEventSeq = 0;
    this.onlinePendingResult = null;
    this.onlinePrevInputKey = '';
    this.onlineInputSendAccum = 0;
    this.onlinePendingEdges = {
      jumpPressed: false,
      dropPressed: false,
      strikePressed: false,
      kickPressed: false,
      dashPressed: false,
      parryPressed: false,
      cloakPressed: false,
    };

    this.stratum = getStratum(initialState.stratumId);
    this.phase = 'playing';
    this.replayPlaying = false;
    this.replayFrames = [];
    this.matchTimeRemaining = initialState.timeRemaining;
    this.matchElapsed = 0;
    this.koFinishDelay = 0;
    this.matchResolved = false;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.arenaTransitionAlpha = 0.85;
    this.portalFlashAlpha = 0;
    this.lastHudKey = '';
    this.clearInputs();
    this.clearParticles();

    const youSnap =
      initialState.fighters.find((f) => f.playerId === youPlayerId) ??
      initialState.fighters[0];
    const oppSnap =
      initialState.fighters.find((f) => f.playerId !== youPlayerId) ??
      initialState.fighters[1];

    this.player = this.createActor({
      isPlayer: true,
      handle: youSnap.handle,
      title: youSnap.title,
      rigId: youSnap.rigId,
      armorId: youSnap.armorId,
      gender: youSnap.gender ?? 'boy',
      premadeSkin: youSnap.premadeSkin ?? 'none',
      customSkin: youSnap.customSkin,
      customSkinEquipped: Boolean(youSnap.customSkinEquipped),
      equippedRelic:
        youSnap.equippedRelic && youSnap.equippedRelic !== 'none'
          ? youSnap.equippedRelic
          : youSnap.hasCloak
          ? 'cloak'
          : 'none',
      cloakEquipped: Boolean(youSnap.hasCloak || youSnap.equippedRelic === 'cloak'),
      tuning: { centerOfGravity: 50, limbMass: 50, dashImpulse: 50 },
      appearance: youSnap.appearance,
      cyberTier: youSnap.cyberTier,
      scarsCount: youSnap.scarsCount,
      isBoss: false,
      isOverlord: youSnap.spireRank === 1,
      x: youSnap.x,
      facing: youSnap.facing,
      hpRatio: 1,
      heuristic: {
        aggression: 0.5,
        jumpRate: 0.3,
        kickRatio: 0.4,
        parryReflex: 0.3,
        dashFrequency: 0.4,
        matchesSampled: 1,
      },
    });
    this.opponent = this.createActor({
      isPlayer: false,
      handle: oppSnap.handle,
      title: oppSnap.title,
      rigId: oppSnap.rigId,
      armorId: oppSnap.armorId,
      gender: oppSnap.gender ?? 'boy',
      premadeSkin: oppSnap.premadeSkin ?? 'none',
      customSkin: oppSnap.customSkin,
      customSkinEquipped: Boolean(oppSnap.customSkinEquipped),
      equippedRelic:
        oppSnap.equippedRelic && oppSnap.equippedRelic !== 'none'
          ? oppSnap.equippedRelic
          : oppSnap.hasCloak
          ? 'cloak'
          : 'none',
      cloakEquipped: Boolean(oppSnap.hasCloak || oppSnap.equippedRelic === 'cloak'),
      tuning: { centerOfGravity: 50, limbMass: 50, dashImpulse: 50 },
      appearance: oppSnap.appearance,
      cyberTier: oppSnap.cyberTier,
      scarsCount: oppSnap.scarsCount,
      isBoss: false,
      isOverlord: oppSnap.spireRank === 1,
      x: oppSnap.x,
      facing: oppSnap.facing,
      hpRatio: 1,
      heuristic: {
        aggression: 0.5,
        jumpRate: 0.3,
        kickRatio: 0.4,
        parryReflex: 0.3,
        dashFrequency: 0.4,
        matchesSampled: 1,
      },
    });

    this.crowdWatching = 84 + initialState.stratumId * 42;
    this.crowdBackingChallenger = 50;
    this.countdownTimer = 0;
    this.applyOnlineSnapshot(initialState);
    if (!initialState.banner) {
      this.showBanner('3', 1.15);
    }
    arenaAudio.playCountdownBeep(3);
    this.emitHud();
  }

  public applyOnlineSnapshot(snap: OnlineMatchSnapshot): void {
    if (!this.onlineMode || snap.matchId !== this.onlineMatchId) return;

    const youSnap =
      snap.fighters.find((f) => f.playerId === this.onlineYouPlayerId) ??
      snap.fighters[0];
    const oppSnap =
      snap.fighters.find((f) => f.playerId !== this.onlineYouPlayerId) ??
      snap.fighters[1];

    const syncActor = (actor: FighterActor, s: OnlineFighterSnapshot) => {
      actor.x = s.x;
      actor.y = s.y;
      actor.vx = s.vx;
      actor.vy = s.vy;
      actor.facing = s.facing;
      actor.grounded = s.grounded;
      actor.action = s.action;
      actor.actionDuration = 1;
      actor.actionTimer = s.actionProgress;
      if (s.hitFlash) actor.hitFlashTimer = 0.06;
      actor.scaleX = s.scaleX;
      actor.scaleY = s.scaleY;
      actor.walkCycle = s.walkCycle;
      actor.hp = s.hp;
      actor.maxHp = s.maxHp;
      actor.stamina = s.stamina;
      actor.armorId = s.armorId;
      actor.armorBroken = s.armorBroken;
      actor.comboHits = s.comboHits;
      actor.damageDealt = s.damageDealt;
      actor.parriesLanded = s.parriesLanded;
      actor.cloakTimer = s.stealthActive ? (s.cloakRemaining ?? INVISIBILITY_CLOAK_DURATION) : 0;
      actor.cloakUsed = Boolean(s.cloakUsed);
      if (s.hasCloak !== undefined) actor.cloakEquipped = s.hasCloak;
      if (s.equippedRelic !== undefined) actor.equippedRelic = s.equippedRelic;
      actor.relicUsed = Boolean(s.relicUsed ?? s.cloakUsed);
      actor.relicTimer = s.relicRemaining ?? actor.cloakTimer;
    };

    syncActor(this.player, youSnap);
    syncActor(this.opponent, oppSnap);
    this.healPickups = snap.heals.map((h) => ({ ...h }));
    this.matchTimeRemaining = snap.timeRemaining;
    if (snap.banner !== null) {
      this.combatBanner = snap.banner;
      this.combatBannerTimer = snap.banner === 'GO!' ? 0.85 : 1.15;
    }

    for (const ev of snap.events) {
      if (ev.seq <= this.onlineLastEventSeq) continue;
      this.onlineLastEventSeq = ev.seq;

      if (ev.kind === 'countdown') {
        const step = Number(ev.text) === 1 ? 1 : Number(ev.text) === 2 ? 2 : 3;
        arenaAudio.playCountdownBeep(step);
      } else if (ev.kind === 'go') {
        arenaAudio.playBell();
      } else if (ev.kind === 'hit' || ev.kind === 'heavy_hit') {
        const heavy = ev.kind === 'heavy_hit';
        this.spawnBurst(ev.x, ev.y + 44, heavy ? 18 : 10, ev.color ?? '#F59E0B', 'spark');
        if (heavy) this.spawnRing(ev.x, ev.y + 44, '#F59E0B');
        if (ev.text) this.spawnCallout(ev.x, ev.y, ev.text, ev.color ?? '#F1F5F9');
        this.trauma = Math.min(1, this.trauma + (heavy ? 0.42 : 0.2));
        this.hitstopTimer = heavy ? 0.05 : 0.028;
        arenaAudio.playHit(heavy);
      } else if (ev.kind === 'parry') {
        this.spawnBurst(ev.x, ev.y, 20, '#38BDF8', 'spark');
        this.spawnRing(ev.x, ev.y, '#38BDF8');
        if (ev.text) this.spawnCallout(ev.x, ev.y - 50, ev.text, '#38BDF8');
        this.trauma = Math.min(1, this.trauma + 0.5);
        this.hitstopTimer = 0.065;
        arenaAudio.playParry();
      } else if (ev.kind === 'armor_break') {
        this.spawnBurst(ev.x, ev.y, 18, ev.color ?? '#F59E0B', 'spark');
        this.spawnRing(ev.x, ev.y, ev.color ?? '#F59E0B');
        this.spawnCallout(ev.x, ev.y - 60, ev.text ?? 'ARMOR BROKEN!', ev.color ?? '#F59E0B');
        this.trauma = Math.min(1, this.trauma + 0.35);
        arenaAudio.playArmorBreak();
      } else if (ev.kind === 'heal') {
        this.spawnBurst(ev.x, ev.y, 10, '#34D399', 'spark');
        this.spawnRing(ev.x, ev.y, '#10B981');
        if (ev.text) this.spawnCallout(ev.x, ev.y, ev.text, '#34D399');
        arenaAudio.playHeal();
      } else if (ev.kind === 'portal') {
        this.spawnRing(ev.x, ev.y, ev.color ?? '#38BDF8');
        this.spawnBurst(ev.x, ev.y, 12, ev.color ?? '#38BDF8', 'spark');
        this.spawnCallout(ev.x, ev.y - 52, ev.text ?? 'WARP!', ev.color ?? '#38BDF8');
        arenaAudio.playPortal();
      } else if (ev.kind === 'jump') {
        this.spawnDustBurst(ev.x, ev.y, 5);
        arenaAudio.playJump();
      } else if (ev.kind === 'dash') {
        this.spawnBurst(ev.x, ev.y, 7, ev.color ?? '#F59E0B', 'afterimage');
        arenaAudio.playDash();
      } else if (ev.kind === 'whoosh') {
        arenaAudio.playWhoosh(ev.text === 'heavy');
      } else if (ev.kind === 'laser') {
        this.spawnBurst(ev.x, ev.y + 40, 14, '#F43F5E', 'spark');
        this.spawnCallout(ev.x, ev.y, ev.text ?? 'LASER -9', '#F43F5E');
        arenaAudio.playHit(true);
      } else if (ev.kind === 'cloak' || ev.kind === 'relic') {
        const col = ev.color ?? '#34D399';
        this.spawnRing(ev.x, ev.y, col);
        this.spawnBurst(ev.x, ev.y, 18, col, 'spark');
        if (ev.text) this.spawnCallout(ev.x, ev.y - 56, ev.text, col);
        if (ev.kind === 'cloak') arenaAudio.playPortal();
        else arenaAudio.playHeal();
      } else if (ev.kind === 'ko') {
        this.spawnBurst(ev.x, ev.y, 28, '#EF4444', 'spark');
        this.spawnRing(ev.x, ev.y, '#F59E0B');
        this.showBanner('KNOCKOUT', 1.2);
        this.trauma = 0.85;
        arenaAudio.playKO(ev.targetPlayerId === this.onlineYouPlayerId);
      }
    }

    this.emitHud();
  }

  public finishOnlineMatch(result: {
    won: boolean;
    durationSec: number;
    koMethod: 'strike' | 'kick' | 'hazard' | 'parry_counter' | 'timeout';
    fighters: [OnlineFighterSnapshot, OnlineFighterSnapshot];
  }): void {
    if (!this.onlineMode || this.matchResolved) return;
    const youSnap =
      result.fighters.find((f) => f.playerId === this.onlineYouPlayerId) ??
      result.fighters[0];
    this.player.hp = youSnap.hp;
    this.player.maxHp = youSnap.maxHp;
    this.player.damageDealt = youSnap.damageDealt;
    this.player.parriesLanded = youSnap.parriesLanded;
    this.onlinePendingResult = {
      won: result.won,
      durationSec: result.durationSec,
      koMethod: result.koMethod,
    };
    this.koFinishDelay = 0.45;
  }

  private flushOnlineInput(force: boolean): void {
    if (!this.onlineMode || !this.onlineMatchId || !this.callbacks.onOnlineInput) return;
    const left = this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft');
    const right = this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight');
    const jumpHeld = this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp');
    const key = `${left}|${right}|${jumpHeld}`;
    const hasEdges =
      this.onlinePendingEdges.jumpPressed ||
      this.onlinePendingEdges.dropPressed ||
      this.onlinePendingEdges.strikePressed ||
      this.onlinePendingEdges.kickPressed ||
      this.onlinePendingEdges.dashPressed ||
      this.onlinePendingEdges.parryPressed ||
      this.onlinePendingEdges.cloakPressed;

    if (!force && !hasEdges && key === this.onlinePrevInputKey) return;
    this.onlinePrevInputKey = key;

    const payload: OnlineCombatInput = {
      left,
      right,
      jumpHeld,
      ...this.onlinePendingEdges,
    };
    this.onlinePendingEdges = {
      jumpPressed: false,
      dropPressed: false,
      strikePressed: false,
      kickPressed: false,
      dashPressed: false,
      parryPressed: false,
      cloakPressed: false,
    };
    this.callbacks.onOnlineInput(this.onlineMatchId, payload);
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
    this.needsFrozenRender = true;
    this.emitHud();
  }

  private createActor(cfg: {
    isPlayer: boolean;
    handle: string;
    title: string;
    rigId: RigId;
    armorId?: ArmorId;
    gender?: FighterGender;
    premadeSkin?: PremadeSkinId;
    customSkin?: CustomSkinDesign;
    customSkinEquipped?: boolean;
    cloakEquipped?: boolean;
    equippedRelic?: TacticalRelicId;
    tuning: { centerOfGravity: number; limbMass: number; dashImpulse: number };
    appearance: FighterAppearance;
    cyberTier: 0 | 1 | 2 | 3;
    scarsCount: number;
    isBoss: boolean;
    isOverlord: boolean;
    x: number;
    facing: 1 | -1;
    hpRatio: number;
    heuristic: HeuristicProfile;
  }): FighterActor {
    const armorId = cfg.armorId ?? 'none';
    const stats = computeDerivedRigStats(cfg.rigId, cfg.tuning, this.stratum.id, armorId);
    const maxHp = stats.maxHp;
    const equippedRelic: TacticalRelicId =
      cfg.equippedRelic && cfg.equippedRelic !== 'none'
        ? cfg.equippedRelic
        : cfg.cloakEquipped
        ? 'cloak'
        : 'none';
    return {
      isPlayer: cfg.isPlayer,
      handle: cfg.handle,
      title: cfg.title,
      rigId: cfg.rigId,
      stats,
      chassisColor: cfg.appearance.chassisColor,
      accentHex: cfg.appearance.accentColor,
      headgear: cfg.appearance.headgear,
      backGear: cfg.appearance.backGear,
      aura: cfg.appearance.aura,
      armorSkin: cfg.appearance.armorSkin ?? 'none',
      hairStyle: cfg.appearance.hairStyle ?? 'none',
      faceGear: cfg.appearance.faceGear ?? 'none',
      pet: cfg.appearance.pet ?? 'none',
      weaponFx: cfg.appearance.weaponFx ?? 'none',
      armorId,
      armorBroken: false,
      gender: cfg.gender ?? 'boy',
      premadeSkin: cfg.premadeSkin ?? 'none',
      customSkin: cfg.customSkin,
      customSkinEquipped: Boolean(cfg.customSkinEquipped),
      cloakEquipped: equippedRelic === 'cloak',
      cloakUsed: false,
      cloakTimer: 0,
      equippedRelic,
      relicUsed: false,
      relicTimer: 0,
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
      dropThroughTimer: 0,
      portalCooldown: 0.4,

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
      aiWantDrop: false,
      heuristic: cfg.heuristic,
    };
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      if (this.phase === 'title' && now - this.lastTitleRenderAt < 33) {
        this.rafId = requestAnimationFrame(tick);
        return;
      }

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
          if (this.phase === 'title') {
            this.lastTitleRenderAt = now;
          }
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
    this.animClock += dt;

    if (this.replayPlaying && this.replayFrames.length > 0) {
      this.replayAccum += dt * 0.36;
      const frameStep = 1 / 60;
      while (this.replayAccum >= frameStep) {
        this.replayAccum -= frameStep;
        this.replayIndex++;
        if (this.replayIndex >= this.replayFrames.length) {
          this.replayIndex = 0;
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

    this.trauma = Math.max(0, this.trauma - dt * 2.4);
    this.arenaTransitionAlpha = Math.max(0, this.arenaTransitionAlpha - dt * 2.2);
    this.portalFlashAlpha = Math.max(0, this.portalFlashAlpha - dt * 2.8);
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

    if (this.onlineMode) {
      if (this.koFinishDelay > 0) {
        this.koFinishDelay -= dt;
        this.updateCamera(dt, false);
        this.recordReplaySnapshot();
        if (this.koFinishDelay <= 0 && !this.matchResolved && this.onlinePendingResult) {
          this.matchResolved = true;
          const res = this.onlinePendingResult;
          this.onlinePendingResult = null;
          this.emitHud();
          this.callbacks.onMatchEnd({
            won: res.won,
            durationSec: res.durationSec,
            playerHpRemaining: Math.round(this.player.hp),
            playerMaxHp: this.player.maxHp,
            damageDealt: Math.round(this.player.damageDealt),
            parriesLanded: this.player.parriesLanded,
            koMethod: res.koMethod,
            matchHeuristics: {},
          });
        }
        return;
      }

      this.matchElapsed += dt;
      this.onlineInputSendAccum += dt;
      if (this.onlineInputSendAccum >= 0.033) {
        this.onlineInputSendAccum = 0;
        this.flushOnlineInput(false);
      }

      // Smooth 60fps velocity extrapolation between 30Hz server snapshots
      for (const actor of [this.player, this.opponent]) {
        if (actor.action !== 'ko') {
          actor.x = clamp(actor.x + actor.vx * dt * 0.45, -ARENA_HALF_W, ARENA_HALF_W);
          if (actor.grounded && Math.abs(actor.vx) > 25) {
            actor.walkCycle += (Math.abs(actor.vx) * dt) / 28;
          }
        }
      }

      this.updateCamera(dt, false);
      this.recordReplaySnapshot();
      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.05) {
        this.hudEmitAccum = 0;
        this.emitHud();
      }
      return;
    }

    if (this.koFinishDelay > 0) {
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

    // Start-of-match 3 -> 2 -> 1 -> GO! countdown lock
    if (this.countdownTimer > 0) {
      this.countdownTimer = Math.max(0, this.countdownTimer - dt);
      this.clearInputs();
      if (this.countdownTimer > 0) {
        const step = Math.ceil(this.countdownTimer) as 1 | 2 | 3;
        if (step !== this.lastCountdownStep) {
          this.lastCountdownStep = step;
          this.showBanner(String(step), 1.1);
          arenaAudio.playCountdownBeep(step);
        }
        this.updateCamera(dt, false);
        this.emitHud();
        return;
      }
      this.showBanner('GO!', 0.85);
      arenaAudio.playBell();
    }

    this.matchElapsed += dt;
    this.matchTimeRemaining = Math.max(0, this.matchTimeRemaining - dt);
    this.player.cloakTimer = Math.max(0, this.player.cloakTimer - dt);
    this.opponent.cloakTimer = Math.max(0, this.opponent.cloakTimer - dt);
    this.player.relicTimer = Math.max(0, this.player.relicTimer - dt);
    this.opponent.relicTimer = Math.max(0, this.opponent.relicTimer - dt);

    this.processPlayerInput(dt);
    if (this.local2pMode) {
      this.processPlayer2Input(dt);
    } else {
      this.updateAI(this.opponent, this.player, dt);
    }

    this.stepActor(this.player, this.opponent, dt);
    this.stepActor(this.opponent, this.player, dt);
    this.resolveActorPushApart();
    this.updateHealPickups(dt);
    this.updateStratumHazards(dt);
    this.updateCamera(dt, false);
    this.recordReplaySnapshot();

    // Keep player protected from accidental death during AI Training tutorial
    if (this.tutorialMode && this.player.hp < 35) {
      this.player.hp = Math.min(this.player.maxHp, 65);
    }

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

    const left = this.local2pMode
      ? this.heldKeys.has('KeyA')
      : this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft');
    const right = this.local2pMode
      ? this.heldKeys.has('KeyD')
      : this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight');
    const jumpHeld = this.local2pMode
      ? this.heldKeys.has('KeyW')
      : this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp');
    const moveDir: -1 | 0 | 1 = left && !right ? -1 : right && !left ? 1 : 0;

    this.sampleFrames++;
    if (moveDir !== 0 && Math.sign(this.opponent.x - p.x) === moveDir) {
      this.sampleApproachFrames++;
    }

    if (p.action === 'idle' || p.action === 'strike' || p.action === 'kick') {
      const control = p.grounded ? 1 : p.stats.airControl;
      const driveBoost = p.equippedRelic === 'hyper_overdrive' && p.relicTimer > 0 ? 1.28 : 1;
      const targetVx = moveDir * p.stats.moveSpeed * driveBoost;
      const accel = (this.stratum.hazard === 'neon_ice' ? 8.5 : 16) * control;
      p.vx += (targetVx - p.vx) * Math.min(1, accel * dt);

      if (moveDir !== 0) {
        if (p.action === 'idle') p.facing = moveDir;
        if (this.tutorialMode) this.callbacks.onTutorialAction?.('move');
      }
    }

    if (this.prevJumpHeld && !jumpHeld && p.vy < -180) {
      p.vy *= 0.48;
    }
    this.prevJumpHeld = jumpHeld;

    if (this.jumpBufferTimer > 0 && (p.grounded || p.coyoteTimer > 0) && p.action !== 'dash') {
      this.jumpBufferTimer = 0;
      const jumpBoost = p.equippedRelic === 'hyper_overdrive' && p.relicTimer > 0 ? 1.15 : 1;
      p.vy = -p.stats.jumpForce * jumpBoost;
      p.grounded = false;
      p.coyoteTimer = 0;
      p.scaleX = 0.82;
      p.scaleY = 1.2;
      this.sampleJumps++;
      this.spawnDustBurst(p.x, p.y, 5);
      arenaAudio.playJump();
      if (this.tutorialMode) this.callbacks.onTutorialAction?.('jump');
    }

    if (this.parryBufferTimer > 0 && p.action === 'idle' && p.stamina >= 20) {
      this.parryBufferTimer = 0;
      this.startParry(p);
      this.sampleParries++;
      if (this.tutorialMode) this.callbacks.onTutorialAction?.('parry');
    } else if (this.dashBufferTimer > 0 && p.action === 'idle' && p.stamina >= 22) {
      this.dashBufferTimer = 0;
      const dir = moveDir !== 0 ? moveDir : p.facing;
      this.startDash(p, dir);
      this.sampleDashes++;
      if (this.tutorialMode) this.callbacks.onTutorialAction?.('dash');
    } else if (this.kickBufferTimer > 0 && p.action === 'idle' && p.attackCooldown <= 0) {
      this.kickBufferTimer = 0;
      this.startAttack(p, 'kick');
      this.sampleKicks++;
      if (this.tutorialMode) this.callbacks.onTutorialAction?.('kick');
    } else if (this.strikeBufferTimer > 0 && p.action === 'idle' && p.attackCooldown <= 0) {
      this.strikeBufferTimer = 0;
      this.startAttack(p, 'strike');
      this.sampleStrikes++;
      if (this.tutorialMode) this.callbacks.onTutorialAction?.('strike');
    }
  }

  private processPlayer2Input(dt: number): void {
    const p2 = this.opponent;
    this.p2JumpBufferTimer = Math.max(0, this.p2JumpBufferTimer - dt);
    this.p2StrikeBufferTimer = Math.max(0, this.p2StrikeBufferTimer - dt);
    this.p2KickBufferTimer = Math.max(0, this.p2KickBufferTimer - dt);
    this.p2DashBufferTimer = Math.max(0, this.p2DashBufferTimer - dt);
    this.p2ParryBufferTimer = Math.max(0, this.p2ParryBufferTimer - dt);

    if (p2.action === 'ko' || p2.action === 'stunned') return;

    const left = this.heldKeys.has('ArrowLeft');
    const right = this.heldKeys.has('ArrowRight');
    const jumpHeld = this.heldKeys.has('ArrowUp');
    const moveDir: -1 | 0 | 1 = left && !right ? -1 : right && !left ? 1 : 0;

    if (p2.action === 'idle' || p2.action === 'strike' || p2.action === 'kick') {
      const control = p2.grounded ? 1 : p2.stats.airControl;
      const driveBoost = p2.equippedRelic === 'hyper_overdrive' && p2.relicTimer > 0 ? 1.28 : 1;
      const targetVx = moveDir * p2.stats.moveSpeed * driveBoost;
      const accel = (this.stratum.hazard === 'neon_ice' ? 8.5 : 16) * control;
      p2.vx += (targetVx - p2.vx) * Math.min(1, accel * dt);

      if (moveDir !== 0 && p2.action === 'idle') {
        p2.facing = moveDir;
      }
    }

    if (this.p2PrevJumpHeld && !jumpHeld && p2.vy < -180) {
      p2.vy *= 0.48;
    }
    this.p2PrevJumpHeld = jumpHeld;

    if (
      this.p2JumpBufferTimer > 0 &&
      (p2.grounded || p2.coyoteTimer > 0) &&
      p2.action !== 'dash'
    ) {
      this.p2JumpBufferTimer = 0;
      const jumpBoost = p2.equippedRelic === 'hyper_overdrive' && p2.relicTimer > 0 ? 1.15 : 1;
      p2.vy = -p2.stats.jumpForce * jumpBoost;
      p2.grounded = false;
      p2.coyoteTimer = 0;
      p2.scaleX = 0.82;
      p2.scaleY = 1.2;
      this.spawnDustBurst(p2.x, p2.y, 5);
      arenaAudio.playJump();
    }

    if (this.p2ParryBufferTimer > 0 && p2.action === 'idle' && p2.stamina >= 20) {
      this.p2ParryBufferTimer = 0;
      this.startParry(p2);
    } else if (this.p2DashBufferTimer > 0 && p2.action === 'idle' && p2.stamina >= 22) {
      this.p2DashBufferTimer = 0;
      const dir = moveDir !== 0 ? moveDir : p2.facing;
      this.startDash(p2, dir);
    } else if (this.p2KickBufferTimer > 0 && p2.action === 'idle' && p2.attackCooldown <= 0) {
      this.p2KickBufferTimer = 0;
      this.startAttack(p2, 'kick');
    } else if (
      this.p2StrikeBufferTimer > 0 &&
      p2.action === 'idle' &&
      p2.attackCooldown <= 0
    ) {
      this.p2StrikeBufferTimer = 0;
      this.startAttack(p2, 'strike');
    }
  }

  private updateAI(ai: FighterActor, target: FighterActor, dt: number): void {
    if (ai.action === 'ko' || ai.action === 'stunned') return;

    // While target has Invisibility Cloak active, AI loses visual lock and patrols blindly
    if (target.cloakTimer > 0) {
      ai.aiDecisionTimer -= dt;
      if (ai.aiDecisionTimer <= 0) {
        ai.aiDecisionTimer = 0.45 + Math.random() * 0.45;
        const r = Math.random();
        ai.aiMoveDir = r < 0.35 ? -1 : r < 0.7 ? 1 : 0;
        ai.aiWantJump = ai.grounded && Math.random() < 0.15;
        ai.aiWantDrop = false;
      }
      if (ai.action === 'idle') {
        const control = ai.grounded ? 1 : ai.stats.airControl;
        const targetVx = ai.aiMoveDir * ai.stats.moveSpeed * 0.55;
        ai.vx += (targetVx - ai.vx) * Math.min(1, 9 * control * dt);
        if (ai.aiMoveDir !== 0) ai.facing = ai.aiMoveDir;
      }
      return;
    }

    const dx = target.x - ai.x;
    const dy = target.y - ai.y;
    const dist = Math.abs(dx);
    const dirToTarget: 1 | -1 = dx >= 0 ? 1 : -1;

    ai.aiDecisionTimer -= dt;
    if (ai.aiDecisionTimer <= 0) {
      ai.aiDecisionTimer = 0.14 + Math.random() * 0.14;
      const h = ai.heuristic;

      if (
        dist < 135 &&
        Math.abs(dy) < 90 &&
        (target.action === 'strike' || target.action === 'kick') &&
        ai.action === 'idle' &&
        ai.stamina >= 24 &&
        Math.random() < h.parryReflex
      ) {
        this.startParry(ai);
        return;
      }

      // Seek active heal orb if injured
      if (ai.hp < 68 && this.healPickups.length > 0 && Math.random() < 0.6) {
        const heal = this.healPickups[0];
        const hdx = heal.x - ai.x;
        ai.aiMoveDir = Math.abs(hdx) > 10 ? (hdx >= 0 ? 1 : -1) : 0;
        ai.aiWantJump = ai.grounded && heal.y < ai.y - 55;
        ai.aiWantDrop = ai.grounded && ai.y < -10 && heal.y > ai.y + 40;
      } else if (dy < -95 && ai.portalCooldown <= 0 && this.stratum.mapLayout.portals.length > 0) {
        // If opponent is much higher, seek nearest portal or jump up platforms
        let bestPortal = this.stratum.mapLayout.portals[0];
        let bestScore = Infinity;
        for (const p of this.stratum.mapLayout.portals) {
          const score = Math.abs(p.x - ai.x) + Math.abs(p.y - ai.y) * 1.4;
          if (score < bestScore) {
            bestScore = score;
            bestPortal = p;
          }
        }
        if (bestScore < 260) {
          const pdx = bestPortal.x - ai.x;
          ai.aiMoveDir = Math.abs(pdx) > 12 ? (pdx >= 0 ? 1 : -1) : 0;
          ai.aiWantJump = ai.grounded && bestPortal.y < ai.y - 30;
        } else {
          ai.aiMoveDir = dirToTarget;
          ai.aiWantJump = ai.grounded;
        }
      } else {
        if (dist > 110) {
          ai.aiMoveDir = Math.random() < h.aggression + 0.15 ? dirToTarget : 0;
        } else if (dist < 52) {
          ai.aiMoveDir = Math.random() < 0.45 ? (dirToTarget === 1 ? -1 : 1) : 0;
        } else {
          ai.aiMoveDir = Math.random() < h.aggression * 0.7 ? dirToTarget : 0;
        }

        ai.aiWantJump =
          ai.grounded && (dy < -48 || Math.random() < h.jumpRate * 0.35);
        ai.aiWantDrop = ai.grounded && ai.y < -10 && dy > 75 && Math.random() < 0.55;
      }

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

      if (dist < 118 && Math.abs(dy) < 82 && ai.action === 'idle' && ai.attackCooldown <= 0) {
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

    if (ai.aiWantDrop) {
      ai.aiWantDrop = false;
      ai.dropThroughTimer = 0.22;
      ai.grounded = false;
      ai.y += 4;
    } else if (ai.aiWantJump && (ai.grounded || ai.coyoteTimer > 0) && ai.action !== 'dash') {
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

  private tryActivateRelic(
    actor: FighterActor | undefined,
    defender: FighterActor | undefined
  ): void {
    if (!actor || actor.equippedRelic === 'none' || actor.relicUsed || actor.relicTimer > 0) return;
    if (actor.action === 'ko') return;
    actor.relicUsed = true;
    actor.cloakUsed = true;

    const relic = actor.equippedRelic;
    if (relic === 'cloak') {
      actor.cloakTimer = INVISIBILITY_CLOAK_DURATION;
      actor.relicTimer = INVISIBILITY_CLOAK_DURATION;
      this.spawnBurst(actor.x, actor.y - 42, 16, '#34D399', 'spark');
      this.spawnRing(actor.x, actor.y - 42, '#34D399');
      this.spawnCallout(actor.x, actor.y - 96, 'CLOAKED · 5s!', '#34D399');
      arenaAudio.playPortal();
    } else if (relic === 'nano_regen') {
      const healed = Math.min(50, actor.maxHp - actor.hp);
      actor.hp = Math.min(actor.maxHp, actor.hp + 50);
      actor.stamina = Math.min(actor.maxStamina, actor.stamina + 25);
      this.spawnBurst(actor.x, actor.y - 42, 18, '#10B981', 'spark');
      this.spawnRing(actor.x, actor.y - 42, '#10B981');
      this.spawnCallout(actor.x, actor.y - 96, `NANO +${Math.max(0, Math.round(healed))} HP`, '#10B981');
      arenaAudio.playHeal();
    } else if (relic === 'aegis_barrier') {
      actor.relicTimer = 4.5;
      this.spawnBurst(actor.x, actor.y - 42, 18, '#38BDF8', 'spark');
      this.spawnRing(actor.x, actor.y - 42, '#38BDF8');
      this.spawnCallout(actor.x, actor.y - 98, 'AEGIS BARRIER!', '#38BDF8');
      arenaAudio.playParry();
    } else if (relic === 'hyper_overdrive') {
      actor.relicTimer = 5.5;
      actor.stamina = Math.min(actor.maxStamina, actor.stamina + 40);
      this.spawnBurst(actor.x, actor.y - 42, 20, '#F59E0B', 'spark');
      this.spawnRing(actor.x, actor.y - 42, '#F59E0B');
      this.spawnCallout(actor.x, actor.y - 98, 'HYPER OVERDRIVE!', '#F59E0B');
      arenaAudio.playDash();
    } else if (relic === 'chrono_blink') {
      if (defender && defender.action !== 'ko') {
        actor.x = clamp(
          defender.x - defender.facing * 68,
          -ARENA_HALF_W + 24,
          ARENA_HALF_W - 24
        );
        actor.y = defender.y;
        actor.facing = defender.facing;
      }
      if (actor.action === 'stunned') {
        actor.action = 'idle';
        actor.actionTimer = 0;
      }
      actor.vy = Math.min(actor.vy, -80);
      actor.hp = Math.min(actor.maxHp, actor.hp + 25);
      actor.stamina = Math.min(actor.maxStamina, actor.stamina + 45);
      this.spawnBurst(actor.x, actor.y - 42, 20, '#A78BFA', 'spark');
      this.spawnRing(actor.x, actor.y - 42, '#A78BFA');
      this.spawnCallout(actor.x, actor.y - 98, 'PHASE BLINK!', '#A78BFA');
      arenaAudio.playPortal();
    } else if (relic === 'vamp_core') {
      actor.relicTimer = 6.0;
      this.spawnBurst(actor.x, actor.y - 42, 18, '#F43F5E', 'spark');
      this.spawnRing(actor.x, actor.y - 42, '#F43F5E');
      this.spawnCallout(actor.x, actor.y - 98, 'LIFESTEAL 6s!', '#F43F5E');
      arenaAudio.playPortal();
    } else if (relic === 'emerald_nova') {
      actor.hp = Math.min(actor.maxHp, actor.hp + 30);
      this.spawnBurst(actor.x, actor.y - 42, 26, '#34D399', 'spark');
      this.spawnRing(actor.x, actor.y - 42, '#34D399');
      this.spawnCallout(actor.x, actor.y - 102, 'EMERALD NOVA!', '#34D399');
      this.trauma = Math.min(1, this.trauma + 0.55);
      if (defender && defender.action !== 'ko') {
        const dxN = defender.x - actor.x;
        const dyN = Math.abs(defender.y - actor.y);
        if (Math.abs(dxN) <= 210 && dyN <= 140) {
          const novaDmg = 28;
          defender.hp = Math.max(0, defender.hp - novaDmg);
          defender.hitFlashTimer = 0.08;
          defender.lastHitMethod = 'strike';
          this.checkArmorBreak(defender);
          actor.damageDealt += novaDmg;
          const dirN = dxN >= 0 ? 1 : -1;
          defender.vx = dirN * 520;
          defender.vy = -340;
          defender.grounded = false;
          defender.action = 'stunned';
          defender.actionTimer = 0;
          defender.actionDuration = 0.38;
          this.spawnCallout(defender.x, defender.y - 95, `${novaDmg}!`, '#34D399');
        }
      }
      arenaAudio.playHit(true);
    }

    this.emitHud();
  }

  private stepActor(actor: FighterActor, defender: FighterActor, dt: number): void {
    actor.attackCooldown = Math.max(0, actor.attackCooldown - dt);
    actor.dropThroughTimer = Math.max(0, actor.dropThroughTimer - dt);
    actor.portalCooldown = Math.max(0, actor.portalCooldown - dt);
    actor.comboWindow = Math.max(0, actor.comboWindow - dt);
    if (actor.comboWindow <= 0) actor.comboHits = 0;

    if (actor.action === 'idle') {
      actor.stamina = Math.min(actor.maxStamina, actor.stamina + actor.stats.staminaRegen * dt);
    }

    const scaleLerp = 1 - Math.exp(-16 * dt);
    actor.scaleX += (1 - actor.scaleX) * scaleLerp;
    actor.scaleY += (1 - actor.scaleY) * scaleLerp;

    if (actor.grounded && Math.abs(actor.vx) > 25) {
      actor.walkCycle += (Math.abs(actor.vx) * dt) / 28;
    }

    if (actor.action !== 'idle' && actor.action !== 'ko') {
      actor.actionTimer += dt;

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

    const prevY = actor.y;
    actor.vy += GRAVITY_BASE * actor.stats.gravityScale * dt;
    actor.x += actor.vx * dt;
    actor.y += actor.vy * dt;

    // Ceiling containment
    if (actor.y < this.stratum.mapLayout.ceilingY + 40) {
      actor.y = this.stratum.mapLayout.ceilingY + 40;
      if (actor.vy < 0) actor.vy *= -0.2;
    }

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
    } else if (actor.vy >= 0 && actor.dropThroughTimer <= 0) {
      // Multi-tier Stratum Platforms
      const platforms = this.stratum.mapLayout.platforms;
      for (let i = 0; i < platforms.length; i++) {
        const plat = platforms[i];
        if (
          Math.abs(actor.x - plat.x) <= plat.halfW &&
          prevY <= plat.y + 8 &&
          actor.y >= plat.y
        ) {
          actor.y = plat.y;
          if (!actor.wasGrounded && actor.vy > 180) {
            actor.scaleX = 1.18;
            actor.scaleY = 0.82;
            this.spawnDustBurst(actor.x, plat.y, 4);
          }
          actor.vy = 0;
          actor.grounded = true;
          actor.coyoteTimer = 0.11;
          break;
        }
      }
    }

    if (!actor.grounded) {
      actor.coyoteTimer = Math.max(0, actor.coyoteTimer - dt);
    } else if (actor.action === 'ko' || actor.action === 'stunned') {
      actor.vx *= Math.pow(0.05, dt);
    }

    // Linked Warp Portals!
    if (actor.action !== 'ko' && actor.portalCooldown <= 0) {
      const portals = this.stratum.mapLayout.portals;
      for (let i = 0; i < portals.length; i++) {
        const portal = portals[i];
        const dxP = actor.x - portal.x;
        const dyP = actor.y - 38 - portal.y;
        if (dxP * dxP + dyP * dyP <= 32 * 32) {
          const dest = portals.find((p) => p.id === portal.targetPortalId);
          if (dest) {
            this.spawnRing(portal.x, portal.y, portal.colorHex);
            this.spawnBurst(portal.x, portal.y, 10, portal.colorHex, 'spark');
            actor.x = dest.x;
            actor.y = dest.y + 38;
            actor.vy = Math.min(actor.vy, -190);
            actor.grounded = false;
            actor.portalCooldown = 1.65;
            actor.scaleX = 0.78;
            actor.scaleY = 1.25;
            this.spawnRing(dest.x, dest.y, dest.colorHex);
            this.spawnBurst(dest.x, dest.y, 12, dest.colorHex, 'spark');
            if (this.phase === 'playing') {
              this.spawnCallout(dest.x, dest.y - 52, 'WARP!', dest.colorHex);
              if (actor.isPlayer) {
                this.portalFlashColor = dest.colorHex;
                this.portalFlashAlpha = 0.24;
              }
              arenaAudio.playPortal();
            }
          }
          break;
        }
      }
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
        const barrierUp = actor.equippedRelic === 'aegis_barrier' && actor.relicTimer > 0;
        actor.vx = (hitLeft ? 1 : -1) * 420;
        actor.vy = -240;
        if (!barrierUp) {
          actor.hp = Math.max(0, actor.hp - 9);
          actor.hitFlashTimer = 0.08;
          actor.lastHitMethod = 'hazard';
          this.checkArmorBreak(actor);
        }
        this.spawnBurst(actor.x, actor.y - 40, 14, barrierUp ? '#38BDF8' : '#F43F5E', 'spark');
        this.spawnCallout(actor.x, actor.y - 88, barrierUp ? 'SHIELDED' : 'LASER -9', barrierUp ? '#38BDF8' : '#F43F5E');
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
    if (defender.action === 'dash' && defender.actionTimer < 0.11) return;

    const reach = kind === 'kick' ? 104 : 84;
    const dx = defender.x - attacker.x;
    const dy = Math.abs(defender.y - attacker.y);

    if (Math.sign(dx || attacker.facing) !== attacker.facing) return;
    if (Math.abs(dx) > reach || dy > 82) return;

    attacker.hitDidConnect = true;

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

    if (defender.equippedRelic === 'aegis_barrier' && defender.relicTimer > 0) {
      attacker.vx = -attacker.facing * 290;
      attacker.vy = -140;
      this.hitstopTimer = 0.045;
      this.spawnBurst(defender.x, defender.y - 48, 16, '#38BDF8', 'spark');
      this.spawnRing(defender.x, defender.y - 48, '#38BDF8');
      this.spawnCallout(defender.x, defender.y - 102, 'AEGIS BLOCK!', '#38BDF8');
      arenaAudio.playParry();
      return;
    }

    const isHeavy = kind === 'kick' || attacker.comboHits >= 2;
    const baseDmg =
      kind === 'kick' ? attacker.stats.kickDamage : attacker.stats.strikeDamage;
    const stunBonus = defender.action === 'stunned' ? 1.35 : 1.0;
    const relicDmgMult =
      attacker.equippedRelic === 'hyper_overdrive' && attacker.relicTimer > 0
        ? 1.35
        : attacker.equippedRelic === 'vamp_core' && attacker.relicTimer > 0
        ? 1.2
        : 1.0;
    const dmg = Math.round(baseDmg * stunBonus * relicDmgMult);

    defender.hp = Math.max(0, defender.hp - dmg);
    defender.hitFlashTimer = 0.065;
    defender.lastHitMethod = attacker.action === 'stunned' ? 'parry_counter' : kind;
    this.checkArmorBreak(defender);
    attacker.damageDealt += dmg;
    if (attacker.equippedRelic === 'vamp_core' && attacker.relicTimer > 0) {
      const siphon = Math.max(1, Math.round(dmg * 0.6));
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + siphon);
      this.spawnCallout(attacker.x, attacker.y - 92, `+${siphon} HP`, '#F43F5E');
    }
    attacker.comboHits += 1;
    attacker.comboWindow = 1.4;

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
            if (actor.equippedRelic === 'aegis_barrier' && actor.relicTimer > 0) continue;
            actor.vy = -340;
            actor.vx += (actor.x >= 0 ? 1 : -1) * 280;
            actor.grounded = false;
            actor.hp = Math.max(0, actor.hp - 6);
            this.checkArmorBreak(actor);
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
      isLocal2P: this.local2pMode,
    });
  }

  private checkArmorBreak(actor: FighterActor): void {
    if (actor.armorId === 'none' || actor.armorBroken) return;
    const breakThreshold = Math.round(actor.maxHp * 0.35);
    if (actor.hp > 0 && actor.hp <= breakThreshold) {
      actor.armorBroken = true;
      const armor = ARMOR_DEFINITIONS[actor.armorId] ?? ARMOR_DEFINITIONS.none;
      this.spawnBurst(actor.x, actor.y - 46, 16, armor.primaryHex, 'spark');
      this.spawnBurst(actor.x, actor.y - 46, 10, armor.trimHex, 'spark');
      this.spawnRing(actor.x, actor.y - 46, armor.trimHex);
      this.spawnCallout(actor.x, actor.y - 114, 'ARMOR BROKEN!', armor.trimHex);
      this.trauma = Math.min(1, this.trauma + 0.32);
      arenaAudio.playArmorBreak();
    }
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
    const armorBroken = this.player.armorBroken;
    const cloakRemaining = Number(this.player.cloakTimer.toFixed(1));
    const relicRemaining = Number(this.player.relicTimer.toFixed(1));
    const timer = Math.ceil(this.matchTimeRemaining);
    const replayPct =
      this.replayFrames.length > 0
        ? Math.round((this.replayIndex / this.replayFrames.length) * 100)
        : 0;
    const key = `${pHp}|${this.player.maxHp}|${oHp}|${this.opponent.maxHp}|${pStm}|${parryReady}|${armorBroken}|${this.player.equippedRelic}|${this.player.relicUsed}|${relicRemaining}|${this.player.cloakEquipped}|${this.player.cloakUsed}|${cloakRemaining}|${timer}|${this.player.comboHits}|${this.combatBanner ?? ''}|${this.stratum.name}|${this.local2pMode}|${this.replayPlaying}|${replayPct}`;
    if (key === this.lastHudKey) return;
    this.lastHudKey = key;

    this.callbacks.onHudUpdate({
      playerHp: pHp,
      playerMaxHp: this.player.maxHp,
      playerStamina: Math.round(this.player.stamina),
      playerParryReady: parryReady,
      playerArmorBroken: armorBroken,
      playerEquippedRelic: this.player.equippedRelic,
      playerRelicUsed: this.player.relicUsed,
      playerRelicRemaining: relicRemaining,
      playerHasCloak: this.player.cloakEquipped,
      playerCloakUsed: this.player.cloakUsed,
      playerCloakRemaining: cloakRemaining,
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
      arenaName: this.stratum.name,
      isTutorial: this.tutorialMode,
      isLocal2P: this.local2pMode,
      player1Handle: this.player.handle,
      isReplayMode: this.replayPlaying,
      replayProgress:
        this.replayFrames.length > 0
          ? this.replayIndex / this.replayFrames.length
          : 0,
    });
  }

  private updateCamera(dt: number, isTitle: boolean): void {
    const oppCloaked =
      !isTitle &&
      this.phase === 'playing' &&
      !this.replayPlaying &&
      this.opponent.cloakTimer > 0;

    const midX = oppCloaked ? this.player.x : (this.player.x + this.opponent.x) * 0.5;
    const midY = oppCloaked
      ? this.player.y - 95
      : (this.player.y + this.opponent.y) * 0.5 - 95;
    const spanX = oppCloaked ? 220 : Math.abs(this.player.x - this.opponent.x);
    const spanY = oppCloaked ? 120 : Math.abs(this.player.y - this.opponent.y);

    const targetX = isTitle ? midX * 0.45 - 150 : midX * 0.62;
    const minCamY = this.stratum.mapLayout.ceilingY + 120;
    const targetY = isTitle ? -70 : clamp(midY, minCamY, -85);
    const targetZoom = isTitle
      ? 0.92
      : oppCloaked
      ? 1.02
      : clamp(1.16 - spanX / 1720 - spanY / 920, 0.62, 1.12);

    const posLerp = 1 - Math.exp(-8.5 * dt);
    const zoomLerp = 1 - Math.exp(-5.8 * dt);
    this.camX += (targetX - this.camX) * posLerp;
    this.camY += (targetY - this.camY) * posLerp;
    this.camZoom += (targetZoom - this.camZoom) * zoomLerp;
  }

  private toPoseSnap(a: FighterActor): RenderableFighterPose {
    return {
      x: a.x,
      y: a.y,
      vx: a.vx,
      vy: a.vy,
      facing: a.facing,
      grounded: a.grounded,
      action: a.action,
      actionProgress:
        a.actionDuration > 0 ? clamp(a.actionTimer / a.actionDuration, 0, 1) : 0,
      hitFlash: a.hitFlashTimer > 0,
      scaleX: a.scaleX,
      scaleY: a.scaleY,
      walkCycle: a.walkCycle,
      chassisColor: a.chassisColor,
      accentHex: a.accentHex,
      headgear: a.headgear,
      backGear: a.backGear,
      aura: a.aura,
      armorSkin: a.armorSkin,
      hairStyle: a.hairStyle,
      faceGear: a.faceGear,
      pet: a.pet,
      weaponFx: a.weaponFx,
      activeRelic: a.relicTimer > 0 ? a.equippedRelic : 'none',
      relicRemaining: a.relicTimer,
      armorId: a.armorId,
      armorBroken: a.armorBroken,
      gender: a.gender,
      premadeSkin: a.premadeSkin,
      customSkin: a.customSkin,
      customSkinEquipped: a.customSkinEquipped,
      cyberTier: a.cyberTier,
      scarsCount: a.scarsCount,
      isBoss: a.isBoss,
      isOverlord: a.isOverlord,
      handle: a.handle,
    };
  }

  private recordReplaySnapshot(): void {
    this.replayFrames.push({
      player: this.toPoseSnap(this.player),
      opponent: this.toPoseSnap(this.opponent),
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

    let pSnap: RenderableFighterPose;
    let oSnap: RenderableFighterPose;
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
      camZoom = snap.camZoom * 1.12;
      trauma = snap.trauma;
    } else {
      pSnap = this.toPoseSnap(this.player);
      oSnap = this.toPoseSnap(this.opponent);
    }

    this.renderParallaxSpireStructure(ctx, w, h, camX, camY);

    const shakeMag = trauma * trauma * 16;
    const shakeX = (Math.random() * 2 - 1) * shakeMag;
    const shakeY = (Math.random() * 2 - 1) * shakeMag;
    const responsiveScale = Math.min(w / 1180, h / 670) * camZoom;

    ctx.save();
    ctx.translate(w * 0.5 + shakeX, h * 0.72 + shakeY);
    ctx.scale(responsiveScale, responsiveScale);
    ctx.translate(-camX, -camY);

    this.renderArenaGeometry(ctx);
    this.renderPortals(ctx);
    this.renderHealPickups(ctx);

    const oppHidden =
      this.phase === 'playing' &&
      !this.replayPlaying &&
      !this.local2pMode &&
      this.opponent.cloakTimer > 0;
    const oppStealthLocal =
      this.phase === 'playing' &&
      !this.replayPlaying &&
      this.local2pMode &&
      this.opponent.cloakTimer > 0;
    const playerStealth =
      this.phase === 'playing' && !this.replayPlaying && this.player.cloakTimer > 0;

    if (!oppHidden) {
      drawArticulatedFighter(
        ctx,
        oppStealthLocal ? { ...oSnap, isStealthOwner: true } : oSnap,
        {
          showTag: this.phase === 'playing' && !this.replayPlaying && !oppStealthLocal,
          tagText: this.local2pMode ? 'P2' : oSnap.handle,
          timeSec: this.animClock,
        }
      );
    }
    drawArticulatedFighter(
      ctx,
      playerStealth ? { ...pSnap, isStealthOwner: true } : pSnap,
      {
        showTag: this.phase === 'playing' && !this.replayPlaying && !playerStealth,
        tagText: this.local2pMode ? 'P1' : 'YOU',
        timeSec: this.animClock,
      }
    );

    this.renderParticles(ctx);
    this.renderCallouts(ctx);

    ctx.restore();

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

    if (this.phase === 'playing' && !this.replayPlaying && this.player.hp <= 28) {
      const pulse = 0.14 + Math.sin(this.animClock * 6) * 0.06;
      const vig = ctx.createRadialGradient(w / 2, h / 2, h * 0.25, w / 2, h / 2, w * 0.72);
      vig.addColorStop(0, 'rgba(239, 68, 68, 0)');
      vig.addColorStop(1, `rgba(239, 68, 68, ${pulse.toFixed(3)})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    }

    if (this.portalFlashAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = this.portalFlashAlpha;
      ctx.fillStyle = this.portalFlashColor;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    if (this.arenaTransitionAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = this.arenaTransitionAlpha;
      ctx.fillStyle = '#07090D';
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    ctx.restore();
  }

  private renderParallaxSpireStructure(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    camX: number,
    camY: number
  ): void {
    const parallaxX = -camX * 0.18;
    const parallaxY = (-camY * 0.15) % 160;
    const sid = this.stratum.id;
    const accent = this.stratum.accentHex;
    ctx.save();

    if (sid === 1) {
      // Stratum 1: The Rust Pit — riveted steel I-beams & diagonal crane trusses
      ctx.fillStyle = 'rgba(245, 158, 11, 0.04)';
      for (let i = -3; i <= 3; i++) {
        const gx = w * 0.5 + i * 230 + parallaxX;
        ctx.fillRect(gx - 18, 0, 36, h);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(gx - 8, 0, 16, h);
        ctx.fillStyle = 'rgba(245, 158, 11, 0.04)';
      }
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.08)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = -3; i < 3; i++) {
        const x1 = w * 0.5 + i * 230 + parallaxX;
        const x2 = x1 + 230;
        for (let y = parallaxY - 160; y < h; y += 160) {
          ctx.moveTo(x1, y);
          ctx.lineTo(x2, y + 160);
          ctx.moveTo(x2, y);
          ctx.lineTo(x1, y + 160);
        }
      }
      ctx.stroke();
    } else if (sid === 2) {
      // Stratum 2: The Steam Foundry — giant twin boiler silhouettes, pipes & furnace glow
      const glow = ctx.createRadialGradient(w * 0.5, h * 0.85, 20, w * 0.5, h * 0.85, w * 0.55);
      glow.addColorStop(0, 'rgba(251, 146, 60, 0.16)');
      glow.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      for (const offset of [-320, 0, 320]) {
        const bx = w * 0.5 + offset + parallaxX * 0.9;
        ctx.fillStyle = 'rgba(251, 146, 60, 0.05)';
        ctx.fillRect(bx - 64, h * 0.12, 128, h * 0.88);
        ctx.strokeStyle = 'rgba(251, 146, 60, 0.12)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(bx, h * 0.34 + parallaxY * 0.2, 34, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (sid === 3) {
      // Stratum 3: Mag-Rail Yards — overhead rail viaducts, pylons & high-voltage arcs
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
      ctx.lineWidth = 3;
      for (const yRatio of [0.22, 0.48]) {
        const ry = h * yRatio + parallaxY * 0.25;
        ctx.beginPath();
        ctx.moveTo(0, ry);
        ctx.lineTo(w, ry);
        ctx.moveTo(0, ry + 14);
        ctx.lineTo(w, ry + 14);
        ctx.stroke();
      }
      for (let i = -3; i <= 3; i++) {
        const px = w * 0.5 + i * 240 + parallaxX;
        ctx.fillStyle = 'rgba(56, 189, 248, 0.06)';
        ctx.fillRect(px - 10, 0, 20, h);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
        ctx.fillRect(px - 16, h * 0.21 + parallaxY * 0.25, 32, 6);
      }
    } else if (sid === 4) {
      // Stratum 4: The Neon Syndicate — glass tower skyline & geometric neon diamond grid
      const towers = [-420, -270, -140, 0, 150, 290, 430];
      const heights = [0.68, 0.52, 0.78, 0.86, 0.62, 0.74, 0.56];
      towers.forEach((tx, idx) => {
        const x = w * 0.5 + tx + parallaxX * 0.85;
        const th = h * heights[idx];
        ctx.fillStyle = 'rgba(45, 212, 191, 0.045)';
        ctx.fillRect(x - 42, h - th, 84, th);
        ctx.strokeStyle = 'rgba(45, 212, 191, 0.16)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x - 42, h - th, 84, th);
        ctx.fillStyle = 'rgba(45, 212, 191, 0.25)';
        ctx.fillRect(x - 36, h - th + 10, 72, 3);
      });
    } else if (sid === 5) {
      // Stratum 5: Zero-G Spire Shaft — starfield & concentric orbital gyro rings
      ctx.fillStyle = 'rgba(191, 219, 254, 0.35)';
      for (let i = 0; i < 38; i++) {
        const sx = ((i * 197 + parallaxX * 0.4) % w + w) % w;
        const sy = ((i * 113 + parallaxY * 0.5) % h + h) % h;
        ctx.fillRect(sx, sy, (i % 3) + 1, (i % 3) + 1);
      }
      ctx.save();
      ctx.translate(w * 0.5 + parallaxX * 0.5, h * 0.44);
      ctx.strokeStyle = 'rgba(96, 165, 250, 0.14)';
      ctx.lineWidth = 2;
      for (const r of [120, 210, 310]) {
        ctx.rotate(this.animClock * (r === 210 ? -0.18 : 0.12));
        ctx.setLineDash([28, 18]);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.restore();
    } else if (sid === 6) {
      // Stratum 6: Laser Containment — vault armor blast ribs & crimson laser lattice
      ctx.fillStyle = 'rgba(244, 63, 94, 0.045)';
      for (let i = -2; i <= 2; i++) {
        const vx = w * 0.5 + i * 260 + parallaxX;
        ctx.fillRect(vx - 26, 0, 52, h);
      }
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.16)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let y = parallaxY; y < h; y += 110) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();
    } else if (sid === 7) {
      // Stratum 7: The Apex Throne — golden solar sanctum halo & sovereign monolith columns
      const halo = ctx.createRadialGradient(w * 0.5, h * 0.4, 10, w * 0.5, h * 0.4, w * 0.45);
      halo.addColorStop(0, 'rgba(251, 191, 36, 0.2)');
      halo.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = `${accent}2E`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(w * 0.5 + parallaxX * 0.4, h * 0.4, 180, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(251, 191, 36, 0.06)';
      for (let i = -3; i <= 3; i++) {
        if (i === 0) continue;
        const gx = w * 0.5 + i * 210 + parallaxX;
        ctx.fillRect(gx - 20, 0, 40, h);
        ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
        ctx.fillRect(gx - 20, 0, 40, 12);
        ctx.fillStyle = 'rgba(251, 191, 36, 0.06)';
      }
    } else if (sid === 8) {
      // Stratum 8: The Plasma Reactor — pulsing emerald turbine rings & containment ducts
      const reactorGlow = ctx.createRadialGradient(w * 0.5, h * 0.52, 20, w * 0.5, h * 0.52, w * 0.5);
      reactorGlow.addColorStop(0, 'rgba(52, 211, 153, 0.18)');
      reactorGlow.addColorStop(1, 'rgba(52, 211, 153, 0)');
      ctx.fillStyle = reactorGlow;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(52, 211, 153, 0.14)';
      ctx.lineWidth = 3;
      for (const r of [95, 170, 255]) {
        ctx.beginPath();
        ctx.arc(w * 0.5 + parallaxX * 0.5, h * 0.5, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(52, 211, 153, 0.05)';
      for (let i = -3; i <= 3; i++) {
        const px = w * 0.5 + i * 240 + parallaxX;
        ctx.fillRect(px - 14, 0, 28, h);
      }
    } else if (sid === 9) {
      // Stratum 9: Cryo Containment Vault — vertical crystal spires & frost lattice
      ctx.fillStyle = 'rgba(103, 232, 249, 0.055)';
      for (let i = -4; i <= 4; i++) {
        const cx = w * 0.5 + i * 190 + parallaxX * 0.85;
        ctx.beginPath();
        ctx.moveTo(cx - 32, h);
        ctx.lineTo(cx, h * 0.14 + (Math.abs(i) % 2) * 55);
        ctx.lineTo(cx + 32, h);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.15)';
      ctx.lineWidth = 1.5;
      for (let y = parallaxY; y < h; y += 90) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    } else if (sid === 10) {
      // Stratum 10: Void Capacitor — deep violet starfield & rotating diamond field rings
      ctx.fillStyle = 'rgba(216, 180, 254, 0.42)';
      for (let i = 0; i < 46; i++) {
        const sx = ((i * 173 + parallaxX * 0.45) % w + w) % w;
        const sy = ((i * 97 + parallaxY * 0.5) % h + h) % h;
        ctx.fillRect(sx, sy, (i % 2) + 1.5, (i % 2) + 1.5);
      }
      ctx.save();
      ctx.translate(w * 0.5 + parallaxX * 0.45, h * 0.46);
      ctx.strokeStyle = 'rgba(167, 139, 250, 0.18)';
      ctx.lineWidth = 2;
      for (const s of [130, 220, 310]) {
        ctx.rotate(this.animClock * 0.12);
        ctx.strokeRect(-s * 0.7, -s * 0.7, s * 1.4, s * 1.4);
      }
      ctx.restore();
    } else if (sid === 11) {
      // Stratum 11: Crimson Bastion — fortress buttresses & sweeping crimson scanner beams
      ctx.fillStyle = 'rgba(251, 113, 133, 0.05)';
      for (let i = -3; i <= 3; i++) {
        const bx = w * 0.5 + i * 220 + parallaxX;
        ctx.fillRect(bx - 24, 0, 48, h);
      }
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.2)';
      ctx.lineWidth = 2;
      for (let i = -2; i <= 2; i++) {
        const bx = w * 0.5 + i * 260 + parallaxX * 0.6;
        ctx.beginPath();
        ctx.moveTo(bx, 0);
        ctx.lineTo(bx + (i % 2 === 0 ? 110 : -110), h);
        ctx.stroke();
      }
    } else if (sid === 12) {
      // Stratum 12: Celestial Summit — radiant twin golden halos, starfield & grand sanctum pillars
      const grandHalo = ctx.createRadialGradient(w * 0.5, h * 0.36, 15, w * 0.5, h * 0.36, w * 0.54);
      grandHalo.addColorStop(0, 'rgba(253, 224, 71, 0.26)');
      grandHalo.addColorStop(0.5, 'rgba(251, 191, 36, 0.08)');
      grandHalo.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = grandHalo;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = 'rgba(254, 240, 138, 0.45)';
      for (let i = 0; i < 40; i++) {
        const sx = ((i * 211 + parallaxX * 0.35) % w + w) % w;
        const sy = ((i * 131 + parallaxY * 0.4) % h + h) % h;
        ctx.fillRect(sx, sy, 2, 2);
      }

      ctx.strokeStyle = `${accent}3B`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(w * 0.5 + parallaxX * 0.4, h * 0.36, 165, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w * 0.5 + parallaxX * 0.4, h * 0.36, 250, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(253, 224, 71, 0.07)';
      for (let i = -3; i <= 3; i++) {
        if (i === 0) continue;
        const gx = w * 0.5 + i * 215 + parallaxX;
        ctx.fillRect(gx - 22, 0, 44, h);
      }
    } else if (sid >= 13 && sid <= 16) {
      // Strata 13-16: High-altitude Spire Reactor, Solar Foundry, Abyssal Rift, Necropolis
      const auraGlow = ctx.createRadialGradient(w * 0.5, h * 0.42, 18, w * 0.5, h * 0.42, w * 0.55);
      auraGlow.addColorStop(0, `${accent}33`);
      auraGlow.addColorStop(1, `${accent}00`);
      ctx.fillStyle = auraGlow;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = `${accent}26`;
      ctx.lineWidth = 2;
      for (let i = -3; i <= 3; i++) {
        const bx = w * 0.5 + i * 210 + parallaxX * 0.85;
        ctx.strokeRect(bx - 28, h * 0.1, 56, h * 0.9);
      }
      ctx.beginPath();
      for (let r = 110; r <= 290; r += 90) {
        ctx.arc(w * 0.5 + parallaxX * 0.45, h * 0.42, r, 0, Math.PI * 2);
      }
      ctx.stroke();
    } else {
      // Strata 17-20: Chrono Sanctum, Singularity Well, Sovereign Citadel, Omega Zenith Crown
      const omegaGlow = ctx.createRadialGradient(w * 0.5, h * 0.35, 16, w * 0.5, h * 0.35, w * 0.6);
      omegaGlow.addColorStop(0, `${accent}3B`);
      omegaGlow.addColorStop(0.55, `${accent}12`);
      omegaGlow.addColorStop(1, `${accent}00`);
      ctx.fillStyle = omegaGlow;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = `${accent}66`;
      for (let i = 0; i < 44; i++) {
        const sx = ((i * 193 + parallaxX * 0.35) % w + w) % w;
        const sy = ((i * 127 + parallaxY * 0.45) % h + h) % h;
        ctx.fillRect(sx, sy, (i % 3) + 1.5, (i % 3) + 1.5);
      }

      ctx.save();
      ctx.translate(w * 0.5 + parallaxX * 0.45, h * 0.38);
      ctx.strokeStyle = `${accent}44`;
      ctx.lineWidth = 2.2;
      for (let idx = 0; idx < 3; idx++) {
        const r = 120 + idx * 75;
        ctx.rotate(this.animClock * (idx % 2 === 0 ? 0.15 : -0.11));
        ctx.setLineDash([22, 14]);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.restore();
    }

    if (sid >= 21 && sid <= 49) {
      // High-altitude Spire Sectors 21-49: towering monolith ribs + ascending energy lattice
      ctx.strokeStyle = `${accent}1F`;
      ctx.lineWidth = 1.6;
      for (let i = -3; i <= 3; i++) {
        const mx = w * 0.5 + i * 215 + parallaxX * 0.75;
        ctx.beginPath();
        ctx.moveTo(mx - 22, 0);
        ctx.lineTo(mx + 22, h);
        ctx.stroke();
      }
    } else if (sid === 50) {
      // Stratum 50: Eternity Apex Pinnacle — triple rotating immortal sanctum rings
      ctx.save();
      ctx.translate(w * 0.5 + parallaxX * 0.4, h * 0.36);
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.35)';
      ctx.lineWidth = 2.6;
      for (const r of [140, 230, 320]) {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  private renderArenaGeometry(ctx: CanvasRenderingContext2D): void {
    const accent = this.stratum.accentHex;
    const wallTop = this.stratum.mapLayout.ceilingY;

    // Main Pit Deck
    ctx.fillStyle = this.stratum.floorHex;
    ctx.fillRect(-ARENA_HALF_W - 40, 0, (ARENA_HALF_W + 40) * 2, 160);

    ctx.fillStyle = accent;
    ctx.fillRect(-ARENA_HALF_W, 0, ARENA_HALF_W * 2, 4);

    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let x = -480; x <= 480; x += 80) {
      ctx.moveTo(x, 4);
      ctx.lineTo(x, 44);
    }
    ctx.stroke();

    ctx.strokeStyle = `${accent}55`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-75, 2);
    ctx.lineTo(75, 2);
    ctx.stroke();

    // Multi-Tier Platforms from Stratum Map Layout
    const platforms = this.stratum.mapLayout.platforms;
    for (let i = 0; i < platforms.length; i++) {
      const plat = platforms[i];
      ctx.fillStyle = plat.tier >= 3 ? '#242C3D' : '#1E2430';
      ctx.fillRect(plat.x - plat.halfW, plat.y, plat.halfW * 2, 12);
      ctx.fillStyle = plat.tier >= 3 ? '#FBBF24' : accent;
      ctx.fillRect(plat.x - plat.halfW, plat.y, plat.halfW * 2, 3);

      // Vertical Spire support pylons on lower tiers
      if (plat.tier === 1) {
        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        ctx.fillRect(plat.x - plat.halfW + 12, plat.y + 12, 8, -plat.y - 12);
        ctx.fillRect(plat.x + plat.halfW - 20, plat.y + 12, 8, -plat.y - 12);
      }

      if (plat.label) {
        ctx.fillStyle = 'rgba(226, 232, 240, 0.45)';
        ctx.font = '700 9px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(plat.label, plat.x, plat.y + 24);
      }
    }

    // Perimeter Arena Boundary Pillars / Hazard Walls extending to Ceiling
    for (const side of [-1, 1]) {
      const wx = side * ARENA_HALF_W;
      ctx.fillStyle = '#141820';
      ctx.fillRect(side === -1 ? wx - 36 : wx, wallTop, 36, -wallTop);

      if (this.stratum.hazard === 'mag_walls') {
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(side === -1 ? wx - 4 : wx, wallTop + 20, 4, -wallTop - 20);
      } else if (this.stratum.hazard === 'laser_walls') {
        ctx.fillStyle = '#F43F5E';
        ctx.fillRect(side === -1 ? wx - 5 : wx, wallTop + 20, 5, -wallTop - 20);
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.fillRect(side === -1 ? wx - 2 : wx, wallTop + 20, 2, -wallTop - 20);
      }
    }

    if (this.stratum.hazard === 'steam_vents') {
      const warning = this.hazardTimer < 0.8 || this.hazardActiveWindow > 0;
      ctx.fillStyle = warning ? '#FB923C' : '#334155';
      ctx.fillRect(-52, -3, 104, 5);
    }

    if (this.stratum.hazard === 'apex_shock' && this.hazardTimer < 0.9) {
      ctx.strokeStyle = '#FBBF24';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-125, -2);
      ctx.lineTo(125, -2);
      ctx.stroke();
    }
  }

  private renderPortals(ctx: CanvasRenderingContext2D): void {
    const portals = this.stratum.mapLayout.portals;
    const t = this.animClock;
    for (let i = 0; i < portals.length; i++) {
      const p = portals[i];
      ctx.save();
      ctx.translate(p.x, p.y);

      // Outer portal glow fill
      ctx.fillStyle = `${p.colorHex}22`;
      ctx.beginPath();
      ctx.ellipse(0, 0, 20, 30, 0, 0, Math.PI * 2);
      ctx.fill();

      // Spinning dashed inner ring
      ctx.save();
      ctx.rotate(t * 2.5);
      ctx.strokeStyle = p.colorHex;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Core ellipse border
      ctx.strokeStyle = '#F8FAFC';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 12, 22, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Portal destination label
      ctx.font = '700 9px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = p.colorHex;
      ctx.fillText(p.label, 0, -36);

      ctx.restore();
    }
  }

  private spawnHealPickup(): void {
    const candidates: { x: number; y: number }[] = [
      { x: 0, y: -32 },
      { x: -165, y: -32 },
      { x: 165, y: -32 },
    ];
    const platforms = this.stratum.mapLayout.platforms;
    for (let i = 0; i < platforms.length; i++) {
      candidates.push({ x: platforms[i].x, y: platforms[i].y - 32 });
    }
    const spot = candidates[Math.floor(Math.random() * candidates.length)];
    this.healPickups.push({
      x: spot.x,
      y: spot.y,
      amount: 22,
      life: 0,
      maxLife: 16,
    });
    this.spawnRing(spot.x, spot.y, '#10B981');
    this.spawnCallout(spot.x, spot.y - 26, 'REPAIR +22', '#34D399');
  }

  private updateHealPickups(dt: number): void {
    this.healSpawnTimer -= dt;
    if (this.healSpawnTimer <= 0) {
      this.healSpawnTimer = 9.5 + Math.random() * 2.5;
      if (this.healPickups.length < 2) {
        this.spawnHealPickup();
      }
    }

    const actors = [this.player, this.opponent];
    for (let i = this.healPickups.length - 1; i >= 0; i--) {
      const h = this.healPickups[i];
      h.life += dt;
      if (h.life >= h.maxLife) {
        this.healPickups.splice(i, 1);
        continue;
      }

      let collected = false;
      for (let aIdx = 0; aIdx < actors.length; aIdx++) {
        const actor = actors[aIdx];
        if (actor.action === 'ko' || actor.hp <= 0 || actor.hp >= actor.maxHp) {
          continue;
        }
        const dx = Math.abs(actor.x - h.x);
        const dy = Math.abs(actor.y - 38 - h.y);
        if (dx <= 34 && dy <= 42) {
          const healed = Math.min(h.amount, actor.maxHp - actor.hp);
          actor.hp += healed;
          this.spawnBurst(h.x, h.y, 12, '#34D399', 'spark');
          this.spawnRing(h.x, h.y, '#10B981');
          this.spawnCallout(actor.x, actor.y - 92, `HEAL +${Math.round(healed)}`, '#34D399');
          arenaAudio.playHeal();
          this.healPickups.splice(i, 1);
          collected = true;
          break;
        }
      }
      if (collected) continue;
    }
  }

  private renderHealPickups(ctx: CanvasRenderingContext2D): void {
    if (this.healPickups.length === 0) return;
    const t = this.animClock;
    for (let i = 0; i < this.healPickups.length; i++) {
      const h = this.healPickups[i];
      const bob = Math.sin(t * 4 + i * 1.7) * 5;
      const pulse = 1 + Math.sin(t * 5) * 0.08;
      const blink = h.maxLife - h.life < 3 && Math.floor(t * 10) % 2 === 0;
      if (blink) continue;

      ctx.save();
      ctx.translate(h.x, h.y + bob);
      ctx.scale(pulse, pulse);

      // Soft emerald outer halo
      ctx.fillStyle = 'rgba(16, 185, 129, 0.2)';
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fill();

      // Core capsule
      ctx.fillStyle = '#064E3B';
      ctx.strokeStyle = '#34D399';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Crisp medical cross
      ctx.fillStyle = '#ECFDF5';
      ctx.fillRect(-2.5, -7.5, 5, 15);
      ctx.fillRect(-7.5, -2.5, 15, 5);

      ctx.font = '700 9px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#34D399';
      ctx.fillText(`+${h.amount} HP`, 0, -20);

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
        ctx.beginPath();
        ctx.moveTo(p.x - 10, p.y - 26);
        ctx.lineTo(p.x + 4, p.y - 26);
        ctx.lineTo(p.x + 10, p.y + 22);
        ctx.lineTo(p.x - 4, p.y + 22);
        ctx.closePath();
        ctx.fill();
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
