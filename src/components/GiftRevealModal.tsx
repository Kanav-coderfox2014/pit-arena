import React, { useState } from 'react';
import { ARMOR_DEFINITIONS } from '../game/constants';
import type { ArmorId, GiftCategory, GiftPayload, PlayerSaveData } from '../game/types';

interface GiftRevealModalProps {
  gifts: GiftPayload[];
  save: PlayerSaveData;
  onUnwrapGifts: () => void;
  onEquipGift: (gift: GiftPayload) => void;
  onOpenShop: (tab: 'armor' | 'appearance') => void;
  onClose: () => void;
}

function getCategoryLabel(category: GiftCategory): string {
  switch (category) {
    case 'armor':
      return 'Body Armor';
    case 'head':
      return 'Headgear';
    case 'back':
      return 'Back Gear';
    case 'aura':
      return 'Combat Aura';
    case 'chassis_color':
      return 'Chassis Color';
    case 'accent_color':
      return 'Energy Core Color';
  }
}

function isGiftEquipped(save: PlayerSaveData, gift: GiftPayload): boolean {
  switch (gift.category) {
    case 'armor':
      return save.armorId === gift.itemId;
    case 'head':
      return save.appearance.headgear === gift.itemId;
    case 'back':
      return save.appearance.backGear === gift.itemId;
    case 'aura':
      return save.appearance.aura === gift.itemId;
    case 'chassis_color':
      return save.appearance.chassisColor.toUpperCase() === gift.itemId.toUpperCase();
    case 'accent_color':
      return save.appearance.accentColor.toUpperCase() === gift.itemId.toUpperCase();
  }
}

export const GiftRevealModal: React.FC<GiftRevealModalProps> = ({
  gifts,
  save,
  onUnwrapGifts,
  onEquipGift,
  onOpenShop,
  onClose,
}) => {
  const [unwrapped, setUnwrapped] = useState(false);

  const uniqueSenders = Array.from(new Set(gifts.map((g) => g.fromHandle)));
  const senderSummary =
    uniqueSenders.length === 1
      ? uniqueSenders[0]
      : `${uniqueSenders[0]} + ${uniqueSenders.length - 1} more`;

  const handleOpenPresent = () => {
    setUnwrapped(true);
    onUnwrapGifts();
  };

  return (
    <div
      data-testid="gift-reveal-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#05070B]/90 animate-spire-backdrop"
    >
      {!unwrapped ? (
        <div className="w-full max-w-md bg-[#131720] border border-amber-400/50 rounded-md p-6 shadow-2xl text-center space-y-5 animate-spire-modal">
          <div className="space-y-1">
            <div className="text-xs font-mono-tabular uppercase tracking-widest text-amber-400 font-bold">
              GIFT DELIVERY FOR {save.handle}
            </div>
            <h2 className="font-display font-extrabold text-3xl text-slate-100">
              YOU GOT {gifts.length} {gifts.length === 1 ? 'PRESENT' : 'PRESENTS'}!
            </h2>
            <p className="text-xs text-slate-300">
              Sent by <span className="text-sky-300 font-semibold">{senderSummary}</span>
            </p>
          </div>

          <button
            type="button"
            data-testid="open-present-btn"
            onClick={handleOpenPresent}
            className="mx-auto group flex flex-col items-center justify-center p-6 rounded-md bg-[#0B0D11] border border-amber-400/40 hover:border-amber-300 hover:bg-[#19202D] transition-all cursor-pointer active:scale-95"
          >
            {/* Large Illustrated Gift Present Box */}
            <svg
              width="176"
              height="176"
              viewBox="0 0 180 180"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="drop-shadow-[0_12px_24px_rgba(245,158,11,0.28)] group-hover:scale-105 transition-transform"
            >
              <defs>
                <radialGradient id="presentGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
                </radialGradient>
              </defs>
              <circle cx="90" cy="94" r="82" fill="url(#presentGlow)" />
              {/* Bow Loops */}
              <path
                d="M90 52 C68 24, 38 34, 52 54 C60 64, 80 58, 90 52 Z"
                fill="#FBBF24"
                stroke="#FEF3C7"
                strokeWidth="2.5"
              />
              <path
                d="M90 52 C112 24, 142 34, 128 54 C120 64, 100 58, 90 52 Z"
                fill="#FBBF24"
                stroke="#FEF3C7"
                strokeWidth="2.5"
              />
              {/* Crate Box */}
              <rect
                x="32"
                y="70"
                width="116"
                height="82"
                rx="8"
                fill="#BE123C"
                stroke="#FDA4AF"
                strokeWidth="2.5"
              />
              {/* Box Lid */}
              <rect
                x="24"
                y="52"
                width="132"
                height="24"
                rx="6"
                fill="#E11D48"
                stroke="#FECDD3"
                strokeWidth="2.5"
              />
              {/* Vertical & Horizontal Golden Ribbons */}
              <rect x="78" y="52" width="24" height="100" fill="#F59E0B" />
              <rect x="32" y="102" width="116" height="18" fill="#F59E0B" />
              <rect x="78" y="52" width="24" height="24" fill="#FBBF24" />
              {/* Center Knot */}
              <circle cx="90" cy="52" r="10" fill="#FDE68A" stroke="#B45309" strokeWidth="2.5" />
            </svg>

            <span className="mt-3 px-5 py-2 bg-amber-500 group-hover:bg-amber-400 text-[#0B0D11] font-display font-extrabold text-xl tracking-wide rounded">
              CLICK PRESENT TO OPEN ({gifts.length})
            </span>
          </button>

          <p className="text-[11px] font-mono-tabular text-slate-400">
            Click the present above to unwrap all armor, colors &amp; gear gifts.
          </p>
        </div>
      ) : (
        <div className="w-full max-w-xl max-h-[88vh] flex flex-col bg-[#131720] border border-amber-400/50 rounded-md shadow-2xl overflow-hidden animate-spire-modal">
          <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-4">
            <div>
              <div className="text-xs font-mono-tabular text-emerald-400 font-bold">
                PRESENTS UNWRAPPED · UNLOCKED IN YOUR SHOP
              </div>
              <h2 className="font-display font-extrabold text-3xl text-slate-100">
                RECEIVED {gifts.length} {gifts.length === 1 ? 'GIFT' : 'GIFTS'}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 bg-[#1C222E] hover:bg-[#252D3D] border border-white/15 text-xs font-semibold text-slate-200 rounded cursor-pointer"
            >
              Done
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-2.5">
            {gifts.map((gift) => {
              const equipped = isGiftEquipped(save, gift);
              const armorDef =
                gift.category === 'armor'
                  ? ARMOR_DEFINITIONS[gift.itemId as ArmorId]
                  : null;
              const swatch =
                gift.category === 'chassis_color' || gift.category === 'accent_color'
                  ? gift.itemId
                  : armorDef?.primaryHex ?? null;

              return (
                <div
                  key={gift.id}
                  className="bg-[#0B0D11] border border-white/10 rounded p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {swatch ? (
                      <span
                        className="w-8 h-8 rounded border border-white/30 shrink-0"
                        style={{ backgroundColor: swatch }}
                        aria-hidden="true"
                      />
                    ) : (
                      <span className="w-8 h-8 rounded border border-amber-400/40 bg-amber-500/15 text-amber-300 font-display font-bold text-sm flex items-center justify-center shrink-0">
                        ★
                      </span>
                    )}
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono-tabular uppercase tracking-wider text-sky-400">
                        {getCategoryLabel(gift.category)} · From {gift.fromHandle}
                      </div>
                      <div className="font-display font-bold text-xl text-slate-100 truncate">
                        {gift.itemName}
                        {armorDef && armorDef.bonusHp > 0 ? ` (+${armorDef.bonusHp} HP)` : ''}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onEquipGift(gift)}
                    className={`px-3.5 py-1.5 text-xs font-bold rounded cursor-pointer whitespace-nowrap shrink-0 ${
                      equipped
                        ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300'
                        : 'bg-amber-500 hover:bg-amber-400 text-[#0B0D11]'
                    }`}
                  >
                    {equipped ? 'Equipped ✓' : 'Equip Now'}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="px-6 py-4 bg-[#0E1118] border-t border-white/10 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenShop('armor')}
                className="px-3.5 py-2 bg-[#161B25] hover:bg-[#1E2533] border border-white/15 text-xs font-semibold text-slate-100 rounded cursor-pointer whitespace-nowrap"
              >
                Open Armor Shop
              </button>
              <button
                type="button"
                onClick={() => onOpenShop('appearance')}
                className="px-3.5 py-2 bg-[#161B25] hover:bg-[#1E2533] border border-white/15 text-xs font-semibold text-slate-100 rounded cursor-pointer whitespace-nowrap"
              >
                Open Appearance &amp; Gear
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-[#0B0D11] text-xs font-bold rounded cursor-pointer whitespace-nowrap"
            >
              Claim &amp; Continue
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
