import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SAVE_DATA, BOSS_CONTRACT_REQUIRED_WINS } from './constants';
import {
  applyMatchOutcome,
  blendHeuristics,
  calculateMatchReward,
  cashOutPocket,
  computeDerivedRigStats,
  decodeChallengeDNA,
  encodeChallengeDNA,
  pickStratumOpponent,
  prepareDoubleDown,
  unlockOrEquipRig,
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

  // Double down keeps carriedHpRatio at 0.65 and doubles next stake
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

  // Cash out banks pocketCreds into safeCreds and restores 100% HP
  const cashed = cashOutPocket(win2.nextSave);
  assert.equal(cashed.pocketCreds, 0);
  assert.equal(cashed.carriedHpRatio, 1);
  assert.equal(
    cashed.safeCreds,
    DEFAULT_SAVE_DATA.safeCreds + win1.rewardEarned + win2.rewardEarned
  );

  // Defeat loses volatile pocketCreds but leaves safeCreds intact (+15 scrap consolation)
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

test('Rig unlocking enforces safeCreds and equips unlocked rigs', () => {
  const fail = unlockOrEquipRig(DEFAULT_SAVE_DATA, 'juggernaut');
  assert.equal(fail.ok, false);

  const wealthy = { ...DEFAULT_SAVE_DATA, safeCreds: 500 };
  const success = unlockOrEquipRig(wealthy, 'juggernaut');
  assert.equal(success.ok, true);
  assert.equal(success.nextSave.rigId, 'juggernaut');
  assert.equal(success.nextSave.safeCreds, 320);
  assert.ok(success.nextSave.unlockedRigs.includes('juggernaut'));
});

test('1-Click Fight Me URL DNA round-trips cleanly', () => {
  const customSave = {
    ...DEFAULT_SAVE_DATA,
    handle: 'AFSAR_7',
    rigId: 'duelist' as const,
    currentStratum: 4,
    spireRank: 412,
    tuning: { centerOfGravity: 62, limbMass: 54, dashImpulse: 71 },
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
  assert.equal(decoded!.stratumId, 4);
  assert.equal(decoded!.rankPosition, 412);
  assert.equal(decoded!.tuning.centerOfGravity, 62);
  assert.equal(decoded!.cyberLimbTier, 2);
  assert.equal(decoded!.trophyHeld, 'Chrome Spine');
  assert.equal(decoded!.isFriendChallenge, true);

  assert.equal(decodeChallengeDNA('not-valid-base64-$$$'), null);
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
