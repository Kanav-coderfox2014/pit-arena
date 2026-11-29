export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type RigId = 'striker' | 'juggernaut' | 'acrobat' | 'duelist';

export type ArenaHazardType =
  | 'none'
  | 'steam_vents'
  | 'mag_walls'
  | 'neon_ice'
  | 'low_gravity'
  | 'laser_walls'
  | 'apex_shock';

export interface PhysicsTuning {
  /** 0 (top-heavy fast lean) to 100 (low-slung anti-knockback stability) */
  centerOfGravity: number;
  /** 0 (light whip limbs, faster windup) to 100 (heavy mass limbs, higher impact) */
  limbMass: number;
  /** 0 (controlled micro-step) to 100 (explosive burst dash) */
  dashImpulse: number;
}

export interface DerivedRigStats {
  moveSpeed: number;
  jumpForce: number;
  dashSpeed: number;
  strikeWindup: number;
  strikeDamage: number;
  kickDamage: number;
  knockbackPower: number;
  knockbackResist: number;
  parryWindow: number;
  airControl: number;
  gravityScale: number;
  staminaRegen: number;
  /** Balanced power budget check: horizontal trade-offs never inflate total HP */
  maxHp: number;
}

export interface HeuristicProfile {
  /** 0..1 tendency to close distance aggressively */
  aggression: number;
  /** 0..1 frequency of jump/aerial approaches */
  jumpRate: number;
  /** 0..1 preference for heavy kicks vs fast jabs */
  kickRatio: number;
  /** 0..1 reaction probability to parry incoming attacks */
  parryReflex: number;
  /** 0..1 dash usage rate */
  dashFrequency: number;
  /** Total matches recorded into this Shadow AI Ghost */
  matchesSampled: number;
}

export interface LimbLineage {
  rightGauntletName: string;
  rightGauntletKOs: number;
  leftBootName: string;
  leftBootKnockdowns: number;
  cyberLimbTier: 0 | 1 | 2 | 3;
  scarsCount: number;
  equippedTrophy: string | null;
}

export interface StratumDefinition {
  id: number;
  name: string;
  subtitle: string;
  slotCapLabel: string;
  slotCapNumber: number | null;
  hazard: ArenaHazardType;
  hazardLabel: string;
  accentHex: string;
  floorHex: string;
  bgTopHex: string;
  bgBottomHex: string;
  baseStake: number;
  bossName: string;
  bossTitle: string;
  bossRig: RigId;
  bossHeuristic: HeuristicProfile;
}

export interface RivalFighter {
  id: string;
  handle: string;
  title: string;
  stratumId: number;
  rankPosition: number;
  rigId: RigId;
  tuning: PhysicsTuning;
  heuristic: HeuristicProfile;
  cyberLimbTier: 0 | 1 | 2 | 3;
  scarsCount: number;
  trophyHeld: string | null;
  accentColor: string;
  isBoss?: boolean;
  isFriendChallenge?: boolean;
}

export interface RivalryEvent {
  id: string;
  rivalHandle: string;
  rivalId: string;
  stratumId: number;
  summary: string;
  stolenTrophy: string | null;
  resolved: boolean;
}

export interface PlayerSaveData {
  handle: string;
  safeCreds: number;
  pocketCreds: number;
  currentStreak: number;
  bestStreak: number;
  carriedHpRatio: number;
  currentStratum: number;
  highestStratum: number;
  spireRank: number;
  bossContractWins: number;
  totalWins: number;
  totalLosses: number;
  rigId: RigId;
  unlockedRigs: RigId[];
  tuning: PhysicsTuning;
  lineage: LimbLineage;
  unlockedTrophies: string[];
  heuristic: HeuristicProfile;
  pendingRivalry: RivalryEvent | null;
  soundMuted: boolean;
}

export interface MatchResultSnapshot {
  won: boolean;
  isBossMatch: boolean;
  isRivalryMatch: boolean;
  isFriendChallenge: boolean;
  opponentHandle: string;
  opponentTitle: string;
  opponentRig: RigId;
  stratumId: number;
  durationSec: number;
  playerHpRemaining: number;
  playerMaxHp: number;
  damageDealt: number;
  parriesLanded: number;
  koMethod: 'strike' | 'kick' | 'hazard' | 'parry_counter' | 'timeout';
  pocketBefore: number;
  rewardEarned: number;
  pocketAfter: number;
  streakAfter: number;
  bossContractProgress: number;
  bossContractRequired: number;
  ascendedToStratum: number | null;
  trophyWon: string | null;
  trophyLost: string | null;
  cyberTierUpgraded: boolean;
}

export interface ChallengeDNA {
  h: string; // handle
  r: RigId; // rigId
  s: number; // stratum
  rk: number; // spireRank
  t: [number, number, number]; // tuning [cog, mass, dash]
  ai: [number, number, number, number, number]; // [aggr, jump, kick, parry, dash]
  c: 0 | 1 | 2 | 3; // cyberLimbTier
  sc: number; // scarsCount
  tr: string | null; // trophy
}

export interface HudLiveState {
  playerHp: number;
  playerMaxHp: number;
  playerStamina: number;
  playerParryReady: boolean;
  opponentHp: number;
  opponentMaxHp: number;
  opponentStamina: number;
  opponentHandle: string;
  opponentTitle: string;
  opponentIsBoss: boolean;
  roundTimeRemaining: number;
  crowdWatching: number;
  crowdBackingChallengerPct: number;
  comboCount: number;
  combatBanner: string | null;
  isReplayMode: boolean;
  replayProgress: number;
}
