import React, { useEffect, useRef, useState } from 'react';
import { DEFAULT_APPEARANCE } from '../game/constants';
import { drawArticulatedFighter } from '../game/fighterRenderer';
import { sanitizeCallsignHandle } from '../game/rules';
import type { FighterGender, PlayerSaveData } from '../game/types';

interface OnboardingModalProps {
  save: PlayerSaveData;
  onComplete: (input: {
    handle: string;
    birthYear: number;
    gender: FighterGender;
  }) => { ok: boolean; reason?: string };
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  save,
  onComplete,
}) => {
  const currentYear = new Date().getFullYear();
  const [nameInput, setNameInput] = useState(
    save.handle && !save.handle.startsWith('SPIRE_') && save.handle !== 'ROOKIE_01'
      ? save.handle
      : ''
  );
  const [birthYearInput, setBirthYearInput] = useState(
    save.birthYear ? String(save.birthYear) : '2006'
  );
  const [gender, setGender] = useState<FighterGender>(save.gender ?? 'boy');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const previewHandle = sanitizeCallsignHandle(nameInput) || 'CHALLENGER';

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = 220;
    const height = 210;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    ctx.save();
    ctx.scale(dpr, dpr);

    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#0B0D11');
    bg.addColorStop(1, '#161D2B');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#252B36';
    ctx.fillRect(22, 178, width - 44, 10);
    ctx.fillStyle = gender === 'girl' ? '#EC4899' : '#F59E0B';
    ctx.fillRect(22, 178, width - 44, 2);

    drawArticulatedFighter(
      ctx,
      {
        x: width / 2,
        y: 178,
        vx: 0,
        vy: 0,
        facing: 1,
        grounded: true,
        action: 'idle',
        actionProgress: 0,
        hitFlash: false,
        scaleX: 1.32,
        scaleY: 1.32,
        walkCycle: 0,
        chassisColor: save.appearance?.chassisColor ?? DEFAULT_APPEARANCE.chassisColor,
        accentHex: gender === 'girl' ? '#F472B6' : '#F59E0B',
        headgear: 'none',
        backGear: 'none',
        aura: 'none',
        armorId: save.armorId ?? 'none',
        armorBroken: false,
        gender,
        premadeSkin: 'none',
        viewFacing: 'front',
        cyberTier: 0,
        scarsCount: 0,
        isBoss: false,
        isOverlord: false,
        handle: previewHandle,
      },
      { showShadow: true, showTag: true, tagText: previewHandle, timeSec: 0.5 }
    );

    ctx.restore();
  }, [gender, previewHandle, save.appearance?.chassisColor, save.armorId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const parsedYear = Number(birthYearInput.trim());
    const res = onComplete({
      handle: nameInput,
      birthYear: parsedYear,
      gender,
    });
    if (!res.ok) {
      setErrorMsg(res.reason ?? 'Please fill in all fields.');
    }
  };

  return (
    <div
      data-testid="onboarding-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#05070B]/92 overflow-y-auto animate-spire-backdrop"
    >
      <div className="w-full max-w-2xl max-h-[94dvh] overflow-y-auto bg-[#131720] border border-amber-500/40 rounded-md shadow-2xl animate-spire-modal">
        <div className="px-6 py-4 bg-[#0E1118] border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-mono-tabular uppercase tracking-widest text-amber-400 font-bold">
              First Login · Fighter Registration
            </div>
            <h1 className="font-display font-extrabold text-3xl tracking-wide text-slate-100">
              CREATE YOUR IRON SPIRE ACCOUNT
            </h1>
          </div>
          <span className="text-xs font-mono-tabular text-slate-400">
            AI Training Follows Automatically
          </span>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-6 grid grid-cols-1 md:grid-cols-[248px_1fr] gap-6 items-center"
        >
          {/* Left: Live Boy / Girl Silhouette Preview */}
          <div className="bg-[#0B0D11] border border-white/10 rounded p-3 space-y-2 text-center">
            <div className="text-[11px] font-mono-tabular text-slate-400 uppercase tracking-wider">
              {gender === 'girl' ? 'Girl Fighter Frame' : 'Boy Fighter Frame'}
            </div>
            <canvas
              ref={previewCanvasRef}
              data-testid="onboarding-preview-canvas"
              className="w-full max-w-[220px] h-[210px] mx-auto rounded border border-white/10 block"
            />
            <div className="text-[11px] text-slate-400">
              You can switch Boy / Girl body shape anytime later in the Rig Workshop.
            </div>
          </div>

          {/* Right: Account Inputs */}
          <div className="space-y-4">
            <div>
              <label
                htmlFor="onboarding-name"
                className="block text-xs font-semibold text-slate-200 mb-1.5"
              >
                Account Name / Callsign
              </label>
              <input
                id="onboarding-name"
                data-testid="onboarding-name-input"
                type="text"
                maxLength={16}
                autoFocus
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="e.g. SHADOW_NOVA"
                className="w-full bg-[#0B0D11] border border-white/20 rounded px-3.5 py-2.5 text-sm font-mono-tabular text-slate-100 focus:outline-none focus:border-amber-400"
              />
              <div className="text-[11px] font-mono-tabular text-slate-400 mt-1">
                Arena Tag Preview: <span className="text-amber-300">{previewHandle}</span>
              </div>
            </div>

            <div>
              <label
                htmlFor="onboarding-birth-year"
                className="block text-xs font-semibold text-slate-200 mb-1.5"
              >
                Year of Birth
              </label>
              <input
                id="onboarding-birth-year"
                data-testid="onboarding-birth-year-input"
                type="number"
                min={1920}
                max={currentYear}
                value={birthYearInput}
                onChange={(e) => setBirthYearInput(e.target.value)}
                placeholder="e.g. 2008"
                className="w-full bg-[#0B0D11] border border-white/20 rounded px-3.5 py-2.5 text-sm font-mono-tabular text-slate-100 focus:outline-none focus:border-amber-400"
              />
            </div>

            <div>
              <div className="text-xs font-semibold text-slate-200 mb-1.5">
                Body Shape / Gender (Editable Later)
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  data-testid="onboarding-gender-boy"
                  onClick={() => setGender('boy')}
                  className={`py-2.5 px-3 rounded border text-left cursor-pointer transition-colors ${
                    gender === 'boy'
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-[#0B0D11] border-white/15 text-slate-300 hover:border-white/30'
                  }`}
                >
                  <div className="font-display font-bold text-lg leading-tight">Boy Frame</div>
                  <div className="text-[11px] text-slate-400">Broader squared chest &amp; shoulders</div>
                </button>
                <button
                  type="button"
                  data-testid="onboarding-gender-girl"
                  onClick={() => setGender('girl')}
                  className={`py-2.5 px-3 rounded border text-left cursor-pointer transition-colors ${
                    gender === 'girl'
                      ? 'bg-pink-500/20 border-pink-400 text-pink-200'
                      : 'bg-[#0B0D11] border-white/15 text-slate-300 hover:border-white/30'
                  }`}
                >
                  <div className="font-display font-bold text-lg leading-tight">Girl Frame</div>
                  <div className="text-[11px] text-slate-400">Sleek tapered waist &amp; winged visor</div>
                </button>
              </div>
            </div>

            {errorMsg && (
              <div
                data-testid="onboarding-error"
                className="bg-rose-500/15 border border-rose-400/50 rounded px-3 py-2 text-xs font-mono-tabular text-rose-300"
              >
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              data-testid="onboarding-submit-btn"
              className="w-full py-3.5 px-3 bg-amber-500 hover:bg-amber-400 text-[#0B0D11] font-display font-extrabold text-lg sm:text-2xl tracking-wide rounded cursor-pointer transition-colors"
            >
              Create Fighter &amp; Start AI Tutorial
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
