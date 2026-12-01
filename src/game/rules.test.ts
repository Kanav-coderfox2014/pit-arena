import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARMOR_DEFINITIONS,
  BOSS_CONTRACT_REQUIRED_WINS,
  CUSTOM_CHROMA_COST,
  DEFAULT_SAVE_DATA,
  RIG_DEFINITIONS,
  STRATA,
} from './constants';
import {
  applyMatchOutcome,
  applyReceivedGift,
  blendHeuristics,
  calculateMatchReward,
  cashOutPocket,
  computeDerivedRigStats,
  decodeChallengeDNA,
  deductCredsForGift,
  encodeChallengeDNA,
  ensurePlayerIdentity,
  extractChallengeToken,
  getGiftCatalogItem,
  isSelfChallengeGhost,
  pickDisguisedOnlineOpponent,
  pickRandomArenaId,
  pickStratumOpponent,
  prepareDoubleDown,
  removeFriendFromSave,
  toggleSavedArena,
  unlockCustomChroma,
  unlockOrEquipAccessory,
  unlockOrEquipArmor,
  unlockOrEquipColor,
  unlockOrEquipRig,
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

test('Saved arenas toggle cleanly and random arena picker returns valid 1..7 strata', () => {
  let save = { ...DEFAULT_SAVE_DATA };
  save = toggleSavedArena(save, 4);
  assert.deepEqual(save.savedArenas, [4]);
  save = toggleSavedArena(save, 7);
  assert.deepEqual(save.savedArenas, [4, 7]);
  save = toggleSavedArena(save, 4);
  assert.deepEqual(save.savedArenas, [7]);

  for (let i = 0; i < 12; i++) {
    const id = pickRandomArenaId(3);
    assert.ok(id >= 1 && id <= 7);
    assert.notEqual(id, 3);
  }

  const opp = pickDisguisedOnlineOpponent(4, []);
  assert.ok(Boolean(opp.friendCode && opp.friendCode.startsWith('IRON-')));
  assert.ok(Boolean(opp.playerId && opp.playerId.startsWith('plr_')));
});

