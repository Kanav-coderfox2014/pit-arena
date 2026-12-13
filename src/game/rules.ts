import {
  ACCENT_COLOR_PRESETS,
  ARMOR_DEFINITIONS,
  ARMOR_SKIN_OPTIONS,
  AURA_ACCESSORIES,
  BACK_ACCESSORIES,
  BOSS_CONTRACT_REQUIRED_WINS,
  CHASSIS_COLOR_PRESETS,
  CUSTOM_CHROMA_COST,
  CUSTOM_SKIN_STUDIO_COST,
  DEFAULT_APPEARANCE,
  DEFAULT_CUSTOM_SKIN,
  DISGUISED_ONLINE_HANDLES,
  DISGUISED_ONLINE_TITLES,
  EMERALD_BACK_ACCESSORIES,
  FACE_ACCESSORIES,
  HAIR_ACCESSORIES,
  HEAD_ACCESSORIES,
  INVISIBILITY_CLOAK_COST,
  PET_ACCESSORIES,
  PREMADE_SKINS,
  RIG_DEFINITIONS,
  RIVAL_TEMPLATES,
  STRATA,
  TACTICAL_RELICS,
  WEAPON_FX_ACCESSORIES,
} from './constants.ts';
import type {
  ArmorId,
  ArmorSkinId,
  AuraId,
  BackAccessoryId,
  ChallengeDNA,
  CustomSkinDesign,
  DerivedRigStats,
  FaceAccessoryId,
  FighterAppearance,
  FighterGender,
  FriendEntry,
  GiftCategory,
  GiftPayload,
  HairStyleId,
  HeadAccessoryId,
  HeuristicProfile,
  PetId,
  PhysicsTuning,
  PlayerSaveData,
  PremadeSkinId,
  RigId,
  RivalFighter,
  RivalryEvent,
  StratumDefinition,
  TacticalRelicId,
  WeaponFxId,
} from './types.ts';

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function getStratum(stratumId: number): StratumDefinition {
  return STRATA[clamp(Math.round(stratumId) - 1, 0, STRATA.length - 1)];
}

/**
 * Horizontal Rig Tuning: converts Rig Module + Physics Tuning sliders (0..100)
 * into balanced kinematic trade-offs. Never inflates raw maxHp!
 */
export function computeDerivedRigStats(
  rigId: RigId,
  tuning: PhysicsTuning,
  stratumId: number = 1,
  armorId: ArmorId = 'none'
): DerivedRigStats {
  const rig = RIG_DEFINITIONS[rigId];
  const armor = ARMOR_DEFINITIONS[armorId] ?? ARMOR_DEFINITIONS.none;
  const cog = clamp(tuning.centerOfGravity, 0, 100) / 100; // 0 = high/agile, 1 = low/grounded
  const mass = clamp(tuning.limbMass, 0, 100) / 100; // 0 = fast/light, 1 = heavy/hard
  const dash = clamp(tuning.dashImpulse, 0, 100) / 100; // 0 = tight regen, 1 = explosive dash

  const stratum = getStratum(stratumId);
  const gravityScale = stratum.hazard === 'low_gravity' ? 0.58 : 1.0;

  return {
    moveSpeed: (325 - cog * 45 - mass * 25) * rig.baseModifiers.moveSpeedMul,
    jumpForce: (615 - cog * 75) * rig.baseModifiers.jumpForceMul,
    dashSpeed: (580 + dash * 210) * rig.baseModifiers.dashSpeedMul,
    strikeWindup: (0.095 + mass * 0.065) * rig.baseModifiers.strikeWindupMul,
    strikeDamage: (11 + mass * 6) * rig.baseModifiers.strikeDamageMul,
    kickDamage: (17 + mass * 9) * rig.baseModifiers.kickDamageMul,
    knockbackPower: (0.85 + mass * 0.45) * rig.baseModifiers.knockbackPowerMul,
    knockbackResist: (0.82 + cog * 0.48) * rig.baseModifiers.knockbackResistMul,
    parryWindow: (0.21 + (1 - dash) * 0.06) * rig.baseModifiers.parryWindowMul,
    airControl: (0.68 + (1 - cog) * 0.35) * rig.baseModifiers.airControlMul,
    gravityScale,
    staminaRegen: (24 + (1 - dash) * 10) * rig.baseModifiers.staminaRegenMul,
    maxHp: 100 + armor.bonusHp,
  };
}

/**
 * Generates an instant Shadow AI Rival (or Boss) for the player's current Stratum.
 */
export function pickStratumOpponent(
  save: PlayerSaveData,
  options?: { forceBoss?: boolean; forceRivalId?: string }
): RivalFighter {
  const stratum = getStratum(save.currentStratum);
  const matchedGender: FighterGender = save.gender === 'girl' ? 'girl' : 'boy';

  if (options?.forceBoss) {
    return {
      id: `boss-stratum-${stratum.id}`,
      handle: stratum.bossName,
      title: stratum.bossTitle,
      stratumId: stratum.id,
      gender: matchedGender,
      rankPosition:
        stratum.id === STRATA.length
          ? 1
          : Math.max(25, (STRATA.length + 1 - stratum.id) * 480),
      rigId: stratum.bossRig,
      tuning: {
        centerOfGravity: Math.min(95, 48 + stratum.id * 2),
        limbMass: Math.min(95, 50 + stratum.id * 2),
        dashImpulse: Math.min(95, 52 + stratum.id * 2),
      },
      heuristic: stratum.bossHeuristic,
      cyberLimbTier: stratum.id >= 6 ? 3 : stratum.id >= 3 ? 2 : 1,
      scarsCount: Math.min(24, stratum.id + 1),
      trophyHeld: `${stratum.name} Seal`,
      accentColor: stratum.accentHex,
      appearance: {
        chassisColor: stratum.id >= 8 ? '#E2E8F0' : stratum.id >= 6 ? '#FDE68A' : '#475569',
        accentColor: stratum.accentHex,
        headgear:
          stratum.id >= 42
            ? 'astral_antlers'
            : stratum.id >= 26
            ? 'oni_visor_crest'
            : stratum.id >= 10 || stratum.id === 7
            ? 'spire_crown'
            : stratum.id >= 4
            ? 'samurai_crest'
            : 'horned_helm',
        backGear:
          stratum.id >= 40
            ? 'phoenix_plumes'
            : stratum.id >= 24
            ? 'shadow_scythes'
            : stratum.id >= 14
            ? 'volt_pack'
            : stratum.id >= 5
            ? 'jet_wings'
            : stratum.id >= 3
            ? 'plasma_thrusters'
            : 'spiked_mantle',
        aura:
          stratum.id >= 40
            ? 'starlight_field'
            : stratum.id >= 25
            ? 'crimson_flames'
            : stratum.id >= 15
            ? 'emerald_orbit'
            : stratum.id >= 6
            ? 'void_ring'
            : stratum.id >= 3
            ? 'arc_static'
            : 'ember_sparks',
      },
      armorId:
        stratum.id >= 44
          ? 'eternity_aegis'
          : stratum.id >= 32
          ? 'void_celestial'
          : stratum.id >= 22
          ? 'plasma_drake'
          : stratum.id >= 14
          ? 'paladin_aegis'
          : stratum.id >= 7
          ? 'sovereign_gold'
          : stratum.id >= 5
          ? 'obsidian_carapace'
          : stratum.id >= 3
          ? 'titanium_aegis'
          : stratum.id >= 2
          ? 'scrap_vest'
          : 'none',
      isBoss: true,
    };
  }

  let template = RIVAL_TEMPLATES[0];
  if (options?.forceRivalId) {
    template =
      RIVAL_TEMPLATES.find((r) => r.id === options.forceRivalId) ?? RIVAL_TEMPLATES[0];
  } else {
    const idx =
      (save.totalWins + save.totalLosses + save.currentStreak + save.currentStratum) %
      RIVAL_TEMPLATES.length;
    template = RIVAL_TEMPLATES[idx];
  }

  const rankOffset = Math.max(2, save.spireRank - (15 + save.currentStreak * 20));
  // Scale AI reaction smoothly across all 50 strata
  const stratumDifficultyScale = 0.72 + Math.min(1.15, (stratum.id - 1) * 0.024);

  return {
    ...template,
    stratumId: stratum.id,
    gender: matchedGender,
    rankPosition: rankOffset,
    heuristic: {
      ...template.heuristic,
      aggression: clamp(template.heuristic.aggression * stratumDifficultyScale, 0.35, 0.96),
      parryReflex: clamp(template.heuristic.parryReflex * stratumDifficultyScale, 0.12, 0.9),
    },
    cyberLimbTier: (Math.min(3, Math.floor((stratum.id + template.cyberLimbTier) / 2)) as 0 | 1 | 2 | 3),
  };
}

/**
 * Push-Your-Luck Double Down calculation:
 * Winning adds stake * streakMultiplier to volatile pocketCreds.
 * Choosing Double Down carries 65% HP into the next match for 2x stakes.
 */
export function getStreakMultiplier(streak: number): number {
  if (streak <= 0) return 1;
  return Math.min(8, Math.pow(2, streak));
}

export function calculateMatchReward(
  stratumId: number,
  streakBeforeWin: number,
  isBossMatch: boolean
): number {
  const stratum = getStratum(stratumId);
  const mult = getStreakMultiplier(streakBeforeWin);
  const bossBonus = isBossMatch ? 2.2 : 1;
  return Math.round(stratum.baseStake * mult * bossBonus);
}

export function calculateBossEmeraldReward(stratumId: number): number {
  const s = clamp(Math.round(stratumId), 1, STRATA.length);
  return 25 + s * 15 + (s === STRATA.length ? 60 : 0);
}

export function applyMatchOutcome(
  save: PlayerSaveData,
  params: {
    won: boolean;
    opponent: RivalFighter;
    koMethod: 'strike' | 'kick' | 'hazard' | 'parry_counter' | 'timeout';
    matchHeuristics: Partial<HeuristicProfile>;
  }
): {
  nextSave: PlayerSaveData;
  rewardEarned: number;
  emeraldsEarned: number;
  ascendedToStratum: number | null;
  trophyWon: string | null;
  trophyLost: string | null;
  cyberTierUpgraded: boolean;
} {
  const { won, opponent, koMethod, matchHeuristics } = params;
  const updatedHeuristic = blendHeuristics(save.heuristic, matchHeuristics);
  let nextSave: PlayerSaveData = {
    ...save,
    heuristic: updatedHeuristic,
    lineage: { ...save.lineage },
    unlockedTrophies: [...save.unlockedTrophies],
  };

  let rewardEarned = 0;
  let emeraldsEarned = 0;
  let ascendedToStratum: number | null = null;
  let trophyWon: string | null = null;
  let trophyLost: string | null = null;
  let cyberTierUpgraded = false;

  if (won) {
    rewardEarned = calculateMatchReward(
      save.currentStratum,
      save.currentStreak,
      Boolean(opponent.isBoss)
    );
    if (opponent.isBoss) {
      emeraldsEarned = calculateBossEmeraldReward(save.currentStratum);
      nextSave.emeralds = (nextSave.emeralds ?? 0) + emeraldsEarned;
    }
    const nextStreak = save.currentStreak + 1;
    nextSave.pocketCreds += rewardEarned;
    nextSave.currentStreak = nextStreak;
    nextSave.bestStreak = Math.max(save.bestStreak, nextStreak);
    nextSave.totalWins += 1;

    // Weapon / Limb Lineage tracking
    if (koMethod === 'kick') {
      nextSave.lineage.leftBootKnockdowns += 1;
    } else {
      nextSave.lineage.rightGauntletKOs += 1;
    }

    // Visual Scars & Cybernetic Limb Upgrades ("Scrap-to-Sovereign")
    const prevTier = nextSave.lineage.cyberLimbTier;
    const targetTier: 0 | 1 | 2 | 3 =
      nextSave.totalWins >= 12 || nextSave.highestStratum >= 5
        ? 3
        : nextSave.totalWins >= 5 || nextSave.highestStratum >= 3
        ? 2
        : nextSave.totalWins >= 2
        ? 1
        : 0;
    if (targetTier > prevTier) {
      nextSave.lineage.cyberLimbTier = targetTier;
      cyberTierUpgraded = true;
    }

    // Climb Spire Rank across 50 strata
    const rankGain = opponent.isBoss ? 520 : 120 + nextStreak * 45;
    nextSave.spireRank = Math.max(
      opponent.isBoss && save.currentStratum === STRATA.length ? 1 : 2,
      save.spireRank - rankGain
    );

    // Boss Contract & Stratum Ascension
    if (opponent.isBoss) {
      nextSave.bossContractWins = 0;
      if (save.currentStratum < STRATA.length) {
        ascendedToStratum = save.currentStratum + 1;
        nextSave.currentStratum = ascendedToStratum;
        nextSave.highestStratum = Math.max(nextSave.highestStratum, ascendedToStratum);
      }
    } else {
      nextSave.bossContractWins = Math.min(
        BOSS_CONTRACT_REQUIRED_WINS,
        save.bossContractWins + 1
      );
    }

    // Trophy Taking
    if (opponent.trophyHeld && !nextSave.unlockedTrophies.includes(opponent.trophyHeld)) {
      nextSave.unlockedTrophies.push(opponent.trophyHeld);
      if (!nextSave.lineage.equippedTrophy) {
        nextSave.lineage.equippedTrophy = opponent.trophyHeld;
      }
      trophyWon = opponent.trophyHeld;
    }

    // Clear rivalry if we just beat the nemesis
    if (
      nextSave.pendingRivalry &&
      nextSave.pendingRivalry.rivalHandle === opponent.handle
    ) {
      nextSave.pendingRivalry = { ...nextSave.pendingRivalry, resolved: true };
    }
  } else {
    // Defeat: Lose volatile pocketCreds, KEEP safeCreds & unlocked rigs (Extracted Bank vs Pocket Risk)
    // Earn a small scrap consolation (+15 Creds) into safeCreds so loss never soft-locks
    nextSave.pocketCreds = 0;
    nextSave.currentStreak = 0;
    nextSave.carriedHpRatio = 1;
    nextSave.totalLosses += 1;
    nextSave.safeCreds += 15;
    nextSave.lineage.scarsCount += 1;
    nextSave.spireRank = Math.min(25000, save.spireRank + 85);

    // Soft permadeath: if carrying an equipped trophy in a high-stakes streak, rival can rip it
    if (save.currentStreak >= 2 && nextSave.lineage.equippedTrophy) {
      trophyLost = nextSave.lineage.equippedTrophy;
      nextSave.unlockedTrophies = nextSave.unlockedTrophies.filter(
        (t) => t !== trophyLost
      );
      nextSave.lineage.equippedTrophy = nextSave.unlockedTrophies[0] ?? null;
    }

    // Leave Unfinished Business (Zeigarnik Effect)
    nextSave.pendingRivalry = createRivalryEvent(opponent, trophyLost);
  }

  return {
    nextSave,
    rewardEarned,
    emeraldsEarned,
    ascendedToStratum,
    trophyWon,
    trophyLost,
    cyberTierUpgraded,
  };
}

export function cashOutPocket(save: PlayerSaveData): PlayerSaveData {
  return {
    ...save,
    safeCreds: save.safeCreds + save.pocketCreds,
    pocketCreds: 0,
    currentStreak: 0,
    carriedHpRatio: 1,
  };
}

export function prepareDoubleDown(save: PlayerSaveData): PlayerSaveData {
  return {
    ...save,
    carriedHpRatio: 0.65, // Push your luck: stay in the cage at 65% HP for 2x stakes
  };
}

export function unlockOrEquipRig(
  save: PlayerSaveData,
  rigId: RigId
): { ok: boolean; nextSave: PlayerSaveData; reason?: string } {
  if (save.unlockedRigs.includes(rigId)) {
    return {
      ok: true,
      nextSave: { ...save, rigId },
    };
  }
  const cost = RIG_DEFINITIONS[rigId].unlockCost;
  if (save.safeCreds < cost) {
    return {
      ok: false,
      nextSave: save,
      reason: `Need ${cost} Safe Creds`,
    };
  }
  return {
    ok: true,
    nextSave: {
      ...save,
      safeCreds: save.safeCreds - cost,
      unlockedRigs: [...save.unlockedRigs, rigId],
      rigId,
    },
  };
}

export function unlockOrEquipArmor(
  save: PlayerSaveData,
  armorId: ArmorId
): { ok: boolean; nextSave: PlayerSaveData; reason?: string } {
  const armor = ARMOR_DEFINITIONS[armorId];
  if (!armor) {
    return { ok: false, nextSave: save, reason: 'Unknown armor' };
  }
  if (armor.cost === 0 || save.unlockedArmors.includes(armorId)) {
    return {
      ok: true,
      nextSave: {
        ...save,
        unlockedArmors: save.unlockedArmors.includes(armorId)
          ? save.unlockedArmors
          : [...save.unlockedArmors, armorId],
        armorId,
      },
    };
  }
  if (save.safeCreds < armor.cost) {
    return {
      ok: false,
      nextSave: save,
      reason: `Need ${armor.cost} Safe Creds`,
    };
  }
  return {
    ok: true,
    nextSave: {
      ...save,
      safeCreds: save.safeCreds - armor.cost,
      unlockedArmors: [...save.unlockedArmors, armorId],
      armorId,
    },
  };
}

export function unlockOrEquipAccessory(
  save: PlayerSaveData,
  category: 'head' | 'back' | 'aura',
  id: HeadAccessoryId | BackAccessoryId | AuraId
): { ok: boolean; nextSave: PlayerSaveData; reason?: string } {
  const key = `${category}:${id}`;
  const list =
    category === 'head'
      ? HEAD_ACCESSORIES
      : category === 'back'
      ? BACK_ACCESSORIES
      : AURA_ACCESSORIES;
  const item = list.find((entry) => entry.id === id);
  if (!item) {
    return { ok: false, nextSave: save, reason: 'Unknown accessory' };
  }

  const nextAppearance: FighterAppearance = { ...save.appearance };
  if (category === 'head') nextAppearance.headgear = id as HeadAccessoryId;
  if (category === 'back') nextAppearance.backGear = id as BackAccessoryId;
  if (category === 'aura') nextAppearance.aura = id as AuraId;

  const alreadyUnlocked =
    item.cost === 0 || save.unlockedAccessories.includes(key);
  if (alreadyUnlocked) {
    return {
      ok: true,
      nextSave: {
        ...save,
        unlockedAccessories: save.unlockedAccessories.includes(key)
          ? save.unlockedAccessories
          : [...save.unlockedAccessories, key],
        appearance: nextAppearance,
      },
    };
  }

  if (save.safeCreds < item.cost) {
    return {
      ok: false,
      nextSave: save,
      reason: `Need ${item.cost} Safe Creds`,
    };
  }

  return {
    ok: true,
    nextSave: {
      ...save,
      safeCreds: save.safeCreds - item.cost,
      unlockedAccessories: [...save.unlockedAccessories, key],
      appearance: nextAppearance,
    },
  };
}

export function unlockOrEquipColor(
  save: PlayerSaveData,
  kind: 'chassis' | 'accent',
  hex: string
): { ok: boolean; nextSave: PlayerSaveData; reason?: string } {
  const normHex = hex.toUpperCase();
  const key = `${kind}:${normHex}`;
  const presets =
    kind === 'chassis' ? CHASSIS_COLOR_PRESETS : ACCENT_COLOR_PRESETS;
  const preset = presets.find((p) => p.hex.toUpperCase() === normHex);
  const customUnlocked = save.unlockedColors.includes('custom:chroma');
  const alreadyUnlocked =
    customUnlocked ||
    (preset !== undefined && preset.cost === 0) ||
    save.unlockedColors.some((c) => c.toUpperCase() === key);

  const nextAppearance: FighterAppearance = {
    ...save.appearance,
    chassisColor: kind === 'chassis' ? normHex : save.appearance.chassisColor,
    accentColor: kind === 'accent' ? normHex : save.appearance.accentColor,
  };

  if (alreadyUnlocked) {
    return {
      ok: true,
      nextSave: {
        ...save,
        unlockedColors: save.unlockedColors.some((c) => c.toUpperCase() === key)
          ? save.unlockedColors
          : [...save.unlockedColors, key],
        appearance: nextAppearance,
      },
    };
  }

  const cost = preset ? preset.cost : CUSTOM_CHROMA_COST;
  if (save.safeCreds < cost) {
    return {
      ok: false,
      nextSave: save,
      reason: `Need ${cost} Safe Creds`,
    };
  }

  return {
    ok: true,
    nextSave: {
      ...save,
      safeCreds: save.safeCreds - cost,
      unlockedColors: [...save.unlockedColors, key],
      appearance: nextAppearance,
    },
  };
}

export function unlockCustomChroma(save: PlayerSaveData): {
  ok: boolean;
  nextSave: PlayerSaveData;
  reason?: string;
} {
  if (save.unlockedColors.includes('custom:chroma')) {
    return { ok: true, nextSave: save };
  }
  if (save.safeCreds < CUSTOM_CHROMA_COST) {
    return {
      ok: false,
      nextSave: save,
      reason: `Need ${CUSTOM_CHROMA_COST} Safe Creds`,
    };
  }
  return {
    ok: true,
    nextSave: {
      ...save,
      safeCreds: save.safeCreds - CUSTOM_CHROMA_COST,
      unlockedColors: [...save.unlockedColors, 'custom:chroma'],
    },
  };
}

export type EmeraldItemCategory =
  | 'armorSkin'
  | 'hair'
  | 'face'
  | 'back'
  | 'pet'
  | 'weaponFx';

export function unlockOrEquipEmeraldItem(
  save: PlayerSaveData,
  category: EmeraldItemCategory,
  id: string
): { ok: boolean; nextSave: PlayerSaveData; reason?: string } {
  let cost = 0;
  let found = false;

  if (category === 'armorSkin') {
    const item = ARMOR_SKIN_OPTIONS.find((x) => x.id === id);
    if (item) {
      cost = item.emeraldCost;
      found = true;
    }
  } else if (category === 'hair') {
    const item = HAIR_ACCESSORIES.find((x) => x.id === id);
    if (item) {
      cost = item.emeraldCost;
      found = true;
    }
  } else if (category === 'face') {
    const item = FACE_ACCESSORIES.find((x) => x.id === id);
    if (item) {
      cost = item.emeraldCost;
      found = true;
    }
  } else if (category === 'back') {
    const item = EMERALD_BACK_ACCESSORIES.find((x) => x.id === id);
    if (item) {
      cost = item.emeraldCost;
      found = true;
    }
  } else if (category === 'pet') {
    const item = PET_ACCESSORIES.find((x) => x.id === id);
    if (item) {
      cost = item.emeraldCost;
      found = true;
    }
  } else if (category === 'weaponFx') {
    const item = WEAPON_FX_ACCESSORIES.find((x) => x.id === id);
    if (item) {
      cost = item.emeraldCost;
      found = true;
    }
  }

  if (!found) {
    return { ok: false, nextSave: save, reason: 'Unknown Emerald item' };
  }

  const unlockedEmeraldItems = Array.isArray(save.unlockedEmeraldItems)
    ? save.unlockedEmeraldItems
    : [];
  const key = `${category}:${id}`;
  const alreadyUnlocked =
    cost === 0 ||
    unlockedEmeraldItems.includes(key) ||
    (category === 'back' && save.unlockedAccessories.includes(`back:${id}`));

  const nextAppearance: FighterAppearance = { ...save.appearance };
  if (category === 'armorSkin') nextAppearance.armorSkin = id as ArmorSkinId;
  if (category === 'hair') nextAppearance.hairStyle = id as HairStyleId;
  if (category === 'face') nextAppearance.faceGear = id as FaceAccessoryId;
  if (category === 'back') nextAppearance.backGear = id as BackAccessoryId;
  if (category === 'pet') nextAppearance.pet = id as PetId;
  if (category === 'weaponFx') nextAppearance.weaponFx = id as WeaponFxId;

  if (alreadyUnlocked) {
    return {
      ok: true,
      nextSave: {
        ...save,
        unlockedEmeraldItems: unlockedEmeraldItems.includes(key)
          ? unlockedEmeraldItems
          : [...unlockedEmeraldItems, key],
        appearance: nextAppearance,
      },
    };
  }

  if ((save.emeralds ?? 0) < cost) {
    return {
      ok: false,
      nextSave: save,
      reason: `Need ${cost} Emeralds (Defeat Spire Bosses)`,
    };
  }

  return {
    ok: true,
    nextSave: {
      ...save,
      emeralds: (save.emeralds ?? 0) - cost,
      unlockedEmeraldItems: [...unlockedEmeraldItems, key],
      unlockedAccessories:
        category === 'back' && !save.unlockedAccessories.includes(`back:${id}`)
          ? [...save.unlockedAccessories, `back:${id}`]
          : save.unlockedAccessories,
      appearance: nextAppearance,
    },
  };
}

export function unlockOrEquipTacticalRelic(
  save: PlayerSaveData,
  relicId: TacticalRelicId
): { ok: boolean; nextSave: PlayerSaveData; reason?: string } {
  const currentUnlocked: TacticalRelicId[] = Array.isArray(save.unlockedRelics)
    ? [...save.unlockedRelics]
    : [];
  if (save.hasInvisibilityCloak && !currentUnlocked.includes('cloak')) {
    currentUnlocked.push('cloak');
  }
  const currentEquipped: TacticalRelicId =
    save.equippedRelic && save.equippedRelic !== 'none'
      ? save.equippedRelic
      : save.cloakEquipped
      ? 'cloak'
      : 'none';

  if (relicId === 'none') {
    return {
      ok: true,
      nextSave: {
        ...save,
        unlockedRelics: currentUnlocked,
        equippedRelic: 'none',
        hasInvisibilityCloak: currentUnlocked.includes('cloak'),
        cloakEquipped: false,
      },
    };
  }

  const def = TACTICAL_RELICS.find((r) => r.id === relicId);
  if (!def) {
    return { ok: false, nextSave: save, reason: 'Unknown Tactical Relic' };
  }

  if (currentUnlocked.includes(relicId)) {
    const nextEquipped: TacticalRelicId = currentEquipped === relicId ? 'none' : relicId;
    return {
      ok: true,
      nextSave: {
        ...save,
        unlockedRelics: currentUnlocked,
        equippedRelic: nextEquipped,
        hasInvisibilityCloak: currentUnlocked.includes('cloak'),
        cloakEquipped: nextEquipped === 'cloak',
      },
    };
  }

  if ((save.emeralds ?? 0) < def.emeraldCost) {
    return {
      ok: false,
      nextSave: save,
      reason: `Need ${def.emeraldCost} Emeralds (Defeat Spire Bosses)`,
    };
  }

  const nextUnlocked: TacticalRelicId[] = [...currentUnlocked, relicId];
  return {
    ok: true,
    nextSave: {
      ...save,
      emeralds: (save.emeralds ?? 0) - def.emeraldCost,
      unlockedRelics: nextUnlocked,
      equippedRelic: relicId,
      hasInvisibilityCloak: nextUnlocked.includes('cloak'),
      cloakEquipped: relicId === 'cloak',
    },
  };
}

export function unlockOrToggleInvisibilityCloak(save: PlayerSaveData): {
  ok: boolean;
  nextSave: PlayerSaveData;
  reason?: string;
} {
  return unlockOrEquipTacticalRelic(save, 'cloak');
}

export function sanitizeCallsignHandle(raw: string): string {
  return raw
    .trim()
    .replace(/^@+/, '')
    .toUpperCase()
    .replace(/[^A-Z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 16);
}

export function completeAccountOnboarding(
  save: PlayerSaveData,
  input: { handle: string; birthYear: number; gender: FighterGender }
): { ok: boolean; nextSave: PlayerSaveData; reason?: string } {
  const cleanHandle = sanitizeCallsignHandle(input.handle);
  if (cleanHandle.length < 2) {
    return {
      ok: false,
      nextSave: save,
      reason: 'Account name must be at least 2 letters or numbers.',
    };
  }
  const maxYear = new Date().getFullYear();
  const yearNum = Math.round(Number(input.birthYear));
  if (!Number.isFinite(yearNum) || yearNum < 1920 || yearNum > maxYear) {
    return {
      ok: false,
      nextSave: save,
      reason: `Enter a valid year of birth between 1920 and ${maxYear}.`,
    };
  }
  const gender: FighterGender = input.gender === 'girl' ? 'girl' : 'boy';
  return {
    ok: true,
    nextSave: {
      ...save,
      handle: cleanHandle,
      birthYear: yearNum,
      gender,
      hasCompletedOnboarding: true,
    },
  };
}

export function updatePlayerGender(
  save: PlayerSaveData,
  gender: FighterGender
): PlayerSaveData {
  return {
    ...save,
    gender: gender === 'girl' ? 'girl' : 'boy',
  };
}

export function unlockOrEquipPremadeSkin(
  save: PlayerSaveData,
  skinId: PremadeSkinId
): { ok: boolean; nextSave: PlayerSaveData; reason?: string } {
  const unlockedList: PremadeSkinId[] = Array.isArray(save.unlockedPremadeSkins)
    ? [...save.unlockedPremadeSkins]
    : ['none'];

  if (skinId === 'none') {
    return {
      ok: true,
      nextSave: {
        ...save,
        unlockedPremadeSkins: unlockedList,
        premadeSkin: 'none',
      },
    };
  }

  const def = PREMADE_SKINS.find((s) => s.id === skinId);
  if (!def) {
    return { ok: false, nextSave: save, reason: 'Unknown character skin' };
  }

  if (unlockedList.includes(skinId)) {
    const nextSkin: PremadeSkinId =
      save.premadeSkin === skinId && !save.customSkinEquipped ? 'none' : skinId;
    return {
      ok: true,
      nextSave: {
        ...save,
        unlockedPremadeSkins: unlockedList,
        premadeSkin: nextSkin,
        customSkinEquipped: nextSkin === 'none' ? save.customSkinEquipped : false,
      },
    };
  }

  if (save.safeCreds < def.cost) {
    return {
      ok: false,
      nextSave: save,
      reason: `Need ${def.cost.toLocaleString()} Safe Creds`,
    };
  }

  return {
    ok: true,
    nextSave: {
      ...save,
      safeCreds: save.safeCreds - def.cost,
      unlockedPremadeSkins: [...unlockedList, skinId],
      premadeSkin: skinId,
      customSkinEquipped: false,
    },
  };
}

export function unlockCustomSkinStudio(save: PlayerSaveData): {
  ok: boolean;
  nextSave: PlayerSaveData;
  reason?: string;
} {
  if (save.hasCustomSkinStudio) {
    return { ok: true, nextSave: save };
  }
  if (save.safeCreds < CUSTOM_SKIN_STUDIO_COST) {
    return {
      ok: false,
      nextSave: save,
      reason: `Need ${CUSTOM_SKIN_STUDIO_COST.toLocaleString()} Safe Creds to unlock Custom Skin Studio`,
    };
  }
  return {
    ok: true,
    nextSave: {
      ...save,
      safeCreds: save.safeCreds - CUSTOM_SKIN_STUDIO_COST,
      hasCustomSkinStudio: true,
      customSkin: save.customSkin ?? { ...DEFAULT_CUSTOM_SKIN },
      customSkinEquipped: true,
      premadeSkin: 'none',
    },
  };
}

export function saveCustomSkinDesign(
  save: PlayerSaveData,
  design: CustomSkinDesign,
  equip: boolean = true
): PlayerSaveData {
  const canEquip = equip && save.hasCustomSkinStudio;
  return {
    ...save,
    customSkin: { ...design },
    customSkinEquipped: canEquip ? true : save.customSkinEquipped,
    premadeSkin: canEquip ? 'none' : save.premadeSkin,
  };
}

export function toggleCustomSkinEquipped(
  save: PlayerSaveData,
  equipped: boolean
): PlayerSaveData {
  if (!save.hasCustomSkinStudio) return save;
  return {
    ...save,
    customSkinEquipped: equipped,
    premadeSkin: equipped ? 'none' : save.premadeSkin,
  };
}

export function blendHeuristics(
  current: HeuristicProfile,
  sample: Partial<HeuristicProfile>
): HeuristicProfile {
  const n = Math.min(20, current.matchesSampled + 1);
  const alpha = 1 / n;
  return {
    aggression: clamp(
      current.aggression * (1 - alpha) + (sample.aggression ?? current.aggression) * alpha,
      0.1,
      0.95
    ),
    jumpRate: clamp(
      current.jumpRate * (1 - alpha) + (sample.jumpRate ?? current.jumpRate) * alpha,
      0.05,
      0.95
    ),
    kickRatio: clamp(
      current.kickRatio * (1 - alpha) + (sample.kickRatio ?? current.kickRatio) * alpha,
      0.05,
      0.95
    ),
    parryReflex: clamp(
      current.parryReflex * (1 - alpha) + (sample.parryReflex ?? current.parryReflex) * alpha,
      0.05,
      0.95
    ),
    dashFrequency: clamp(
      current.dashFrequency * (1 - alpha) +
        (sample.dashFrequency ?? current.dashFrequency) * alpha,
      0.05,
      0.95
    ),
    matchesSampled: current.matchesSampled + 1,
  };
}

export function createRivalryEvent(
  opponent: RivalFighter,
  stolenTrophy: string | null
): RivalryEvent {
  return {
    id: `rivalry-${opponent.id}-${Date.now()}`,
    rivalHandle: opponent.handle,
    rivalId: opponent.id,
    stratumId: opponent.stratumId,
    summary: stolenTrophy
      ? `${opponent.handle} broke your streak and ripped your ${stolenTrophy}.`
      : `${opponent.handle} knocked you out in ${getStratum(opponent.stratumId).name}.`,
    stolenTrophy,
    resolved: false,
  };
}

/**
 * 1-Click "Fight Me" URL DNA encoder & decoder.
 * Uses compact URL-safe Base64 JSON so any friend clicking `?fight=<dna>`
 * fights your exact Shadow AI Ghost & Rig within 3 seconds.
 */
export function encodeChallengeDNA(save: PlayerSaveData): string {
  const payload: ChallengeDNA = {
    h: save.handle.slice(0, 16),
    r: save.rigId,
    s: save.currentStratum,
    rk: save.spireRank,
    t: [
      Math.round(save.tuning.centerOfGravity),
      Math.round(save.tuning.limbMass),
      Math.round(save.tuning.dashImpulse),
    ],
    ai: [
      Number(save.heuristic.aggression.toFixed(2)),
      Number(save.heuristic.jumpRate.toFixed(2)),
      Number(save.heuristic.kickRatio.toFixed(2)),
      Number(save.heuristic.parryReflex.toFixed(2)),
      Number(save.heuristic.dashFrequency.toFixed(2)),
    ],
    c: save.lineage.cyberLimbTier,
    sc: save.lineage.scarsCount,
    tr: save.lineage.equippedTrophy,
    ap: [
      save.appearance.chassisColor,
      save.appearance.accentColor,
      save.appearance.headgear,
      save.appearance.backGear,
      save.appearance.aura,
    ],
    em: [
      save.appearance.armorSkin ?? 'none',
      save.appearance.hairStyle ?? 'none',
      save.appearance.faceGear ?? 'none',
      save.appearance.pet ?? 'none',
      save.appearance.weaponFx ?? 'none',
    ],
    ar: save.armorId,
    gd: save.gender,
    ps: save.premadeSkin !== 'none' ? save.premadeSkin : undefined,
    fc: save.friendCode || undefined,
    pid: save.playerId || undefined,
  };
  const json = JSON.stringify(payload);
  // UTF-8 safe base64url encoding working in both Node and Browser
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return b64;
}

export function extractChallengeToken(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const idx = trimmed.indexOf('fight=');
  if (idx !== -1) {
    const after = trimmed.slice(idx + 6);
    const amp = after.indexOf('&');
    return amp !== -1 ? after.slice(0, amp) : after;
  }
  return trimmed;
}

export function decodeChallengeDNA(encodedOrUrl: string): RivalFighter | null {
  try {
    const encoded = extractChallengeToken(encodedOrUrl);
    if (!encoded || encoded.length > 2000) return null;
    const padded = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const b64 = padded + '='.repeat(padLen);
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const dna = JSON.parse(json) as ChallengeDNA;
    if (!dna || typeof dna.h !== 'string' || !(dna.r in RIG_DEFINITIONS)) {
      return null;
    }
    const stratumId = clamp(Number(dna.s) || 1, 1, STRATA.length);
    const appearance: FighterAppearance = dna.ap
      ? {
          chassisColor: typeof dna.ap[0] === 'string' ? dna.ap[0] : DEFAULT_APPEARANCE.chassisColor,
          accentColor: typeof dna.ap[1] === 'string' ? dna.ap[1] : RIG_DEFINITIONS[dna.r].accentHex,
          headgear: dna.ap[2] ?? 'none',
          backGear: dna.ap[3] ?? 'none',
          aura: dna.ap[4] ?? 'none',
          armorSkin: dna.em?.[0] ?? 'none',
          hairStyle: dna.em?.[1] ?? 'none',
          faceGear: dna.em?.[2] ?? 'none',
          pet: dna.em?.[3] ?? 'none',
          weaponFx: dna.em?.[4] ?? 'none',
        }
      : {
          ...DEFAULT_APPEARANCE,
          accentColor: RIG_DEFINITIONS[dna.r].accentHex,
        };
    const armorId: ArmorId = dna.ar && dna.ar in ARMOR_DEFINITIONS ? dna.ar : 'none';

    return {
      id: `challenge-${dna.h}`,
      handle: dna.h.startsWith('@') ? dna.h : `@${dna.h}`,
      title: 'Shadow Ghost Challenge',
      stratumId,
      rankPosition: clamp(Number(dna.rk) || 12000, 1, 25000),
      rigId: dna.r,
      tuning: {
        centerOfGravity: clamp(Number(dna.t?.[0]) || 50, 0, 100),
        limbMass: clamp(Number(dna.t?.[1]) || 50, 0, 100),
        dashImpulse: clamp(Number(dna.t?.[2]) || 50, 0, 100),
      },
      heuristic: {
        aggression: clamp(Number(dna.ai?.[0]) || 0.6, 0.1, 0.95),
        jumpRate: clamp(Number(dna.ai?.[1]) || 0.35, 0.05, 0.95),
        kickRatio: clamp(Number(dna.ai?.[2]) || 0.45, 0.05, 0.95),
        parryReflex: clamp(Number(dna.ai?.[3]) || 0.35, 0.05, 0.95),
        dashFrequency: clamp(Number(dna.ai?.[4]) || 0.5, 0.05, 0.95),
        matchesSampled: 10,
      },
      cyberLimbTier: (clamp(Number(dna.c) || 0, 0, 3) as 0 | 1 | 2 | 3),
      scarsCount: clamp(Number(dna.sc) || 0, 0, 99),
      trophyHeld: dna.tr ?? null,
      accentColor: appearance.accentColor,
      appearance,
      armorId,
      gender: dna.gd === 'girl' ? 'girl' : 'boy',
      premadeSkin: dna.ps ?? 'none',
      friendCode: typeof dna.fc === 'string' ? dna.fc : undefined,
      playerId: typeof dna.pid === 'string' ? dna.pid : undefined,
      isFriendChallenge: true,
    };
  } catch {
    return null;
  }
}

export function isSelfChallengeGhost(
  save: Pick<PlayerSaveData, 'playerId' | 'friendCode'>,
  ghost: Pick<RivalFighter, 'playerId' | 'friendCode'> | null | undefined
): boolean {
  if (!ghost) return false;
  if (ghost.playerId && save.playerId && ghost.playerId === save.playerId) {
    return true;
  }
  if (ghost.friendCode && save.friendCode && ghost.friendCode === save.friendCode) {
    return true;
  }
  return false;
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRandomCode(len = 4): string {
  let out = '';
  for (let i = 0; i < len; i++) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}

export function ensurePlayerIdentity(save: PlayerSaveData): PlayerSaveData {
  if (save.playerId && save.friendCode) return save;
  const playerId =
    save.playerId ||
    `plr_${Date.now().toString(36)}_${generateRandomCode(6).toLowerCase()}`;
  const friendCode = save.friendCode || `IRON-${generateRandomCode(4)}`;
  return {
    ...save,
    playerId,
    friendCode,
  };
}

export function upsertFriend(
  save: PlayerSaveData,
  friend: FriendEntry
): PlayerSaveData {
  if (!friend.playerId || friend.playerId === save.playerId) return save;
  const existingIdx = save.friends.findIndex(
    (f) => f.playerId === friend.playerId || f.friendCode === friend.friendCode
  );
  const nextFriends = [...save.friends];
  if (existingIdx >= 0) {
    nextFriends[existingIdx] = { ...nextFriends[existingIdx], ...friend };
  } else {
    nextFriends.push(friend);
  }
  return { ...save, friends: nextFriends };
}

export function removeFriendFromSave(
  save: PlayerSaveData,
  friendPlayerId: string
): PlayerSaveData {
  return {
    ...save,
    friends: save.friends.filter((f) => f.playerId !== friendPlayerId),
  };
}

export function getGiftCatalogItem(
  category: GiftCategory,
  itemId: string
): { itemName: string; cost: number } | null {
  if (category === 'armor') {
    const armor = ARMOR_DEFINITIONS[itemId as ArmorId];
    if (!armor || armor.cost <= 0) return null;
    return { itemName: armor.name, cost: armor.cost };
  }
  if (category === 'head') {
    const item = HEAD_ACCESSORIES.find((a) => a.id === itemId);
    if (!item || item.cost <= 0) return null;
    return { itemName: item.name, cost: item.cost };
  }
  if (category === 'back') {
    const item = BACK_ACCESSORIES.find((a) => a.id === itemId);
    if (!item || item.cost <= 0) return null;
    return { itemName: item.name, cost: item.cost };
  }
  if (category === 'aura') {
    const item = AURA_ACCESSORIES.find((a) => a.id === itemId);
    if (!item || item.cost <= 0) return null;
    return { itemName: item.name, cost: item.cost };
  }
  if (category === 'chassis_color') {
    const norm = itemId.toUpperCase();
    const preset = CHASSIS_COLOR_PRESETS.find((c) => c.hex.toUpperCase() === norm);
    if (!preset || preset.cost <= 0) return null;
    return { itemName: `Chassis: ${preset.name}`, cost: preset.cost };
  }
  if (category === 'accent_color') {
    const norm = itemId.toUpperCase();
    const preset = ACCENT_COLOR_PRESETS.find((c) => c.hex.toUpperCase() === norm);
    if (!preset || preset.cost <= 0) return null;
    return { itemName: `Energy Core: ${preset.name}`, cost: preset.cost };
  }
  return null;
}

export function deductCredsForGift(
  save: PlayerSaveData,
  cost: number
): { ok: boolean; nextSave: PlayerSaveData; reason?: string } {
  if (cost <= 0) {
    return { ok: false, nextSave: save, reason: 'Invalid gift item' };
  }
  if (save.safeCreds < cost) {
    return { ok: false, nextSave: save, reason: `Need ${cost} Safe Creds` };
  }
  return {
    ok: true,
    nextSave: {
      ...save,
      safeCreds: save.safeCreds - cost,
    },
  };
}

export function applyReceivedGift(
  save: PlayerSaveData,
  gift: GiftPayload
): PlayerSaveData {
  if (gift.category === 'armor') {
    const armorId = gift.itemId as ArmorId;
    if (!(armorId in ARMOR_DEFINITIONS)) return save;
    if (save.unlockedArmors.includes(armorId)) return save;
    return {
      ...save,
      unlockedArmors: [...save.unlockedArmors, armorId],
    };
  }
  if (gift.category === 'head' || gift.category === 'back' || gift.category === 'aura') {
    const key = `${gift.category}:${gift.itemId}`;
    if (save.unlockedAccessories.includes(key)) return save;
    return {
      ...save,
      unlockedAccessories: [...save.unlockedAccessories, key],
    };
  }
  if (gift.category === 'chassis_color') {
    const key = `chassis:${gift.itemId.toUpperCase()}`;
    if (save.unlockedColors.some((c) => c.toUpperCase() === key)) return save;
    return {
      ...save,
      unlockedColors: [...save.unlockedColors, key],
    };
  }
  if (gift.category === 'accent_color') {
    const key = `accent:${gift.itemId.toUpperCase()}`;
    if (save.unlockedColors.some((c) => c.toUpperCase() === key)) return save;
    return {
      ...save,
      unlockedColors: [...save.unlockedColors, key],
    };
  }
  return save;
}

export function calculateGiftCartTotal(
  items: { category: GiftCategory; itemId: string }[]
): {
  totalCost: number;
  validItems: { category: GiftCategory; itemId: string; itemName: string; cost: number }[];
} {
  let totalCost = 0;
  const validItems: {
    category: GiftCategory;
    itemId: string;
    itemName: string;
    cost: number;
  }[] = [];

  for (const entry of items) {
    const resolved = getGiftCatalogItem(entry.category, entry.itemId);
    if (!resolved) continue;
    totalCost += resolved.cost;
    validItems.push({
      category: entry.category,
      itemId: entry.itemId,
      itemName: resolved.itemName,
      cost: resolved.cost,
    });
  }
  return { totalCost, validItems };
}

export function equipGiftedItem(
  save: PlayerSaveData,
  gift: Pick<GiftPayload, 'category' | 'itemId'>
): PlayerSaveData {
  let updated = applyReceivedGift(save, {
    id: 'tmp',
    fromPlayerId: 'tmp',
    fromHandle: 'tmp',
    fromFriendCode: 'tmp',
    toPlayerId: save.playerId,
    category: gift.category,
    itemId: gift.itemId,
    itemName: 'tmp',
    cost: 1,
    createdAt: 0,
  });

  if (gift.category === 'armor') {
    const armorId = gift.itemId as ArmorId;
    if (armorId in ARMOR_DEFINITIONS) {
      updated = { ...updated, armorId };
    }
  } else if (gift.category === 'head') {
    updated = {
      ...updated,
      appearance: {
        ...updated.appearance,
        headgear: gift.itemId as HeadAccessoryId,
      },
    };
  } else if (gift.category === 'back') {
    updated = {
      ...updated,
      appearance: {
        ...updated.appearance,
        backGear: gift.itemId as BackAccessoryId,
      },
    };
  } else if (gift.category === 'aura') {
    updated = {
      ...updated,
      appearance: {
        ...updated.appearance,
        aura: gift.itemId as AuraId,
      },
    };
  } else if (gift.category === 'chassis_color') {
    updated = {
      ...updated,
      appearance: {
        ...updated.appearance,
        chassisColor: gift.itemId.toUpperCase(),
      },
    };
  } else if (gift.category === 'accent_color') {
    updated = {
      ...updated,
      appearance: {
        ...updated.appearance,
        accentColor: gift.itemId.toUpperCase(),
      },
    };
  }
  return updated;
}

export function pickRandomArenaId(excludeStratumId?: number): number {
  const candidates = STRATA.map((s) => s.id).filter((id) => id !== excludeStratumId);
  const pool = candidates.length > 0 ? candidates : STRATA.map((s) => s.id);
  return pool[Math.floor(Math.random() * pool.length)];
}

export function toggleSavedArena(
  save: PlayerSaveData,
  stratumId: number
): PlayerSaveData {
  const normalized = clamp(Math.round(stratumId), 1, STRATA.length);
  const exists = save.savedArenas.includes(normalized);
  return {
    ...save,
    savedArenas: exists
      ? save.savedArenas.filter((id) => id !== normalized)
      : [...save.savedArenas, normalized],
  };
}

export function pickDisguisedOnlineOpponent(
  stratumId: number,
  excludeHandles: string[] = []
): RivalFighter {
  const excluded = new Set(excludeHandles.map((h) => h.replace(/^@/, '').toUpperCase()));
  const pool = DISGUISED_ONLINE_HANDLES.filter((h) => !excluded.has(h.toUpperCase()));
  const chosenPool = pool.length > 0 ? pool : DISGUISED_ONLINE_HANDLES;
  const baseHandle = chosenPool[Math.floor(Math.random() * chosenPool.length)];
  const suffix = Math.random() < 0.35 ? `_${Math.floor(10 + Math.random() * 89)}` : '';
  const rawHandle = `${baseHandle}${suffix}`;

  const rigIds = Object.keys(RIG_DEFINITIONS) as RigId[];
  const rigId = rigIds[Math.floor(Math.random() * rigIds.length)];
  const chassis =
    CHASSIS_COLOR_PRESETS[Math.floor(Math.random() * CHASSIS_COLOR_PRESETS.length)];
  const accent =
    ACCENT_COLOR_PRESETS[Math.floor(Math.random() * ACCENT_COLOR_PRESETS.length)];
  const head = HEAD_ACCESSORIES[Math.floor(Math.random() * HEAD_ACCESSORIES.length)];
  const back = BACK_ACCESSORIES[Math.floor(Math.random() * BACK_ACCESSORIES.length)];
  const aura =
    Math.random() < 0.55
      ? AURA_ACCESSORIES[Math.floor(Math.random() * AURA_ACCESSORIES.length)]
      : AURA_ACCESSORIES[0];

  const armorPool: ArmorId[] =
    stratumId >= 4
      ? ['none', 'scrap_vest', 'ceramic_brigade', 'titanium_aegis']
      : ['none', 'scrap_vest', 'ceramic_brigade'];
  const armorId = armorPool[Math.floor(Math.random() * armorPool.length)];
  const title =
    DISGUISED_ONLINE_TITLES[Math.floor(Math.random() * DISGUISED_ONLINE_TITLES.length)];

  const scale = 0.72 + (clamp(stratumId, 1, STRATA.length) - 1) * 0.045;
  const oppCode = `IRON-${generateRandomCode(4)}`;
  const oppPlayerId = `plr_opp_${Date.now().toString(36)}_${generateRandomCode(5).toLowerCase()}`;

  return {
    id: `online-match-${Date.now()}-${Math.floor(Math.random() * 9999)}`,
    playerId: oppPlayerId,
    friendCode: oppCode,
    handle: `@${rawHandle}`,
    title,
    stratumId: clamp(stratumId, 1, STRATA.length),
    rankPosition: Math.max(80, Math.round(24800 - clamp(stratumId, 1, STRATA.length) * 480 + (Math.random() - 0.5) * 1400)),
    rigId,
    tuning: {
      centerOfGravity: Math.round(30 + Math.random() * 45),
      limbMass: Math.round(30 + Math.random() * 45),
      dashImpulse: Math.round(35 + Math.random() * 45),
    },
    heuristic: {
      aggression: clamp((0.55 + Math.random() * 0.3) * scale, 0.35, 0.9),
      jumpRate: clamp(0.25 + Math.random() * 0.45, 0.15, 0.75),
      kickRatio: clamp(0.3 + Math.random() * 0.4, 0.2, 0.75),
      parryReflex: clamp((0.25 + Math.random() * 0.35) * scale, 0.12, 0.75),
      dashFrequency: clamp(0.35 + Math.random() * 0.4, 0.2, 0.8),
      matchesSampled: 18,
    },
    cyberLimbTier: (Math.min(3, Math.floor(stratumId / 2)) as 0 | 1 | 2 | 3),
    scarsCount: Math.floor(Math.random() * 6),
    trophyHeld: null,
    accentColor: accent.hex,
    appearance: {
      chassisColor: chassis.hex,
      accentColor: accent.hex,
      headgear: head.id,
      backGear: back.id,
      aura: aura.id,
    },
    armorId,
    gender: Math.random() < 0.5 ? 'boy' : 'girl',
    isOnlineHuman: false,
    isDisguisedOnlineBot: true,
  };
}
