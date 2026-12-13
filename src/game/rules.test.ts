import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARMOR_DEFINITIONS,
  BOSS_CONTRACT_REQUIRED_WINS,
  CUSTOM_CHROMA_COST,
  CUSTOM_SKIN_STUDIO_COST,
  DEFAULT_CUSTOM_SKIN,
  DEFAULT_SAVE_DATA,
  INVISIBILITY_CLOAK_COST,
  PREMADE_SKINS,
  RIG_DEFINITIONS,
  STRATA,
  TACTICAL_RELICS,
} from './constants';
import {
  applyMatchOutcome,
  applyReceivedGift,
  blendHeuristics,
  calculateBossEmeraldReward,
  calculateGiftCartTotal,
  calculateMatchReward,
  cashOutPocket,
  completeAccountOnboarding,
  computeDerivedRigStats,
  decodeChallengeDNA,
  deductCredsForGift,
  encodeChallengeDNA,
  ensurePlayerIdentity,
  equipGiftedItem,
  extractChallengeToken,
  getGiftCatalogItem,
  isSelfChallengeGhost,
  pickDisguisedOnlineOpponent,
  pickRandomArenaId,
  pickStratumOpponent,
  prepareDoubleDown,
  removeFriendFromSave,
  saveCustomSkinDesign,
  toggleCustomSkinEquipped,
  toggleSavedArena,
  unlockCustomChroma,
  unlockCustomSkinStudio,
  unlockOrEquipAccessory,
  unlockOrEquipArmor,
  unlockOrEquipColor,
  unlockOrEquipEmeraldItem,
  unlockOrEquipPremadeSkin,
  unlockOrEquipRig,
  unlockOrEquipTacticalRelic,
  unlockOrToggleInvisibilityCloak,
  updatePlayerGender,
  upsertFriend,
} from './rules';

test('horizontal rig tuning preserves equal maxHp and creates true trade-offs', () => {
  const striker = computeDerivedRigStats('striker', {
    centerOfGravity: 20,
    limbMass: 20,
    dashImpulse: 90,
  });
  const juggernaut = computeDerivedRigStats('juggernaut', {
    centerOfGravity: 90,
    limbMass: 90,
    dashImpulse: 20,
  });

  assert.equal(striker.maxHp, 100);
  assert.equal(juggernaut.maxHp, 100);
  assert.ok(striker.moveSpeed > juggernaut.moveSpeed);
  assert.ok(striker.dashSpeed > juggernaut.dashSpeed);
  assert.ok(juggernaut.knockbackPower > striker.knockbackPower);
  assert.ok(juggernaut.knockbackResist > striker.knockbackResist);
});

test('Double Down & Cash Out protect safeCreds while risking pocketCreds', () => {
  const rival = pickStratumOpponent(DEFAULT_SAVE_DATA);
  const win1 = applyMatchOutcome(DEFAULT_SAVE_DATA, {
    won: true,
    opponent: rival,
    koMethod: 'strike',
    matchHeuristics: { aggression: 0.8 },
  });

  assert.equal(win1.nextSave.currentStreak, 1);
  assert.equal(win1.nextSave.pocketCreds, calculateMatchReward(1, 0, false));
  assert.equal(win1.nextSave.safeCreds, DEFAULT_SAVE_DATA.safeCreds);

  const doubled = prepareDoubleDown(win1.nextSave);
  assert.equal(doubled.carriedHpRatio, 0.65);

  const win2 = applyMatchOutcome(doubled, {
    won: true,
    opponent: rival,
    koMethod: 'kick',
    matchHeuristics: { kickRatio: 0.9 },
  });
  assert.equal(win2.nextSave.currentStreak, 2);
  assert.equal(win2.rewardEarned, calculateMatchReward(1, 1, false));
  assert.ok(win2.rewardEarned > win1.rewardEarned);

  const cashed = cashOutPocket(win2.nextSave);
  assert.equal(cashed.pocketCreds, 0);
  assert.equal(cashed.carriedHpRatio, 1);
  assert.equal(
    cashed.safeCreds,
    DEFAULT_SAVE_DATA.safeCreds + win1.rewardEarned + win2.rewardEarned
  );

  const loss = applyMatchOutcome(win2.nextSave, {
    won: false,
    opponent: rival,
    koMethod: 'strike',
    matchHeuristics: {},
  });
  assert.equal(loss.nextSave.pocketCreds, 0);
  assert.equal(loss.nextSave.currentStreak, 0);
  assert.equal(loss.nextSave.safeCreds, DEFAULT_SAVE_DATA.safeCreds + 15);
  assert.ok(loss.nextSave.pendingRivalry !== null);
  assert.equal(loss.nextSave.lineage.scarsCount, 1);
});

test('Boss contract progress unlocks Stratum Boss and ascends on victory', () => {
  let save = { ...DEFAULT_SAVE_DATA };
  const rival = pickStratumOpponent(save);

  for (let i = 0; i < BOSS_CONTRACT_REQUIRED_WINS; i++) {
    const res = applyMatchOutcome(save, {
      won: true,
      opponent: rival,
      koMethod: 'strike',
      matchHeuristics: {},
    });
    save = res.nextSave;
  }

  assert.equal(save.bossContractWins, BOSS_CONTRACT_REQUIRED_WINS);

  const boss = pickStratumOpponent(save, { forceBoss: true });
  assert.equal(boss.isBoss, true);

  const bossWin = applyMatchOutcome(save, {
    won: true,
    opponent: boss,
    koMethod: 'parry_counter',
    matchHeuristics: { parryReflex: 0.85 },
  });

  assert.equal(bossWin.ascendedToStratum, 2);
  assert.equal(bossWin.nextSave.currentStratum, 2);
  assert.equal(bossWin.nextSave.highestStratum, 2);
  assert.equal(bossWin.nextSave.bossContractWins, 0);
});

test('Rig unlocking enforces higher safeCreds and supports all 7 chassis modules', () => {
  const rigIds = Object.keys(RIG_DEFINITIONS) as (keyof typeof RIG_DEFINITIONS)[];
  assert.equal(rigIds.length, 7);
  for (const id of rigIds) {
    const derived = computeDerivedRigStats(id, DEFAULT_SAVE_DATA.tuning);
    assert.equal(derived.maxHp, 100);
  }

  const fail = unlockOrEquipRig(DEFAULT_SAVE_DATA, 'juggernaut');
  assert.equal(fail.ok, false);

  const wealthy = { ...DEFAULT_SAVE_DATA, safeCreds: 2500 };
  const success = unlockOrEquipRig(wealthy, 'warden');
  assert.equal(success.ok, true);
  assert.equal(success.nextSave.rigId, 'warden');
  assert.equal(success.nextSave.safeCreds, 2500 - RIG_DEFINITIONS.warden.unlockCost);
  assert.ok(success.nextSave.unlockedRigs.includes('warden'));
});

test('Accessory unlocking & equipping enforces updated Safe Creds prices', () => {
  // Default starter 'none' equips immediately without cost
  const freeEquip = unlockOrEquipAccessory(DEFAULT_SAVE_DATA, 'head', 'none');
  assert.equal(freeEquip.ok, true);
  assert.equal(freeEquip.nextSave.safeCreds, DEFAULT_SAVE_DATA.safeCreds);

  // Paid accessory requires sufficient Safe Creds (horned_helm now costs 150 > 120)
  const tooExpensive = unlockOrEquipAccessory(DEFAULT_SAVE_DATA, 'head', 'horned_helm');
  assert.equal(tooExpensive.ok, false);

  const wealthy = { ...DEFAULT_SAVE_DATA, safeCreds: 1200 };
  const bought = unlockOrEquipAccessory(wealthy, 'back', 'jet_wings');
  assert.equal(bought.ok, true);
  assert.equal(bought.nextSave.appearance.backGear, 'jet_wings');
  assert.equal(bought.nextSave.safeCreds, 1200 - 980);
  assert.ok(bought.nextSave.unlockedAccessories.includes('back:jet_wings'));
});

test('Color unlocking & Custom Chroma license enforce Safe Creds', () => {
  const starter = unlockOrEquipColor(DEFAULT_SAVE_DATA, 'chassis', '#E2E8F0');
  assert.equal(starter.ok, true);
  assert.equal(starter.nextSave.safeCreds, DEFAULT_SAVE_DATA.safeCreds);

  // Paid color fails with 120 Creds
  const locked = unlockOrEquipColor(DEFAULT_SAVE_DATA, 'chassis', '#93C5FD');
  assert.equal(locked.ok, false);

  // Unlocking preset color deducts Safe Creds and equips it
  const midRich = { ...DEFAULT_SAVE_DATA, safeCreds: 600 };
  const boughtColor = unlockOrEquipColor(midRich, 'chassis', '#93C5FD');
  assert.equal(boughtColor.ok, true);
  assert.equal(boughtColor.nextSave.appearance.chassisColor, '#93C5FD');
  assert.equal(boughtColor.nextSave.safeCreds, 600 - 280);

  // Custom chroma fails until affordable
  const chromaFail = unlockCustomChroma(boughtColor.nextSave);
  assert.equal(chromaFail.ok, false);

  const ultraRich = { ...DEFAULT_SAVE_DATA, safeCreds: 2000 };
  const chromaOk = unlockCustomChroma(ultraRich);
  assert.equal(chromaOk.ok, true);
  assert.equal(chromaOk.nextSave.safeCreds, 2000 - CUSTOM_CHROMA_COST);

  // Any custom hex works for free once Custom Chroma Forge is unlocked
  const customApply = unlockOrEquipColor(chromaOk.nextSave, 'accent', '#12ABCD');
  assert.equal(customApply.ok, true);
  assert.equal(customApply.nextSave.appearance.accentColor, '#12ABCD');
  assert.equal(customApply.nextSave.safeCreds, 2000 - CUSTOM_CHROMA_COST);
});

test('Strata maps increase vertical height tiers and have valid portal targets', () => {
  assert.ok(STRATA[6].mapLayout.heightTiers > STRATA[0].mapLayout.heightTiers);
  assert.ok(STRATA[6].mapLayout.platforms.length > STRATA[0].mapLayout.platforms.length);

  for (const s of STRATA) {
    assert.ok(s.mapLayout.portals.length >= 2, `Stratum ${s.id} has portals`);
    const ids = new Set(s.mapLayout.portals.map((p) => p.id));
    for (const portal of s.mapLayout.portals) {
      assert.ok(
        ids.has(portal.targetPortalId),
        `Stratum ${s.id} portal ${portal.id} targets valid portal ${portal.targetPortalId}`
      );
      assert.notEqual(portal.id, portal.targetPortalId);
    }
  }
});

test('1-Click Fight Me URL DNA round-trips custom colors and accessories cleanly', () => {
  const customSave = {
    ...DEFAULT_SAVE_DATA,
    handle: 'AFSAR_7',
    rigId: 'duelist' as const,
    currentStratum: 4,
    spireRank: 412,
    tuning: { centerOfGravity: 62, limbMass: 54, dashImpulse: 71 },
    appearance: {
      chassisColor: '#93C5FD',
      accentColor: '#EC4899',
      headgear: 'spire_crown' as const,
      backGear: 'jet_wings' as const,
      aura: 'arc_static' as const,
    },
    lineage: {
      ...DEFAULT_SAVE_DATA.lineage,
      cyberLimbTier: 2 as const,
      scarsCount: 4,
      equippedTrophy: 'Chrome Spine',
    },
  };

  const encoded = encodeChallengeDNA(customSave);
  const decoded = decodeChallengeDNA(encoded);

  assert.ok(decoded !== null);
  assert.equal(decoded!.handle, '@AFSAR_7');
  assert.equal(decoded!.rigId, 'duelist');
  assert.equal(decoded!.appearance?.chassisColor, '#93C5FD');
  assert.equal(decoded!.appearance?.accentColor, '#EC4899');
  assert.equal(decoded!.appearance?.headgear, 'spire_crown');
  assert.equal(decoded!.appearance?.backGear, 'jet_wings');
  assert.equal(decoded!.appearance?.aura, 'arc_static');
  assert.equal(decoded!.isFriendChallenge, true);
});

test('Armor shop enforces Safe Creds, increases maxHp, and round-trips in ChallengeDNA', () => {
  const locked = unlockOrEquipArmor(DEFAULT_SAVE_DATA, 'scrap_vest');
  assert.equal(locked.ok, false);

  const rich = { ...DEFAULT_SAVE_DATA, safeCreds: 1600 };
  const bought = unlockOrEquipArmor(rich, 'titanium_aegis');
  assert.equal(bought.ok, true);
  assert.equal(bought.nextSave.armorId, 'titanium_aegis');
  assert.equal(
    bought.nextSave.safeCreds,
    1600 - ARMOR_DEFINITIONS.titanium_aegis.cost
  );
  assert.ok(bought.nextSave.unlockedArmors.includes('titanium_aegis'));

  const derived = computeDerivedRigStats(
    bought.nextSave.rigId,
    bought.nextSave.tuning,
    1,
    bought.nextSave.armorId
  );
  assert.equal(derived.maxHp, 100 + ARMOR_DEFINITIONS.titanium_aegis.bonusHp);

  const dna = encodeChallengeDNA(bought.nextSave);
  const decoded = decodeChallengeDNA(dna);
  assert.ok(decoded !== null);
  assert.equal(decoded!.armorId, 'titanium_aegis');
});

test('Heuristic learning smoothly updates player Shadow AI Ghost profile', () => {
  const updated = blendHeuristics(DEFAULT_SAVE_DATA.heuristic, {
    aggression: 0.9,
    jumpRate: 0.8,
  });
  assert.ok(updated.aggression > DEFAULT_SAVE_DATA.heuristic.aggression);
  assert.ok(updated.jumpRate > DEFAULT_SAVE_DATA.heuristic.jumpRate);
  assert.equal(updated.matchesSampled, 1);
});

test('Player identity, saved friends upsert/remove, and Fight Me URL extraction work cleanly', () => {
  const withId = ensurePlayerIdentity({
    ...DEFAULT_SAVE_DATA,
    playerId: '',
    friendCode: '',
  });
  assert.ok(withId.playerId.startsWith('plr_'));
  assert.ok(withId.friendCode.startsWith('IRON-'));

  const friend = {
    playerId: 'plr_friend_99',
    friendCode: 'IRON-9K2P',
    handle: 'NOVA_PRIME',
    rigId: 'duelist' as const,
    armorId: 'ceramic_brigade' as const,
    spireRank: 840,
    addedAt: 1000,
  };
  const added = upsertFriend(withId, friend);
  assert.equal(added.friends.length, 1);
  assert.equal(added.friends[0].handle, 'NOVA_PRIME');

  // Upserting same player updates rather than duplicates
  const updated = upsertFriend(added, { ...friend, spireRank: 500 });
  assert.equal(updated.friends.length, 1);
  assert.equal(updated.friends[0].spireRank, 500);

  // Cannot add self
  const selfTry = upsertFriend(withId, {
    ...friend,
    playerId: withId.playerId,
  });
  assert.equal(selfTry.friends.length, 0);

  const removed = removeFriendFromSave(updated, 'plr_friend_99');
  assert.equal(removed.friends.length, 0);

  const dna = encodeChallengeDNA(withId);
  const fullUrl = `https://example.com/?fight=${dna}&ref=share`;
  assert.equal(extractChallengeToken(fullUrl), dna);
  const decoded = decodeChallengeDNA(fullUrl);
  assert.ok(decoded !== null);
  assert.equal(decoded!.friendCode, withId.friendCode);
  assert.equal(decoded!.playerId, withId.playerId);
});

test('Gifting validates catalog pricing, deducts Safe Creds, and unlocks items on recipient', () => {
  const armorGift = getGiftCatalogItem('armor', 'titanium_aegis');
  assert.ok(armorGift !== null);
  assert.equal(armorGift!.cost, ARMOR_DEFINITIONS.titanium_aegis.cost);

  assert.equal(getGiftCatalogItem('armor', 'none'), null);

  const poorRes = deductCredsForGift(DEFAULT_SAVE_DATA, armorGift!.cost);
  assert.equal(poorRes.ok, false);

  const rich = { ...DEFAULT_SAVE_DATA, safeCreds: 2000 };
  const paidRes = deductCredsForGift(rich, armorGift!.cost);
  assert.equal(paidRes.ok, true);
  assert.equal(paidRes.nextSave.safeCreds, 2000 - armorGift!.cost);

  const recipientAfterArmor = applyReceivedGift(DEFAULT_SAVE_DATA, {
    id: 'g1',
    fromPlayerId: 'plr_sender',
    fromHandle: 'SENDER',
    fromFriendCode: 'IRON-1111',
    toPlayerId: DEFAULT_SAVE_DATA.playerId,
    category: 'armor',
    itemId: 'titanium_aegis',
    itemName: armorGift!.itemName,
    cost: armorGift!.cost,
    createdAt: Date.now(),
  });
  assert.ok(recipientAfterArmor.unlockedArmors.includes('titanium_aegis'));

  const recipientAfterColor = applyReceivedGift(recipientAfterArmor, {
    id: 'g2',
    fromPlayerId: 'plr_sender',
    fromHandle: 'SENDER',
    fromFriendCode: 'IRON-1111',
    toPlayerId: DEFAULT_SAVE_DATA.playerId,
    category: 'chassis_color',
    itemId: '#93C5FD',
    itemName: 'Chassis: Cobalt Alloy',
    cost: 280,
    createdAt: Date.now(),
  });
  assert.ok(recipientAfterColor.unlockedColors.includes('chassis:#93C5FD'));

  const recipientAfterHead = applyReceivedGift(recipientAfterColor, {
    id: 'g3',
    fromPlayerId: 'plr_sender',
    fromHandle: 'SENDER',
    fromFriendCode: 'IRON-1111',
    toPlayerId: DEFAULT_SAVE_DATA.playerId,
    category: 'head',
    itemId: 'spire_crown',
    itemName: 'Spire Crown',
    cost: 560,
    createdAt: Date.now(),
  });
  assert.ok(recipientAfterHead.unlockedAccessories.includes('head:spire_crown'));
});

test('Disguised online fallback opponents use varied player-like handles and zero bot labels', () => {
  const seen = new Set<string>();
  const recent: string[] = [];
  for (let i = 0; i < 6; i++) {
    const opp = pickDisguisedOnlineOpponent(3, recent);
    recent.push(opp.handle);
    seen.add(opp.handle);
    assert.equal(opp.isDisguisedOnlineBot, true);
    assert.equal(opp.isOnlineHuman, false);
    assert.ok(!/(\bbot\b|\bai\b|\bcpu\b|\bnpc\b|bot_|_bot|_ai|ai_)/i.test(opp.handle));
    assert.ok(!/(\bbot\b|\bai\b|\bcpu\b|\bnpc\b)/i.test(opp.title));
  }
  assert.equal(seen.size, 6);
});

test('Self-challenge ghost detector catches matching playerId or friendCode without blocking friends', () => {
  const me = ensurePlayerIdentity({
    ...DEFAULT_SAVE_DATA,
    playerId: 'plr_me_123',
    friendCode: 'IRON-AAAA',
    handle: 'SPIRE_AAAA',
  });
  const friend = ensurePlayerIdentity({
    ...DEFAULT_SAVE_DATA,
    playerId: 'plr_friend_999',
    friendCode: 'IRON-ZZZZ',
    handle: 'SPIRE_ZZZZ',
  });

  const myGhost = decodeChallengeDNA(encodeChallengeDNA(me));
  const friendGhost = decodeChallengeDNA(encodeChallengeDNA(friend));

  assert.equal(isSelfChallengeGhost(me, myGhost), true);
  assert.equal(isSelfChallengeGhost(me, friendGhost), false);
});

test('Saved arenas toggle cleanly and random arena picker returns valid 1..12 strata', () => {
  let save = { ...DEFAULT_SAVE_DATA };
  save = toggleSavedArena(save, 4);
  assert.deepEqual(save.savedArenas, [4]);
  save = toggleSavedArena(save, 12);
  assert.deepEqual(save.savedArenas, [4, 12]);
  save = toggleSavedArena(save, 4);
  assert.deepEqual(save.savedArenas, [12]);

  for (let i = 0; i < 20; i++) {
    const id = pickRandomArenaId(3);
    assert.ok(id >= 1 && id <= STRATA.length);
    assert.notEqual(id, 3);
  }

  const opp = pickDisguisedOnlineOpponent(9, []);
  assert.equal(opp.stratumId, 9);
  assert.ok(Boolean(opp.friendCode && opp.friendCode.startsWith('IRON-')));
  assert.ok(Boolean(opp.playerId && opp.playerId.startsWith('plr_')));
});

test('The Spire defines 50 progressive strata with valid platforms, portals, and summit boss rank', () => {
  assert.equal(STRATA.length, 50);
  assert.ok(STRATA[49].mapLayout.heightTiers >= 8);
  assert.ok(STRATA[49].mapLayout.platforms.length >= STRATA[19].mapLayout.platforms.length);

  for (let idx = 0; idx < STRATA.length; idx++) {
    const s = STRATA[idx];
    assert.equal(s.id, idx + 1);
    const portalIds = new Set(s.mapLayout.portals.map((p) => p.id));
    for (const p of s.mapLayout.portals) {
      assert.ok(portalIds.has(p.targetPortalId), `Portal ${p.id} target missing in Stratum ${s.id}`);
      assert.notEqual(p.id, p.targetPortalId, `Portal ${p.id} self-targets in Stratum ${s.id}`);
    }
  }

  // Boss ascension from Stratum 20 -> 21, 35 -> 36, and 50 -> Rank #1
  const s20Boss = pickStratumOpponent({ ...DEFAULT_SAVE_DATA, currentStratum: 20 }, { forceBoss: true });
  assert.ok(s20Boss.rankPosition > 1);
  const asc21 = applyMatchOutcome(
    { ...DEFAULT_SAVE_DATA, currentStratum: 20, highestStratum: 20, bossContractWins: 2 },
    { won: true, opponent: s20Boss, koMethod: 'strike', matchHeuristics: {} }
  );
  assert.equal(asc21.nextSave.currentStratum, 21);
  assert.equal(asc21.nextSave.highestStratum, 21);

  const s35Boss = pickStratumOpponent({ ...DEFAULT_SAVE_DATA, currentStratum: 35 }, { forceBoss: true });
  const asc36 = applyMatchOutcome(
    { ...DEFAULT_SAVE_DATA, currentStratum: 35, highestStratum: 35 },
    { won: true, opponent: s35Boss, koMethod: 'kick', matchHeuristics: {} }
  );
  assert.equal(asc36.nextSave.currentStratum, 36);
  assert.equal(asc36.nextSave.highestStratum, 36);

  const s50Boss = pickStratumOpponent({ ...DEFAULT_SAVE_DATA, currentStratum: 50 }, { forceBoss: true });
  assert.equal(s50Boss.rankPosition, 1);
  const summitWin = applyMatchOutcome(
    { ...DEFAULT_SAVE_DATA, currentStratum: 50, highestStratum: 50, spireRank: 200 },
    { won: true, opponent: s50Boss, koMethod: 'parry_counter', matchHeuristics: {} }
  );
  assert.equal(summitWin.nextSave.currentStratum, 50);
  assert.equal(summitWin.nextSave.spireRank, 1);
});

test('Multi-item gift cart sums costs cleanly and equipGiftedItem unlocks & equips gifts', () => {
  const bundle = calculateGiftCartTotal([
    { category: 'armor', itemId: 'scrap_vest' },
    { category: 'head', itemId: 'horned_helm' },
    { category: 'chassis_color', itemId: '#93C5FD' },
    { category: 'armor', itemId: 'none' }, // invalid/free ignored
  ]);
  assert.equal(bundle.validItems.length, 3);
  assert.equal(
    bundle.totalCost,
    (getGiftCatalogItem('armor', 'scrap_vest')?.cost ?? 0) +
      (getGiftCatalogItem('head', 'horned_helm')?.cost ?? 0) +
      (getGiftCatalogItem('chassis_color', '#93C5FD')?.cost ?? 0)
  );

  let recipient = { ...DEFAULT_SAVE_DATA };
  recipient = equipGiftedItem(recipient, {
    category: 'armor',
    itemId: 'titanium_aegis',
  });
  assert.equal(recipient.armorId, 'titanium_aegis');
  assert.ok(recipient.unlockedArmors.includes('titanium_aegis'));

  recipient = equipGiftedItem(recipient, {
    category: 'accent_color',
    itemId: '#F43F5E',
  });
  assert.equal(recipient.appearance.accentColor, '#F43F5E');
  assert.ok(recipient.unlockedColors.includes('accent:#F43F5E'));
});

test('Spire Boss wins award Emeralds while regular fights do not, and Emerald Vault items + Tactical Relics enforce cost', () => {
  const rival = pickStratumOpponent(DEFAULT_SAVE_DATA);
  const regularWin = applyMatchOutcome(DEFAULT_SAVE_DATA, {
    won: true,
    opponent: rival,
    koMethod: 'strike',
    matchHeuristics: {},
  });
  assert.equal(regularWin.emeraldsEarned, 0);
  assert.equal(regularWin.nextSave.emeralds, 0);

  const boss = pickStratumOpponent({ ...DEFAULT_SAVE_DATA, currentStratum: 4 }, { forceBoss: true });
  const bossWin = applyMatchOutcome(
    { ...DEFAULT_SAVE_DATA, currentStratum: 4, highestStratum: 4 },
    { won: true, opponent: boss, koMethod: 'kick', matchHeuristics: {} }
  );
  const expectedEm = calculateBossEmeraldReward(4);
  assert.equal(bossWin.emeraldsEarned, expectedEm);
  assert.equal(bossWin.nextSave.emeralds, expectedEm);
  assert.ok(calculateBossEmeraldReward(50) > calculateBossEmeraldReward(20));
  assert.ok(calculateBossEmeraldReward(20) > calculateBossEmeraldReward(1));

  // Cannot buy expensive items without Emeralds
  const failSkin = unlockOrEquipEmeraldItem(DEFAULT_SAVE_DATA, 'armorSkin', 'neon_splatter');
  assert.equal(failSkin.ok, false);
  const failCloak = unlockOrToggleInvisibilityCloak(DEFAULT_SAVE_DATA);
  assert.equal(failCloak.ok, false);

  // Rich with Emeralds can unlock & equip spray-painted armor skin, hair, face, back, pet, weaponFx, and Tactical Relics
  let rich = { ...DEFAULT_SAVE_DATA, emeralds: 3500 };
  rich = unlockOrEquipEmeraldItem(rich, 'armorSkin', 'emerald_dragon').nextSave; // 265
  rich = unlockOrEquipEmeraldItem(rich, 'hair', 'valkyrie_plume').nextSave; // 280
  rich = unlockOrEquipEmeraldItem(rich, 'face', 'kitsune_mask').nextSave; // 215
  rich = unlockOrEquipEmeraldItem(rich, 'back', 'rail_cannon_pack').nextSave; // 300
  rich = unlockOrEquipEmeraldItem(rich, 'pet', 'holo_fox').nextSave; // 300
  rich = unlockOrEquipEmeraldItem(rich, 'weaponFx', 'frost_shatter').nextSave; // 265
  const cloakRes = unlockOrToggleInvisibilityCloak(rich);
  assert.equal(cloakRes.ok, true);
  rich = cloakRes.nextSave;

  assert.equal(rich.appearance.armorSkin, 'emerald_dragon');
  assert.equal(rich.appearance.hairStyle, 'valkyrie_plume');
  assert.equal(rich.appearance.faceGear, 'kitsune_mask');
  assert.equal(rich.appearance.backGear, 'rail_cannon_pack');
  assert.equal(rich.appearance.pet, 'holo_fox');
  assert.equal(rich.appearance.weaponFx, 'frost_shatter');
  assert.equal(rich.hasInvisibilityCloak, true);
  assert.equal(rich.cloakEquipped, true);
  assert.equal(rich.equippedRelic, 'cloak');
  assert.equal(
    rich.emeralds,
    3500 - 265 - 280 - 215 - 300 - 300 - 265 - INVISIBILITY_CLOAK_COST
  );

  // Toggle cloak off cleanly for free
  const toggledOff = unlockOrToggleInvisibilityCloak(rich);
  assert.equal(toggledOff.ok, true);
  assert.equal(toggledOff.nextSave.cloakEquipped, false);
  assert.equal(toggledOff.nextSave.equippedRelic, 'none');
  assert.equal(toggledOff.nextSave.emeralds, rich.emeralds);

  // Unlock & equip Nano Self-Repair (420) and Emerald Nova (1450)
  const nanoRes = unlockOrEquipTacticalRelic(toggledOff.nextSave, 'nano_regen');
  assert.equal(nanoRes.ok, true);
  assert.equal(nanoRes.nextSave.equippedRelic, 'nano_regen');
  assert.equal(nanoRes.nextSave.cloakEquipped, false);
  assert.ok(nanoRes.nextSave.unlockedRelics.includes('nano_regen'));
  assert.equal(nanoRes.nextSave.emeralds, rich.emeralds - 420);

  // Re-equip cloak for free since it is already unlocked
  const reCloak = unlockOrEquipTacticalRelic(nanoRes.nextSave, 'cloak');
  assert.equal(reCloak.ok, true);
  assert.equal(reCloak.nextSave.equippedRelic, 'cloak');
  assert.equal(reCloak.nextSave.cloakEquipped, true);
  assert.equal(reCloak.nextSave.emeralds, nanoRes.nextSave.emeralds);
  assert.ok(TACTICAL_RELICS.length >= 7);

  // Round-trip Emerald cosmetics in ChallengeDNA
  const decoded = decodeChallengeDNA(encodeChallengeDNA(rich));
  assert.ok(decoded !== null);
  assert.equal(decoded!.appearance?.armorSkin, 'emerald_dragon');
  assert.equal(decoded!.appearance?.hairStyle, 'valkyrie_plume');
  assert.equal(decoded!.appearance?.faceGear, 'kitsune_mask');
  assert.equal(decoded!.appearance?.backGear, 'rail_cannon_pack');
  assert.equal(decoded!.appearance?.pet, 'holo_fox');
  assert.equal(decoded!.appearance?.weaponFx, 'frost_shatter');
});

test('Account onboarding validates name, birth year, gender and allows gender change later', () => {
  assert.equal(DEFAULT_SAVE_DATA.hasCompletedOnboarding, false);

  const badName = completeAccountOnboarding(DEFAULT_SAVE_DATA, {
    handle: 'x',
    birthYear: 2005,
    gender: 'girl',
  });
  assert.equal(badName.ok, false);

  const badYear = completeAccountOnboarding(DEFAULT_SAVE_DATA, {
    handle: 'AriaNova',
    birthYear: 1850,
    gender: 'girl',
  });
  assert.equal(badYear.ok, false);

  const valid = completeAccountOnboarding(DEFAULT_SAVE_DATA, {
    handle: 'Aria Nova!',
    birthYear: 2006,
    gender: 'girl',
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.nextSave.hasCompletedOnboarding, true);
  assert.equal(valid.nextSave.handle, 'ARIA_NOVA');
  assert.equal(valid.nextSave.birthYear, 2006);
  assert.equal(valid.nextSave.gender, 'girl');

  const switched = updatePlayerGender(valid.nextSave, 'boy');
  assert.equal(switched.gender, 'boy');

  // ChallengeDNA round-trips gender
  const dna = decodeChallengeDNA(encodeChallengeDNA(valid.nextSave));
  assert.equal(dna?.gender, 'girl');
});

test('Premade character skins (~30k Creds) and Custom Skin Studio (>50k Creds) enforce pricing and clean toggling', () => {
  assert.ok(PREMADE_SKINS.length >= 5 && PREMADE_SKINS.length <= 6);
  for (const s of PREMADE_SKINS) {
    assert.ok(s.cost >= 25000 && s.cost <= 36000, `Expected ${s.id} around 30k, got ${s.cost}`);
  }
  assert.ok(CUSTOM_SKIN_STUDIO_COST > 50000);

  // Cannot unlock without sufficient Safe Creds
  const failSkin = unlockOrEquipPremadeSkin(DEFAULT_SAVE_DATA, 'cyber_kitsune');
  assert.equal(failSkin.ok, false);
  const failStudio = unlockCustomSkinStudio(DEFAULT_SAVE_DATA);
  assert.equal(failStudio.ok, false);

  // Rich fighter buys Cyber Kitsune (28,000) and then Custom Skin Studio (55,000)
  let rich = { ...DEFAULT_SAVE_DATA, safeCreds: 90000 };
  const kitsune = unlockOrEquipPremadeSkin(rich, 'cyber_kitsune');
  assert.equal(kitsune.ok, true);
  rich = kitsune.nextSave;
  assert.equal(rich.premadeSkin, 'cyber_kitsune');
  assert.equal(rich.safeCreds, 90000 - 28000);

  const dnaSkin = decodeChallengeDNA(encodeChallengeDNA(rich));
  assert.equal(dnaSkin?.premadeSkin, 'cyber_kitsune');

  const studio = unlockCustomSkinStudio(rich);
  assert.equal(studio.ok, true);
  rich = studio.nextSave;
  assert.equal(rich.hasCustomSkinStudio, true);
  assert.equal(rich.customSkinEquipped, true);
  assert.equal(rich.premadeSkin, 'none');
  assert.equal(rich.safeCreds, 90000 - 28000 - CUSTOM_SKIN_STUDIO_COST);

  const edited = saveCustomSkinDesign(
    rich,
    {
      ...DEFAULT_CUSTOM_SKIN,
      frontPattern: 'flames',
      backMotif: 'emblem_cape',
      eyeStyle: 'star_eyes',
      faceDetail: 'fangs',
    },
    true
  );
  assert.equal(edited.customSkin.frontPattern, 'flames');
  assert.equal(edited.customSkin.backMotif, 'emblem_cape');
  assert.equal(edited.customSkin.eyeStyle, 'star_eyes');
  assert.equal(edited.customSkinEquipped, true);

  // Toggling premade skin back on disables customSkinEquipped, and re-enabling restores custom skin
  const reKitsune = unlockOrEquipPremadeSkin(edited, 'cyber_kitsune');
  assert.equal(reKitsune.nextSave.premadeSkin, 'cyber_kitsune');
  assert.equal(reKitsune.nextSave.customSkinEquipped, false);
  assert.equal(reKitsune.nextSave.safeCreds, edited.safeCreds); // free switch

  const reCustom = toggleCustomSkinEquipped(reKitsune.nextSave, true);
  assert.equal(reCustom.customSkinEquipped, true);
  assert.equal(reCustom.premadeSkin, 'none');
});

test('Solo Stratum Rivals and Bosses match player body shape while Online 1v1 and Friend duels keep their own shape', () => {
  const girlSave = { ...DEFAULT_SAVE_DATA, gender: 'girl' as const, currentStratum: 7 };
  const girlRival = pickStratumOpponent(girlSave);
  const girlBoss = pickStratumOpponent(girlSave, { forceBoss: true });
  assert.equal(girlRival.gender, 'girl');
  assert.equal(girlBoss.gender, 'girl');

  const boySave = { ...DEFAULT_SAVE_DATA, gender: 'boy' as const, currentStratum: 7 };
  const boyRival = pickStratumOpponent(boySave);
  const boyBoss = pickStratumOpponent(boySave, { forceBoss: true });
  assert.equal(boyRival.gender, 'boy');
  assert.equal(boyBoss.gender, 'boy');

  // Friend / Fight Me URL challenge retains the friend's own shape regardless of player gender
  const friendBoyDna = encodeChallengeDNA({ ...DEFAULT_SAVE_DATA, handle: 'FRIEND_BOY', gender: 'boy' });
  const decodedBoyFriend = decodeChallengeDNA(friendBoyDna);
  assert.equal(decodedBoyFriend?.isFriendChallenge, true);
  assert.equal(decodedBoyFriend?.gender, 'boy');

  const friendGirlDna = encodeChallengeDNA({ ...DEFAULT_SAVE_DATA, handle: 'FRIEND_GIRL', gender: 'girl' });
  const decodedGirlFriend = decodeChallengeDNA(friendGirlDna);
  assert.equal(decodedGirlFriend?.isFriendChallenge, true);
  assert.equal(decodedGirlFriend?.gender, 'girl');

  // Disguised Online 1v1 opponents keep their own varied 'boy' | 'girl' shape
  const onlineOpp = pickDisguisedOnlineOpponent(5, []);
  assert.equal(onlineOpp.isDisguisedOnlineBot, true);
  assert.ok(onlineOpp.gender === 'boy' || onlineOpp.gender === 'girl');
});

test('Expanded Armor tiers and Appearance/Gear items unlock, equip, scale HP, and support gifting', () => {
  const newArmors = ['paladin_aegis', 'plasma_drake', 'void_celestial', 'eternity_aegis'] as const;
  let rich = { ...DEFAULT_SAVE_DATA, safeCreds: 50000 };

  for (const armorId of newArmors) {
    const fail = unlockOrEquipArmor(DEFAULT_SAVE_DATA, armorId);
    assert.equal(fail.ok, false);

    const beforeCreds = rich.safeCreds;
    const bought = unlockOrEquipArmor(rich, armorId);
    assert.equal(bought.ok, true);
    rich = bought.nextSave;
    assert.equal(rich.armorId, armorId);
    assert.equal(rich.safeCreds, beforeCreds - ARMOR_DEFINITIONS[armorId].cost);
    const derived = computeDerivedRigStats(rich.rigId, rich.tuning, 1, armorId);
    assert.equal(derived.maxHp, 100 + ARMOR_DEFINITIONS[armorId].bonusHp);

    const giftItem = getGiftCatalogItem('armor', armorId);
    assert.ok(giftItem !== null);
    assert.equal(giftItem!.cost, ARMOR_DEFINITIONS[armorId].cost);
  }

  // Expanded colors & accessories
  const mintRes = unlockOrEquipColor(rich, 'chassis', '#A7F3D0');
  assert.equal(mintRes.ok, true);
  rich = mintRes.nextSave;
  assert.equal(rich.appearance.chassisColor, '#A7F3D0');

  const tealRes = unlockOrEquipColor(rich, 'accent', '#2DD4BF');
  assert.equal(tealRes.ok, true);
  rich = tealRes.nextSave;
  assert.equal(rich.appearance.accentColor, '#2DD4BF');

  const headRes = unlockOrEquipAccessory(rich, 'head', 'astral_antlers');
  assert.equal(headRes.ok, true);
  rich = headRes.nextSave;
  assert.equal(rich.appearance.headgear, 'astral_antlers');

  const backRes = unlockOrEquipAccessory(rich, 'back', 'phoenix_plumes');
  assert.equal(backRes.ok, true);
  rich = backRes.nextSave;
  assert.equal(rich.appearance.backGear, 'phoenix_plumes');

  const auraRes = unlockOrEquipAccessory(rich, 'aura', 'starlight_field');
  assert.equal(auraRes.ok, true);
  rich = auraRes.nextSave;
  assert.equal(rich.appearance.aura, 'starlight_field');

  assert.ok(getGiftCatalogItem('head', 'cyber_ears') !== null);
  assert.ok(getGiftCatalogItem('back', 'shadow_scythes') !== null);
  assert.ok(getGiftCatalogItem('aura', 'emerald_orbit') !== null);
  assert.ok(getGiftCatalogItem('chassis_color', '#F9A8D4') !== null);
  assert.ok(getGiftCatalogItem('accent_color', '#F472B6') !== null);

  // Stratum 50 boss equips Eternity Overlord Aegis
  const s50Boss = pickStratumOpponent({ ...DEFAULT_SAVE_DATA, currentStratum: 50 }, { forceBoss: true });
  assert.equal(s50Boss.armorId, 'eternity_aegis');
});

