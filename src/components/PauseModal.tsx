import React from 'react';
import { getStratum } from '../game/rules';
import type { PlayerSaveData } from '../game/types';
import type { PhoneModePref } from './TitleScreen';

interface PauseModalProps {
  save: PlayerSaveData;
  isLocal2P?: boolean;
  phoneModePref: PhoneModePref;
  phoneModeActive: boolean;
  onCyclePhoneMode: () => void;
  onResume: () => void;
  onRestart: () => void;
  onOpenArmory: () => void;
  onOpenSpire: () => void;
  onOpenFriends: () => void;
  onStartTutorial: () => void;
  onReturnTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  save,
  isLocal2P = false,
  phoneModePref,
  phoneModeActive,
  onCyclePhoneMode,
  onResume,
  onRestart,
  onOpenArmory,
  onOpenSpire,
  onOpenFriends,
  onStartTutorial,
  onReturnTitle,
}) => {
  const stratum = getStratum(save.currentStratum);

  const phoneModeText =
    phoneModePref === 'auto'
      ? `Phone Mode: Auto (${phoneModeActive ? 'On' : 'Off'})`
      : phoneModePref === 'on'
      ? 'Phone Mode: On'
      : 'Phone Mode: Off';

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center p-4 bg-[#07090D]/80 overflow-y-auto animate-spire-backdrop">
      <div className="w-full max-w-md bg-[#131720] border border-white/15 rounded-md p-5 sm:p-6 shadow-2xl animate-spire-modal">
        <div className="text-xs font-mono-tabular text-slate-400 mb-1">
          {isLocal2P
            ? `${stratum.name} · 2-Player Local Exhibition`
            : `${stratum.name} · ${save.handle}`}
        </div>
        <h2 className="font-display font-extrabold text-3xl tracking-wide text-slate-100 mb-4">
          MATCH PAUSED
        </h2>

        {isLocal2P ? (
          <div className="bg-[#0B0D11] border border-emerald-500/30 rounded p-3 mb-4 text-xs text-slate-300">
            Same-Screen 2-Player Exhibition — Safe Creds, Emeralds, Rank, and Stats remain unchanged.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 mb-4">
            <div className="bg-[#0B0D11] border border-white/10 rounded p-3">
              <div className="text-[11px] font-mono-tabular text-slate-400">Safe Locker</div>
              <div className="font-display font-bold text-xl text-slate-100 tabular-nums">
                {save.safeCreds} Creds
              </div>
            </div>
            <div className="bg-[#0B0D11] border border-white/10 rounded p-3">
              <div className="text-[11px] font-mono-tabular text-slate-400">Pocket Risk</div>
              <div className="font-display font-bold text-xl text-amber-400 tabular-nums">
                {save.pocketCreds} Creds
              </div>
            </div>
          </div>
        )}

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-[#0B0D11] font-display font-bold text-xl tracking-wide rounded cursor-pointer"
          >
            Resume Fight
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2.5 bg-[#1C222E] hover:bg-[#252D3D] border border-white/15 text-slate-100 text-sm font-semibold rounded cursor-pointer"
          >
            {isLocal2P ? 'Restart 2P Bout' : 'Restart Bout'}
          </button>

          {!isLocal2P && (
            <>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={onOpenSpire}
                  className="py-2 bg-[#1C222E] hover:bg-[#252D3D] border border-white/10 text-slate-200 text-xs font-semibold rounded cursor-pointer"
                >
                  The Spire
                </button>
                <button
                  type="button"
                  onClick={onOpenArmory}
                  className="py-2 bg-[#1C222E] hover:bg-[#252D3D] border border-white/10 text-slate-200 text-xs font-semibold rounded cursor-pointer"
                >
                  Workshop
                </button>
                <button
                  type="button"
                  onClick={onOpenFriends}
                  className="py-2 bg-[#1C222E] hover:bg-[#252D3D] border border-sky-400/30 text-sky-300 text-xs font-semibold rounded cursor-pointer"
                >
                  Friends ({save.friends.length})
                </button>
              </div>

              <button
                type="button"
                onClick={onCyclePhoneMode}
                className={`w-full py-2 border text-xs font-mono-tabular font-semibold rounded cursor-pointer ${
                  phoneModeActive
                    ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                    : 'bg-[#161B25] border-white/10 text-slate-300'
                }`}
              >
                {phoneModeText}
              </button>

              <button
                type="button"
                onClick={onStartTutorial}
                className="w-full py-2 bg-[#161B25] hover:bg-[#1E2533] border border-sky-400/35 text-xs font-semibold text-sky-300 rounded cursor-pointer"
              >
                Replay AI Tutorial
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onReturnTitle}
            className="w-full py-2 text-xs font-medium text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            Return to Title Screen
          </button>
        </div>
      </div>
    </div>
  );
};
