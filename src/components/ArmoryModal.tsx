import React, { useEffect, useRef, useState } from 'react';
import {
  ACCENT_COLOR_PRESETS,
  ARMOR_DEFINITIONS,
  ARMOR_SKIN_OPTIONS,
  AURA_ACCESSORIES,
  BACK_ACCESSORIES,
  CHASSIS_COLOR_PRESETS,
  CUSTOM_CHROMA_COST,
  CUSTOM_SKIN_STUDIO_COST,
  EMERALD_BACK_ACCESSORIES,
  FACE_ACCESSORIES,
  HAIR_ACCESSORIES,
  HEAD_ACCESSORIES,
  PET_ACCESSORIES,
  PREMADE_SKINS,
  RIG_DEFINITIONS,
  STRATA,
  TACTICAL_RELICS,
  WEAPON_FX_ACCESSORIES,
} from '../game/constants';
import {
  drawArticulatedFighter,
  type FighterActionKind,
} from '../game/fighterRenderer';
import {
  computeDerivedRigStats,
  encodeChallengeDNA,
  type EmeraldItemCategory,
} from '../game/rules';
import type {
  ArmorId,
  AuraId,
  BackAccessoryId,
  FighterGender,
  GiftCartItem,
  GiftCategory,
  HeadAccessoryId,
  PhysicsTuning,
  PlayerSaveData,
  PremadeSkinId,
  RigId,
  TacticalRelicId,
} from '../game/types';
import { copyTextReliable } from '../utils/clipboard';

interface ArmoryModalProps {
  save: PlayerSaveData;
  initialTab?: 'chassis' | 'armor' | 'appearance' | 'emeralds';
  initialGiftRecipientId?: string;
  onClose: () => void;
  onSelectOrUnlockRig: (rigId: RigId) => void;
  onSelectOrUnlockArmor: (armorId: ArmorId) => void;
  onUpdateTuning: (tuning: PhysicsTuning) => void;
  onUpdateHandle: (handle: string) => void;
  onChangeGender: (gender: FighterGender) => void;
  onEquipTrophy: (trophy: string | null) => void;
  onSelectOrUnlockColor: (kind: 'chassis' | 'accent', hex: string) => void;
  onUnlockCustomChroma: () => void;
  onSelectOrUnlockAccessory: (
    category: 'head' | 'back' | 'aura',
    id: HeadAccessoryId | BackAccessoryId | AuraId
  ) => void;
  onSelectOrUnlockEmeraldItem: (category: EmeraldItemCategory, id: string) => void;
  onSelectOrUnlockRelic: (relicId: TacticalRelicId) => void;
  onSelectOrUnlockPremadeSkin: (skinId: PremadeSkinId) => void;
  onToggleCustomSkin: (equipped: boolean) => void;
  onOpenCustomSkinStudio: () => void;
  onGiftBundle: (
    toPlayerId: string,
    items: GiftCartItem[]
  ) => Promise<{ ok: boolean; sentCount?: number; reason?: string }>;
  onOpenFriends: () => void;
}

const RIG_ORDER: RigId[] = [
  'striker',
  'juggernaut',
  'acrobat',
  'duelist',
  'berserker',
  'phantom',
  'warden',
];

const ARMOR_ORDER: ArmorId[] = [
  'none',
  'scrap_vest',
  'ceramic_brigade',
  'titanium_aegis',
  'obsidian_carapace',
  'sovereign_gold',
  'paladin_aegis',
  'plasma_drake',
  'void_celestial',
  'eternity_aegis',
];

const PREVIEW_POSES: { id: FighterActionKind; label: string }[] = [
  { id: 'idle', label: 'Idle' },
  { id: 'strike', label: 'Strike' },
  { id: 'kick', label: 'Kick' },
  { id: 'parry', label: 'Parry' },
];

export const ArmoryModal: React.FC<ArmoryModalProps> = ({
  save,
  initialTab = 'chassis',
  initialGiftRecipientId,
  onClose,
  onSelectOrUnlockRig,
  onSelectOrUnlockArmor,
  onUpdateTuning,
  onUpdateHandle,
  onChangeGender,
  onEquipTrophy,
  onSelectOrUnlockColor,
  onUnlockCustomChroma,
  onSelectOrUnlockAccessory,
  onSelectOrUnlockEmeraldItem,
  onSelectOrUnlockRelic,
  onSelectOrUnlockPremadeSkin,
  onToggleCustomSkin,
  onOpenCustomSkinStudio,
  onGiftBundle,
  onOpenFriends,
}) => {
  const [activeTab, setActiveTab] = useState<'chassis' | 'armor' | 'appearance' | 'emeralds'>(initialTab);
  const [previewPose, setPreviewPose] = useState<FighterActionKind>('idle');
  const [previewFacing, setPreviewFacing] = useState<'side' | 'front' | 'back'>('side');
  const [previewArmorBroken, setPreviewArmorBroken] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [handleInput, setHandleInput] = useState(save.handle);
  const [giftCart, setGiftCart] = useState<GiftCartItem[]>([]);
  const [giftRecipientId, setGiftRecipientId] = useState<string>(
    initialGiftRecipientId || save.friends[0]?.playerId || ''
  );
  const [giftSending, setGiftSending] = useState(false);
  const [giftBanner, setGiftBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const customChromaUnlocked = save.unlockedColors.includes('custom:chroma');

  const cartItemKey = (category: GiftCategory, itemId: string) =>
    `${category}:${itemId.toUpperCase()}`;

  const isInGiftCart = (category: GiftCategory, itemId: string) =>
    giftCart.some(
      (item) =>
        item.category === category &&
        item.itemId.toUpperCase() === itemId.toUpperCase()
    );

  const toggleGiftCartItem = (item: GiftCartItem) => {
    setGiftBanner(null);
    setGiftCart((prev) => {
      const exists = prev.some(
        (entry) =>
          entry.category === item.category &&
          entry.itemId.toUpperCase() === item.itemId.toUpperCase()
      );
      if (exists) {
        return prev.filter(
          (entry) =>
            !(
              entry.category === item.category &&
              entry.itemId.toUpperCase() === item.itemId.toUpperCase()
            )
        );
      }
      return [...prev, item];
    });
  };

  const giftTotalCost = giftCart.reduce((sum, item) => sum + item.cost, 0);
  const selectedRecipient =
    save.friends.find((f) => f.playerId === giftRecipientId) ??
    save.friends[0] ??
    null;

  const derived = computeDerivedRigStats(
    save.rigId,
    save.tuning,
    save.currentStratum,
    save.armorId
  );
  const equippedArmor = ARMOR_DEFINITIONS[save.armorId] ?? ARMOR_DEFINITIONS.none;

  useEffect(() => {
    if (
      activeTab !== 'appearance' &&
      activeTab !== 'armor' &&
      activeTab !== 'emeralds'
    ) {
      return;
    }
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const width = 320;
    const height = 190;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    ctx.save();
    ctx.scale(dpr, dpr);

    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#0B0D11');
    grad.addColorStop(1, '#171C27');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Arena deck line in preview
    ctx.fillStyle = '#252B36';
    ctx.fillRect(24, 152, width - 48, 12);
    ctx.fillStyle = save.appearance.accentColor;
    ctx.fillRect(24, 152, width - 48, 2);

    drawArticulatedFighter(
      ctx,
      {
        x: width / 2 - 6,
        y: 152,
        vx: previewPose === 'idle' ? 0 : 90,
        vy: 0,
        facing: 1,
        grounded: true,
        action: previewPose,
        actionProgress: previewPose === 'idle' ? 0 : 0.45,
        hitFlash: false,
        scaleX: 1.18,
        scaleY: 1.18,
        walkCycle: 0.4,
        chassisColor: save.appearance.chassisColor,
        accentHex: save.appearance.accentColor,
        headgear: save.appearance.headgear,
        backGear: save.appearance.backGear,
        aura: save.appearance.aura,
        armorSkin: save.appearance.armorSkin ?? 'none',
        hairStyle: save.appearance.hairStyle ?? 'none',
        faceGear: save.appearance.faceGear ?? 'none',
        pet: save.appearance.pet ?? 'none',
        weaponFx: save.appearance.weaponFx ?? 'none',
        gender: save.gender,
        premadeSkin: save.premadeSkin,
        customSkin: save.customSkin,
        customSkinEquipped: save.customSkinEquipped,
        viewFacing: activeTab === 'appearance' ? previewFacing : 'side',
        armorId: save.armorId,
        armorBroken: previewArmorBroken,
        cyberTier: save.lineage.cyberLimbTier,
        scarsCount: save.lineage.scarsCount,
        isBoss: false,
        isOverlord: save.spireRank === 1,
        handle: save.handle,
      },
      {
        showShadow: true,
        showTag: false,
        timeSec: 0.65,
      }
    );

    ctx.restore();
  }, [
    activeTab,
    previewPose,
    previewFacing,
    previewArmorBroken,
    save.appearance,
    save.armorId,
    save.gender,
    save.premadeSkin,
    save.customSkin,
    save.customSkinEquipped,
    save.handle,
    save.lineage,
    save.spireRank,
  ]);

  const handleCopyChallenge = async () => {
    const dna = encodeChallengeDNA(save);
    const url = `${window.location.origin}${window.location.pathname}?fight=${dna}`;
    await copyTextReliable(url);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2200);
  };

  const handleSendGiftBundle = async () => {
    if (!selectedRecipient || giftCart.length === 0 || giftSending) return;
    setGiftSending(true);
    const itemsToSend = [...giftCart];
    const res = await onGiftBundle(selectedRecipient.playerId, itemsToSend);
    setGiftSending(false);
    if (res.ok) {
      const count = res.sentCount ?? itemsToSend.length;
      setGiftBanner({
        ok: true,
        text: `Sent ${count} gift${count === 1 ? '' : 's'} to ${selectedRecipient.handle} (-${giftTotalCost} Creds)!`,
      });
      setGiftCart([]);
      setTimeout(() => setGiftBanner(null), 4000);
    } else {
      setGiftBanner({
        ok: false,
        text: res.reason ?? 'Could not send gift bundle.',
      });
    }
  };

  const renderAccessorySection = <T extends string>(
    title: string,
    category: 'head' | 'back' | 'aura',
    items: { id: T; name: string; cost: number; description: string }[],
    equippedId: T
  ) => (
    <div className="space-y-2">
      <h3 className="text-xs font-mono-tabular uppercase tracking-wider text-slate-300 font-semibold">
        {title}
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {items.map((item) => {
          const key = `${category}:${item.id}`;
          const unlocked =
            item.cost === 0 || save.unlockedAccessories.includes(key);
          const active = equippedId === item.id;
          const canAfford = save.safeCreds >= item.cost;

          return (
            <div
              key={item.id}
              className={`flex items-stretch rounded border transition-colors ${
                active
                  ? 'bg-[#19202D] border-amber-500'
                  : 'bg-[#0B0D11] border-white/10 hover:border-white/25'
              }`}
            >
              <button
                type="button"
                disabled={!unlocked && !canAfford}
                onClick={() =>
                  onSelectOrUnlockAccessory(
                    category,
                    item.id as unknown as HeadAccessoryId | BackAccessoryId | AuraId
                  )
                }
                className="flex-1 min-w-0 text-left p-2.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <div className="flex items-center justify-between gap-2 mb-0.5">
                  <span className="text-xs font-semibold text-slate-100 whitespace-nowrap truncate">
                    {item.name}
                  </span>
                  <span className="text-[11px] font-mono-tabular font-bold whitespace-nowrap shrink-0">
                    {active ? (
                      <span className="text-amber-400">EQUIPPED</span>
                    ) : unlocked ? (
                      <span className="text-slate-300">EQUIP</span>
                    ) : (
                      <span className={canAfford ? 'text-emerald-400' : 'text-rose-400'}>
                        {item.cost} CREDS
                      </span>
                    )}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 leading-snug">
                  {item.description}
                </div>
              </button>
              {item.cost > 0 && (() => {
                const inBag = isInGiftCart(category, item.id);
                return (
                  <button
                    type="button"
                    aria-label={`${inBag ? 'Remove' : 'Add'} ${item.name} (${item.cost} Creds) gift`}
                    onClick={() =>
                      toggleGiftCartItem({
                        category,
                        itemId: item.id,
                        itemName: item.name,
                        cost: item.cost,
                      })
                    }
                    className={`px-2.5 border-l border-white/10 text-[11px] font-mono-tabular font-bold cursor-pointer shrink-0 transition-colors ${
                      inBag
                        ? 'bg-sky-500/25 text-sky-200 hover:bg-sky-500/35'
                        : 'bg-[#131720] text-sky-300 hover:bg-sky-500/20'
                    }`}
                  >
                    {inBag ? 'In Bag ✓' : '+ Gift'}
                  </button>
                );
              })()}
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#07090D]/85 animate-spire-backdrop">
      <div className="w-full max-w-6xl max-h-[90vh] flex flex-col bg-[#131720] border border-white/15 rounded-md shadow-2xl overflow-hidden animate-spire-modal">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 border-b border-white/10">
          <div>
            <div className="text-xs font-mono-tabular text-slate-400 flex flex-wrap items-center gap-2">
              <span>Horizontal Progression</span>
              <span aria-hidden="true">·</span>
              <span>Safe Locker: {save.safeCreds} Creds</span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-400 font-bold">
                Emeralds: {save.emeralds} ◈
              </span>
              <span aria-hidden="true">·</span>
              <span>Cyber Tier {save.lineage.cyberLimbTier}</span>
            </div>
            <h2 className="font-display font-extrabold text-3xl tracking-wide text-slate-100">
              RIG WORKSHOP &amp; CUSTOMIZER
            </h2>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleCopyChallenge}
              className="px-3.5 py-1.5 bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-300 text-xs font-semibold rounded cursor-pointer whitespace-nowrap"
            >
              {copiedUrl ? 'Fight Me URL Copied!' : 'Copy "Fight Me" URL'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Rig Workshop"
              className="px-3.5 py-1.5 bg-[#1C222E] hover:bg-[#252D3D] border border-white/15 text-xs font-semibold text-slate-200 rounded cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>

        {/* Workshop Tabs */}
        <div className="flex flex-wrap items-center gap-2 px-6 py-2.5 bg-[#0E1118] border-b border-white/10">
          <button
            type="button"
            onClick={() => setActiveTab('chassis')}
            className={`px-4 py-1.5 text-xs font-semibold rounded border cursor-pointer whitespace-nowrap ${
              activeTab === 'chassis'
                ? 'bg-amber-500 border-amber-400 text-[#0B0D11]'
                : 'bg-[#161B25] border-white/10 text-slate-300 hover:border-white/25'
            }`}
          >
            Chassis & Tuning
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('armor')}
            className={`px-4 py-1.5 text-xs font-semibold rounded border cursor-pointer whitespace-nowrap ${
              activeTab === 'armor'
                ? 'bg-amber-500 border-amber-400 text-[#0B0D11]'
                : 'bg-[#161B25] border-white/10 text-slate-300 hover:border-white/25'
            }`}
          >
            Armor Shop ({equippedArmor.bonusHp > 0 ? `+${equippedArmor.bonusHp} HP` : 'None'})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('appearance')}
            className={`px-4 py-1.5 text-xs font-semibold rounded border cursor-pointer whitespace-nowrap ${
              activeTab === 'appearance'
                ? 'bg-amber-500 border-amber-400 text-[#0B0D11]'
                : 'bg-[#161B25] border-white/10 text-slate-300 hover:border-white/25'
            }`}
          >
            Appearance &amp; Gear
          </button>
          <button
            type="button"
            data-testid="tab-emerald-vault"
            onClick={() => setActiveTab('emeralds')}
            className={`px-4 py-1.5 text-xs font-semibold rounded border cursor-pointer whitespace-nowrap ${
              activeTab === 'emeralds'
                ? 'bg-emerald-500 border-emerald-300 text-[#0B0D11]'
                : 'bg-[#161B25] border-emerald-500/35 text-emerald-300 hover:border-emerald-400/60'
            }`}
          >
            Emerald Vault ({save.emeralds} ◈)
          </button>
        </div>

        {giftBanner && (
          <div
            className={`px-6 py-2 text-xs font-mono-tabular border-b border-white/10 ${
              giftBanner.ok
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'bg-rose-500/15 text-rose-300'
            }`}
          >
            {giftBanner.text}
          </div>
        )}

        {initialGiftRecipientId && selectedRecipient && (activeTab === 'armor' || activeTab === 'appearance') && (
          <div className="px-6 py-2 bg-sky-500/10 border-b border-sky-400/20 text-xs text-sky-200 flex flex-wrap items-center justify-between gap-2">
            <span>
              Gifting to <strong className="text-amber-300">{selectedRecipient.handle}</strong> — click <strong className="font-mono-tabular">+ Gift</strong> across Armor Shop &amp; Appearance &amp; Gear to add items below.
            </span>
          </div>
        )}

        {/* Body */}
        {activeTab === 'chassis' ? (
          <div key="tab-chassis" className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-2 gap-6 animate-spire-panel">
            {/* Left Column: 7 Horizontal Rig Modules */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-200">
                  1. Chassis Rig Module (Equal 100 HP)
                </h3>
                <span className="text-xs font-mono-tabular text-slate-400">
                  {save.unlockedRigs.length}/{RIG_ORDER.length} Unlocked
                </span>
              </div>

              <div className="space-y-2.5">
                {RIG_ORDER.map((id) => {
                  const rig = RIG_DEFINITIONS[id];
                  const unlocked = save.unlockedRigs.includes(id);
                  const active = save.rigId === id;
                  const canAfford = save.safeCreds >= rig.unlockCost;

                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelectOrUnlockRig(id)}
                      disabled={!unlocked && !canAfford}
                      className={`w-full text-left p-3.5 rounded border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                        active
                          ? 'bg-[#19202D] border-amber-500'
                          : 'bg-[#0B0D11] border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <div className="flex items-baseline gap-2 min-w-0">
                          <span
                            className="font-display font-bold text-xl whitespace-nowrap shrink-0"
                            style={{ color: rig.accentHex }}
                          >
                            {rig.name}
                          </span>
                          <span className="text-xs text-slate-400 truncate">· {rig.role}</span>
                        </div>
                        <span className="text-xs font-mono-tabular font-bold whitespace-nowrap shrink-0">
                          {active ? (
                            <span className="text-amber-400">EQUIPPED</span>
                          ) : unlocked ? (
                            <span className="text-slate-300">EQUIP</span>
                          ) : (
                            <span className={canAfford ? 'text-emerald-400' : 'text-rose-400'}>
                              UNLOCK {rig.unlockCost} CREDS
                            </span>
                          )}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        {rig.summary}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Fighter Callsign & Trophies */}
              <div className="pt-2 border-t border-white/10 space-y-3">
                <div className="flex items-center gap-2">
                  <label htmlFor="fighter-handle" className="text-xs font-semibold text-slate-300 shrink-0">
                    Callsign
                  </label>
                  <input
                    id="fighter-handle"
                    type="text"
                    maxLength={14}
                    value={handleInput}
                    onChange={(e) => {
                      const clean = e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '');
                      setHandleInput(clean);
                      if (clean.length >= 2) {
                        onUpdateHandle(clean);
                      }
                    }}
                    className="flex-1 bg-[#0B0D11] border border-white/15 rounded px-3 py-1.5 text-xs font-mono-tabular text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-300">
                    Body Shape (Boy / Girl)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="chassis-gender-boy"
                      onClick={() => onChangeGender('boy')}
                      className={`px-3 py-1 text-xs font-mono-tabular font-bold rounded border cursor-pointer ${
                        save.gender === 'boy'
                          ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                          : 'bg-[#0B0D11] border-white/15 text-slate-300 hover:border-white/30'
                      }`}
                    >
                      Boy Frame
                    </button>
                    <button
                      type="button"
                      data-testid="chassis-gender-girl"
                      onClick={() => onChangeGender('girl')}
                      className={`px-3 py-1 text-xs font-mono-tabular font-bold rounded border cursor-pointer ${
                        save.gender === 'girl'
                          ? 'bg-pink-500/20 border-pink-400 text-pink-300'
                          : 'bg-[#0B0D11] border-white/15 text-slate-300 hover:border-white/30'
                      }`}
                    >
                      Girl Frame
                    </button>
                  </div>
                </div>

                {save.unlockedTrophies.length > 0 && (
                  <div>
                    <div className="text-xs font-semibold text-slate-300 mb-1.5">
                      Equipped Trophy (Risked on 2+ Streaks)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {save.unlockedTrophies.map((t) => {
                        const isEq = save.lineage.equippedTrophy === t;
                        return (
                          <button
                            key={t}
                            type="button"
                            onClick={() => onEquipTrophy(isEq ? null : t)}
                            className={`px-2.5 py-1 text-xs rounded border cursor-pointer ${
                              isEq
                                ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                                : 'bg-[#0B0D11] border-white/10 text-slate-300 hover:border-white/25'
                            }`}
                          >
                            {t}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Kinematic Physics Sliders + Weapon Lineage */}
            <div className="space-y-5">
              <div>
                <h3 className="text-sm font-semibold text-slate-200 mb-3">
                  2. Kinematic Physics Tuning (Trade-Offs)
                </h3>

                <div className="space-y-4 bg-[#0B0D11] border border-white/10 rounded p-4">
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-slate-200 font-medium">Center of Gravity</span>
                      <span className="font-mono-tabular text-amber-400">
                        {save.tuning.centerOfGravity}% (Low = Anti-Knockback)
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Center of Gravity"
                      min={0}
                      max={100}
                      value={save.tuning.centerOfGravity}
                      onChange={(e) =>
                        onUpdateTuning({
                          ...save.tuning,
                          centerOfGravity: Number(e.target.value),
                        })
                      }
                      className="w-full spire-slider"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-slate-200 font-medium">Limb Mass</span>
                      <span className="font-mono-tabular text-amber-400">
                        {save.tuning.limbMass}% (Heavy = Force vs Windup)
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Limb Mass"
                      min={0}
                      max={100}
                      value={save.tuning.limbMass}
                      onChange={(e) =>
                        onUpdateTuning({
                          ...save.tuning,
                          limbMass: Number(e.target.value),
                        })
                      }
                      className="w-full spire-slider"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-slate-200 font-medium">Dash Impulse</span>
                      <span className="font-mono-tabular text-amber-400">
                        {save.tuning.dashImpulse}% (Burst vs Parry Window)
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Dash Impulse"
                      min={0}
                      max={100}
                      value={save.tuning.dashImpulse}
                      onChange={(e) =>
                        onUpdateTuning({
                          ...save.tuning,
                          dashImpulse: Number(e.target.value),
                        })
                      }
                      className="w-full spire-slider"
                    />
                  </div>
                </div>
              </div>

              {/* Derived Telemetry Readout */}
              <div className="grid grid-cols-2 gap-2.5 text-xs font-mono-tabular">
                <div className="bg-[#0B0D11] border border-white/10 rounded p-2.5 flex justify-between">
                  <span className="text-slate-400">Move / Dash</span>
                  <span className="text-slate-100">
                    {Math.round(derived.moveSpeed)} / {Math.round(derived.dashSpeed)}
                  </span>
                </div>
                <div className="bg-[#0B0D11] border border-white/10 rounded p-2.5 flex justify-between">
                  <span className="text-slate-400">Strike / Kick Dmg</span>
                  <span className="text-slate-100">
                    {Math.round(derived.strikeDamage)} / {Math.round(derived.kickDamage)}
                  </span>
                </div>
                <div className="bg-[#0B0D11] border border-white/10 rounded p-2.5 flex justify-between">
                  <span className="text-slate-400">Knockback Power</span>
                  <span className="text-amber-400">{derived.knockbackPower.toFixed(2)}x</span>
                </div>
                <div className="bg-[#0B0D11] border border-white/10 rounded p-2.5 flex justify-between">
                  <span className="text-slate-400">Parry Window</span>
                  <span className="text-sky-400">{Math.round(derived.parryWindow * 1000)}ms</span>
                </div>
                <div className="col-span-2 bg-[#0B0D11] border border-white/10 rounded p-2.5 flex justify-between">
                  <span className="text-slate-400">
                    Total Vitality ({equippedArmor.name})
                  </span>
                  <span className="text-emerald-400 font-bold">
                    {derived.maxHp} HP
                    {equippedArmor.bonusHp > 0 ? ` (+${equippedArmor.bonusHp} Armor)` : ''}
                  </span>
                </div>
              </div>

              {/* Weapon / Limb Lineage & Scars */}
              <div className="bg-[#0B0D11] border border-white/10 rounded p-4 space-y-2 text-xs">
                <div className="font-semibold text-slate-200 mb-1">
                  Fighter Lineage & Scars
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>{save.lineage.rightGauntletName}</span>
                  <span className="font-mono-tabular text-amber-400">
                    {save.lineage.rightGauntletKOs} KOs
                  </span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>{save.lineage.leftBootName}</span>
                  <span className="font-mono-tabular text-amber-400">
                    {save.lineage.leftBootKnockdowns} Knockdowns
                  </span>
                </div>
                <div className="flex justify-between text-slate-400 pt-1 border-t border-white/10">
                  <span>Battle Scars · Record (W-L)</span>
                  <span className="font-mono-tabular text-slate-200">
                    {save.lineage.scarsCount} Scars · {save.totalWins}-{save.totalLosses}
                  </span>
                </div>
              </div>
            </div>
          </div>
        ) : activeTab === 'armor' ? (
          <div key="tab-armor" className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-6 animate-spire-panel">
            {/* Left Column: Live Armor Preview & Shatter Inspector */}
            <div className="space-y-4">
              <div className="bg-[#0B0D11] border border-white/10 rounded p-3 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">Armor Plating Preview</span>
                  <span className="font-mono-tabular text-emerald-400 font-bold">
                    {derived.maxHp} Max HP
                  </span>
                </div>
                <canvas
                  ref={previewCanvasRef}
                  data-testid="fighter-preview-canvas"
                  className="w-full h-[190px] rounded border border-white/10 block"
                />
                <div className="grid grid-cols-4 gap-1.5">
                  {PREVIEW_POSES.map((pose) => (
                    <button
                      key={pose.id}
                      type="button"
                      onClick={() => setPreviewPose(pose.id)}
                      className={`py-1 text-[11px] font-mono-tabular rounded border cursor-pointer ${
                        previewPose === pose.id
                          ? 'bg-amber-500/20 border-amber-400 text-amber-300 font-bold'
                          : 'bg-[#131720] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      {pose.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewArmorBroken((prev) => !prev)}
                  className={`w-full py-1.5 text-xs font-mono-tabular rounded border cursor-pointer transition-colors ${
                    previewArmorBroken
                      ? 'bg-rose-500/20 border-rose-400 text-rose-300 font-bold'
                      : 'bg-[#131720] border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  {previewArmorBroken
                    ? 'Showing Shattered State (<= 35% HP)'
                    : 'Preview Shattered Armor State'}
                </button>
              </div>

              {/* Equipped Armor Breakdown */}
              <div className="bg-[#0B0D11] border border-white/10 rounded p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-200">Equipped Armor</span>
                  <span className="font-mono-tabular text-amber-400 font-bold">
                    {equippedArmor.name}
                  </span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Material</span>
                  <span className="text-slate-200">{equippedArmor.material}</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Vitality Boost</span>
                  <span className="font-mono-tabular text-emerald-400 font-bold">
                    +{equippedArmor.bonusHp} HP ({derived.maxHp} Total)
                  </span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Shatter Threshold</span>
                  <span className="font-mono-tabular text-rose-400">
                    {equippedArmor.id === 'none'
                      ? 'None'
                      : `<= ${Math.round(derived.maxHp * 0.35)} HP (35%)`}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 pt-1.5 border-t border-white/10 leading-relaxed">
                  Armor plates visually lock over your torso, shoulders, and shins. Dropping below 35% HP shatters the outer shell mid-fight.
                </p>
              </div>
            </div>

            {/* Right Column: Armor Shop Catalog */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-200">
                  Breakable Body Armor (Different Materials & Bonus HP)
                </h3>
                <span className="text-xs font-mono-tabular text-slate-400">
                  {save.unlockedArmors.length}/{ARMOR_ORDER.length} Unlocked
                </span>
              </div>

              <div className="space-y-2.5">
                {ARMOR_ORDER.map((id) => {
                  const armor = ARMOR_DEFINITIONS[id];
                  const unlocked =
                    armor.cost === 0 || save.unlockedArmors.includes(id);
                  const active = save.armorId === id;
                  const canAfford = save.safeCreds >= armor.cost;

                  return (
                    <div
                      key={id}
                      className={`flex items-stretch rounded border transition-colors ${
                        active
                          ? 'bg-[#19202D] border-amber-500'
                          : 'bg-[#0B0D11] border-white/10 hover:border-white/25'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={!unlocked && !canAfford}
                        onClick={() => onSelectOrUnlockArmor(id)}
                        className="flex-1 min-w-0 text-left p-3.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {/* Dual Material Swatch */}
                            <span
                              className="w-5 h-5 rounded-xs border border-white/30 shrink-0 flex overflow-hidden"
                              aria-hidden="true"
                            >
                              <span
                                className="w-1/2 h-full"
                                style={{ backgroundColor: armor.primaryHex }}
                              />
                              <span
                                className="w-1/2 h-full"
                                style={{ backgroundColor: armor.trimHex }}
                              />
                            </span>
                            <div className="flex flex-wrap items-baseline gap-x-2 min-w-0">
                              <span className="font-display font-bold text-lg text-slate-100">
                                {armor.name}
                              </span>
                              <span className="text-xs font-mono-tabular text-slate-400">
                                · {armor.material}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="text-xs font-mono-tabular font-bold text-emerald-400 whitespace-nowrap">
                              +{armor.bonusHp} HP
                            </span>
                            <span className="text-xs font-mono-tabular font-bold whitespace-nowrap">
                              {active ? (
                                <span className="text-amber-400">EQUIPPED</span>
                              ) : unlocked ? (
                                <span className="text-slate-300">EQUIP</span>
                              ) : (
                                <span className={canAfford ? 'text-emerald-400' : 'text-rose-400'}>
                                  UNLOCK {armor.cost} CREDS
                                </span>
                              )}
                            </span>
                          </div>
                        </div>
                        <p className="text-xs text-slate-400 leading-relaxed pl-7">
                          {armor.description}
                        </p>
                      </button>

                      {armor.cost > 0 && (() => {
                        const inBag = isInGiftCart('armor', id);
                        return (
                          <button
                            type="button"
                            aria-label={`${inBag ? 'Remove' : 'Add'} ${armor.name} (${armor.cost} Creds) gift`}
                            onClick={() =>
                              toggleGiftCartItem({
                                category: 'armor',
                                itemId: id,
                                itemName: armor.name,
                                cost: armor.cost,
                                swatchHex: armor.primaryHex,
                              })
                            }
                            className={`px-3.5 border-l border-white/10 text-xs font-mono-tabular font-bold cursor-pointer shrink-0 flex flex-col items-center justify-center transition-colors ${
                              inBag
                                ? 'bg-sky-500/25 text-sky-200 hover:bg-sky-500/35'
                                : 'bg-[#131720] text-sky-300 hover:bg-sky-500/20'
                            }`}
                          >
                            <span>{inBag ? 'In Bag ✓' : '+ Gift'}</span>
                            <span className="text-[10px] text-slate-300">{armor.cost}</span>
                          </button>
                        );
                      })()}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : activeTab === 'emeralds' ? (() => {
          const unlockedRelics: TacticalRelicId[] = [
            ...(save.unlockedRelics ?? []),
            ...(save.hasInvisibilityCloak && !(save.unlockedRelics ?? []).includes('cloak')
              ? (['cloak'] as TacticalRelicId[])
              : []),
          ];
          const equippedRelicId: TacticalRelicId =
            save.equippedRelic && save.equippedRelic !== 'none'
              ? save.equippedRelic
              : save.cloakEquipped
              ? 'cloak'
              : 'none';
          const equippedRelicDef =
            TACTICAL_RELICS.find((r) => r.id === equippedRelicId) ?? null;

          return (
          <div key="tab-emeralds" className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-6 animate-spire-panel">
            {/* Left Column: Live Emerald Preview & Equipped Relic Status */}
            <div className="space-y-4 lg:sticky lg:top-0 self-start">
              <div className="bg-[#0B0D11] border border-emerald-500/35 rounded p-3 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-emerald-300">Emerald Vault Preview</span>
                  <span
                    data-testid="emerald-balance"
                    className="font-mono-tabular font-bold text-emerald-400"
                  >
                    {save.emeralds} Emeralds ◈
                  </span>
                </div>
                <canvas
                  ref={previewCanvasRef}
                  data-testid="fighter-preview-canvas"
                  className="w-full h-[190px] rounded border border-white/10 block"
                />
                <div className="grid grid-cols-4 gap-1.5">
                  {PREVIEW_POSES.map((pose) => (
                    <button
                      key={pose.id}
                      type="button"
                      onClick={() => setPreviewPose(pose.id)}
                      className={`py-1 text-[11px] font-mono-tabular rounded border cursor-pointer ${
                        previewPose === pose.id
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 font-bold'
                          : 'bg-[#131720] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      {pose.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Earn <strong className="text-emerald-300">Emeralds (◈)</strong> by defeating Spire Stratum Bosses across all {STRATA.length} Strata. Higher strata award huge Emerald bounties!
                </p>
              </div>

              {/* Active Tactical Relic Slot Summary */}
              <div
                data-testid="invisibility-cloak-card"
                className={`rounded border p-4 space-y-2 ${
                  equippedRelicDef
                    ? 'bg-emerald-950/35 border-emerald-400'
                    : 'bg-[#0B0D11] border-emerald-500/35'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-mono-tabular uppercase tracking-wider text-emerald-400 font-bold">
                      Equipped [E] Tactical Relic
                    </div>
                    <h3 className="font-display font-extrabold text-2xl text-slate-100 leading-tight">
                      {equippedRelicDef ? equippedRelicDef.name.toUpperCase() : 'NO RELIC EQUIPPED'}
                    </h3>
                  </div>
                  <span className="text-xs font-mono-tabular font-bold text-emerald-300 whitespace-nowrap">
                    {equippedRelicDef ? equippedRelicDef.shortLabel : '1 / MATCH'}
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {equippedRelicDef
                    ? equippedRelicDef.description
                    : 'Unlock and equip any Tactical Relic from the catalog to activate a high-impact combat power once per match with [E] or the touch button.'}
                </p>
                {equippedRelicDef && (
                  <button
                    type="button"
                    onClick={() => onSelectOrUnlockRelic('none')}
                    className="w-full py-1.5 rounded font-mono-tabular font-bold text-xs bg-[#161B25] hover:bg-[#1E2533] border border-white/15 text-slate-200 cursor-pointer"
                  >
                    Unequip {equippedRelicDef.name}
                  </button>
                )}
              </div>
            </div>

            {/* Right Column: Emerald Vault Catalogs */}
            <div className="space-y-5">
              {/* Apex Tactical Relics ([E] Slot) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-mono-tabular uppercase tracking-wider text-emerald-300 font-semibold">
                    Apex Tactical Relics ([E] Active Slot · {TACTICAL_RELICS.length})
                  </h3>
                  <span className="text-[11px] font-mono-tabular text-slate-400">
                    {unlockedRelics.length}/{TACTICAL_RELICS.length} Owned
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {TACTICAL_RELICS.map((relic) => {
                    const unlocked = unlockedRelics.includes(relic.id);
                    const active = equippedRelicId === relic.id;
                    const canAfford = save.emeralds >= relic.emeraldCost;
                    return (
                      <button
                        key={relic.id}
                        type="button"
                        data-testid={
                          relic.id === 'cloak' ? 'cloak-action-btn' : `relic-btn-${relic.id}`
                        }
                        disabled={!unlocked && !canAfford}
                        onClick={() => onSelectOrUnlockRelic(relic.id)}
                        className={`text-left p-2.5 rounded border cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors ${
                          active
                            ? 'bg-emerald-950/45 border-emerald-400'
                            : 'bg-[#0B0D11] border-white/10 hover:border-emerald-400/45'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: relic.accentHex }}
                            />
                            <span className="text-xs font-semibold text-slate-100 truncate">
                              {relic.name}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono-tabular font-bold shrink-0">
                            {active ? (
                              <span className="text-emerald-400">EQUIPPED</span>
                            ) : unlocked ? (
                              <span className="text-slate-300">EQUIP</span>
                            ) : (
                              <span className={canAfford ? 'text-emerald-400' : 'text-rose-400'}>
                                {relic.emeraldCost} ◈
                              </span>
                            )}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 leading-snug pl-4.5">
                          {relic.description}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Spray-Painted Armor Skins */}
              <div className="space-y-2">
                <h3 className="text-xs font-mono-tabular uppercase tracking-wider text-emerald-300 font-semibold">
                  Spray-Painted Armor Skins ({ARMOR_SKIN_OPTIONS.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {ARMOR_SKIN_OPTIONS.map((skin) => {
                    const key = `armorSkin:${skin.id}`;
                    const unlocked =
                      skin.emeraldCost === 0 ||
                      save.unlockedEmeraldItems.includes(key);
                    const active = (save.appearance.armorSkin ?? 'none') === skin.id;
                    const canAfford = save.emeralds >= skin.emeraldCost;
                    return (
                      <button
                        key={skin.id}
                        type="button"
                        disabled={!unlocked && !canAfford}
                        onClick={() => onSelectOrUnlockEmeraldItem('armorSkin', skin.id)}
                        className={`text-left p-2.5 rounded border cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors ${
                          active
                            ? 'bg-emerald-950/35 border-emerald-400'
                            : 'bg-[#0B0D11] border-white/10 hover:border-emerald-400/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-4 h-4 rounded-xs border border-white/30 shrink-0 flex overflow-hidden">
                              <span className="w-1/2 h-full" style={{ backgroundColor: skin.swatchHex }} />
                              <span className="w-1/2 h-full" style={{ backgroundColor: skin.secondaryHex }} />
                            </span>
                            <span className="text-xs font-semibold text-slate-100 truncate">
                              {skin.name}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono-tabular font-bold shrink-0">
                            {active ? (
                              <span className="text-emerald-400">EQUIPPED</span>
                            ) : unlocked ? (
                              <span className="text-slate-300">EQUIP</span>
                            ) : (
                              <span className={canAfford ? 'text-emerald-400' : 'text-rose-400'}>
                                {skin.emeraldCost} ◈
                              </span>
                            )}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 leading-snug pl-6">
                          {skin.description}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {(
                [
                  {
                    title: 'Hair & Warrior Manes',
                    category: 'hair' as EmeraldItemCategory,
                    items: HAIR_ACCESSORIES,
                    equipped: save.appearance.hairStyle ?? 'none',
                  },
                  {
                    title: 'Face Masks, Shades & Scouters',
                    category: 'face' as EmeraldItemCategory,
                    items: FACE_ACCESSORIES,
                    equipped: save.appearance.faceGear ?? 'none',
                  },
                  {
                    title: 'Back Rigs, Katanas & Seraph Wings',
                    category: 'back' as EmeraldItemCategory,
                    items: EMERALD_BACK_ACCESSORIES,
                    equipped: save.appearance.backGear,
                  },
                  {
                    title: 'Small Companion Pets',
                    category: 'pet' as EmeraldItemCategory,
                    items: PET_ACCESSORIES,
                    equipped: save.appearance.pet ?? 'none',
                  },
                  {
                    title: 'Gauntlet & Strike FX',
                    category: 'weaponFx' as EmeraldItemCategory,
                    items: WEAPON_FX_ACCESSORIES,
                    equipped: save.appearance.weaponFx ?? 'none',
                  },
                ] as const
              ).map((section) => (
                <div key={section.category} className="space-y-2">
                  <h3 className="text-xs font-mono-tabular uppercase tracking-wider text-emerald-300 font-semibold">
                    {section.title} ({section.items.length})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {section.items.map((item) => {
                      const key = `${section.category}:${item.id}`;
                      const unlocked =
                        item.emeraldCost === 0 ||
                        save.unlockedEmeraldItems.includes(key) ||
                        (section.category === 'back' &&
                          save.unlockedAccessories.includes(`back:${item.id}`));
                      const active = section.equipped === item.id;
                      const canAfford = save.emeralds >= item.emeraldCost;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={!unlocked && !canAfford}
                          onClick={() => onSelectOrUnlockEmeraldItem(section.category, item.id)}
                          className={`text-left p-2.5 rounded border cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors ${
                            active
                              ? 'bg-emerald-950/35 border-emerald-400'
                              : 'bg-[#0B0D11] border-white/10 hover:border-emerald-400/40'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-0.5">
                            <span className="text-xs font-semibold text-slate-100 truncate">
                              {item.name}
                            </span>
                            <span className="text-[11px] font-mono-tabular font-bold shrink-0">
                              {active ? (
                                <span className="text-emerald-400">EQUIPPED</span>
                              ) : unlocked ? (
                                <span className="text-slate-300">EQUIP</span>
                              ) : (
                                <span className={canAfford ? 'text-emerald-400' : 'text-rose-400'}>
                                  {item.emeraldCost} ◈
                                </span>
                              )}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 leading-snug">
                            {item.description}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
          );
        })() : (
          <div key="tab-appearance" className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-6 animate-spire-panel">
            {/* Left Column: Live Fighter Preview & Colors */}
            <div className="space-y-4">
              <div className="bg-[#0B0D11] border border-white/10 rounded p-3 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">Live Rig Preview</span>
                  <span className="font-mono-tabular text-slate-400">{save.handle}</span>
                </div>
                <canvas
                  ref={previewCanvasRef}
                  data-testid="fighter-preview-canvas"
                  className="w-full h-[190px] rounded border border-white/10 block"
                />
                <div className="grid grid-cols-4 gap-1.5">
                  {PREVIEW_POSES.map((pose) => (
                    <button
                      key={pose.id}
                      type="button"
                      onClick={() => setPreviewPose(pose.id)}
                      className={`py-1 text-[11px] font-mono-tabular rounded border cursor-pointer ${
                        previewPose === pose.id
                          ? 'bg-amber-500/20 border-amber-400 text-amber-300 font-bold'
                          : 'bg-[#131720] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      {pose.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['side', 'front', 'back'] as const).map((view) => (
                    <button
                      key={view}
                      type="button"
                      onClick={() => setPreviewFacing(view)}
                      className={`py-1 text-[10px] font-mono-tabular uppercase rounded border cursor-pointer ${
                        previewFacing === view
                          ? 'bg-sky-500/20 border-sky-400 text-sky-300 font-bold'
                          : 'bg-[#131720] border-white/10 text-slate-400 hover:border-white/25'
                      }`}
                    >
                      {view} View
                    </button>
                  ))}
                </div>
              </div>

              {/* Chassis Color Unlock & Selector */}
              <div className="bg-[#0B0D11] border border-white/10 rounded p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">Chassis Plating Color</span>
                  <span className="font-mono-tabular text-slate-400 uppercase">
                    {save.appearance.chassisColor}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {CHASSIS_COLOR_PRESETS.map((preset) => {
                    const key = `chassis:${preset.hex.toUpperCase()}`;
                    const unlocked =
                      customChromaUnlocked ||
                      preset.cost === 0 ||
                      save.unlockedColors.some((c) => c.toUpperCase() === key);
                    const active =
                      save.appearance.chassisColor.toLowerCase() === preset.hex.toLowerCase();
                    const canAfford = save.safeCreds >= preset.cost;
                    return (
                      <div
                        key={preset.hex}
                        className={`flex items-stretch rounded border transition-colors ${
                          active
                            ? 'bg-[#19202D] border-amber-500'
                            : 'bg-[#131720] border-white/10 hover:border-white/25'
                        }`}
                      >
                        <button
                          type="button"
                          disabled={!unlocked && !canAfford}
                          aria-label={`Chassis color ${preset.name}`}
                          onClick={() => onSelectOrUnlockColor('chassis', preset.hex)}
                          className="flex-1 min-w-0 flex items-center justify-between gap-1.5 px-2 py-1.5 text-left cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="w-3.5 h-3.5 rounded-xs border border-white/30 shrink-0"
                              style={{ backgroundColor: preset.hex }}
                            />
                            <span className="text-[11px] text-slate-200 truncate">
                              {preset.name}
                            </span>
                          </div>
                          <span className="text-[10px] font-mono-tabular font-bold shrink-0">
                            {active ? (
                              <span className="text-amber-400">ON</span>
                            ) : unlocked ? (
                              <span className="text-slate-400">USE</span>
                            ) : (
                              <span className={canAfford ? 'text-emerald-400' : 'text-rose-400'}>
                                {preset.cost}
                              </span>
                            )}
                          </span>
                        </button>
                        {preset.cost > 0 && (() => {
                          const normHex = preset.hex.toUpperCase();
                          const inBag = isInGiftCart('chassis_color', normHex);
                          return (
                            <button
                              type="button"
                              aria-label={`${inBag ? 'Remove' : 'Add'} chassis color ${preset.name} (${preset.cost} Creds) gift`}
                              onClick={() =>
                                toggleGiftCartItem({
                                  category: 'chassis_color',
                                  itemId: normHex,
                                  itemName: `Chassis: ${preset.name}`,
                                  cost: preset.cost,
                                  swatchHex: normHex,
                                })
                              }
                              className={`px-2 border-l border-white/10 text-[10px] font-mono-tabular font-bold cursor-pointer shrink-0 transition-colors ${
                                inBag
                                  ? 'bg-sky-500/25 text-sky-200 hover:bg-sky-500/35'
                                  : 'bg-[#0B0D11] text-sky-300 hover:bg-sky-500/20'
                              }`}
                            >
                              {inBag ? 'Bag ✓' : '+ Gift'}
                            </button>
                          );
                        })()}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Energy Accent Color Unlock & Selector */}
              <div className="bg-[#0B0D11] border border-white/10 rounded p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">Energy Core & Gear Color</span>
                  <span className="font-mono-tabular text-slate-400 uppercase">
                    {save.appearance.accentColor}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {ACCENT_COLOR_PRESETS.map((preset) => {
                    const key = `accent:${preset.hex.toUpperCase()}`;
                    const unlocked =
                      customChromaUnlocked ||
                      preset.cost === 0 ||
                      save.unlockedColors.some((c) => c.toUpperCase() === key);
                    const active =
                      save.appearance.accentColor.toLowerCase() === preset.hex.toLowerCase();
                    const canAfford = save.safeCreds >= preset.cost;
                    return (
                      <div
                        key={preset.hex}
                        className={`flex items-stretch rounded border transition-colors ${
                          active
                            ? 'bg-[#19202D] border-amber-500'
                            : 'bg-[#131720] border-white/10 hover:border-white/25'
                        }`}
                      >
                        <button
                          type="button"
                          disabled={!unlocked && !canAfford}
                          aria-label={`Accent color ${preset.name}`}
                          onClick={() => onSelectOrUnlockColor('accent', preset.hex)}
                          className="flex-1 min-w-0 flex items-center justify-between gap-1.5 px-2 py-1.5 text-left cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="w-3.5 h-3.5 rounded-xs border border-white/30 shrink-0"
                              style={{ backgroundColor: preset.hex }}
                            />
                            <span className="text-[11px] text-slate-200 truncate">
                              {preset.name}
                            </span>
                          </div>
                          <span className="text-[10px] font-mono-tabular font-bold shrink-0">
                            {active ? (
                              <span className="text-amber-400">ON</span>
                            ) : unlocked ? (
                              <span className="text-slate-400">USE</span>
                            ) : (
                              <span className={canAfford ? 'text-emerald-400' : 'text-rose-400'}>
                                {preset.cost}
                              </span>
                            )}
                          </span>
                        </button>
                        {preset.cost > 0 && (() => {
                          const normHex = preset.hex.toUpperCase();
                          const inBag = isInGiftCart('accent_color', normHex);
                          return (
                            <button
                              type="button"
                              aria-label={`${inBag ? 'Remove' : 'Add'} accent color ${preset.name} (${preset.cost} Creds) gift`}
                              onClick={() =>
                                toggleGiftCartItem({
                                  category: 'accent_color',
                                  itemId: normHex,
                                  itemName: `Energy Core: ${preset.name}`,
                                  cost: preset.cost,
                                  swatchHex: normHex,
                                })
                              }
                              className={`px-2 border-l border-white/10 text-[10px] font-mono-tabular font-bold cursor-pointer shrink-0 transition-colors ${
                                inBag
                                  ? 'bg-sky-500/25 text-sky-200 hover:bg-sky-500/35'
                                  : 'bg-[#0B0D11] text-sky-300 hover:bg-sky-500/20'
                              }`}
                            >
                              {inBag ? 'Bag ✓' : '+ Gift'}
                            </button>
                          );
                        })()}
                      </div>
                    );
                  })}
                </div>

                {/* Custom Chroma Forge Unlock */}
                <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                  {customChromaUnlocked ? (
                    <>
                      <span className="text-[11px] text-emerald-400 font-semibold">
                        Custom Chroma Forge Unlocked
                      </span>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          aria-label="Custom Chassis Color"
                          value={save.appearance.chassisColor}
                          onChange={(e) => onSelectOrUnlockColor('chassis', e.target.value)}
                          className="w-6 h-6 bg-transparent border border-white/20 rounded cursor-pointer"
                        />
                        <input
                          type="color"
                          aria-label="Custom Accent Color"
                          value={save.appearance.accentColor}
                          onChange={(e) => onSelectOrUnlockColor('accent', e.target.value)}
                          className="w-6 h-6 bg-transparent border border-white/20 rounded cursor-pointer"
                        />
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="text-[11px] text-slate-400">
                        Custom Color Spectrum
                      </span>
                      <button
                        type="button"
                        disabled={save.safeCreds < CUSTOM_CHROMA_COST}
                        onClick={onUnlockCustomChroma}
                        className="px-2.5 py-1 bg-[#161B25] hover:bg-[#1E2533] border border-white/15 rounded text-[11px] font-mono-tabular font-bold text-emerald-400 disabled:text-rose-400 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                      >
                        UNLOCK {CUSTOM_CHROMA_COST} CREDS
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Right Column: Body Frame, Custom Skin Studio, Premade Skins, Headgear, Back Gear, Auras */}
            <div className="space-y-5">
              {/* Body Shape Switcher & Custom Skin Studio (>50,000 Creds) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-[#0B0D11] border border-white/10 rounded p-3.5 space-y-2">
                  <div className="text-xs font-mono-tabular uppercase tracking-wider text-slate-300 font-semibold">
                    Body Frame (Change Anytime)
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid="appearance-gender-boy"
                      onClick={() => onChangeGender('boy')}
                      className={`py-2 px-2.5 text-xs font-bold rounded border cursor-pointer ${
                        save.gender === 'boy'
                          ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                          : 'bg-[#131720] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      Boy Shape
                    </button>
                    <button
                      type="button"
                      data-testid="appearance-gender-girl"
                      onClick={() => onChangeGender('girl')}
                      className={`py-2 px-2.5 text-xs font-bold rounded border cursor-pointer ${
                        save.gender === 'girl'
                          ? 'bg-pink-500/20 border-pink-400 text-pink-300'
                          : 'bg-[#131720] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      Girl Shape
                    </button>
                  </div>
                </div>

                {/* Custom Skin Studio CTA (>50,000 Creds) */}
                <div
                  className={`rounded border p-3.5 space-y-2 ${
                    save.customSkinEquipped
                      ? 'bg-[#19202D] border-amber-400'
                      : 'bg-[#0B0D11] border-amber-500/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono-tabular uppercase tracking-wider text-amber-300 font-bold">
                      Custom Skin Studio
                    </span>
                    <span className="text-[11px] font-mono-tabular font-bold text-amber-400">
                      {save.hasCustomSkinStudio
                        ? 'OWNED'
                        : `${CUSTOM_SKIN_STUDIO_COST.toLocaleString()} Creds`}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-snug">
                    Design your own Front, Back &amp; Face + Eyes skin.
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid="open-custom-skin-studio-btn"
                      onClick={onOpenCustomSkinStudio}
                      className="flex-1 py-1.5 px-3 bg-amber-500 hover:bg-amber-400 text-[#0B0D11] text-xs font-bold rounded cursor-pointer whitespace-nowrap"
                    >
                      {save.hasCustomSkinStudio ? 'Edit Custom Skin' : 'Custom Skin Studio'}
                    </button>
                    {save.hasCustomSkinStudio && (
                      <button
                        type="button"
                        onClick={() => onToggleCustomSkin(!save.customSkinEquipped)}
                        className={`px-2.5 py-1.5 text-xs font-mono-tabular font-bold rounded border cursor-pointer ${
                          save.customSkinEquipped
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                            : 'bg-[#131720] border-white/15 text-slate-300'
                        }`}
                      >
                        {save.customSkinEquipped ? 'ON' : 'EQUIP'}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Signature Premade Skins (~30,000 Creds, 6 Skins) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-mono-tabular uppercase tracking-wider text-amber-300 font-semibold">
                    Signature Character Skins (~30,000 Creds · {PREMADE_SKINS.length})
                  </h3>
                  {save.premadeSkin !== 'none' && !save.customSkinEquipped && (
                    <button
                      type="button"
                      onClick={() => onSelectOrUnlockPremadeSkin('none')}
                      className="text-[11px] font-mono-tabular text-slate-400 hover:text-slate-200 underline cursor-pointer"
                    >
                      Unequip Skin
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {PREMADE_SKINS.map((skin) => {
                    const unlocked = (save.unlockedPremadeSkins ?? ['none']).includes(skin.id);
                    const active = !save.customSkinEquipped && save.premadeSkin === skin.id;
                    const canAfford = save.safeCreds >= skin.cost;

                    return (
                      <button
                        key={skin.id}
                        type="button"
                        data-testid={`premade-skin-${skin.id}`}
                        disabled={!unlocked && !canAfford}
                        onClick={() => onSelectOrUnlockPremadeSkin(skin.id)}
                        className={`text-left p-2.5 rounded border cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors ${
                          active
                            ? 'bg-[#19202D] border-amber-400'
                            : 'bg-[#0B0D11] border-white/10 hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-4 h-4 rounded-xs border border-white/30 shrink-0 flex overflow-hidden">
                              <span className="w-1/2 h-full" style={{ backgroundColor: skin.primaryHex }} />
                              <span className="w-1/2 h-full" style={{ backgroundColor: skin.secondaryHex }} />
                            </span>
                            <span className="text-xs font-semibold text-slate-100 truncate">
                              {skin.name}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono-tabular font-bold shrink-0">
                            {active ? (
                              <span className="text-amber-400">EQUIPPED</span>
                            ) : unlocked ? (
                              <span className="text-slate-300">EQUIP</span>
                            ) : (
                              <span className={canAfford ? 'text-emerald-400' : 'text-rose-400'}>
                                {skin.cost.toLocaleString()} Creds
                              </span>
                            )}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 leading-snug pl-6">
                          {skin.description}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {renderAccessorySection(
                'Headgear & Visor Crests',
                'head',
                HEAD_ACCESSORIES,
                save.appearance.headgear
              )}
              {renderAccessorySection(
                'Back Gear & Thrusters',
                'back',
                BACK_ACCESSORIES,
                save.appearance.backGear
              )}
              {renderAccessorySection(
                'Combat Aura',
                'aura',
                AURA_ACCESSORIES,
                save.appearance.aura
              )}
            </div>
          </div>
        )}

        {/* Docked Multi-Item Gift Bag Footer (adds up below as you select items) */}
        {(giftCart.length > 0 || ((activeTab === 'armor' || activeTab === 'appearance') && Boolean(initialGiftRecipientId))) && (
          <div
            data-testid="gift-bag-footer"
            className="px-6 py-3.5 bg-[#0E1118] border-t border-sky-400/35 space-y-2.5 shrink-0"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-xs font-mono-tabular uppercase tracking-wider text-sky-300 font-bold">
                  Gift Bag ({giftCart.length})
                </span>
                {save.friends.length === 0 ? (
                  <button
                    type="button"
                    onClick={onOpenFriends}
                    className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-[#0B0D11] text-[11px] font-bold rounded cursor-pointer"
                  >
                    + Add a Friend to Send Gifts
                  </button>
                ) : (
                  <label className="flex items-center gap-1.5 text-xs text-slate-300">
                    <span>To:</span>
                    <select
                      aria-label="Gift Recipient"
                      value={selectedRecipient?.playerId ?? ''}
                      onChange={(e) => setGiftRecipientId(e.target.value)}
                      className="bg-[#131720] border border-white/15 rounded px-2.5 py-1 text-xs font-mono-tabular text-slate-100 focus:outline-none focus:border-sky-400"
                    >
                      {save.friends.map((friend) => (
                        <option key={friend.playerId} value={friend.playerId}>
                          {friend.handle} ({friend.friendCode})
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>

              <div className="flex items-center gap-3 text-xs font-mono-tabular">
                <span className="text-slate-400">
                  Total:{' '}
                  <strong
                    className={
                      giftTotalCost > save.safeCreds ? 'text-rose-400' : 'text-amber-400'
                    }
                  >
                    {giftTotalCost} Creds
                  </strong>
                  {' · '}Locker: {save.safeCreds} Creds
                </span>

                {giftCart.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setGiftCart([])}
                    className="px-2.5 py-1 bg-[#161B25] hover:bg-[#1E2533] border border-white/15 text-[11px] text-slate-300 rounded cursor-pointer"
                  >
                    Clear
                  </button>
                )}

                <button
                  type="button"
                  data-testid="send-gift-bundle-btn"
                  disabled={
                    !selectedRecipient ||
                    giftCart.length === 0 ||
                    giftSending ||
                    save.safeCreds < giftTotalCost
                  }
                  onClick={handleSendGiftBundle}
                  className="px-4 py-1.5 bg-sky-500 hover:bg-sky-400 disabled:bg-[#1C222E] disabled:text-slate-500 text-[#0B0D11] text-xs font-bold rounded cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  {giftSending
                    ? 'Sending...'
                    : giftCart.length === 0
                    ? 'Select Items Above'
                    : save.safeCreds < giftTotalCost
                    ? `Need ${giftTotalCost - save.safeCreds} More Creds`
                    : `Send ${giftCart.length} Gift${giftCart.length === 1 ? '' : 's'} (${giftTotalCost} Creds)`}
                </button>
              </div>
            </div>

            {giftCart.length > 0 && (
              <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
                {giftCart.map((item) => (
                  <button
                    key={cartItemKey(item.category, item.itemId)}
                    type="button"
                    onClick={() => toggleGiftCartItem(item)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#131720] hover:bg-[#1E2533] border border-sky-400/30 rounded text-[11px] font-mono-tabular text-slate-100 cursor-pointer"
                  >
                    {item.swatchHex && (
                      <span
                        className="w-2.5 h-2.5 rounded-xs border border-white/30"
                        style={{ backgroundColor: item.swatchHex }}
                      />
                    )}
                    <span>{item.itemName}</span>
                    <span className="text-amber-400">{item.cost}</span>
                    <span className="text-slate-400 ml-0.5" aria-label={`Remove ${item.itemName}`}>
                      ×
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
