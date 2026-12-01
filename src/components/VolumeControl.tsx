import React, { useEffect, useRef, useState } from 'react';

interface VolumeControlProps {
  volume: number; // 0..1
  muted: boolean;
  onChangeVolume: (vol: number) => void;
  onToggleMute: () => void;
  compact?: boolean;
}

export const VolumeControl: React.FC<VolumeControlProps> = ({
  volume,
  muted,
  onChangeVolume,
  onToggleMute,
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const clampedPct = Math.round(Math.max(0, Math.min(1, volume)) * 100);
  const effectiveMuted = muted || clampedPct === 0;

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative pointer-events-auto shrink-0">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Volume Controls"
        aria-expanded={open}
        title="Adjust Volume (M to Mute)"
        onClick={(e) => {
          e.currentTarget.blur();
          setOpen((prev) => !prev);
        }}
        className={`flex items-center gap-1.5 bg-[#11151E]/95 hover:bg-[#1E2533] border border-white/15 rounded text-slate-200 transition-colors cursor-pointer whitespace-nowrap ${
          compact ? 'h-9 px-2.5 text-[11px]' : 'px-3 py-1.5 text-xs'
        } font-mono-tabular`}
      >
        <svg
          viewBox="0 0 24 24"
          className="w-4 h-4 shrink-0"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <polygon
            points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"
            fill="currentColor"
            opacity="0.25"
          />
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
          {effectiveMuted ? (
            <path d="M22 9l-6 6M16 9l6 6" stroke="#EF4444" />
          ) : (
            <path
              d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"
              stroke="#F59E0B"
            />
          )}
        </svg>
        <span className={effectiveMuted ? 'text-rose-400 font-bold' : 'text-amber-300 font-bold'}>
          {effectiveMuted ? 'MUTE' : `${clampedPct}%`}
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Audio Volume Popover"
          className="absolute right-0 top-full mt-2 z-40 w-56 bg-[#131720] border border-white/15 rounded p-3.5 shadow-2xl space-y-3"
        >
          <div className="flex items-center justify-between text-xs font-mono-tabular">
            <span className="text-slate-300 font-semibold">Master Volume</span>
            <span className={effectiveMuted ? 'text-rose-400 font-bold' : 'text-amber-400 font-bold'}>
              {effectiveMuted ? 'MUTED' : `${clampedPct}%`}
            </span>
          </div>

          <input
            type="range"
            aria-label="Master Volume"
            min={0}
            max={100}
            value={muted ? 0 : clampedPct}
            onChange={(e) => {
              const nextPct = Number(e.target.value);
              onChangeVolume(nextPct / 100);
            }}
            className="w-full spire-slider"
          />

          <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="flex-1 py-1.5 px-2.5 bg-[#1C222E] hover:bg-[#252D3D] border border-white/15 rounded text-xs font-mono-tabular font-semibold text-slate-200 cursor-pointer"
            >
              {muted ? 'Unmute (M)' : 'Mute (M)'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
