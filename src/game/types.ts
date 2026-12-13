export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type RigId =
  | 'striker'
  | 'juggernaut'
  | 'acrobat'
  | 'duelist'
  | 'berserker'
  | 'phantom'
  | 'warden';

export type FighterGender = 'boy' | 'girl';

export type PremadeSkinId =
  | 'none'
  | 'cyber_kitsune'
  | 'royal_valkyrie'
  | 'shadow_shinobi'
  | 'solar_paladin'
  | 'crimson_oni'
  | 'astral_empress';

export interface PremadeSkinDefinition {
  id: Exclude<PremadeSkinId, 'none'>;
  name: string;
  cost: number;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  eyeHex: string;
  tagline: string;
  description: string;
}

export type CustomFrontPattern =
  | 'solid'
  | 'stripe'
  | 'chevron'
  | 'grid'
  | 'split'
  | 'flames';

export type CustomBackMotif =
  | 'none'
  | 'emblem_cape'
  | 'split_wings'
  | 'thruster_stripes'
  | 'halo_crest';

export type CustomEyeStyle =
  | 'visor_slit'
  | 'sharp_eyes'
  | 'round_eyes'
  | 'cat_eyes'
  | 'cyber_goggles'
  | 'star_eyes';

export type CustomFaceDetail =
  | 'neutral'
  | 'smirk'
  | 'fangs'
  | 'blush'
  | 'scar'
  | 'cyber_mark';

export interface CustomSkinDesign {
  frontPattern: CustomFrontPattern;
  frontPrimaryHex: string;
  frontSecondaryHex: string;
  frontGlowHex: string;
  backMotif: CustomBackMotif;
  backPrimaryHex: string;
  backTrimHex: string;
  headBaseHex: string;
  eyeStyle: CustomEyeStyle;
  eyeColorHex: string;
  faceDetail: CustomFaceDetail;
}

export type TutorialActionKey =
  | 'move'
  | 'jump'
  | 'drop'
  | 'strike'
  | 'kick'
  | 'dash'
  | 'parry'
  | 'rules_read'
  | 'sparring_hit';

export type HeadAccessoryId =
  | 'none'
  | 'horned_helm'
  | 'samurai_crest'
  | 'mohawk_fin'
  | 'halo_ring'
  | 'spire_crown'
  | 'cyber_ears'
  | 'oni_visor_crest'
  | 'astral_antlers';

export type BackAccessoryId =
  | 'none'
  | 'tattered_scarf'
  | 'jet_wings'
  | 'plasma_thrusters'
  | 'spiked_mantle'
  | 'volt_pack'
  | 'shadow_scythes'
  | 'phoenix_plumes'
  | 'katana_rig'
  | 'holo_banner'
  | 'spider_arms'
  | 'seraph_wings'
  | 'rail_cannon_pack'
  | 'halo_thruster_wheel'
  | 'phantom_cloak_cape'
  | 'crimson_blade_fan';

export type AuraId =
  | 'none'
  | 'ember_sparks'
  | 'arc_static'
  | 'void_ring'
  | 'emerald_orbit'
  | 'crimson_flames'
  | 'starlight_field';

export type ArmorSkinId =
  | 'none'
  | 'neon_splatter'
  | 'hazard_tag'
  | 'cyber_camo'
  | 'molten_graffiti'
  | 'chromatic_stencil'
  | 'emerald_dragon'
  | 'blood_katakana'
  | 'quantum_grid'
  | 'void_nebula';

export type HairStyleId =
  | 'none'
  | 'apex_spikes'
  | 'twin_braids'
  | 'samurai_topknot'
  | 'flame_mane'
  | 'cyber_pompadour'
  | 'oni_long_mane'
  | 'orbital_locks'
  | 'valkyrie_plume';

export type FaceAccessoryId =
  | 'none'
  | 'tactical_shades'
  | 'oni_half_mask'
  | 'fang_respirator'
  | 'holo_scouter'
  | 'kitsune_mask'
  | 'cyber_cyclops'
  | 'skull_jaw'
  | 'emerald_monocle';

export type PetId =
  | 'none'
  | 'repair_bot'
  | 'cyber_raven'
  | 'spark_wisp'
  | 'mecha_drake'
  | 'holo_fox'
  | 'volt_owl'
  | 'jade_serpent'
  | 'mini_titan';

export type WeaponFxId =
  | 'none'
  | 'emerald_slash'
  | 'void_lightning'
  | 'solar_flare'
  | 'frost_shatter'
  | 'crimson_phantom'
  | 'chromatic_storm';

export type TacticalRelicId =
  | 'none'
  | 'cloak'
  | 'nano_regen'
  | 'aegis_barrier'
  | 'hyper_overdrive'
  | 'chrono_blink'
  | 'vamp_core'
  | 'emerald_nova';

export interface TacticalRelicDefinition {
  id: Exclude<TacticalRelicId, 'none'>;
  name: string;
  shortLabel: string;
  emeraldCost: number;
  durationSec: number;
  accentHex: string;
  description: string;
}

export type ArmorId =
  | 'none'
  | 'scrap_vest'
  | 'ceramic_brigade'
  | 'titanium_aegis'
  | 'obsidian_carapace'
  | 'sovereign_gold'
  | 'paladin_aegis'
  | 'plasma_drake'
  | 'void_celestial'
  | 'eternity_aegis';

export interface ArmorDefinition {
  id: ArmorId;
  name: string;
  material: string;
  bonusHp: number;
  cost: number;
  primaryHex: string;
  trimHex: string;
  description: string;
}

export interface FighterAppearance {
  chassisColor: string;
  accentColor: string;
  headgear: HeadAccessoryId;
  backGear: BackAccessoryId;
  aura: AuraId;
  armorSkin?: ArmorSkinId;
  hairStyle?: HairStyleId;
  faceGear?: FaceAccessoryId;
  pet?: PetId;
  weaponFx?: WeaponFxId;
}

export type ArenaHazardType =
  | 'none'
  | 'steam_vents'
  | 'mag_walls'
  | 'neon_ice'
  | 'low_gravity'
  | 'laser_walls'
  | 'apex_shock';

export interface ArenaPlatform {
  x: number;
  y: number; // Negative = above main floor (y = 0)
  halfW: number;
  tier: number; // 1 = low, 2 = mid, 3 = high, 4 = apex, 5..6 = summit
  label?: string;
}

export interface ArenaPortal {
  id: string;
  x: number;
  y: number; // Center Y above floor/platform (e.g. -42 or platform.y - 42)
  targetPortalId: string;
  colorHex: string;
  label: string;
}

export interface StratumMapLayout {
  ceilingY: number;
  heightTiers: number;
  platforms: ArenaPlatform[];
  portals: ArenaPortal[];
}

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
  mapLayout: StratumMapLayout;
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
  gender?: FighterGender;
  appearance?: FighterAppearance;
  armorId?: ArmorId;
  premadeSkin?: PremadeSkinId;
  customSkin?: CustomSkinDesign;
  customSkinEquipped?: boolean;
  friendCode?: string;
  playerId?: string;
  isBoss?: boolean;
  isFriendChallenge?: boolean;
  isOnlineHuman?: boolean;
  isDisguisedOnlineBot?: boolean;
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

export interface FriendEntry {
  playerId: string;
  friendCode: string;
  handle: string;
  rigId: RigId;
  armorId: ArmorId;
  spireRank: number;
  addedAt: number;
  gender?: FighterGender;
  appearance?: FighterAppearance;
  premadeSkin?: PremadeSkinId;
  customSkin?: CustomSkinDesign;
  customSkinEquipped?: boolean;
}

export interface OnlinePlayerSummary {
  playerId: string;
  friendCode: string;
  handle: string;
  rigId: RigId;
  armorId: ArmorId;
  stratumId: number;
  spireRank: number;
  status: 'online' | 'queue' | 'in_match';
  appearance: FighterAppearance;
  gender?: FighterGender;
  premadeSkin?: PremadeSkinId;
  customSkin?: CustomSkinDesign;
  customSkinEquipped?: boolean;
}

export type GiftCategory =
  | 'armor'
  | 'head'
  | 'back'
  | 'aura'
  | 'chassis_color'
  | 'accent_color';

export interface GiftPayload {
  id: string;
  fromPlayerId: string;
  fromHandle: string;
  fromFriendCode: string;
  toPlayerId: string;
  category: GiftCategory;
  itemId: string;
  itemName: string;
  cost: number;
  createdAt: number;
}

export interface GiftCartItem {
  category: GiftCategory;
  itemId: string;
  itemName: string;
  cost: number;
  swatchHex?: string;
}

export interface IncomingDuelInvite {
  inviteId: string;
  fromPlayerId: string;
  fromHandle: string;
  fromFriendCode: string;
  fromRigId: RigId;
  fromStratumId: number;
  fromRank: number;
  stratumId?: number;
  stratumName?: string;
  createdAt: number;
}

export interface OnlineCombatInput {
  left: boolean;
  right: boolean;
  jumpHeld: boolean;
  jumpPressed: boolean;
  dropPressed: boolean;
  strikePressed: boolean;
  kickPressed: boolean;
  dashPressed: boolean;
  parryPressed: boolean;
  cloakPressed?: boolean;
}

export interface OnlineFighterSnapshot {
  playerId: string;
  friendCode?: string;
  handle: string;
  title: string;
  rigId: RigId;
  armorId: ArmorId;
  armorBroken: boolean;
  appearance: FighterAppearance;
  gender?: FighterGender;
  premadeSkin?: PremadeSkinId;
  customSkin?: CustomSkinDesign;
  customSkinEquipped?: boolean;
  cyberTier: 0 | 1 | 2 | 3;
  scarsCount: number;
  spireRank: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  action: 'idle' | 'strike' | 'kick' | 'dash' | 'parry' | 'stunned' | 'ko';
  actionProgress: number;
  hitFlash: boolean;
  scaleX: number;
  scaleY: number;
  walkCycle: number;
  hp: number;
  maxHp: number;
  stamina: number;
  parryReady: boolean;
  comboHits: number;
  damageDealt: number;
  parriesLanded: number;
  stealthActive?: boolean;
  cloakRemaining?: number;
  cloakUsed?: boolean;
  hasCloak?: boolean;
  equippedRelic?: TacticalRelicId;
  relicUsed?: boolean;
  relicRemaining?: number;
}

export interface OnlineMatchEvent {
  seq: number;
  kind:
    | 'hit'
    | 'heavy_hit'
    | 'parry'
    | 'armor_break'
    | 'heal'
    | 'portal'
    | 'jump'
    | 'dash'
    | 'whoosh'
    | 'ko'
    | 'steam'
    | 'shock'
    | 'laser'
    | 'cloak'
    | 'relic'
    | 'countdown'
    | 'go';
  x: number;
  y: number;
  color?: string;
  text?: string;
  targetPlayerId?: string;
  isPlayerActor?: boolean;
}

export interface OnlineMatchSnapshot {
  matchId: string;
  stratumId: number;
  timeRemaining: number;
  banner: string | null;
  heals: { x: number; y: number; amount: number; life: number; maxLife: number }[];
  fighters: [OnlineFighterSnapshot, OnlineFighterSnapshot];
  events: OnlineMatchEvent[];
}

export interface PlayerSaveData {
  playerId: string;
  friendCode: string;
  handle: string;
  hasCompletedOnboarding: boolean;
  tutorialCompleted: boolean;
  birthYear: number | null;
  gender: FighterGender;
  safeCreds: number;
  pocketCreds: number;
  emeralds: number;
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
  armorId: ArmorId;
  unlockedArmors: ArmorId[];
  unlockedPremadeSkins: PremadeSkinId[];
  premadeSkin: PremadeSkinId;
  hasCustomSkinStudio: boolean;
  customSkin: CustomSkinDesign;
  customSkinEquipped: boolean;
  tuning: PhysicsTuning;
  appearance: FighterAppearance;
  unlockedAccessories: string[];
  unlockedEmeraldItems: string[];
  unlockedRelics: TacticalRelicId[];
  equippedRelic: TacticalRelicId;
  hasInvisibilityCloak: boolean;
  cloakEquipped: boolean;
  unlockedColors: string[];
  savedArenas: number[];
  friends: FriendEntry[];
  lineage: LimbLineage;
  unlockedTrophies: string[];
  heuristic: HeuristicProfile;
  pendingRivalry: RivalryEvent | null;
  soundMuted: boolean;
  soundVolume: number;
}

export interface MatchResultSnapshot {
  won: boolean;
  winnerHandle: string;
  isBossMatch: boolean;
  isRivalryMatch: boolean;
  isFriendChallenge: boolean;
  isOnlineMatch?: boolean;
  isLocal2P?: boolean;
  opponentHandle: string;
  opponentTitle: string;
  opponentRig: RigId;
  opponentArmorId?: ArmorId;
  opponentGender?: FighterGender;
  opponentPremadeSkin?: PremadeSkinId;
  opponentCustomSkin?: CustomSkinDesign;
  opponentCustomSkinEquipped?: boolean;
  opponentAppearance?: FighterAppearance;
  opponentCyberTier?: 0 | 1 | 2 | 3;
  opponentScarsCount?: number;
  opponentFriendCode?: string;
  opponentPlayerId?: string;
  stratumId: number;
  durationSec: number;
  playerHpRemaining: number;
  playerMaxHp: number;
  damageDealt: number;
  parriesLanded: number;
  koMethod: 'strike' | 'kick' | 'hazard' | 'parry_counter' | 'timeout';
  pocketBefore: number;
  rewardEarned: number;
  emeraldsEarned: number;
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
  ap?: [string, string, HeadAccessoryId, BackAccessoryId, AuraId]; // custom appearance
  em?: [ArmorSkinId, HairStyleId, FaceAccessoryId, PetId, WeaponFxId]; // emerald cosmetics
  ar?: ArmorId; // armorId
  gd?: FighterGender; // gender
  ps?: PremadeSkinId; // premadeSkin
  fc?: string; // friendCode
  pid?: string; // playerId
}

export interface HudLiveState {
  playerHp: number;
  playerMaxHp: number;
  playerStamina: number;
  playerParryReady: boolean;
  playerArmorBroken: boolean;
  playerEquippedRelic: TacticalRelicId;
  playerRelicUsed: boolean;
  playerRelicRemaining: number;
  playerHasCloak: boolean;
  playerCloakUsed: boolean;
  playerCloakRemaining: number;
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
  arenaName: string;
  isTutorial?: boolean;
  isLocal2P?: boolean;
  player1Handle?: string;
  isReplayMode: boolean;
  replayProgress: number;
}
