import React from 'react';
import { OVERLORD_HANDLE, RIG_DEFINITIONS } from '../game/constants';
import { getStratum } from '../game/rules';
import type { PlayerSaveData } from '../game/types';

interface TitleScreenProps {
  save: PlayerSaveData;
  onStartMatch: () => void;
  onOpenSpire: () => void;
  onOpenArmory: () => void;
  onFightRivalry: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  save,
  onStartMatch,
  onOpenSpire,
  onOpenArmory,
  onFightRivalry,
}) => {
  const stratum = getStratum(save.currentStratum);
  const rig = RIG_DEFINITIONS[save.rigId];
  const hasUnresolvedRivalry =
    save.pendingRivalry !== null && !save.pendingRivalry.resolved;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-6 md:p-12">
      {/* Top quiet telemetry bar — unboxed metadata with · separators */}
      <div className="flex flex-wrap items-center justify-between gap-4 text-xs font-mono-tabular text-slate-300/90">
        <div className="flex items-center gap-2.5">
          <span className="text-amber-400 font-bold">{save.handle}</span>
          <span aria-hidden="true">·</span>
          <span>Spire Rank #{save.spireRank.toLocaleString()}</span>
          <span aria-hidden="true">·</span>
          <span>{stratum.name}</span>
          <span aria-hidden="true">·</span>
          <span>{save.safeCreds} Safe Creds</span>
        </div>
        <div className="flex items-center gap-2.5 text-slate-400">
          <span>Apex Overlord:</span>
          <span className="text-amber-300 font-bold">{OVERLORD_HANDLE}</span>
          <span aria-hidden="true">·</span>
          <span>Immortal 100 Summit</span>
        </div>
      </div>

      {/* Main Asymmetric Left-Third Hero Lockup over calm negative space */}
      <div className="max-w-xl my-auto pointer-events-auto">
        {/* Custom Inline SVG Title Lockup */}
        <svg
          viewBox="0 0 460 118"
          className="w-full max-w-[440px] h-auto mb-4"
          aria-label="Iron Spire"
          role="img"
        >
          {/* Industrial Spire Crest Mark */}
          <g transform="translate(4, 10)">
            <polygon
              points="28,0 52,44 40,94 16,94 4,44"
              fill="#151A24"
              stroke="#F59E0B"
              strokeWidth="2.5"
            />
            <polygon points="28,12 40,42 28,82 16,42" fill="#F59E0B" />
            <line
              x1="12"
              y1="44"
              x2="44"
              y2="44"
              stroke="#0B0D11"
              strokeWidth="2.5"
            />
          </g>
          {/* Wordmark */}
          <text
            x="74"
            y="64"
            fill="#F8FAFC"
            fontFamily="Barlow Condensed, sans-serif"
            fontWeight="800"
            fontSize="66"
            letterSpacing="2"
          >
            IRON SPIRE
          </text>
          <text
            x="76"
            y="95"
            fill="#94A3B8"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="500"
            fontSize="13"
            letterSpacing="1.5"
          >
            1V1 PHYSICS ARENA · SHADOW AI RIVALS
          </text>
        </svg>

        <p className="text-sm md:text-base text-slate-300 leading-relaxed mb-6 max-w-md">
          Climb seven vertical strata from the Rust Pit to the Immortal 100.
          Tune your cybernetic rig, parry rivals for double stakes, and claim
          your place on the Apex Throne.
        </p>

        {/* Unfinished Business / Asynchronous Rivalry Hook (Zeigarnik Effect) */}
        {hasUnresolvedRivalry && save.pendingRivalry && (
          <div className="mb-6 bg-[#131720]/95 border border-rose-500/40 rounded px-4 py-3 flex items-center justify-between gap-4">
            <div className="text-xs text-slate-200 leading-snug">
              <div className="font-semibold text-rose-400 mb-0.5">
                Unfinished Vendetta
              </div>
              <div>{save.pendingRivalry.summary}</div>
            </div>
            <button
              type="button"
              onClick={onFightRivalry}
              className="shrink-0 px-3 py-1.5 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white rounded transition-colors cursor-pointer whitespace-nowrap"
            >
              Demand Rematch
            </button>
          </div>
        )}

        {/* Primary & Secondary Actions (<= 3 menu actions total) */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStartMatch();
            }}
            className="px-7 py-3.5 bg-amber-500 hover:bg-amber-400 active:translate-y-px text-[#0B0D11] font-display font-extrabold text-xl tracking-wide rounded transition-all cursor-pointer whitespace-nowrap"
          >
            Enter The Pit
          </button>

          <button
            type="button"
            onClick={onOpenSpire}
            className="px-5 py-3.5 bg-[#161B25]/95 hover:bg-[#1E2533] border border-white/15 text-slate-100 text-sm font-semibold rounded transition-colors cursor-pointer whitespace-nowrap"
          >
            The Spire ({save.currentStratum}/7)
          </button>

          <button
            type="button"
            onClick={onOpenArmory}
            className="px-5 py-3.5 bg-[#161B25]/95 hover:bg-[#1E2533] border border-white/15 text-slate-100 text-sm font-semibold rounded transition-colors cursor-pointer whitespace-nowrap"
          >
            Rig: {rig.name}
          </button>
        </div>
      </div>

      {/* Single Flat Control-Hint Line in Bottom Safe Margin */}
      <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400 font-mono-tabular">
        <div>
          A/D Move · W Jump · S Drop · J / Click Strike · K / Right-Click Kick · L Dash ·
          Space Parry · Esc Pause
        </div>
        <div className="text-slate-500">Press Enter or Space to Fight</div>
      </div>
    </div>
  );
};
