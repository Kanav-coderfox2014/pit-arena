import React, { useState } from 'react';
import { BOSS_CONTRACT_REQUIRED_WINS } from '../game/constants';
import { encodeChallengeDNA, getStratum, getStreakMultiplier } from '../game/rules';
import type { MatchResultSnapshot, PlayerSaveData } from '../game/types';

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
  onReturnTitle: () => void;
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
  onReturnTitle,
}) => {
  const [copiedLink, setCopiedLink] = useState(false);

  const stratum = getStratum(save.currentStratum);
  const nextMult = getStreakMultiplier(save.currentStreak);
  const bossReady = save.bossContractWins >= BOSS_CONTRACT_REQUIRED_WINS;

  const handleCopyFightLink = async () => {
    const dna = encodeChallengeDNA(save);
    const url = `${window.location.origin}${window.location.pathname}?fight=${dna}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    }
  };

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center p-4 bg-[#07090D]/80">
      <div className="w-full max-w-xl bg-[#131720] border border-white/15 rounded-md p-6 md:p-7 shadow-2xl">
        {/* Top Outcome Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4 mb-5">
          <div>
            <div className="text-xs font-mono-tabular text-slate-400 mb-1">
              {stratum.name} · vs {result.opponentHandle}
            </div>
            <h2
              className={`font-display font-extrabold text-4xl tracking-wide leading-none ${
                result.won ? 'text-amber-400' : 'text-rose-500'
              }`}
            >
              {result.won
                ? result.ascendedToStratum
                  ? `ASCENDED TO STRATUM ${result.ascendedToStratum}`
                  : 'VICTORY — RING CLEARED'
                : 'KNOCKED OUT'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onWatchReplay}
            className="shrink-0 px-3.5 py-2 bg-[#1C222E] hover:bg-[#252D3D] border border-white/15 text-xs font-semibold text-slate-100 rounded cursor-pointer whitespace-nowrap"
          >
            Watch Slow-Mo KO
          </button>
        </div>

        {/* 3 Mastery / Progress Stat Tiles (tabular-nums) */}
        <div className="grid grid-cols-3 gap-3 mb-5">
          <div className="bg-[#0B0D11] border border-white/10 rounded p-3">
            <div className="text-[11px] font-mono-tabular text-slate-400">
              {result.won ? 'Pocket Stake' : 'Safe Locker'}
            </div>
            <div className="font-display font-bold text-2xl text-amber-400 tabular-nums">
              {result.won ? `${result.pocketAfter} Creds` : `${save.safeCreds} Creds`}
            </div>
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
          <div className="mb-5 bg-[#0B0D11] border border-amber-500/30 rounded px-4 py-2.5 text-xs text-slate-200 space-y-1">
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
          <div className="space-y-3 mb-5">
            {bossReady && !result.ascendedToStratum && (
              <button
                type="button"
                onClick={onFightBoss}
                className="w-full py-3 bg-rose-600 hover:bg-rose-500 text-white font-display font-bold text-xl tracking-wide rounded cursor-pointer"
              >
                Challenge Stratum {save.currentStratum} Boss: {stratum.bossName}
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
                  Double Down ({nextMult}x Stakes)
                </div>
                <div className="text-xs font-medium text-[#0B0D11]/80">
                  Stay in cage at 65% HP · Risk {save.pocketCreds} Pocket Creds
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
          <div className="space-y-3 mb-5">
            <div className="text-xs text-slate-300 bg-[#0B0D11] border border-white/10 rounded px-3.5 py-2.5">
              Safe Locker preserved ({save.safeCreds} Creds · +15 scrap salvage). Your fighter gained a permanent battle scar and learned from this bout.
            </div>
            <button
              type="button"
              data-start="true"
              onClick={onRematch}
              className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-[#0B0D11] font-display font-extrabold text-xl tracking-wide rounded cursor-pointer"
            >
              Demand Immediate Rematch
            </button>
          </div>
        )}

        {/* Secondary Navigation + 1-Click Viral "Fight Me" URL */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-white/10">
          <div className="flex items-center gap-2">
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
              onClick={onReturnTitle}
              className="px-3 py-1.5 text-xs font-medium text-slate-400 hover:text-slate-200 cursor-pointer"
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
      </div>
    </div>
  );
};
