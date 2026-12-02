import React from 'react';
import {
  BOSS_CONTRACT_REQUIRED_WINS,
  OVERLORD_HANDLE,
  STRATA,
} from '../game/constants';
import type { PlayerSaveData } from '../game/types';

interface SpireModalProps {
  save: PlayerSaveData;
  onClose: () => void;
  onSelectStratum: (stratumId: number) => void;
  onFightStratumRival: (stratumId: number) => void;
  onFightBoss: (stratumId: number) => void;
}

export const SpireModal: React.FC<SpireModalProps> = ({
  save,
  onClose,
  onSelectStratum,
  onFightStratumRival,
  onFightBoss,
}) => {
  // Display Stratum 12 (Celestial Summit) at top down to Stratum 1 (Rust Pit) at bottom
  const strataTopDown = [...STRATA].reverse();

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-[#07090D]/85">
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col bg-[#131720] border border-white/15 rounded-md shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-white/10">
          <div>
            <div className="text-xs font-mono-tabular text-amber-400">
              Persistent Vertical Hierarchy · Rank #{save.spireRank.toLocaleString()} · Overlord: {OVERLORD_HANDLE}
            </div>
            <h2 className="font-display font-extrabold text-3xl tracking-wide text-slate-100">
              THE SPIRE — {STRATA.length} STRATA
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Spire Map"
            className="px-3.5 py-1.5 bg-[#1C222E] hover:bg-[#252D3D] border border-white/15 text-xs font-semibold text-slate-200 rounded cursor-pointer"
          >
            Close
          </button>
        </div>

        {/* Vertical Tower Hierarchy List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-2.5">
          {strataTopDown.map((s) => {
            const isUnlocked = s.id <= save.highestStratum;
            const isCurrent = s.id === save.currentStratum;
            const bossReady =
              isCurrent && save.bossContractWins >= BOSS_CONTRACT_REQUIRED_WINS;

            return (
              <div
                key={s.id}
                className={`flex flex-wrap md:flex-nowrap items-center justify-between gap-4 px-4 py-3.5 rounded border transition-colors ${
                  isCurrent
                    ? 'bg-[#19202D] border-amber-500/60'
                    : isUnlocked
                    ? 'bg-[#0F131B] border-white/10'
                    : 'bg-[#0B0D11] border-white/5 opacity-60'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono-tabular text-slate-400 mb-0.5">
                    <span style={{ color: s.accentHex }} className="font-bold">
                      STRATUM {String(s.id).padStart(2, '0')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{s.mapLayout.heightTiers} Floors</span>
                    <span aria-hidden="true">·</span>
                    <span>{s.mapLayout.portals.length} Portals</span>
                    <span aria-hidden="true">·</span>
                    <span>{s.hazardLabel}</span>
                    {save.savedArenas.includes(s.id) && (
                      <span className="text-amber-400 font-bold">· ★ SAVED ARENA</span>
                    )}
                  </div>

                  <div className="flex items-baseline gap-3">
                    <h3 className="font-display font-bold text-2xl text-slate-100 leading-tight">
                      {s.name}
                    </h3>
                    <span className="text-xs text-slate-400 font-mono-tabular">
                      Boss: {s.bossName} · {s.baseStake} Base Creds
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {!isUnlocked ? (
                    <span className="text-xs font-mono-tabular text-slate-500 px-3 py-1.5">
                      Beat Stratum {s.id - 1} Boss
                    </span>
                  ) : (
                    <>
                      {!isCurrent && (
                        <button
                          type="button"
                          onClick={() => onSelectStratum(s.id)}
                          className="px-3 py-1.5 bg-[#1C222E] hover:bg-[#252D3D] border border-white/15 text-xs font-semibold text-slate-200 rounded cursor-pointer"
                        >
                          Deploy Here
                        </button>
                      )}

                      {isCurrent && (
                        <span className="text-xs font-mono-tabular text-amber-400 px-2">
                          Contract {save.bossContractWins}/{BOSS_CONTRACT_REQUIRED_WINS}
                        </span>
                      )}

                      {bossReady && (
                        <button
                          type="button"
                          onClick={() => onFightBoss(s.id)}
                          className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded cursor-pointer whitespace-nowrap"
                        >
                          Fight Boss
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onFightStratumRival(s.id)}
                        className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-[#0B0D11] text-xs font-bold rounded cursor-pointer whitespace-nowrap"
                      >
                        Fight Rival
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
