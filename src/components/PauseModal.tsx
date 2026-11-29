import React from 'react';
import { getStratum } from '../game/rules';
import type { PlayerSaveData } from '../game/types';

interface PauseModalProps {
  save: PlayerSaveData;
  onResume: () => void;
  onRestart: () => void;
  onOpenArmory: () => void;
  onOpenSpire: () => void;
  onReturnTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  save,
  onResume,
  onRestart,
  onOpenArmory,
  onOpenSpire,
  onReturnTitle,
}) => {
  const stratum = getStratum(save.currentStratum);

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center p-4 bg-[#07090D]/80">
      <div className="w-full max-w-md bg-[#131720] border border-white/15 rounded-md p-6 shadow-2xl">
        <div className="text-xs font-mono-tabular text-slate-400 mb-1">
          {stratum.name} · {save.handle}
        </div>
        <h2 className="font-display font-extrabold text-3xl tracking-wide text-slate-100 mb-5">
          MATCH PAUSED
        </h2>

        <div className="grid grid-cols-2 gap-3 mb-5">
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
            Restart Bout
          </button>

          <div className="grid grid-cols-2 gap-2.5">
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
              Rig Workshop
            </button>
          </div>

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
