import React, { useEffect, useRef, useState } from 'react';
import { CUSTOM_SKIN_STUDIO_COST, DEFAULT_CUSTOM_SKIN } from '../game/constants';
import { drawArticulatedFighter } from '../game/fighterRenderer';
import type {
  CustomBackMotif,
  CustomEyeStyle,
  CustomFaceDetail,
  CustomFrontPattern,
  CustomSkinDesign,
  FighterGender,
  PlayerSaveData,
} from '../game/types';

interface CustomSkinModalProps {
  save: PlayerSaveData;
  onClose: () => void;
  onUnlockStudio: () => { ok: boolean; reason?: string };
  onSaveDesign: (design: CustomSkinDesign, equip: boolean) => void;
  onChangeGender: (gender: FighterGender) => void;
}

const FRONT_PATTERNS: { id: CustomFrontPattern; label: string }[] = [
  { id: 'solid', label: 'Solid Coat' },
  { id: 'stripe', label: 'Center Stripe' },
  { id: 'chevron', label: 'V-Chevron' },
  { id: 'grid', label: 'Cyber Grid' },
  { id: 'split', label: 'Half Split' },
  { id: 'flames', label: 'Magma Flames' },
];

const BACK_MOTIFS: { id: CustomBackMotif; label: string }[] = [
  { id: 'none', label: 'Clean Spine' },
  { id: 'emblem_cape', label: 'Emblem Cape' },
  { id: 'split_wings', label: 'Split Wings' },
  { id: 'thruster_stripes', label: 'Jet Stripes' },
  { id: 'halo_crest', label: 'Back Halo' },
];

const EYE_STYLES: { id: CustomEyeStyle; label: string }[] = [
  { id: 'visor_slit', label: 'Visor Slit' },
  { id: 'sharp_eyes', label: 'Sharp Duelist' },
  { id: 'round_eyes', label: 'Bright Eyes' },
  { id: 'cat_eyes', label: 'Feline Eyes' },
  { id: 'cyber_goggles', label: 'Cyber Goggles' },
  { id: 'star_eyes', label: 'Starlight Eyes' },
];

const FACE_DETAILS: { id: CustomFaceDetail; label: string }[] = [
  { id: 'neutral', label: 'Calm Visage' },
  { id: 'smirk', label: 'Confident Smirk' },
  { id: 'fangs', label: 'Fanged Grin' },
  { id: 'blush', label: 'Cheek Glow' },
  { id: 'scar', label: 'Arena Scar' },
  { id: 'cyber_mark', label: 'Tech Cheek Mark' },
];

const SWATCHES = [
  '#0F172A',
  '#1E293B',
  '#E2E8F0',
  '#F8FAFC',
  '#38BDF8',
  '#F59E0B',
  '#EF4444',
  '#EC4899',
  '#10B981',
  '#A855F7',
  '#FACC15',
  '#FB923C',
];

export const CustomSkinModal: React.FC<CustomSkinModalProps> = ({
  save,
  onClose,
  onUnlockStudio,
  onSaveDesign,
  onChangeGender,
}) => {
  const [draft, setDraft] = useState<CustomSkinDesign>(
    save.customSkin ?? DEFAULT_CUSTOM_SKIN
  );
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const frontCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const backCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const unlocked = save.hasCustomSkinStudio;
  const canAfford = save.safeCreds >= CUSTOM_SKIN_STUDIO_COST;

  useEffect(() => {
    const drawSide = (
      canvas: HTMLCanvasElement | null,
      viewFacing: 'front' | 'back'
    ) => {
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = 200;
      const height = 210;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);

      ctx.save();
      ctx.scale(dpr, dpr);

      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, '#090C12');
      grad.addColorStop(1, '#161E2E');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      ctx.fillStyle = '#252B36';
      ctx.fillRect(18, 176, width - 36, 10);
      ctx.fillStyle = draft.frontGlowHex;
      ctx.fillRect(18, 176, width - 36, 2);

      drawArticulatedFighter(
        ctx,
        {
          x: width / 2,
          y: 176,
          vx: 0,
          vy: 0,
          facing: 1,
          grounded: true,
          action: 'idle',
          actionProgress: 0,
          hitFlash: false,
          scaleX: 1.42,
          scaleY: 1.42,
          walkCycle: 0,
          chassisColor: draft.frontPrimaryHex,
          accentHex: draft.frontGlowHex,
          headgear: save.appearance.headgear,
          backGear: save.appearance.backGear,
          aura: 'none',
          armorId: save.armorId,
          armorBroken: false,
          armorSkin: save.appearance.armorSkin ?? 'none',
          hairStyle: save.appearance.hairStyle ?? 'none',
          faceGear: save.appearance.faceGear ?? 'none',
          gender: save.gender,
          premadeSkin: 'none',
          customSkin: draft,
          customSkinEquipped: true,
          viewFacing,
          cyberTier: save.lineage.cyberLimbTier,
          scarsCount: save.lineage.scarsCount,
          isBoss: false,
          isOverlord: save.spireRank === 1,
          handle: save.handle,
        },
        { showShadow: true, showTag: false, timeSec: 0.7 }
      );

      ctx.restore();
    };

    drawSide(frontCanvasRef.current, 'front');
    drawSide(backCanvasRef.current, 'back');
  }, [
    draft,
    save.appearance,
    save.armorId,
    save.gender,
    save.handle,
    save.lineage.cyberLimbTier,
    save.lineage.scarsCount,
    save.spireRank,
  ]);

  const handleUnlockClick = () => {
    const res = onUnlockStudio();
    if (!res.ok) {
      setStatusBanner(
        res.reason ?? `Need ${CUSTOM_SKIN_STUDIO_COST.toLocaleString()} Safe Creds.`
      );
      return;
    }
    onSaveDesign(draft, true);
    setStatusBanner('Custom Skin Studio unlocked & skin equipped!');
  };

  const handleApplyAndClose = () => {
    onSaveDesign(draft, true);
    onClose();
  };

  return (
    <div
      data-testid="custom-skin-modal"
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-5 bg-[#05070B]/88 overflow-y-auto animate-spire-backdrop"
    >
      <div className="w-full max-w-5xl max-h-[94dvh] flex flex-col bg-[#131720] border border-amber-500/40 rounded-md shadow-2xl overflow-hidden animate-spire-modal">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-[#0E1118] border-b border-white/10">
          <div>
            <div className="text-[11px] font-mono-tabular uppercase tracking-wider text-amber-400 font-bold">
              Master Skin Designer · {CUSTOM_SKIN_STUDIO_COST.toLocaleString()} Safe Creds
            </div>
            <h2 className="font-display font-extrabold text-3xl tracking-wide text-slate-100">
              CUSTOM SKIN STUDIO (FRONT · BACK · FACE)
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-mono-tabular text-amber-300 font-bold">
              Locker: {save.safeCreds.toLocaleString()} Creds
            </span>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 bg-[#1C222E] hover:bg-[#252D3D] border border-white/15 text-xs font-semibold text-slate-200 rounded cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-[430px_1fr] gap-6">
          {/* Left: Live Front & Back View Canvases */}
          <div className="space-y-4">
            <div className="bg-[#0B0D11] border border-white/10 rounded p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-200">
                  360° Orthographic Skin Preview
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onChangeGender('boy')}
                    className={`px-2 py-0.5 text-[11px] font-mono-tabular rounded border cursor-pointer ${
                      save.gender === 'boy'
                        ? 'bg-amber-500/20 border-amber-400 text-amber-300 font-bold'
                        : 'bg-[#131720] border-white/10 text-slate-400'
                    }`}
                  >
                    Boy
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeGender('girl')}
                    className={`px-2 py-0.5 text-[11px] font-mono-tabular rounded border cursor-pointer ${
                      save.gender === 'girl'
                        ? 'bg-pink-500/20 border-pink-400 text-pink-300 font-bold'
                        : 'bg-[#131720] border-white/10 text-slate-400'
                    }`}
                  >
                    Girl
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1 text-center">
                  <div className="text-[10px] font-mono-tabular uppercase tracking-wider text-sky-300">
                    Front &amp; Face View
                  </div>
                  <canvas
                    ref={frontCanvasRef}
                    data-testid="custom-skin-front-canvas"
                    className="w-full h-[210px] rounded border border-white/10 block"
                  />
                </div>
                <div className="space-y-1 text-center">
                  <div className="text-[10px] font-mono-tabular uppercase tracking-wider text-amber-300">
                    Back Design View
                  </div>
                  <canvas
                    ref={backCanvasRef}
                    data-testid="custom-skin-back-canvas"
                    className="w-full h-[210px] rounded border border-white/10 block"
                  />
                </div>
              </div>
            </div>

            {statusBanner && (
              <div className="bg-[#0B0D11] border border-emerald-400/45 rounded px-3.5 py-2 text-xs font-mono-tabular text-emerald-300">
                {statusBanner}
              </div>
            )}

            {/* Unlock OR Save & Equip CTA */}
            {unlocked ? (
              <div className="space-y-2">
                <button
                  type="button"
                  data-testid="save-custom-skin-btn"
                  onClick={handleApplyAndClose}
                  className="w-full py-3 bg-emerald-500 hover:bg-emerald-400 text-[#0B0D11] font-display font-extrabold text-xl tracking-wide rounded cursor-pointer transition-colors"
                >
                  Save &amp; Equip Custom Skin
                </button>
                <button
                  type="button"
                  onClick={() => setDraft({ ...DEFAULT_CUSTOM_SKIN })}
                  className="w-full py-1.5 bg-[#161B25] hover:bg-[#1E2533] border border-white/15 text-xs font-mono-tabular text-slate-300 rounded cursor-pointer"
                >
                  Reset Palette to Default
                </button>
              </div>
            ) : (
              <div className="bg-[#0B0D11] border border-amber-500/35 rounded p-4 space-y-2.5">
                <div className="text-xs text-slate-300 leading-relaxed">
                  Preview any Front, Back &amp; Face design above for free. Unlock the Custom Skin Studio to wear your custom creation in every arena &amp; circle portrait.
                </div>
                <button
                  type="button"
                  data-testid="unlock-custom-skin-btn"
                  disabled={!canAfford}
                  onClick={handleUnlockClick}
                  className="w-full py-3 bg-amber-500 hover:bg-amber-400 disabled:bg-[#1C222E] disabled:text-slate-500 text-[#0B0D11] font-display font-extrabold text-xl tracking-wide rounded cursor-pointer disabled:cursor-not-allowed transition-colors"
                >
                  {canAfford
                    ? `Unlock Studio & Equip (${CUSTOM_SKIN_STUDIO_COST.toLocaleString()} Creds)`
                    : `Need ${(CUSTOM_SKIN_STUDIO_COST - save.safeCreds).toLocaleString()} More Creds (${CUSTOM_SKIN_STUDIO_COST.toLocaleString()})`}
                </button>
              </div>
            )}
          </div>

          {/* Right: Designer Controls (Front, Back, Head / Eyes / Face) */}
          <div className="space-y-5">
            {/* 1. Front Body Design */}
            <div className="bg-[#0B0D11] border border-white/10 rounded p-4 space-y-3">
              <div className="text-xs font-mono-tabular uppercase tracking-wider text-sky-300 font-bold">
                1. Front Body Design &amp; Colors
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {FRONT_PATTERNS.map((pat) => (
                  <button
                    key={pat.id}
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, frontPattern: pat.id }))
                    }
                    className={`py-1.5 px-2 text-xs rounded border cursor-pointer ${
                      draft.frontPattern === pat.id
                        ? 'bg-sky-500/20 border-sky-400 text-sky-200 font-bold'
                        : 'bg-[#131720] border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {pat.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-3 text-xs pt-1">
                <label className="flex items-center justify-between gap-2 bg-[#131720] border border-white/10 rounded px-2.5 py-1.5">
                  <span className="text-slate-300">Base</span>
                  <input
                    type="color"
                    aria-label="Front Base Color"
                    value={draft.frontPrimaryHex}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, frontPrimaryHex: e.target.value }))
                    }
                    className="w-7 h-6 bg-transparent border-0 cursor-pointer"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 bg-[#131720] border border-white/10 rounded px-2.5 py-1.5">
                  <span className="text-slate-300">Pattern</span>
                  <input
                    type="color"
                    aria-label="Front Pattern Color"
                    value={draft.frontSecondaryHex}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, frontSecondaryHex: e.target.value }))
                    }
                    className="w-7 h-6 bg-transparent border-0 cursor-pointer"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 bg-[#131720] border border-white/10 rounded px-2.5 py-1.5">
                  <span className="text-slate-300">Trim Glow</span>
                  <input
                    type="color"
                    aria-label="Front Glow Color"
                    value={draft.frontGlowHex}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, frontGlowHex: e.target.value }))
                    }
                    className="w-7 h-6 bg-transparent border-0 cursor-pointer"
                  />
                </label>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Apply front primary swatch ${hex}`}
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, frontPrimaryHex: hex }))
                    }
                    className="w-5 h-5 rounded-xs border border-white/30 cursor-pointer"
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            {/* 2. Back Design */}
            <div className="bg-[#0B0D11] border border-white/10 rounded p-4 space-y-3">
              <div className="text-xs font-mono-tabular uppercase tracking-wider text-amber-300 font-bold">
                2. Back Motif (Cape, Wings, Stripes, Halo)
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                {BACK_MOTIFS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, backMotif: m.id }))}
                    className={`py-1.5 px-2 text-xs rounded border cursor-pointer ${
                      draft.backMotif === m.id
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-bold'
                        : 'bg-[#131720] border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                <label className="flex items-center justify-between gap-2 bg-[#131720] border border-white/10 rounded px-2.5 py-1.5">
                  <span className="text-slate-300">Back Primary Color</span>
                  <input
                    type="color"
                    aria-label="Back Primary Color"
                    value={draft.backPrimaryHex}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, backPrimaryHex: e.target.value }))
                    }
                    className="w-7 h-6 bg-transparent border-0 cursor-pointer"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 bg-[#131720] border border-white/10 rounded px-2.5 py-1.5">
                  <span className="text-slate-300">Back Trim / Emblem</span>
                  <input
                    type="color"
                    aria-label="Back Trim Color"
                    value={draft.backTrimHex}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, backTrimHex: e.target.value }))
                    }
                    className="w-7 h-6 bg-transparent border-0 cursor-pointer"
                  />
                </label>
              </div>
            </div>

            {/* 3. Head, Eyes & Face Details */}
            <div className="bg-[#0B0D11] border border-white/10 rounded p-4 space-y-3">
              <div className="text-xs font-mono-tabular uppercase tracking-wider text-emerald-300 font-bold">
                3. Head, Eyes &amp; Face Expression
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="flex items-center justify-between gap-2 bg-[#131720] border border-white/10 rounded px-2.5 py-1.5">
                  <span className="text-slate-300">Head / Mask Color</span>
                  <input
                    type="color"
                    aria-label="Head Base Color"
                    value={draft.headBaseHex}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, headBaseHex: e.target.value }))
                    }
                    className="w-7 h-6 bg-transparent border-0 cursor-pointer"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 bg-[#131720] border border-white/10 rounded px-2.5 py-1.5">
                  <span className="text-slate-300">Eye Glow Color</span>
                  <input
                    type="color"
                    aria-label="Eye Color"
                    value={draft.eyeColorHex}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, eyeColorHex: e.target.value }))
                    }
                    className="w-7 h-6 bg-transparent border-0 cursor-pointer"
                  />
                </label>
              </div>

              <div>
                <div className="text-[11px] text-slate-400 mb-1.5">Eye Style</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {EYE_STYLES.map((eye) => (
                    <button
                      key={eye.id}
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({ ...prev, eyeStyle: eye.id }))
                      }
                      className={`py-1.5 px-2 text-xs rounded border cursor-pointer ${
                        draft.eyeStyle === eye.id
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-bold'
                          : 'bg-[#131720] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      {eye.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[11px] text-slate-400 mb-1.5">Face Mark / Expression</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {FACE_DETAILS.map((det) => (
                    <button
                      key={det.id}
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({ ...prev, faceDetail: det.id }))
                      }
                      className={`py-1.5 px-2 text-xs rounded border cursor-pointer ${
                        draft.faceDetail === det.id
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-bold'
                          : 'bg-[#131720] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      {det.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
