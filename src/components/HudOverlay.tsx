import React, { useEffect, useState } from 'react';
import { BOSS_CONTRACT_REQUIRED_WINS } from '../game/constants';
import { getStratum, getStreakMultiplier } from '../game/rules';
import type { HudLiveState, PlayerSaveData } from '../game/types';

interface HudOverlayProps {
  hud: HudLiveState;
  save: PlayerSaveData;
  isMuted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
  onExitReplay?: () => void;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  save,
  isMuted,
  onToggleMute,
  onPause,
  onRestart,
  onExitReplay,
}) => {
  // Delayed trailing damage ghost bar
  const [playerTrailHp, setPlayerTrailHp] = useState(hud.playerHp);
  const [oppTrailHp, setOppTrailHp] = useState(hud.opponentHp);

  useEffect(() => {
    const t = setTimeout(() => {
      setPlayerTrailHp(hud.playerHp);
      setOppTrailHp(hud.opponentHp);
    }, 260);
    return () => clearTimeout(t);
  }, [hud.playerHp, hud.opponentHp]);

  const stratum = getStratum(save.currentStratum);
  const stakeMult = getStreakMultiplier(save.currentStreak);
  const playerPct = Math.max(0, Math.min(100, (hud.playerHp / hud.playerMaxHp) * 100));
  const playerTrailPct = Math.max(playerPct, Math.min(100, (playerTrailHp / hud.playerMaxHp) * 100));
  const oppPct = Math.max(0, Math.min(100, (hud.opponentHp / hud.opponentMaxHp) * 100));
  const oppTrailPct = Math.max(oppPct, Math.min(100, (oppTrailHp / hud.opponentMaxHp) * 100));

  if (hud.isReplayMode) {
    return (
      <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-end items-center p-6">
        <div className="pointer-events-auto flex items-center gap-4 bg-[#11151E]/95 border border-amber-500/40 px-5 py-2.5 rounded">
          <div className="text-xs font-mono-tabular text-slate-300">
            Progress {Math.round(hud.replayProgress * 100)}%
          </div>
          {onExitReplay && (
            <button
              type="button"
              onClick={onExitReplay}
              className="px-4 py-1.5 bg-amber-500 hover:bg-amber-400 text-[#0B0D11] text-xs font-bold rounded cursor-pointer"
            >
              Close Replay
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-4 md:p-6">
      {/* Top Perimeter Combat HUD Cluster (<= 15% screen height) */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-3 md:gap-6 max-w-[1380px] w-full mx-auto">
        {/* Left: Player Vitality + Stamina/Parry Pips */}
        <div className="bg-[#11151E]/90 border border-white/10 rounded px-3.5 py-2.5 shadow-lg">
          <div className="flex items-baseline justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-2 min-w-0">
              {/* Custom SVG Fighter Crest */}
              <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                <polygon points="12,2 21,9 17,21 7,21 3,9" fill="#1E2533" stroke="#F59E0B" strokeWidth="2" />
                <polygon points="12,6 16,11 12,18 8,11" fill="#F59E0B" />
              </svg>
              <span className="font-display font-bold text-base tracking-wide text-slate-100 truncate">
                {save.handle}
              </span>
              <span className="text-[11px] font-mono-tabular text-slate-400 hidden sm:inline">
                #{save.spireRank.toLocaleString()}
              </span>
            </div>
            <div className="font-mono-tabular text-sm font-bold text-amber-400 shrink-0">
              {hud.playerHp}/{hud.playerMaxHp} HP
            </div>
          </div>

          {/* Vitality Bar with Delayed Damage Ghost Trail */}
          <div className="relative h-3 bg-[#090B10] border border-white/10 rounded-xs overflow-hidden mb-1.5">
            <div
              className="absolute inset-0 origin-left bg-rose-400/65"
              style={{ transform: `scaleX(${playerTrailPct / 100})` }}
            />
            <div
              className={`absolute inset-0 origin-left ${
                playerPct <= 30 ? 'bg-rose-500' : 'bg-amber-500'
              }`}
              style={{ transform: `scaleX(${playerPct / 100})` }}
            />
          </div>

          {/* Stamina + Parry Ready State */}
          <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular">
            <div className="flex items-center gap-1.5 flex-1">
              <span className="text-slate-400">STM</span>
              <div className="h-1.5 flex-1 max-w-[120px] bg-[#090B10] rounded-xs overflow-hidden">
                <div
                  className="h-full bg-sky-400 origin-left"
                  style={{
                    transform: `scaleX(${Math.max(0, Math.min(1, hud.playerStamina / 100))})`,
                  }}
                />
              </div>
            </div>
            <span
              className={
                hud.playerParryReady ? 'text-sky-400 font-bold' : 'text-slate-500'
              }
            >
              {hud.playerParryReady ? 'PARRY READY [SPACE]' : 'RECOVERING'}
            </span>
          </div>
        </div>

        {/* Center: Timer, Stratum & Live Stakes */}
        <div className="flex flex-col items-center bg-[#11151E]/90 border border-white/10 rounded px-4 py-2 shadow-lg min-w-[126px]">
          <div className="text-[10px] font-mono-tabular text-slate-400 tracking-wider uppercase">
            Stratum {stratum.id} · {stakeMult}x Stake
          </div>
          <div className="font-display font-extrabold text-3xl leading-none text-slate-100 tabular-nums my-0.5">
            {hud.roundTimeRemaining}
          </div>
          <div className="text-[11px] font-mono-tabular text-amber-400">
            Pocket {save.pocketCreds} · Contract {save.bossContractWins}/{BOSS_CONTRACT_REQUIRED_WINS}
          </div>
        </div>

        {/* Right: Opponent Vitality + Utility Square Icon Buttons */}
        <div className="flex items-start gap-2">
          <div className="flex-1 bg-[#11151E]/90 border border-white/10 rounded px-3.5 py-2.5 shadow-lg">
            <div className="flex items-baseline justify-between gap-2 mb-1.5">
              <div className="font-mono-tabular text-sm font-bold text-rose-400 shrink-0">
                {hud.opponentHp}/{hud.opponentMaxHp} HP
              </div>
              <div className="flex items-center gap-1.5 min-w-0 justify-end">
                <span className="text-[11px] font-mono-tabular text-slate-400 hidden sm:inline truncate">
                  {hud.opponentIsBoss ? 'STRATUM BOSS' : hud.opponentTitle}
                </span>
                <span className="font-display font-bold text-base tracking-wide text-slate-100 truncate">
                  {hud.opponentHandle}
                </span>
              </div>
            </div>

            <div className="relative h-3 bg-[#090B10] border border-white/10 rounded-xs overflow-hidden mb-1.5">
              <div
                className="absolute inset-0 origin-right bg-amber-300/60"
                style={{ transform: `scaleX(${oppTrailPct / 100})` }}
              />
              <div
                className="absolute inset-0 origin-right bg-rose-500"
                style={{ transform: `scaleX(${oppPct / 100})` }}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] font-mono-tabular text-slate-400">
              <span>{hud.crowdWatching} Watching</span>
              <span>{hud.crowdBackingChallengerPct}% Back You</span>
            </div>
          </div>

          {/* Utility Icon Buttons: Mute [M], Pause [P], Restart [R] */}
          <div className="pointer-events-auto flex flex-col gap-1.5 shrink-0">
            <button
              type="button"
              tabIndex={-1}
              aria-label={isMuted ? 'Unmute audio (M)' : 'Mute audio (M)'}
              title={isMuted ? 'Unmute (M)' : 'Mute (M)'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-9 h-9 flex items-center justify-center bg-[#11151E]/90 hover:bg-[#1E2533] border border-white/15 rounded text-slate-200 cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" opacity="0.25" />
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                {isMuted ? (
                  <path d="M22 9l-6 6M16 9l6 6" stroke="#EF4444" />
                ) : (
                  <path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" stroke="#F59E0B" />
                )}
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause match (P)"
              title="Pause (P / Esc)"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className="w-9 h-9 flex items-center justify-center bg-[#11151E]/90 hover:bg-[#1E2533] border border-white/15 rounded text-slate-200 cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
                <rect x="6" y="4" width="4" height="16" rx="1" />
                <rect x="14" y="4" width="4" height="16" rx="1" />
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Restart match (R)"
              title="Restart Match (R)"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="w-9 h-9 flex items-center justify-center bg-[#11151E]/90 hover:bg-[#1E2533] border border-white/15 rounded text-slate-200 cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* Transient Combat Banner (KO / Fight / Boss Intro) */}
      {hud.combatBanner && (
        <div className="my-auto text-center">
          <div className="inline-block font-display font-extrabold text-4xl md:text-6xl tracking-wider text-amber-400 drop-shadow-[0_3px_0_#0B0D11]">
            {hud.combatBanner}
          </div>
        </div>
      )}

      {/* Subtle Bottom Hazard & Combo Line (Unboxed) */}
      <div className="flex items-center justify-between text-xs font-mono-tabular text-slate-400/80">
        <div>
          Arena Physics: <span className="text-slate-200">{stratum.hazardLabel}</span>
        </div>
        {hud.comboCount >= 2 ? (
          <div className="text-amber-400 font-bold text-sm">
            {hud.comboCount} HIT COMBO
          </div>
        ) : (
          <div className="hidden sm:block">
            A/D Move · W Jump · S Drop · J Strike · K Kick · L Dash · Space Parry
          </div>
        )}
      </div>
    </div>
  );
};
