import {
  ARMOR_DEFINITIONS,
  INVISIBILITY_CLOAK_DURATION,
  RIG_DEFINITIONS,
  ROUND_DURATION_SECONDS,
} from '../src/game/constants.ts';
import { clamp, computeDerivedRigStats, getStratum } from '../src/game/rules.ts';
import type {
  ArmorId,
  CustomSkinDesign,
  DerivedRigStats,
  FighterAppearance,
  FighterGender,
  OnlineCombatInput,
  OnlineFighterSnapshot,
  OnlineMatchEvent,
  OnlineMatchSnapshot,
  PremadeSkinId,
  RigId,
  StratumDefinition,
  TacticalRelicId,
} from '../src/game/types.ts';
import type { StoredPlayerProfile } from './store.ts';

const ARENA_HALF_W = 540;
const GRAVITY_BASE = 1650;

interface ServerActor {
  playerId: string;
  friendCode: string;
  handle: string;
  title: string;
  rigId: RigId;
  armorId: ArmorId;
  armorBroken: boolean;
  cloakEquipped: boolean;
  cloakUsed: boolean;
  cloakTimer: number;
  equippedRelic: TacticalRelicId;
  relicUsed: boolean;
  relicTimer: number;
  appearance: FighterAppearance;
  gender: FighterGender;
  premadeSkin: PremadeSkinId;
  customSkin?: CustomSkinDesign;
  customSkinEquipped: boolean;
  cyberTier: 0 | 1 | 2 | 3;
  scarsCount: number;
  spireRank: number;
  stats: DerivedRigStats;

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

  action: 'idle' | 'strike' | 'kick' | 'dash' | 'parry' | 'stunned' | 'ko';
  actionTimer: number;
  actionDuration: number;
  hitDidConnect: boolean;
  attackCooldown: number;
  hitFlashTimer: number;
  scaleX: number;
  scaleY: number;
  walkCycle: number;
  comboHits: number;
  comboWindow: number;
  damageDealt: number;
  parriesLanded: number;
  lastHitMethod: 'strike' | 'kick' | 'hazard' | 'parry_counter';

  input: OnlineCombatInput;
  prevJumpHeld: boolean;
  jumpBufferTimer: number;
  strikeBufferTimer: number;
  kickBufferTimer: number;
  dashBufferTimer: number;
  parryBufferTimer: number;
}

interface ServerHealPickup {
  x: number;
  y: number;
  amount: number;
  life: number;
  maxLife: number;
}

export interface MatchEndPayload {
  matchId: string;
  winnerPlayerId: string;
  loserPlayerId: string;
  koMethod: 'strike' | 'kick' | 'hazard' | 'parry_counter' | 'timeout';
  durationSec: number;
  fighters: [OnlineFighterSnapshot, OnlineFighterSnapshot];
}

const EMPTY_INPUT: OnlineCombatInput = {
  left: false,
  right: false,
  jumpHeld: false,
  jumpPressed: false,
  dropPressed: false,
  strikePressed: false,
  kickPressed: false,
  dashPressed: false,
  parryPressed: false,
};

export class MatchRoom {
  public readonly matchId: string;
  public readonly stratum: StratumDefinition;
  private p1: ServerActor;
  private p2: ServerActor;
  private heals: ServerHealPickup[] = [];
  private healSpawnTimer = 6.5;
  private hazardTimer = 0;
  private hazardActiveWindow = 0;
  private hitstopTimer = 0;
  private timeRemaining = ROUND_DURATION_SECONDS;
  private elapsed = 0;
  private koDelay = 0;
  private ended = false;
  private eventSeq = 1;
  private pendingEvents: OnlineMatchEvent[] = [];
  private countdownTimer = 3.0;
  private lastCountdownStep = 3;
  private banner: string | null = '3';
  private bannerTimer = 1.2;
  private tickCount = 0;
  private intervalHandle: ReturnType<typeof setInterval> | null = null;

  private readonly onBroadcastState: (
    snapP1: OnlineMatchSnapshot,
    snapP2: OnlineMatchSnapshot
  ) => void;
  private readonly onMatchEnded: (result: MatchEndPayload) => void;

  constructor(params: {
    matchId: string;
    stratumId: number;
    player1: StoredPlayerProfile;
    player2: StoredPlayerProfile;
    onBroadcastState: (
      snapP1: OnlineMatchSnapshot,
      snapP2: OnlineMatchSnapshot
    ) => void;
    onMatchEnded: (result: MatchEndPayload) => void;
  }) {
    this.matchId = params.matchId;
    this.stratum = getStratum(params.stratumId);
    this.onBroadcastState = params.onBroadcastState;
    this.onMatchEnded = params.onMatchEnded;

    this.hazardTimer = this.stratum.hazard === 'steam_vents' ? 3.5 : 4.2;
    this.p1 = this.createActor(params.player1, -265, 1);
    this.p2 = this.createActor(params.player2, 265, -1);
  }

  private createActor(
    profile: StoredPlayerProfile,
    x: number,
    facing: 1 | -1
  ): ServerActor {
    const stats = computeDerivedRigStats(
      profile.rigId,
      profile.tuning,
      this.stratum.id,
      profile.armorId
    );
    return {
      playerId: profile.playerId,
      friendCode: profile.friendCode,
      handle: profile.handle.startsWith('@') ? profile.handle : `@${profile.handle}`,
      title: RIG_DEFINITIONS[profile.rigId]?.name ?? 'Spire Duelist',
      rigId: profile.rigId,
      armorId: profile.armorId,
      armorBroken: false,
      cloakEquipped:
        profile.equippedRelic === 'cloak' ||
        (!profile.equippedRelic && Boolean(profile.cloakEquipped)),
      cloakUsed: false,
      cloakTimer: 0,
      equippedRelic:
        profile.equippedRelic && profile.equippedRelic !== 'none'
          ? profile.equippedRelic
          : profile.cloakEquipped
          ? 'cloak'
          : 'none',
      relicUsed: false,
      relicTimer: 0,
      appearance: profile.appearance,
      gender: profile.gender ?? 'boy',
      premadeSkin: profile.premadeSkin ?? 'none',
      customSkin: profile.customSkin,
      customSkinEquipped: Boolean(profile.customSkinEquipped),
      cyberTier: profile.cyberLimbTier,
      scarsCount: profile.scarsCount,
      spireRank: profile.spireRank,
      stats,

      x,
      y: 0,
      vx: 0,
      vy: 0,
      facing,
      grounded: true,
      wasGrounded: true,
      coyoteTimer: 0.11,
      dropThroughTimer: 0,
      portalCooldown: 0.4,

      hp: stats.maxHp,
      maxHp: stats.maxHp,
      stamina: 100,
      maxStamina: 100,

      action: 'idle',
      actionTimer: 0,
      actionDuration: 0,
      hitDidConnect: false,
      attackCooldown: 0,
      hitFlashTimer: 0,
      scaleX: 1,
      scaleY: 1,
      walkCycle: 0,
      comboHits: 0,
      comboWindow: 0,
      damageDealt: 0,
      parriesLanded: 0,
      lastHitMethod: 'strike',

      input: { ...EMPTY_INPUT },
      prevJumpHeld: false,
      jumpBufferTimer: 0,
      strikeBufferTimer: 0,
      kickBufferTimer: 0,
      dashBufferTimer: 0,
      parryBufferTimer: 0,
    };
  }

  public start(): void {
    if (this.intervalHandle) return;
    this.onBroadcastState(
      this.getSnapshotFor(this.p1.playerId),
      this.getSnapshotFor(this.p2.playerId)
    );
    this.intervalHandle = setInterval(() => this.step(1 / 60), 1000 / 60);
  }

  public destroy(): void {
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = null;
    }
  }

  public hasPlayer(playerId: string): boolean {
    return this.p1.playerId === playerId || this.p2.playerId === playerId;
  }

  public getPlayerIds(): [string, string] {
    return [this.p1.playerId, this.p2.playerId];
  }

  public applyInput(playerId: string, input: OnlineCombatInput): void {
    if (this.ended || this.countdownTimer > 0) return;
    const actor =
      this.p1.playerId === playerId
        ? this.p1
        : this.p2.playerId === playerId
        ? this.p2
        : null;
    if (!actor) return;

    actor.input.left = Boolean(input.left);
    actor.input.right = Boolean(input.right);
    actor.input.jumpHeld = Boolean(input.jumpHeld);

    if (input.jumpPressed) actor.jumpBufferTimer = 0.14;
    if (input.dropPressed && actor.grounded && actor.y < -10) {
      actor.dropThroughTimer = 0.22;
      actor.grounded = false;
      actor.y += 4;
    }
    if (input.strikePressed) actor.strikeBufferTimer = 0.14;
    if (input.kickPressed) actor.kickBufferTimer = 0.14;
    if (input.dashPressed) actor.dashBufferTimer = 0.14;
    if (input.parryPressed) actor.parryBufferTimer = 0.14;
    if (
      input.cloakPressed &&
      actor.equippedRelic !== 'none' &&
      !actor.relicUsed &&
      actor.relicTimer <= 0 &&
      actor.action !== 'ko'
    ) {
      const opp = actor === this.p1 ? this.p2 : this.p1;
      actor.relicUsed = true;
      actor.cloakUsed = true;
      if (actor.equippedRelic === 'cloak') {
        actor.cloakTimer = INVISIBILITY_CLOAK_DURATION;
        actor.relicTimer = INVISIBILITY_CLOAK_DURATION;
        this.pushEvent({
          kind: 'cloak',
          x: actor.x,
          y: actor.y - 46,
          color: '#34D399',
          text: 'CLOAKED · 5s!',
          targetPlayerId: actor.playerId,
        });
      } else if (actor.equippedRelic === 'nano_regen') {
        const healAmt = Math.min(50, actor.maxHp - actor.hp);
        actor.hp = Math.min(actor.maxHp, actor.hp + 50);
        actor.stamina = Math.min(actor.maxStamina, actor.stamina + 25);
        this.pushEvent({
          kind: 'relic',
          x: actor.x,
          y: actor.y - 46,
          color: '#10B981',
          text: `NANO +${Math.max(0, Math.round(healAmt))} HP`,
          targetPlayerId: actor.playerId,
        });
      } else if (actor.equippedRelic === 'aegis_barrier') {
        actor.relicTimer = 4.5;
        this.pushEvent({
          kind: 'relic',
          x: actor.x,
          y: actor.y - 46,
          color: '#38BDF8',
          text: 'AEGIS BARRIER!',
          targetPlayerId: actor.playerId,
        });
      } else if (actor.equippedRelic === 'hyper_overdrive') {
        actor.relicTimer = 5.5;
        actor.stamina = Math.min(actor.maxStamina, actor.stamina + 40);
        this.pushEvent({
          kind: 'relic',
          x: actor.x,
          y: actor.y - 46,
          color: '#F59E0B',
          text: 'OVERDRIVE!',
          targetPlayerId: actor.playerId,
        });
      } else if (actor.equippedRelic === 'chrono_blink') {
        const behindX = clamp(opp.x - opp.facing * 68, -ARENA_HALF_W + 24, ARENA_HALF_W - 24);
        actor.x = behindX;
        actor.y = opp.y;
        actor.vy = Math.min(actor.vy, -80);
        actor.facing = opp.facing;
        if (actor.action === 'stunned') {
          actor.action = 'idle';
          actor.actionTimer = 0;
        }
        actor.hp = Math.min(actor.maxHp, actor.hp + 25);
        actor.stamina = Math.min(actor.maxStamina, actor.stamina + 45);
        this.pushEvent({
          kind: 'relic',
          x: actor.x,
          y: actor.y - 46,
          color: '#A78BFA',
          text: 'PHASE BLINK!',
          targetPlayerId: actor.playerId,
        });
      } else if (actor.equippedRelic === 'vamp_core') {
        actor.relicTimer = 6.0;
        this.pushEvent({
          kind: 'relic',
          x: actor.x,
          y: actor.y - 46,
          color: '#F43F5E',
          text: 'LIFESTEAL 6s!',
          targetPlayerId: actor.playerId,
        });
      } else if (actor.equippedRelic === 'emerald_nova') {
        actor.hp = Math.min(actor.maxHp, actor.hp + 30);
        this.pushEvent({
          kind: 'relic',
          x: actor.x,
          y: actor.y - 46,
          color: '#34D399',
          text: 'EMERALD NOVA!',
          targetPlayerId: actor.playerId,
        });
        const dxN = opp.x - actor.x;
        const dyN = Math.abs(opp.y - actor.y);
        if (opp.action !== 'ko' && Math.abs(dxN) <= 210 && dyN <= 140) {
          const novaDmg = 28;
          opp.hp = Math.max(0, opp.hp - novaDmg);
          opp.hitFlashTimer = 0.08;
          opp.lastHitMethod = 'strike';
          this.checkArmorBreak(opp);
          actor.damageDealt += novaDmg;
          const dirN = dxN >= 0 ? 1 : -1;
          opp.vx = dirN * 520;
          opp.vy = -340;
          opp.grounded = false;
          opp.action = 'stunned';
          opp.actionTimer = 0;
          opp.actionDuration = 0.38;
          this.pushEvent({
            kind: 'heavy_hit',
            x: opp.x,
            y: opp.y - 90,
            color: '#34D399',
            text: `${novaDmg}!`,
          });
        }
      }
    }
  }

  public forfeit(leavingPlayerId: string): void {
    if (this.ended) return;
    const winner = this.p1.playerId === leavingPlayerId ? this.p2 : this.p1;
    const loser = this.p1.playerId === leavingPlayerId ? this.p1 : this.p2;
    loser.hp = 0;
    loser.action = 'ko';
    this.ended = true;
    this.destroy();
    this.onMatchEnded({
      matchId: this.matchId,
      winnerPlayerId: winner.playerId,
      loserPlayerId: loser.playerId,
      koMethod: 'timeout',
      durationSec: Math.max(1, Math.round(this.elapsed)),
      fighters: [this.toSnapshot(this.p1), this.toSnapshot(this.p2)],
    });
  }

  private pushEvent(ev: Omit<OnlineMatchEvent, 'seq'>): void {
    this.pendingEvents.push({ ...ev, seq: this.eventSeq++ });
  }

  private step(dt: number): void {
    if (this.ended) return;

    this.p1.hitFlashTimer = Math.max(0, this.p1.hitFlashTimer - dt);
    this.p2.hitFlashTimer = Math.max(0, this.p2.hitFlashTimer - dt);
    this.p1.cloakTimer = Math.max(0, this.p1.cloakTimer - dt);
    this.p2.cloakTimer = Math.max(0, this.p2.cloakTimer - dt);
    this.p1.relicTimer = Math.max(0, this.p1.relicTimer - dt);
    this.p2.relicTimer = Math.max(0, this.p2.relicTimer - dt);

    if (this.countdownTimer > 0) {
      this.countdownTimer = Math.max(0, this.countdownTimer - dt);
      if (this.countdownTimer > 0) {
        const step = Math.ceil(this.countdownTimer) as 1 | 2 | 3;
        if (step !== this.lastCountdownStep) {
          this.lastCountdownStep = step;
          this.banner = String(step);
          this.bannerTimer = 1.1;
          this.pushEvent({ kind: 'countdown', x: 0, y: -120, text: String(step) });
        }
        this.tickCount++;
        if (this.tickCount % 2 === 0 || this.pendingEvents.length > 0) {
          this.flushBroadcast();
        }
        return;
      }
      this.banner = 'GO!';
      this.bannerTimer = 0.85;
      this.pushEvent({ kind: 'go', x: 0, y: -120, text: 'GO!' });
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.banner = null;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.flushBroadcast();
      return;
    }

    if (this.koDelay > 0) {
      const slowDt = dt * 0.35;
      this.stepActorPhysics(this.p1, this.p2, slowDt);
      this.stepActorPhysics(this.p2, this.p1, slowDt);
      this.koDelay -= dt;
      this.flushBroadcast();
      if (this.koDelay <= 0) {
        this.finalize(false);
      }
      return;
    }

    this.elapsed += dt;
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);

    this.processActorInput(this.p1, dt);
    this.processActorInput(this.p2, dt);

    this.stepActorPhysics(this.p1, this.p2, dt);
    this.stepActorPhysics(this.p2, this.p1, dt);
    this.resolvePushApart();
    this.updateHeals(dt);
    this.updateHazards(dt);

    if (this.p1.hp <= 0 || this.p2.hp <= 0) {
      const loser = this.p1.hp <= 0 ? this.p1 : this.p2;
      const winner = loser === this.p1 ? this.p2 : this.p1;
      loser.action = 'ko';
      loser.vx = winner.facing * 420;
      loser.vy = -340;
      loser.grounded = false;
      this.hitstopTimer = 0.075;
      this.koDelay = 0.65;
      this.banner = 'KNOCKOUT';
      this.bannerTimer = 1.2;
      this.pushEvent({
        kind: 'ko',
        x: loser.x,
        y: loser.y - 45,
        targetPlayerId: winner.playerId,
      });
    } else if (this.timeRemaining <= 0) {
      this.finalize(true);
      return;
    }

    this.tickCount++;
    if (this.tickCount % 2 === 0 || this.pendingEvents.length > 0) {
      this.flushBroadcast();
    }
  }

  private flushBroadcast(): void {
    const snap1 = this.getSnapshotFor(this.p1.playerId);
    const snap2 = this.getSnapshotFor(this.p2.playerId);
    this.pendingEvents = [];
    this.onBroadcastState(snap1, snap2);
  }

  private processActorInput(a: ServerActor, dt: number): void {
    a.jumpBufferTimer = Math.max(0, a.jumpBufferTimer - dt);
    a.strikeBufferTimer = Math.max(0, a.strikeBufferTimer - dt);
    a.kickBufferTimer = Math.max(0, a.kickBufferTimer - dt);
    a.dashBufferTimer = Math.max(0, a.dashBufferTimer - dt);
    a.parryBufferTimer = Math.max(0, a.parryBufferTimer - dt);

    if (a.action === 'ko' || a.action === 'stunned') return;

    const moveDir: -1 | 0 | 1 =
      a.input.left && !a.input.right ? -1 : a.input.right && !a.input.left ? 1 : 0;

    if (a.action === 'idle' || a.action === 'strike' || a.action === 'kick') {
      const control = a.grounded ? 1 : a.stats.airControl;
      const driveBoost = a.equippedRelic === 'hyper_overdrive' && a.relicTimer > 0 ? 1.28 : 1;
      const targetVx = moveDir * a.stats.moveSpeed * driveBoost;
      const accel = (this.stratum.hazard === 'neon_ice' ? 8.5 : 16) * control;
      a.vx += (targetVx - a.vx) * Math.min(1, accel * dt);
      if (moveDir !== 0 && a.action === 'idle') {
        a.facing = moveDir;
      }
    }

    if (a.prevJumpHeld && !a.input.jumpHeld && a.vy < -180) {
      a.vy *= 0.48;
    }
    a.prevJumpHeld = a.input.jumpHeld;

    if (a.jumpBufferTimer > 0 && (a.grounded || a.coyoteTimer > 0) && a.action !== 'dash') {
      a.jumpBufferTimer = 0;
      const jumpBoost = a.equippedRelic === 'hyper_overdrive' && a.relicTimer > 0 ? 1.15 : 1;
      a.vy = -a.stats.jumpForce * jumpBoost;
      a.grounded = false;
      a.coyoteTimer = 0;
      a.scaleX = 0.82;
      a.scaleY = 1.2;
      this.pushEvent({ kind: 'jump', x: a.x, y: a.y, targetPlayerId: a.playerId });
    }

    if (a.parryBufferTimer > 0 && a.action === 'idle' && a.stamina >= 20) {
      a.parryBufferTimer = 0;
      a.stamina = Math.max(0, a.stamina - 20);
      a.action = 'parry';
      a.actionTimer = 0;
      a.actionDuration = a.stats.parryWindow + 0.12;
      a.vx *= 0.35;
    } else if (a.dashBufferTimer > 0 && a.action === 'idle' && a.stamina >= 22) {
      a.dashBufferTimer = 0;
      const dir = moveDir !== 0 ? moveDir : a.facing;
      a.stamina = Math.max(0, a.stamina - 22);
      a.facing = dir;
      a.action = 'dash';
      a.actionTimer = 0;
      a.actionDuration = 0.17;
      a.vx = dir * a.stats.dashSpeed;
      a.vy *= 0.25;
      a.scaleX = 1.24;
      a.scaleY = 0.82;
      this.pushEvent({
        kind: 'dash',
        x: a.x,
        y: a.y - 36,
        color: a.appearance.accentColor,
        targetPlayerId: a.playerId,
      });
    } else if (a.kickBufferTimer > 0 && a.action === 'idle' && a.attackCooldown <= 0) {
      a.kickBufferTimer = 0;
      this.startAttack(a, 'kick');
    } else if (a.strikeBufferTimer > 0 && a.action === 'idle' && a.attackCooldown <= 0) {
      a.strikeBufferTimer = 0;
      this.startAttack(a, 'strike');
    }
  }

  private startAttack(a: ServerActor, kind: 'strike' | 'kick'): void {
    a.action = kind;
    a.actionTimer = 0;
    a.hitDidConnect = false;
    if (kind === 'strike') {
      a.actionDuration = a.stats.strikeWindup + 0.17;
      a.attackCooldown = 0.24;
      a.vx += a.facing * 95;
      this.pushEvent({ kind: 'whoosh', x: a.x, y: a.y - 40, targetPlayerId: a.playerId });
    } else {
      a.actionDuration = a.stats.strikeWindup * 1.45 + 0.24;
      a.attackCooldown = 0.38;
      a.vx += a.facing * 135;
      if (!a.grounded) a.vy = Math.min(a.vy + 140, 280);
      this.pushEvent({
        kind: 'whoosh',
        x: a.x,
        y: a.y - 40,
        text: 'heavy',
        targetPlayerId: a.playerId,
      });
    }
  }

  private stepActorPhysics(actor: ServerActor, defender: ServerActor, dt: number): void {
    actor.attackCooldown = Math.max(0, actor.attackCooldown - dt);
    actor.dropThroughTimer = Math.max(0, actor.dropThroughTimer - dt);
    actor.portalCooldown = Math.max(0, actor.portalCooldown - dt);
    actor.comboWindow = Math.max(0, actor.comboWindow - dt);
    if (actor.comboWindow <= 0) actor.comboHits = 0;

    if (actor.action === 'idle') {
      actor.stamina = Math.min(actor.maxStamina, actor.stamina + actor.stats.staminaRegen * dt);
    }

    actor.scaleX += (1 - actor.scaleX) * Math.min(1, 14 * dt);
    actor.scaleY += (1 - actor.scaleY) * Math.min(1, 14 * dt);

    if (actor.grounded && Math.abs(actor.vx) > 25) {
      actor.walkCycle += (Math.abs(actor.vx) * dt) / 28;
    }

    if (actor.action !== 'idle' && actor.action !== 'ko') {
      actor.actionTimer += dt;
      if ((actor.action === 'strike' || actor.action === 'kick') && !actor.hitDidConnect) {
        const windup =
          actor.action === 'strike'
            ? actor.stats.strikeWindup
            : actor.stats.strikeWindup * 1.45;
        if (actor.actionTimer >= windup && actor.actionTimer <= windup + 0.095) {
          this.checkHit(actor, defender, actor.action);
        }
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

    if (actor.y < this.stratum.mapLayout.ceilingY + 40) {
      actor.y = this.stratum.mapLayout.ceilingY + 40;
      if (actor.vy < 0) actor.vy *= -0.2;
    }

    actor.wasGrounded = actor.grounded;
    actor.grounded = false;

    if (actor.y >= 0) {
      actor.y = 0;
      if (!actor.wasGrounded && actor.vy > 220) {
        actor.scaleX = 1.22;
        actor.scaleY = 0.78;
      }
      actor.vy = 0;
      actor.grounded = true;
      actor.coyoteTimer = 0.11;
    } else if (actor.vy >= 0 && actor.dropThroughTimer <= 0) {
      for (const plat of this.stratum.mapLayout.platforms) {
        if (
          Math.abs(actor.x - plat.x) <= plat.halfW &&
          prevY <= plat.y + 8 &&
          actor.y >= plat.y
        ) {
          actor.y = plat.y;
          if (!actor.wasGrounded && actor.vy > 180) {
            actor.scaleX = 1.18;
            actor.scaleY = 0.82;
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

    // Linked Portals
    if (actor.action !== 'ko' && actor.portalCooldown <= 0) {
      const portals = this.stratum.mapLayout.portals;
      for (const portal of portals) {
        const dxP = actor.x - portal.x;
        const dyP = actor.y - 38 - portal.y;
        if (dxP * dxP + dyP * dyP <= 32 * 32) {
          const dest = portals.find((p) => p.id === portal.targetPortalId);
          if (dest) {
            actor.x = dest.x;
            actor.y = dest.y + 38;
            actor.vy = Math.min(actor.vy, -190);
            actor.grounded = false;
            actor.portalCooldown = 1.65;
            actor.scaleX = 0.78;
            actor.scaleY = 1.25;
            this.pushEvent({
              kind: 'portal',
              x: dest.x,
              y: dest.y,
              color: dest.colorHex,
              text: 'WARP!',
              targetPlayerId: actor.playerId,
            });
          }
          break;
        }
      }
    }

    // Side Walls
    if (actor.x < -ARENA_HALF_W || actor.x > ARENA_HALF_W) {
      const hitLeft = actor.x < -ARENA_HALF_W;
      actor.x = hitLeft ? -ARENA_HALF_W : ARENA_HALF_W;
      const impactSpeed = Math.abs(actor.vx);

      if (this.stratum.hazard === 'mag_walls' && impactSpeed > 180) {
        actor.vx = (hitLeft ? 1 : -1) * Math.max(360, impactSpeed * 0.92);
        actor.vy = -210;
        this.pushEvent({ kind: 'parry', x: actor.x, y: actor.y - 40, color: '#38BDF8' });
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
        this.pushEvent({
          kind: 'laser',
          x: actor.x,
          y: actor.y - 80,
          color: barrierUp ? '#38BDF8' : '#F43F5E',
          text: barrierUp ? 'SHIELDED' : 'LASER -9',
        });
      } else {
        actor.vx *= -0.35;
      }
    }
  }

  private checkHit(
    attacker: ServerActor,
    defender: ServerActor,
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

    if (defender.action === 'parry' && defender.actionTimer <= defender.stats.parryWindow) {
      defender.parriesLanded += 1;
      defender.stamina = Math.min(defender.maxStamina, defender.stamina + 35);
      attacker.action = 'stunned';
      attacker.actionTimer = 0;
      attacker.actionDuration = 0.68;
      attacker.vx = -attacker.facing * 320;
      attacker.vy = -120;
      attacker.hp = Math.max(0, attacker.hp - 8);
      attacker.lastHitMethod = 'parry_counter';
      this.hitstopTimer = 0.072;
      this.pushEvent({
        kind: 'parry',
        x: (attacker.x + defender.x) / 2,
        y: defender.y - 46,
        color: '#38BDF8',
        text: 'PARRY!',
      });
      return;
    }

    if (defender.equippedRelic === 'aegis_barrier' && defender.relicTimer > 0) {
      attacker.vx = -attacker.facing * 290;
      attacker.vy = -140;
      this.hitstopTimer = 0.045;
      this.pushEvent({
        kind: 'parry',
        x: defender.x,
        y: defender.y - 52,
        color: '#38BDF8',
        text: 'AEGIS BLOCK!',
      });
      return;
    }

    const isHeavy = kind === 'kick' || attacker.comboHits >= 2;
    const baseDmg =
      kind === 'kick' ? attacker.stats.kickDamage : attacker.stats.strikeDamage;
    const relicDmgMult =
      attacker.equippedRelic === 'hyper_overdrive' && attacker.relicTimer > 0
        ? 1.35
        : attacker.equippedRelic === 'vamp_core' && attacker.relicTimer > 0
        ? 1.2
        : 1;
    const dmg = Math.round(baseDmg * relicDmgMult * (defender.action === 'stunned' ? 1.35 : 1));

    defender.hp = Math.max(0, defender.hp - dmg);
    defender.hitFlashTimer = 0.065;
    defender.lastHitMethod = attacker.action === 'stunned' ? 'parry_counter' : kind;
    this.checkArmorBreak(defender);

    attacker.damageDealt += dmg;
    if (attacker.equippedRelic === 'vamp_core' && attacker.relicTimer > 0) {
      const siphon = Math.max(1, Math.round(dmg * 0.6));
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + siphon);
    }
    attacker.comboHits += 1;
    attacker.comboWindow = 1.4;

    const kbScale = attacker.stats.knockbackPower / defender.stats.knockbackResist;
    defender.vx = attacker.facing * (isHeavy ? 470 : 250) * kbScale;
    defender.vy = (isHeavy ? -310 : -140) * kbScale;
    defender.grounded = false;
    defender.scaleX = 0.78;
    defender.scaleY = 1.24;

    if (isHeavy) {
      defender.action = 'stunned';
      defender.actionTimer = 0;
      defender.actionDuration = 0.24;
    }

    this.hitstopTimer = isHeavy ? 0.058 : 0.032;
    this.pushEvent({
      kind: isHeavy ? 'heavy_hit' : 'hit',
      x: defender.x,
      y: defender.y - 90,
      color: isHeavy ? '#F59E0B' : '#F1F5F9',
      text: isHeavy ? `${dmg}!` : `${dmg}`,
    });
  }

  private checkArmorBreak(actor: ServerActor): void {
    if (actor.armorId === 'none' || actor.armorBroken) return;
    if (actor.hp > 0 && actor.hp <= Math.round(actor.maxHp * 0.35)) {
      actor.armorBroken = true;
      const armor = ARMOR_DEFINITIONS[actor.armorId] ?? ARMOR_DEFINITIONS.none;
      this.pushEvent({
        kind: 'armor_break',
        x: actor.x,
        y: actor.y - 48,
        color: armor.trimHex,
        text: 'ARMOR BROKEN!',
      });
    }
  }

  private resolvePushApart(): void {
    const dx = this.p2.x - this.p1.x;
    const dy = Math.abs(this.p2.y - this.p1.y);
    if (Math.abs(dx) < 36 && dy < 65) {
      const push = (36 - Math.abs(dx)) * 0.5;
      const sign = dx >= 0 ? 1 : -1;
      this.p1.x -= sign * push;
      this.p2.x += sign * push;
    }
  }

  private updateHeals(dt: number): void {
    this.healSpawnTimer -= dt;
    if (this.healSpawnTimer <= 0) {
      this.healSpawnTimer = 9.5 + Math.random() * 2.5;
      if (this.heals.length < 2) {
        const spots = [
          { x: 0, y: -32 },
          { x: -165, y: -32 },
          { x: 165, y: -32 },
          ...this.stratum.mapLayout.platforms.map((p) => ({ x: p.x, y: p.y - 32 })),
        ];
        const spot = spots[Math.floor(Math.random() * spots.length)];
        this.heals.push({ x: spot.x, y: spot.y, amount: 22, life: 0, maxLife: 16 });
        this.pushEvent({
          kind: 'heal',
          x: spot.x,
          y: spot.y - 24,
          color: '#34D399',
          text: 'REPAIR +22',
        });
      }
    }

    for (let i = this.heals.length - 1; i >= 0; i--) {
      const h = this.heals[i];
      h.life += dt;
      if (h.life >= h.maxLife) {
        this.heals.splice(i, 1);
        continue;
      }
      for (const actor of [this.p1, this.p2]) {
        if (actor.action === 'ko' || actor.hp <= 0 || actor.hp >= actor.maxHp) continue;
        if (Math.abs(actor.x - h.x) <= 34 && Math.abs(actor.y - 38 - h.y) <= 42) {
          const healed = Math.min(h.amount, actor.maxHp - actor.hp);
          actor.hp += healed;
          this.pushEvent({
            kind: 'heal',
            x: actor.x,
            y: actor.y - 92,
            color: '#34D399',
            text: `HEAL +${Math.round(healed)}`,
          });
          this.heals.splice(i, 1);
          break;
        }
      }
    }
  }

  private updateHazards(dt: number): void {
    if (this.stratum.hazard === 'steam_vents') {
      this.hazardTimer -= dt;
      if (this.hazardTimer <= 0) {
        this.hazardTimer = 4.5;
        this.hazardActiveWindow = 0.9;
      }
      if (this.hazardActiveWindow > 0) {
        this.hazardActiveWindow -= dt;
        for (const actor of [this.p1, this.p2]) {
          if (Math.abs(actor.x) < 62 && actor.y > -35 && actor.vy >= -120) {
            actor.vy = -560;
            actor.grounded = false;
            this.pushEvent({ kind: 'steam', x: actor.x, y: actor.y });
          }
        }
      }
    } else if (this.stratum.hazard === 'apex_shock') {
      this.hazardTimer -= dt;
      if (this.hazardTimer <= 0) {
        this.hazardTimer = 5.5;
        this.pushEvent({ kind: 'shock', x: 0, y: -14, color: '#FBBF24' });
        for (const actor of [this.p1, this.p2]) {
          if (actor.grounded && Math.abs(actor.x) < 130) {
            if (actor.equippedRelic === 'aegis_barrier' && actor.relicTimer > 0) continue;
            actor.vy = -340;
            actor.vx += (actor.x >= 0 ? 1 : -1) * 280;
            actor.grounded = false;
            actor.hp = Math.max(0, actor.hp - 6);
            this.checkArmorBreak(actor);
          }
        }
      }
    }
  }

  private finalize(isTimeout: boolean): void {
    if (this.ended) return;
    this.ended = true;
    this.destroy();

    const p1Pct = this.p1.hp / this.p1.maxHp;
    const p2Pct = this.p2.hp / this.p2.maxHp;
    const p1Won = isTimeout ? p1Pct >= p2Pct : this.p2.hp <= 0;
    const winner = p1Won ? this.p1 : this.p2;
    const loser = p1Won ? this.p2 : this.p1;

    this.onMatchEnded({
      matchId: this.matchId,
      winnerPlayerId: winner.playerId,
      loserPlayerId: loser.playerId,
      koMethod: isTimeout ? 'timeout' : loser.lastHitMethod,
      durationSec: Math.max(1, Math.round(this.elapsed)),
      fighters: [this.toSnapshot(this.p1), this.toSnapshot(this.p2)],
    });
  }

  private toSnapshot(
    a: ServerActor,
    hideFromOpponent = false
  ): OnlineFighterSnapshot {
    const stealthActive = a.cloakTimer > 0;
    const mask = hideFromOpponent && stealthActive;
    return {
      playerId: a.playerId,
      friendCode: a.friendCode,
      handle: a.handle,
      title: a.title,
      rigId: a.rigId,
      armorId: a.armorId,
      armorBroken: a.armorBroken,
      appearance: a.appearance,
      gender: a.gender,
      premadeSkin: a.premadeSkin,
      customSkin: a.customSkin,
      customSkinEquipped: a.customSkinEquipped,
      cyberTier: a.cyberTier,
      scarsCount: a.scarsCount,
      spireRank: a.spireRank,
      x: mask ? 0 : Math.round(a.x * 10) / 10,
      y: mask ? 0 : Math.round(a.y * 10) / 10,
      vx: mask ? 0 : Math.round(a.vx),
      vy: mask ? 0 : Math.round(a.vy),
      facing: a.facing,
      grounded: mask ? true : a.grounded,
      action: mask ? 'idle' : a.action,
      actionProgress:
        mask || a.actionDuration <= 0
          ? 0
          : clamp(a.actionTimer / a.actionDuration, 0, 1),
      hitFlash: a.hitFlashTimer > 0,
      scaleX: mask ? 1 : Number(a.scaleX.toFixed(2)),
      scaleY: mask ? 1 : Number(a.scaleY.toFixed(2)),
      walkCycle: mask ? 0 : Number(a.walkCycle.toFixed(2)),
      hp: Math.round(a.hp),
      maxHp: a.maxHp,
      stamina: Math.round(a.stamina),
      parryReady: a.stamina >= 20,
      comboHits: a.comboHits,
      damageDealt: Math.round(a.damageDealt),
      parriesLanded: a.parriesLanded,
      stealthActive,
      cloakRemaining: Number(a.cloakTimer.toFixed(1)),
      cloakUsed: a.cloakUsed,
      hasCloak: a.cloakEquipped,
      equippedRelic: a.equippedRelic,
      relicUsed: a.relicUsed,
      relicRemaining: Number(a.relicTimer.toFixed(1)),
    };
  }

  public getSnapshotFor(viewerPlayerId: string): OnlineMatchSnapshot {
    const hideP1 = viewerPlayerId !== this.p1.playerId && this.p1.cloakTimer > 0;
    const hideP2 = viewerPlayerId !== this.p2.playerId && this.p2.cloakTimer > 0;
    const filteredEvents = this.pendingEvents.filter((ev) => {
      if (
        ev.kind === 'jump' ||
        ev.kind === 'dash' ||
        ev.kind === 'whoosh' ||
        ev.kind === 'portal' ||
        ev.kind === 'cloak'
      ) {
        if (hideP1 && ev.targetPlayerId === this.p1.playerId) return false;
        if (hideP2 && ev.targetPlayerId === this.p2.playerId) return false;
      }
      return true;
    });

    return {
      matchId: this.matchId,
      stratumId: this.stratum.id,
      timeRemaining: Math.ceil(this.timeRemaining),
      banner: this.banner,
      heals: this.heals.map((h) => ({ ...h })),
      fighters: [
        this.toSnapshot(this.p1, hideP1),
        this.toSnapshot(this.p2, hideP2),
      ],
      events: filteredEvents,
    };
  }

  public getSnapshot(): OnlineMatchSnapshot {
    return {
      matchId: this.matchId,
      stratumId: this.stratum.id,
      timeRemaining: Math.ceil(this.timeRemaining),
      banner: this.banner,
      heals: this.heals.map((h) => ({ ...h })),
      fighters: [this.toSnapshot(this.p1), this.toSnapshot(this.p2)],
      events: [...this.pendingEvents],
    };
  }
}
