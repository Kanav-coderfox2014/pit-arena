import React, { useEffect, useRef, useState } from 'react';
import {
  ACCENT_COLOR_PRESETS,
  ARMOR_DEFINITIONS,
  AURA_ACCESSORIES,
  BACK_ACCESSORIES,
  CHASSIS_COLOR_PRESETS,
  CUSTOM_CHROMA_COST,
  HEAD_ACCESSORIES,
  RIG_DEFINITIONS,
} from '../game/constants';
import {
  drawArticulatedFighter,
  type FighterActionKind,
} from '../game/fighterRenderer';
import { computeDerivedRigStats, encodeChallengeDNA } from '../game/rules';
import type {
  ArmorId,
  AuraId,
  BackAccessoryId,
  GiftCategory,
  HeadAccessoryId,
  PhysicsTuning,
  PlayerSaveData,
  RigId,
} from '../game/types';
import { copyTextReliable } from '../utils/clipboard';

interface ArmoryModalProps {
  save: PlayerSaveData;
  onClose: () => void;
  onSelectOrUnlockRig: (rigId: RigId) => void;
  onSelectOrUnlockArmor: (armorId: ArmorId) => void;
  onUpdateTuning: (tuning: PhysicsTuning) => void;
  onUpdateHandle: (handle: string) => void;
  onEquipTrophy: (trophy: string | null) => void;
  onSelectOrUnlockColor: (kind: 'chassis' | 'accent', hex: string) => void;
  onUnlockCustomChroma: () => void;
  onSelectOrUnlockAccessory: (
    category: 'head' | 'back' | 'aura',
    id: HeadAccessoryId | BackAccessoryId | AuraId
  ) => void;
  onGiftItem: (
    toPlayerId: string,
    category: GiftCategory,
    itemId: string,
    cost: number
  ) => Promise<{ ok: boolean; reason?: string }>;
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
];

const PREVIEW_POSES: { id: FighterActionKind; label: string }[] = [
  { id: 'idle', label: 'Idle' },
  { id: 'strike', label: 'Strike' },
  { id: 'kick', label: 'Kick' },
  { id: 'parry', label: 'Parry' },
];

export const ArmoryModal: React.FC<ArmoryModalProps> = ({
  save,
  onClose,
  onSelectOrUnlockRig,
  onSelectOrUnlockArmor,
  onUpdateTuning,
  onUpdateHandle,
  onEquipTrophy,
  onSelectOrUnlockColor,
  onUnlockCustomChroma,
  onSelectOrUnlockAccessory,
  onGiftItem,
  onOpenFriends,
}) => {
  const [activeTab, setActiveTab] = useState<'chassis' | 'armor' | 'appearance'>('chassis');
  const [previewPose, setPreviewPose] = useState<FighterActionKind>('idle');
  const [previewArmorBroken, setPreviewArmorBroken] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [handleInput, setHandleInput] = useState(save.handle);
  const [pendingGift, setPendingGift] = useState<{
    category: GiftCategory;
    itemId: string;
    itemName: string;
    cost: number;
  } | null>(null);
  const [giftSending, setGiftSending] = useState(false);
  const [giftBanner, setGiftBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const customChromaUnlocked = save.unlockedColors.includes('custom:chroma');

  const derived = computeDerivedRigStats(
    save.rigId,
    save.tuning,
    save.currentStratum,
    save.armorId
  );
  const equippedArmor = ARMOR_DEFINITIONS[save.armorId] ?? ARMOR_DEFINITIONS.none;

  useEffect(() => {
    if (activeTab !== 'appearance' && activeTab !== 'armor') return;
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
    previewArmorBroken,
    save.appearance,
    save.armorId,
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

  const handleConfirmGift = async (friendId: string, friendHandle: string) => {
    if (!pendingGift || giftSending) return;
    setGiftSending(true);
    const res = await onGiftItem(
      friendId,
      pendingGift.category,
      pendingGift.itemId,
      pendingGift.cost
    );
    setGiftSending(false);
    if (res.ok) {
      setGiftBanner({
        ok: true,
        text: `Sent ${pendingGift.itemName} to ${friendHandle} (-${pendingGift.cost} Creds)!`,
      });
      setPendingGift(null);
      setTimeout(() => setGiftBanner(null), 3500);
    } else {
      setGiftBanner({
        ok: false,
        text: res.reason ?? 'Could not send gift.',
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
              {item.cost > 0 && (
                <button
                  type="button"
                  disabled={!canAfford}
                  aria-label={`Gift ${item.name} (${item.cost} Creds)`}
                  onClick={() => {
                    setGiftBanner(null);
                    setPendingGift({
                      category,
                      itemId: item.id,
                      itemName: item.name,
                      cost: item.cost,
                    });
                  }}
                  className="px-2.5 border-l border-white/10 bg-[#131720] hover:bg-sky-500/20 text-[11px] font-mono-tabular font-bold text-sky-300 disabled:text-slate-600 disabled:hover:bg-[#131720] cursor-pointer disabled:cursor-not-allowed shrink-0"
                >
                  Gift
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#07090D]/85">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col bg-[#131720] border border-white/15 rounded-md shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 border-b border-white/10">
          <div>
            <div className="text-xs font-mono-tabular text-slate-400">
              Horizontal Progression · Safe Locker: {save.safeCreds} Creds · Cyber Tier {save.lineage.cyberLimbTier}
            </div>
            <h2 className="font-display font-extrabold text-3xl tracking-wide text-slate-100">
              RIG WORKSHOP & CUSTOMIZER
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
            Appearance & Gear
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

        {/* Body */}
        {activeTab === 'chassis' ? (
          <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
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
          <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-6">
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
                        <div className="flex items-center justify-between gap-2 mb-1">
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
                              <span className="font-display font-bold text-xl text-slate-100 whitespace-nowrap">
                                {armor.name}
                              </span>
                              <span className="text-xs font-mono-tabular text-slate-400 truncate">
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

                      {armor.cost > 0 && (
                        <button
                          type="button"
                          disabled={!canAfford}
                          aria-label={`Gift ${armor.name} (${armor.cost} Creds)`}
                          onClick={() => {
                            setGiftBanner(null);
                            setPendingGift({
                              category: 'armor',
                              itemId: id,
                              itemName: armor.name,
                              cost: armor.cost,
                            });
                          }}
                          className="px-3.5 border-l border-white/10 bg-[#131720] hover:bg-sky-500/20 text-xs font-mono-tabular font-bold text-sky-300 disabled:text-slate-600 disabled:hover:bg-[#131720] cursor-pointer disabled:cursor-not-allowed shrink-0 flex flex-col items-center justify-center"
                        >
                          <span>Gift</span>
                          <span className="text-[10px] text-slate-400">{armor.cost}</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-6">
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
              </div>

              {/* Chassis Color Unlock & Selector */}
              <div className="bg-[#0B0D11] border border-white/10 rounded p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">Chassis Plating Color</span>
                  <span className="font-mono-tabular text-slate-400 uppercase">
                    {save.appearance.chassisColor}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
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
                        {preset.cost > 0 && (
                          <button
                            type="button"
                            disabled={!canAfford}
                            aria-label={`Gift chassis color ${preset.name} (${preset.cost} Creds)`}
                            onClick={() => {
                              setGiftBanner(null);
                              setPendingGift({
                                category: 'chassis_color',
                                itemId: preset.hex.toUpperCase(),
                                itemName: `${preset.name} Chassis Paint`,
                                cost: preset.cost,
                              });
                            }}
                            className="px-1.5 border-l border-white/10 bg-[#0B0D11] hover:bg-sky-500/20 text-[10px] font-mono-tabular font-bold text-sky-300 disabled:text-slate-600 cursor-pointer disabled:cursor-not-allowed shrink-0"
                          >
                            Gift
                          </button>
                        )}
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
                <div className="grid grid-cols-2 gap-1.5">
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
                        {preset.cost > 0 && (
                          <button
                            type="button"
                            disabled={!canAfford}
                            aria-label={`Gift accent color ${preset.name} (${preset.cost} Creds)`}
                            onClick={() => {
                              setGiftBanner(null);
                              setPendingGift({
                                category: 'accent_color',
                                itemId: preset.hex.toUpperCase(),
                                itemName: `${preset.name} Energy Core`,
                                cost: preset.cost,
                              });
                            }}
                            className="px-1.5 border-l border-white/10 bg-[#0B0D11] hover:bg-sky-500/20 text-[10px] font-mono-tabular font-bold text-sky-300 disabled:text-slate-600 cursor-pointer disabled:cursor-not-allowed shrink-0"
                          >
                            Gift
                          </button>
                        )}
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

            {/* Right Column: Headgear, Back Gear, and Auras */}
            <div className="space-y-4">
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
      </div>

      {/* Friend Picker Dialog for Gifting */}
      {pendingGift && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#05070B]/85">
          <div className="w-full max-w-md bg-[#131720] border border-sky-400/40 rounded-md p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-mono-tabular text-sky-400 font-bold">
                  SEND GIFT TO FRIEND
                </div>
                <h3 className="font-display font-bold text-2xl text-slate-100">
                  {pendingGift.itemName}
                </h3>
                <div className="text-xs font-mono-tabular text-slate-400">
                  Cost: <span className="text-amber-400 font-bold">{pendingGift.cost} Creds</span> · Your Locker: {save.safeCreds} Creds
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingGift(null)}
                className="px-2.5 py-1 bg-[#1C222E] hover:bg-[#252D3D] border border-white/15 text-xs text-slate-200 rounded cursor-pointer"
              >
                Cancel
              </button>
            </div>

            {save.friends.length === 0 ? (
              <div className="bg-[#0B0D11] border border-white/10 rounded p-4 space-y-3 text-xs text-slate-300">
                <p>You haven&apos;t added any friends yet. Add a friend first to send gifts.</p>
                <button
                  type="button"
                  onClick={() => {
                    setPendingGift(null);
                    onOpenFriends();
                  }}
                  className="w-full py-2 bg-amber-500 hover:bg-amber-400 text-[#0B0D11] font-bold rounded cursor-pointer"
                >
                  Open Friends Roster
                </button>
              </div>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {save.friends.map((friend) => (
                  <button
                    key={friend.playerId}
                    type="button"
                    disabled={giftSending || save.safeCreds < pendingGift.cost}
                    onClick={() => handleConfirmGift(friend.playerId, friend.handle)}
                    className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 bg-[#0B0D11] hover:bg-[#19202D] border border-white/10 hover:border-sky-400/50 rounded text-left cursor-pointer disabled:opacity-50"
                  >
                    <div>
                      <div className="text-sm font-bold text-slate-100">{friend.handle}</div>
                      <div className="text-[11px] font-mono-tabular text-slate-400">
                        {friend.friendCode} · Rank #{friend.spireRank.toLocaleString()}
                      </div>
                    </div>
                    <span className="px-2.5 py-1 bg-sky-500/20 border border-sky-400/40 text-sky-300 text-xs font-bold rounded">
                      {giftSending ? 'Sending...' : 'Send Gift'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
