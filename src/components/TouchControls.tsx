import React, { useRef, useState } from 'react';
import { TACTICAL_RELICS } from '../game/constants';
import type { TacticalRelicId } from '../game/types';

export type HoldControl = 'left' | 'right' | 'jump';
export type TapAction =
  | 'jump'
  | 'drop'
  | 'strike'
  | 'kick'
  | 'dash'
  | 'parry'
  | 'cloak';

interface TouchControlsProps {
  parryReady: boolean;
  equippedRelic?: TacticalRelicId;
  relicUsed?: boolean;
  relicRemaining?: number;
  hasCloak?: boolean;
  cloakUsed?: boolean;
  cloakRemaining?: number;
  onHoldChange: (control: HoldControl, active: boolean) => void;
  onTriggerAction: (action: TapAction) => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  parryReady,
  equippedRelic = 'none',
  relicUsed = false,
  relicRemaining = 0,
  hasCloak = false,
  cloakUsed = false,
  cloakRemaining = 0,
  onHoldChange,
  onTriggerAction,
}) => {
  const activeRelicId: TacticalRelicId =
    equippedRelic !== 'none' ? equippedRelic : hasCloak ? 'cloak' : 'none';
  const activeRelicDef = TACTICAL_RELICS.find((r) => r.id === activeRelicId) ?? null;
  const isRelicUsed = relicUsed || cloakUsed;
  const activeRelicRem = relicRemaining > 0 ? relicRemaining : cloakRemaining;
  const [pressedIds, setPressedIds] = useState<Record<string, boolean>>({});
  const activePointersRef = useRef<Map<number, { btnId: string; hold?: HoldControl }>>(
    new Map()
  );

  const setButtonVisual = (btnId: string, active: boolean) => {
    setPressedIds((prev) => {
      if (Boolean(prev[btnId]) === active) return prev;
      return { ...prev, [btnId]: active };
    });
  };

  const handleHoldDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    btnId: string,
    hold: HoldControl
  ) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture rejection in synthetic tests
    }
    activePointersRef.current.set(e.pointerId, { btnId, hold });
    setButtonVisual(btnId, true);
    onHoldChange(hold, true);
  };

  const handleHoldUp = (
    e: React.PointerEvent<HTMLButtonElement>,
    btnId: string,
    hold: HoldControl
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.delete(e.pointerId);
    setButtonVisual(btnId, false);
    onHoldChange(hold, false);
  };

  const handleTapDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    btnId: string,
    action: TapAction
  ) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture rejection in synthetic tests
    }
    activePointersRef.current.set(e.pointerId, { btnId });
    setButtonVisual(btnId, true);
    onTriggerAction(action);
  };

  const handleTapUp = (e: React.PointerEvent<HTMLButtonElement>, btnId: string) => {
    e.preventDefault();
    e.stopPropagation();
    activePointersRef.current.delete(e.pointerId);
    setButtonVisual(btnId, false);
  };

  return (
    <div
      data-testid="touch-controls"
      onContextMenu={(e) => e.preventDefault()}
      className="absolute inset-0 z-20 pointer-events-none flex items-end justify-between px-3 pb-3 sm:px-5 sm:pb-4 select-none touch-none"
    >
      {/* Left Hand: Directional Movement + Platform Drop / Jump */}
      <div className="pointer-events-auto flex flex-col gap-1.5 touch-none">
        <div className="flex items-center gap-1.5 pl-8">
          <button
            type="button"
            data-testid="touch-jump"
            aria-label="Jump"
            onPointerDown={(e) => handleHoldDown(e, 'jump', 'jump')}
            onPointerUp={(e) => handleHoldUp(e, 'jump', 'jump')}
            onPointerCancel={(e) => handleHoldUp(e, 'jump', 'jump')}
            onLostPointerCapture={(e) => handleHoldUp(e, 'jump', 'jump')}
            className={`w-13 h-10 rounded border font-display font-bold text-xs tracking-wider flex flex-col items-center justify-center touch-none select-none cursor-pointer transition-transform ${
              pressedIds.jump
                ? 'bg-amber-500 border-amber-300 text-[#0B0D11] scale-95'
                : 'bg-[#11151E]/75 border-white/25 text-slate-100'
            }`}
          >
            <span className="text-xs leading-none">▲</span>
            <span className="text-[9px]">JUMP</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="touch-left"
            aria-label="Move Left"
            onPointerDown={(e) => handleHoldDown(e, 'left', 'left')}
            onPointerUp={(e) => handleHoldUp(e, 'left', 'left')}
            onPointerCancel={(e) => handleHoldUp(e, 'left', 'left')}
            onLostPointerCapture={(e) => handleHoldUp(e, 'left', 'left')}
            className={`w-13 h-12 rounded border font-display font-bold text-xs flex flex-col items-center justify-center touch-none select-none cursor-pointer transition-transform ${
              pressedIds.left
                ? 'bg-amber-500 border-amber-300 text-[#0B0D11] scale-95'
                : 'bg-[#11151E]/75 border-white/25 text-slate-100'
            }`}
          >
            <span className="text-base leading-none">◄</span>
            <span className="text-[9px]">LEFT</span>
          </button>

          <button
            type="button"
            data-testid="touch-drop"
            aria-label="Drop Down Platform"
            onPointerDown={(e) => handleTapDown(e, 'drop', 'drop')}
            onPointerUp={(e) => handleTapUp(e, 'drop')}
            onPointerCancel={(e) => handleTapUp(e, 'drop')}
            onLostPointerCapture={(e) => handleTapUp(e, 'drop')}
            className={`w-11 h-12 rounded border font-display font-bold text-xs flex flex-col items-center justify-center touch-none select-none cursor-pointer transition-transform ${
              pressedIds.drop
                ? 'bg-amber-500 border-amber-300 text-[#0B0D11] scale-95'
                : 'bg-[#11151E]/75 border-white/20 text-slate-300'
            }`}
          >
            <span className="text-xs leading-none">▼</span>
            <span className="text-[9px]">DROP</span>
          </button>

          <button
            type="button"
            data-testid="touch-right"
            aria-label="Move Right"
            onPointerDown={(e) => handleHoldDown(e, 'right', 'right')}
            onPointerUp={(e) => handleHoldUp(e, 'right', 'right')}
            onPointerCancel={(e) => handleHoldUp(e, 'right', 'right')}
            onLostPointerCapture={(e) => handleHoldUp(e, 'right', 'right')}
            className={`w-13 h-12 rounded border font-display font-bold text-xs flex flex-col items-center justify-center touch-none select-none cursor-pointer transition-transform ${
              pressedIds.right
                ? 'bg-amber-500 border-amber-300 text-[#0B0D11] scale-95'
                : 'bg-[#11151E]/75 border-white/25 text-slate-100'
            }`}
          >
            <span className="text-base leading-none">►</span>
            <span className="text-[9px]">RIGHT</span>
          </button>
        </div>
      </div>

      {/* Right Hand: Combat Actions (Tactical Relic, Strike, Kick, Dash, Parry) */}
      <div className="pointer-events-auto flex flex-col items-end gap-1.5 touch-none">
        {activeRelicDef && (
          <button
            type="button"
            data-testid="touch-cloak"
            aria-label={activeRelicDef.name}
            disabled={isRelicUsed && activeRelicRem <= 0}
            onPointerDown={(e) => handleTapDown(e, 'cloak', 'cloak')}
            onPointerUp={(e) => handleTapUp(e, 'cloak')}
            onPointerCancel={(e) => handleTapUp(e, 'cloak')}
            onLostPointerCapture={(e) => handleTapUp(e, 'cloak')}
            className={`px-3 h-9 rounded border font-display font-extrabold text-xs tracking-wider touch-none select-none cursor-pointer transition-transform ${
              activeRelicRem > 0
                ? 'bg-emerald-400 border-emerald-200 text-[#0B0D11]'
                : isRelicUsed
                ? 'bg-[#11151E]/65 border-white/10 text-slate-500 cursor-not-allowed'
                : 'bg-emerald-500/25 border-emerald-400/75 text-emerald-200'
            }`}
          >
            {activeRelicRem > 0
              ? `${activeRelicDef.shortLabel} ${activeRelicRem.toFixed(1)}s`
              : isRelicUsed
              ? `${activeRelicDef.shortLabel} SPENT`
              : activeRelicDef.durationSec > 0
              ? `${activeRelicDef.shortLabel} ${activeRelicDef.durationSec.toFixed(0)}s`
              : activeRelicDef.shortLabel}
          </button>
        )}

        <div className="grid grid-cols-2 gap-1.5 touch-none">
        <button
          type="button"
          data-testid="touch-parry"
          aria-label="Parry"
          onPointerDown={(e) => handleTapDown(e, 'parry', 'parry')}
          onPointerUp={(e) => handleTapUp(e, 'parry')}
          onPointerCancel={(e) => handleTapUp(e, 'parry')}
          onLostPointerCapture={(e) => handleTapUp(e, 'parry')}
          className={`w-15 h-10 rounded border font-display font-extrabold text-xs tracking-wider touch-none select-none cursor-pointer transition-transform ${
            pressedIds.parry
              ? 'bg-sky-400 border-sky-200 text-[#0B0D11] scale-95'
              : parryReady
              ? 'bg-sky-500/25 border-sky-400/70 text-sky-200'
              : 'bg-[#11151E]/75 border-white/15 text-slate-500'
          }`}
        >
          PARRY
        </button>

        <button
          type="button"
          data-testid="touch-dash"
          aria-label="Dash"
          onPointerDown={(e) => handleTapDown(e, 'dash', 'dash')}
          onPointerUp={(e) => handleTapUp(e, 'dash')}
          onPointerCancel={(e) => handleTapUp(e, 'dash')}
          onLostPointerCapture={(e) => handleTapUp(e, 'dash')}
          className={`w-15 h-10 rounded border font-display font-extrabold text-xs tracking-wider touch-none select-none cursor-pointer transition-transform ${
            pressedIds.dash
              ? 'bg-emerald-400 border-emerald-200 text-[#0B0D11] scale-95'
              : 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
          }`}
        >
          DASH
        </button>

        <button
          type="button"
          data-testid="touch-strike"
          aria-label="Strike"
          onPointerDown={(e) => handleTapDown(e, 'strike', 'strike')}
          onPointerUp={(e) => handleTapUp(e, 'strike')}
          onPointerCancel={(e) => handleTapUp(e, 'strike')}
          onLostPointerCapture={(e) => handleTapUp(e, 'strike')}
          className={`w-15 h-12 rounded border font-display font-extrabold text-sm tracking-wider touch-none select-none cursor-pointer transition-transform ${
            pressedIds.strike
              ? 'bg-amber-400 border-amber-200 text-[#0B0D11] scale-95'
              : 'bg-amber-500/80 border-amber-300 text-[#0B0D11]'
          }`}
        >
          STRIKE
        </button>

        <button
          type="button"
          data-testid="touch-kick"
          aria-label="Kick"
          onPointerDown={(e) => handleTapDown(e, 'kick', 'kick')}
          onPointerUp={(e) => handleTapUp(e, 'kick')}
          onPointerCancel={(e) => handleTapUp(e, 'kick')}
          onLostPointerCapture={(e) => handleTapUp(e, 'kick')}
          className={`w-15 h-12 rounded border font-display font-extrabold text-sm tracking-wider touch-none select-none cursor-pointer transition-transform ${
            pressedIds.kick
              ? 'bg-rose-400 border-rose-200 text-[#0B0D11] scale-95'
              : 'bg-rose-500/75 border-rose-300 text-white'
          }`}
        >
          KICK
        </button>
        </div>
      </div>
    </div>
  );
};
