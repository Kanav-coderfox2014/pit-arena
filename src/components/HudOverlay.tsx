import React, { useEffect, useState } from 'react';
import {
  ARMOR_DEFINITIONS,
  BOSS_CONTRACT_REQUIRED_WINS,
  STRATA,
  TACTICAL_RELICS,
} from '../game/constants';
import { getStratum, getStreakMultiplier } from '../game/rules';
import type { HudLiveState, PlayerSaveData } from '../game/types';
import { VolumeControl } from './VolumeControl';

interface HudOverlayProps {
  hud: HudLiveState;
  save: PlayerSaveData;
  isMuted: boolean;
  soundVolume: number;
  touchControlsActive?: boolean;
  onToggleMute: () => void;
  onChangeVolume: (vol: number) => void;
  onPause: () => void;
  onRestart: () => void;
  onOpenFriends: () => void;
  onTriggerCloak?: () => void;
  onExitReplay?: () => void;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  save,
  isMuted,
  soundVolume,
  touchControlsActive = false,
  onToggleMute,
  onChangeVolume,
  onPause,
  onRestart,
  onOpenFriends,
  onTriggerCloak,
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

  const stratum =
    STRATA.find((s) => s.name === hud.arenaName) ?? getStratum(save.currentStratum);
  const stakeMult = getStreakMultiplier(save.currentStreak);
  const playerPct = Math.max(0, Math.min(100, (hud.playerHp / hud.playerMaxHp) * 100));
  const playerTrailPct = Math.max(playerPct, Math.min(100, (playerTrailHp / hud.playerMaxHp) * 100));
  const oppPct = Math.max(0, Math.min(100, (hud.opponentHp / hud.opponentMaxHp) * 100));
  const oppTrailPct = Math.max(oppPct, Math.min(100, (oppTrailHp / hud.opponentMaxHp) * 100));
  const activeRelicId =
    hud.playerEquippedRelic !== 'none'
      ? hud.playerEquippedRelic
      : hud.playerHasCloak
      ? 'cloak'
      : 'none';
  const activeRelicDef = TACTICAL_RELICS.find((r) => r.id === activeRelicId) ?? null;
  const relicUsed = hud.playerRelicUsed || hud.playerCloakUsed;
  const relicRemaining =
    hud.playerRelicRemaining > 0 ? hud.playerRelicRemaining : hud.playerCloakRemaining;

  if (hud.isReplayMode) {
    return (
      <div className="absolute inset-0 z-20 pointer-events-none flex flex-col justify-end items-center p-6">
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
    <div
      className={`absolute inset-0 z-10 pointer-events-none flex flex-col justify-between ${
        touchControlsActive ? 'p-2.5 sm:p-4' : 'p-4 md:p-6'
      }`}
    >
      {/* Top Perimeter Combat HUD Cluster (<= 15% screen height) */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-2 md:gap-6 max-w-[1380px] w-full mx-auto">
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
                {hud.isLocal2P ? `P1 · ${save.handle}` : save.handle}
              </span>
              {!hud.isLocal2P && (
                <span className="text-[11px] font-mono-tabular text-slate-400 hidden sm:inline">
                  #{save.spireRank.toLocaleString()}
                </span>
              )}
            </div>
            <div className="font-mono-tabular text-sm font-bold text-amber-400 shrink-0">
              {hud.playerHp}/{hud.playerMaxHp} HP
            </div>
          </div>

          {/* Vitality Bar with Delayed Damage Ghost Trail */}
          <div className="relative h-3 bg-[#090B10] border border-white/10 rounded-xs overflow-hidden mb-1.5">
            <div
              className="absolute inset-0 origin-left bg-rose-400/65 transition-transform duration-300 ease-out"
              style={{ transform: `scaleX(${playerTrailPct / 100})` }}
            />
            <div
              className={`absolute inset-0 origin-left transition-transform duration-150 ease-out ${
                playerPct <= 30 ? 'bg-rose-500' : 'bg-amber-500'
              }`}
              style={{ transform: `scaleX(${playerPct / 100})` }}
            />
          </div>

          {/* Stamina + Armor + Parry Ready State */}
          <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular">
            <div className="flex items-center gap-1.5 flex-1">
              <span className="text-slate-400">STM</span>
              <div className="h-1.5 flex-1 max-w-[100px] bg-[#090B10] rounded-xs overflow-hidden">
                <div
                  className="h-full bg-sky-400 origin-left transition-transform duration-100 ease-out"
                  style={{
                    transform: `scaleX(${Math.max(0, Math.min(1, hud.playerStamina / 100))})`,
                  }}
                />
              </div>
              {save.armorId !== 'none' && (
                <span
                  className={
                    hud.playerArmorBroken
                      ? 'text-rose-400 font-bold'
                      : 'text-emerald-400 font-semibold'
                  }
                  title={ARMOR_DEFINITIONS[save.armorId]?.name}
                >
                  {hud.playerArmorBroken ? 'ARMOR BROKEN' : 'ARMOR INTACT'}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {activeRelicDef && (
                <button
                  type="button"
                  data-testid="hud-cloak-btn"
                  tabIndex={-1}
                  disabled={relicUsed && relicRemaining <= 0}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onTriggerCloak?.();
                  }}
                  className={`pointer-events-auto px-1.5 py-0.5 rounded-xs border text-[10px] font-mono-tabular font-bold transition-colors ${
                    relicRemaining > 0
                      ? 'bg-emerald-500 text-[#0B0D11] border-emerald-300'
                      : relicUsed
                      ? 'bg-[#090B10] text-slate-500 border-white/10 cursor-not-allowed'
                      : 'bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-300 border-emerald-400/60 cursor-pointer'
                  }`}
                >
                  {relicRemaining > 0
                    ? `${activeRelicDef.shortLabel} ${relicRemaining.toFixed(1)}s`
                    : relicUsed
                    ? `${activeRelicDef.shortLabel} SPENT`
                    : touchControlsActive
                    ? `${activeRelicDef.shortLabel} READY`
                    : `${activeRelicDef.shortLabel} [E] READY`}
                </button>
              )}
              <span
                className={
                  hud.playerParryReady ? 'text-sky-400 font-bold' : 'text-slate-500'
                }
              >
                {hud.playerParryReady
                  ? touchControlsActive
                    ? 'PARRY READY'
                    : 'PARRY READY [SPACE]'
                  : 'RECOVERING'}
              </span>
            </div>
          </div>
        </div>

        {/* Center: Arena Name, Timer, Stratum & Live Stakes */}
        <div className="flex flex-col items-center bg-[#11151E]/90 border border-white/10 rounded px-4 py-2 shadow-lg min-w-[138px]">
          <div className="text-[10px] font-mono-tabular text-amber-300 font-semibold tracking-wider uppercase truncate max-w-[180px]">
            {hud.arenaName || stratum.name}
          </div>
          <div className="text-[9px] font-mono-tabular text-slate-400 tracking-wider uppercase">
            {hud.isLocal2P
              ? 'Local 2-Player · No Stakes'
              : `Stratum ${stratum.id} · ${stakeMult}x Stake`}
          </div>
          <div className="font-display font-extrabold text-3xl leading-none text-slate-100 tabular-nums my-0.5">
            {hud.roundTimeRemaining}
          </div>
          <div className="text-[11px] font-mono-tabular text-amber-400">
            {hud.isLocal2P
              ? 'Exhibition · Stats Unchanged'
              : `Pocket ${save.pocketCreds} · Contract ${save.bossContractWins}/${BOSS_CONTRACT_REQUIRED_WINS}`}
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
                className="absolute inset-0 origin-right bg-amber-300/60 transition-transform duration-300 ease-out"
                style={{ transform: `scaleX(${oppTrailPct / 100})` }}
              />
              <div
                className="absolute inset-0 origin-right bg-rose-500 transition-transform duration-150 ease-out"
                style={{ transform: `scaleX(${oppPct / 100})` }}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] font-mono-tabular text-slate-400">
              <span>{hud.isLocal2P ? 'P2 Fighter' : `${hud.crowdWatching} Watching`}</span>
              <span>
                {hud.isLocal2P
                  ? `STM ${hud.opponentStamina}`
                  : `${hud.crowdBackingChallengerPct}% Back You`}
              </span>
            </div>
          </div>

          {/* Utility Controls: Volume Popover, Pause [P], Restart [R] */}
          <div className="pointer-events-auto flex flex-col items-end gap-1.5 shrink-0">
            <VolumeControl
              compact
              volume={soundVolume}
              muted={isMuted}
              onChangeVolume={onChangeVolume}
              onToggleMute={onToggleMute}
            />

            <div className="flex items-center gap-1.5">
              {!hud.isLocal2P && (
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Open Friends list"
                  title={`Friends (${save.friends.length})`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onOpenFriends();
                  }}
                  className="relative w-9 h-9 flex items-center justify-center bg-[#11151E]/90 hover:bg-[#1E2533] border border-white/15 rounded text-sky-300 cursor-pointer"
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                  {save.friends.length > 0 && (
                    <span className="absolute -top-1 -right-1 px-1 min-w-[14px] h-[14px] flex items-center justify-center bg-amber-500 text-[#0B0D11] text-[9px] font-mono-tabular font-bold rounded-xs">
                      {save.friends.length}
                    </span>
                  )}
                </button>
              )}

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
      </div>

      {/* Transient Combat Banner (3 / 2 / 1 / GO! / KO) */}
      {hud.combatBanner && (
        <div key={hud.combatBanner} className="mt-4 mb-auto text-center pointer-events-none animate-spire-banner">
          {hud.combatBanner === '3' ||
          hud.combatBanner === '2' ||
          hud.combatBanner === '1' ||
          hud.combatBanner === 'GO!' ? (
            <div className="inline-flex flex-col items-center bg-[#0B0D11]/90 border border-white/15 rounded-md px-6 py-3 shadow-2xl">
              <div className="text-[11px] sm:text-xs font-mono-tabular uppercase tracking-widest text-slate-300 mb-1">
                Arena: {hud.arenaName || stratum.name} · {stratum.mapLayout.heightTiers} Floors
              </div>
              <div
                data-testid="combat-banner"
                className={`font-display font-extrabold leading-none tracking-wider ${
                  hud.combatBanner === 'GO!'
                    ? 'text-5xl md:text-7xl text-emerald-400'
                    : 'text-6xl md:text-8xl text-amber-400'
                }`}
              >
                {hud.combatBanner}
              </div>
            </div>
          ) : (
            <div
              data-testid="combat-banner"
              className="inline-block font-display font-extrabold tracking-wider text-4xl md:text-6xl text-amber-400 drop-shadow-[0_4px_0_#0B0D11] mt-10"
            >
              {hud.combatBanner}
            </div>
          )}
        </div>
      )}

      {/* Subtle Bottom Hazard & Combo Line (Unboxed) */}
      <div
        className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] font-mono-tabular text-slate-400/85 ${
          touchControlsActive ? 'justify-center pb-1' : ''
        }`}
      >
        {!touchControlsActive && (
          <div className="whitespace-nowrap">
            Arena Physics: <span className="text-slate-200">{stratum.hazardLabel}</span>
          </div>
        )}
        {hud.comboCount >= 2 ? (
          <div className="text-amber-400 font-bold text-sm whitespace-nowrap">
            {hud.comboCount} HIT COMBO
          </div>
        ) : !touchControlsActive ? (
          <div className="hidden sm:block whitespace-nowrap">
            {hud.isLocal2P
              ? 'P1: WASD Move/Jump · F Strike · G Kick · H Dash · Space Parry · E Relic  |  P2: Arrows · J Strike · K Kick · L Dash · Enter Parry · I Relic'
              : `A/D Move · W Jump · S Drop · J Strike · K Kick · L Dash · Space Parry${
                  activeRelicDef ? ` · E ${activeRelicDef.shortLabel}` : ''
                }`}
          </div>
        ) : null}
      </div>
    </div>
  );
};
