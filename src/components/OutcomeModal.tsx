import React, { useEffect, useRef, useState } from 'react';
import {
  BOSS_CONTRACT_REQUIRED_WINS,
  DEFAULT_APPEARANCE,
  RIG_DEFINITIONS,
} from '../game/constants';
import { drawArticulatedFighter } from '../game/fighterRenderer';
import { encodeChallengeDNA, getStratum, getStreakMultiplier } from '../game/rules';
import type { MatchResultSnapshot, PlayerSaveData } from '../game/types';
import { copyTextReliable } from '../utils/clipboard';
import { FighterAvatar } from './FighterAvatar';

interface OutcomeModalProps {
  result: MatchResultSnapshot;
  save: PlayerSaveData;
  onDoubleDown: () => void;
  onCashOut: () => void;
  onFightBoss: () => void;
  onRematch: () => void;
  onWatchReplay: () => void;
  onOpenSpire: () => void;
  onOpenArmory: () => void;
  onOpenFriends: () => void;
  onToggleSaveArena: (stratumId: number) => void;
  onReturnTitle: () => void;
  onAddOpponentFriend?: (query: string) => Promise<{ ok: boolean; reason?: string }>;
}

export const OutcomeModal: React.FC<OutcomeModalProps> = ({
  result,
  save,
  onDoubleDown,
  onCashOut,
  onFightBoss,
  onRematch,
  onWatchReplay,
  onOpenSpire,
  onOpenArmory,
  onOpenFriends,
  onToggleSaveArena,
  onReturnTitle,
  onAddOpponentFriend,
}) => {
  const [copiedLink, setCopiedLink] = useState(false);
  const [friendAdded, setFriendAdded] = useState(false);
  const costumeCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const arenaStratum = getStratum(result.stratumId);
  const currentStratum = getStratum(save.currentStratum);
  const nextMult = getStreakMultiplier(save.currentStreak);
  const bossReady = save.bossContractWins >= BOSS_CONTRACT_REQUIRED_WINS;
  const isArenaSaved = save.savedArenas.includes(result.stratumId);

  const opponentQuery = result.opponentFriendCode || result.opponentPlayerId;
  const alreadyFriend = Boolean(
    (result.opponentPlayerId &&
      save.friends.some((f) => f.playerId === result.opponentPlayerId)) ||
      (result.opponentFriendCode &&
        save.friends.some((f) => f.friendCode === result.opponentFriendCode))
  );
  const canAddFriend =
    Boolean(onAddOpponentFriend && opponentQuery) &&
    result.opponentPlayerId !== save.playerId &&
    !alreadyFriend &&
    !friendAdded;

  useEffect(() => {
    const canvas = costumeCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, arenaStratum.bgTopHex);
    grad.addColorStop(1, arenaStratum.bgBottomHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Arena floor deck strip
    ctx.fillStyle = arenaStratum.floorHex;
    ctx.fillRect(0, h - 20, w, 20);
    ctx.fillStyle = arenaStratum.accentHex;
    ctx.fillRect(0, h - 20, w, 3);

    // Center divider VS
    ctx.font = '800 18px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(248, 250, 252, 0.25)';
    ctx.fillText('VS', w / 2, h / 2 + 6);

    const oppAppearance = result.opponentAppearance ?? {
      ...DEFAULT_APPEARANCE,
      accentColor: RIG_DEFINITIONS[result.opponentRig]?.accentHex ?? '#EF4444',
    };

    // Player costume (left)
    drawArticulatedFighter(
      ctx,
      {
        x: 118,
        y: h - 22,
        vx: 0,
        vy: 0,
        facing: 1,
        grounded: true,
        action: result.won ? 'idle' : 'stunned',
        actionProgress: 0,
        hitFlash: false,
        scaleX: 1,
        scaleY: 1,
        walkCycle: 0,
        chassisColor: save.appearance.chassisColor,
        accentHex: save.appearance.accentColor,
        headgear: save.appearance.headgear,
        backGear: save.appearance.backGear,
        aura: save.appearance.aura,
        armorSkin: save.appearance.armorSkin ?? 'none',
        hairStyle: save.appearance.hairStyle ?? 'none',
        faceGear: save.appearance.faceGear ?? 'none',
        pet: save.appearance.pet ?? 'none',
        weaponFx: save.appearance.weaponFx ?? 'none',
        gender: save.gender,
        premadeSkin: save.premadeSkin,
        customSkin: save.customSkin,
        customSkinEquipped: save.customSkinEquipped,
        armorId: save.armorId,
        armorBroken: false,
        cyberTier: save.lineage.cyberLimbTier,
        scarsCount: save.lineage.scarsCount,
        isBoss: false,
        isOverlord: save.spireRank === 1,
        handle: save.handle,
      },
      { showShadow: true, showTag: true, tagText: save.handle, timeSec: 1.2 }
    );

    // Opponent costume (right)
    drawArticulatedFighter(
      ctx,
      {
        x: w - 118,
        y: h - 22,
        vx: 0,
        vy: 0,
        facing: -1,
        grounded: true,
        action: result.won ? 'stunned' : 'idle',
        actionProgress: 0,
        hitFlash: false,
        scaleX: 1,
        scaleY: 1,
        walkCycle: 0,
        chassisColor: oppAppearance.chassisColor,
        accentHex: oppAppearance.accentColor,
        headgear: oppAppearance.headgear,
        backGear: oppAppearance.backGear,
        aura: oppAppearance.aura,
        armorSkin: oppAppearance.armorSkin ?? 'none',
        hairStyle: oppAppearance.hairStyle ?? 'none',
        faceGear: oppAppearance.faceGear ?? 'none',
        pet: oppAppearance.pet ?? 'none',
        weaponFx: oppAppearance.weaponFx ?? 'none',
        gender: result.opponentGender ?? 'boy',
        premadeSkin: result.opponentPremadeSkin ?? 'none',
        customSkin: result.opponentCustomSkin,
        customSkinEquipped: Boolean(result.opponentCustomSkinEquipped),
        armorId: result.opponentArmorId ?? 'none',
        armorBroken: false,
        cyberTier: result.opponentCyberTier ?? 0,
        scarsCount: result.opponentScarsCount ?? 0,
        isBoss: result.isBossMatch,
        isOverlord: false,
        handle: result.opponentHandle,
      },
      { showShadow: true, showTag: true, tagText: result.opponentHandle, timeSec: 1.2 }
    );

    // Winner tag cleanly positioned above victorious fighter's name tag
    const winX = result.won ? 118 : w - 118;
    ctx.fillStyle = 'rgba(11, 13, 17, 0.85)';
    ctx.fillRect(winX - 42, 6, 84, 18);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.7)';
    ctx.lineWidth = 1;
    ctx.strokeRect(winX - 42, 6, 84, 18);
    ctx.font = '800 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FBBF24';
    ctx.fillText('★ WINNER', winX, 18);
  }, [arenaStratum, result, save]);

  const handleCopyFightLink = async () => {
    const dna = encodeChallengeDNA(save);
    const url = `${window.location.origin}${window.location.pathname}?fight=${dna}`;
    await copyTextReliable(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2200);
  };

  const handleAddFriendClick = async () => {
    if (!onAddOpponentFriend || !opponentQuery) return;
    const res = await onAddOpponentFriend(opponentQuery);
    if (res.ok) {
      setFriendAdded(true);
    }
  };

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center p-3 sm:p-4 bg-[#07090D]/80 overflow-y-auto animate-spire-backdrop">
      <div className="w-full max-w-xl max-h-[94dvh] overflow-y-auto bg-[#131720] border border-white/15 rounded-md p-5 md:p-6 shadow-2xl animate-spire-modal">
        {/* Top Outcome Header + Winner Callout */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4 mb-4">
          <div>
            <div className="text-xs font-mono-tabular text-slate-400 mb-1 flex flex-wrap items-center gap-2">
              <span>
                {result.isLocal2P
                  ? '2-Player Local Exhibition · '
                  : result.isOnlineMatch
                  ? 'Online 1v1 · '
                  : ''}
                {arenaStratum.name} · vs {result.opponentHandle}
              </span>
            </div>
            <h2
              className={`font-display font-extrabold text-3xl sm:text-4xl tracking-wide leading-none ${
                result.isLocal2P
                  ? result.won
                    ? 'text-amber-400'
                    : 'text-sky-400'
                  : result.won
                  ? 'text-amber-400'
                  : 'text-rose-500'
              }`}
            >
              {result.isLocal2P
                ? result.won
                  ? 'PLAYER 1 WINS!'
                  : 'PLAYER 2 WINS!'
                : result.won
                ? result.ascendedToStratum
                  ? `ASCENDED TO STRATUM ${result.ascendedToStratum}`
                  : 'VICTORY — RING CLEARED'
                : 'KNOCKED OUT'}
            </h2>
            <div
              data-testid="outcome-winner"
              className="mt-1.5 text-xs font-mono-tabular font-bold text-emerald-300"
            >
              WINNER: {result.winnerHandle} · Method: {result.koMethod.replace('_', ' ').toUpperCase()}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {result.won && !result.isLocal2P && (
              <button
                type="button"
                onClick={() => onToggleSaveArena(result.stratumId)}
                className={`px-3 py-1.5 border text-xs font-semibold rounded cursor-pointer whitespace-nowrap ${
                  isArenaSaved
                    ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                    : 'bg-[#1C222E] hover:bg-[#252D3D] border-white/15 text-slate-200'
                }`}
              >
                {isArenaSaved ? 'Arena Saved ★' : 'Save Arena ☆'}
              </button>
            )}
            <button
              type="button"
              onClick={onWatchReplay}
              className="px-3 py-1.5 bg-[#1C222E] hover:bg-[#252D3D] border border-white/15 text-xs font-semibold text-slate-100 rounded cursor-pointer whitespace-nowrap"
            >
              Watch Slow-Mo KO
            </button>
          </div>
        </div>

        {/* Post-Match Fighter Costumes & Name Tags Showcase + Add Friend */}
        <div className="mb-4 bg-[#0B0D11] border border-white/10 rounded overflow-hidden">
          <canvas
            ref={costumeCanvasRef}
            width={460}
            height={176}
            className="w-full h-36 sm:h-40 block"
          />
          <div className="px-3.5 py-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2.5 font-mono-tabular text-slate-300">
              <FighterAvatar
                handle={result.opponentHandle}
                gender={result.opponentGender ?? 'boy'}
                armorId={result.opponentArmorId ?? 'none'}
                appearance={result.opponentAppearance}
                premadeSkin={result.opponentPremadeSkin ?? 'none'}
                customSkin={result.opponentCustomSkin}
                customSkinEquipped={Boolean(result.opponentCustomSkinEquipped)}
                size={34}
              />
              <span>
                Opponent: <span className="font-bold text-slate-100">{result.opponentHandle}</span>
                {result.opponentFriendCode ? (
                  <span className="text-slate-400"> · {result.opponentFriendCode}</span>
                ) : null}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {!result.isLocal2P && canAddFriend && (
                <button
                  type="button"
                  onClick={handleAddFriendClick}
                  className="px-3 py-1 bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-xs font-semibold text-sky-300 rounded cursor-pointer whitespace-nowrap"
                >
                  + Add Friend
                </button>
              )}
              {!result.isLocal2P && (friendAdded || alreadyFriend) && (
                <span className="text-xs font-mono-tabular text-emerald-400 font-semibold">
                  ✓ Friend Saved
                </span>
              )}
            </div>
          </div>
        </div>

        {result.isLocal2P ? (
          <div className="space-y-3 mb-2">
            <div className="bg-[#0B0D11] border border-emerald-500/30 rounded px-4 py-3 text-xs text-slate-300 leading-relaxed">
              <div className="font-mono-tabular font-bold text-emerald-300 mb-0.5">
                EXHIBITION DUEL · NO STAKES
              </div>
              All Safe Creds ({save.safeCreds}), Emeralds ({save.emeralds} ◈), Spire Rank (#{save.spireRank.toLocaleString()}), and progression stats stay completely unchanged.
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                data-start="true"
                data-testid="local2p-return-title"
                onClick={onReturnTitle}
                className="py-3 px-4 bg-amber-500 hover:bg-amber-400 text-[#0B0D11] font-display font-extrabold text-xl tracking-wide rounded cursor-pointer transition-colors"
              >
                Return to Title Screen
              </button>
              <button
                type="button"
                onClick={onRematch}
                className="py-3 px-4 bg-[#1C222E] hover:bg-[#252D3D] border border-emerald-400/40 text-emerald-200 font-display font-bold text-xl tracking-wide rounded cursor-pointer transition-colors"
              >
                Rematch 2-Player
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* 3 Mastery / Progress Stat Tiles (tabular-nums) */}
            <div className="grid grid-cols-3 gap-3 mb-4">
              <div className="bg-[#0B0D11] border border-white/10 rounded p-3">
                <div className="text-[11px] font-mono-tabular text-slate-400">
                  {result.won ? 'Pocket Stake' : 'Safe Locker'}
                </div>
                <div className="font-display font-bold text-2xl text-amber-400 tabular-nums">
                  {result.won ? `${result.pocketAfter} Creds` : `${save.safeCreds} Creds`}
                </div>
                {result.emeraldsEarned > 0 && (
                  <div
                    data-testid="outcome-emeralds-earned"
                    className="text-xs font-mono-tabular font-bold text-emerald-400 mt-0.5"
                  >
                    +{result.emeraldsEarned} Emeralds ◈
                  </div>
                )}
              </div>

              <div className="bg-[#0B0D11] border border-white/10 rounded p-3">
                <div className="text-[11px] font-mono-tabular text-slate-400">
                  Damage / Parries
                </div>
                <div className="font-display font-bold text-2xl text-slate-100 tabular-nums">
                  {result.damageDealt} · {result.parriesLanded}
                </div>
              </div>

              <div className="bg-[#0B0D11] border border-white/10 rounded p-3">
                <div className="text-[11px] font-mono-tabular text-slate-400">
                  Spire Rank
                </div>
                <div className="font-display font-bold text-2xl text-slate-100 tabular-nums">
                  #{save.spireRank.toLocaleString()}
                </div>
              </div>
            </div>

            {/* Mechanical Identity / Unlocks Notice */}
            {(result.trophyWon || result.trophyLost || result.cyberTierUpgraded) && (
              <div className="mb-4 bg-[#0B0D11] border border-amber-500/30 rounded px-4 py-2.5 text-xs text-slate-200 space-y-1">
                {result.cyberTierUpgraded && (
                  <div className="text-sky-400 font-semibold">
                    Cybernetic Limb Evolved: Tier {save.lineage.cyberLimbTier} visuals unlocked on your chassis.
                  </div>
                )}
                {result.trophyWon && (
                  <div className="text-amber-300">
                    Trophy Claimed: Ripped <span className="font-semibold">{result.trophyWon}</span> from {result.opponentHandle}.
                  </div>
                )}
                {result.trophyLost && (
                  <div className="text-rose-400">
                    Trophy Lost: {result.opponentHandle} took your {result.trophyLost}. Hunt them down in a Revenge Match!
                  </div>
                )}
              </div>
            )}

            {/* Primary Decision: Ante-Up Double Down vs Cash Out OR Rematch */}
            {result.won ? (
              <div className="space-y-3 mb-4">
                {bossReady && !result.ascendedToStratum && !result.isOnlineMatch && (
                  <button
                    type="button"
                    onClick={onFightBoss}
                    className="w-full py-3 bg-rose-600 hover:bg-rose-500 text-white font-display font-bold text-xl tracking-wide rounded cursor-pointer"
                  >
                    Challenge Stratum {save.currentStratum} Boss: {currentStratum.bossName}
                  </button>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    data-start="true"
                    onClick={onDoubleDown}
                    className="py-3 px-4 bg-amber-500 hover:bg-amber-400 text-[#0B0D11] rounded text-left cursor-pointer transition-colors"
                  >
                    <div className="font-display font-extrabold text-xl leading-tight">
                      {result.isOnlineMatch
                        ? `Next Online Match (${nextMult}x)`
                        : `Double Down (${nextMult}x Stakes)`}
                    </div>
                    <div className="text-xs font-medium text-[#0B0D11]/80">
                      {result.isOnlineMatch
                        ? `Queue next 1v1 · Risk ${save.pocketCreds} Pocket Creds`
                        : `Stay in cage at 65% HP · Risk ${save.pocketCreds} Pocket Creds`}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={onCashOut}
                    className="py-3 px-4 bg-[#1C222E] hover:bg-[#252D3D] border border-emerald-500/40 text-slate-100 rounded text-left cursor-pointer transition-colors"
                  >
                    <div className="font-display font-extrabold text-xl leading-tight text-emerald-400">
                      Cash Out (+{save.pocketCreds} Creds)
                    </div>
                    <div className="text-xs text-slate-300">
                      Bank safely to Safe Locker & heal to 100%
                    </div>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3 mb-4">
                <div className="text-xs text-slate-300 bg-[#0B0D11] border border-white/10 rounded px-3.5 py-2.5">
                  Safe Locker preserved ({save.safeCreds} Creds · +15 scrap salvage). Your fighter gained a permanent battle scar and learned from this bout.
                </div>
                <button
                  type="button"
                  data-start="true"
                  onClick={onRematch}
                  className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-[#0B0D11] font-display font-extrabold text-xl tracking-wide rounded cursor-pointer"
                >
                  {result.isOnlineMatch ? 'Find Next Online Match' : 'Demand Immediate Rematch'}
                </button>
              </div>
            )}

            {/* Secondary Navigation + 1-Click Viral "Fight Me" URL */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3.5 border-t border-white/10">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenSpire}
                  className="px-3 py-1.5 bg-[#1C222E] hover:bg-[#262E3E] border border-white/10 text-xs font-medium text-slate-200 rounded cursor-pointer"
                >
                  Spire Map
                </button>
                <button
                  type="button"
                  onClick={onOpenArmory}
                  className="px-3 py-1.5 bg-[#1C222E] hover:bg-[#262E3E] border border-white/10 text-xs font-medium text-slate-200 rounded cursor-pointer"
                >
                  Rig Workshop
                </button>
                <button
                  type="button"
                  onClick={onOpenFriends}
                  className="px-3 py-1.5 bg-[#1C222E] hover:bg-[#262E3E] border border-sky-400/30 text-xs font-medium text-sky-300 rounded cursor-pointer"
                >
                  Friends ({save.friends.length})
                </button>
                <button
                  type="button"
                  onClick={onReturnTitle}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  Title
                </button>
              </div>

              <button
                type="button"
                onClick={handleCopyFightLink}
                className="px-3.5 py-1.5 bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-300 text-xs font-semibold rounded cursor-pointer whitespace-nowrap"
              >
                {copiedLink ? 'Fight Me URL Copied!' : 'Copy "Fight Me" URL'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
