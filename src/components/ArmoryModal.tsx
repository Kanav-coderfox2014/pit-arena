import React, { useState } from 'react';
import { RIG_DEFINITIONS } from '../game/constants';
import { computeDerivedRigStats, encodeChallengeDNA } from '../game/rules';
import type { PhysicsTuning, PlayerSaveData, RigId } from '../game/types';

interface ArmoryModalProps {
  save: PlayerSaveData;
  onClose: () => void;
  onSelectOrUnlockRig: (rigId: RigId) => void;
  onUpdateTuning: (tuning: PhysicsTuning) => void;
  onUpdateHandle: (handle: string) => void;
  onEquipTrophy: (trophy: string | null) => void;
}

const RIG_ORDER: RigId[] = ['striker', 'juggernaut', 'acrobat', 'duelist'];

export const ArmoryModal: React.FC<ArmoryModalProps> = ({
  save,
  onClose,
  onSelectOrUnlockRig,
  onUpdateTuning,
  onUpdateHandle,
  onEquipTrophy,
}) => {
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [handleInput, setHandleInput] = useState(save.handle);

  const derived = computeDerivedRigStats(
    save.rigId,
    save.tuning,
    save.currentStratum
  );

  const handleCopyChallenge = async () => {
    const dna = encodeChallengeDNA(save);
    const url = `${window.location.origin}${window.location.pathname}?fight=${dna}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2200);
    } catch {
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2200);
    }
  };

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
              RIG WORKSHOP & LINEAGE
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

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left Column: 4 Horizontal Rig Modules */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-200">
                1. Chassis Rig Module (Equal 100 HP)
              </h3>
              <span className="text-xs font-mono-tabular text-slate-400">
                {save.unlockedRigs.length}/4 Unlocked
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
            </div>

            {/* Weapon / Limb Lineage & Scars ("Scars Over Cutscenes") */}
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
      </div>
    </div>
  );
};
