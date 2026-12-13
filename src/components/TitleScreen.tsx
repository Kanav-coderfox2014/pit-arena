import React, { useRef } from 'react';
import { OVERLORD_HANDLE, RIG_DEFINITIONS, STRATA } from '../game/constants';
import { getStratum } from '../game/rules';
import type { PlayerSaveData } from '../game/types';
import { FighterAvatar } from './FighterAvatar';
import { VolumeControl } from './VolumeControl';

export type PhoneModePref = 'auto' | 'on' | 'off';

interface TitleScreenProps {
  save: PlayerSaveData;
  soundMuted: boolean;
  soundVolume: number;
  onlineFriendsCount: number;
  pendingInvitesCount: number;
  phoneModePref: PhoneModePref;
  phoneModeActive: boolean;
  onCyclePhoneMode: () => void;
  onToggleMute: () => void;
  onChangeVolume: (vol: number) => void;
  onStartMatch: () => void;
  onStartLocal2P: () => void;
  onStartTutorial: () => void;
  onOpenQuickMatch: () => void;
  onOpenFriends: () => void;
  onOpenSpire: () => void;
  onOpenArmory: () => void;
  onFightRivalry: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  save,
  soundMuted,
  soundVolume,
  onlineFriendsCount,
  pendingInvitesCount,
  phoneModePref,
  phoneModeActive,
  onCyclePhoneMode,
  onToggleMute,
  onChangeVolume,
  onStartMatch,
  onStartLocal2P,
  onStartTutorial,
  onOpenQuickMatch,
  onOpenFriends,
  onOpenSpire,
  onOpenArmory,
  onFightRivalry,
}) => {
  const scrollRootRef = useRef<HTMLDivElement | null>(null);
  const controlsGuideRef = useRef<HTMLElement | null>(null);

  const stratum = getStratum(save.currentStratum);
  const rig = RIG_DEFINITIONS[save.rigId];
  const hasUnresolvedRivalry =
    save.pendingRivalry !== null && !save.pendingRivalry.resolved;

  const scrollToControls = () => {
    controlsGuideRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const phoneModeLabel =
    phoneModePref === 'auto'
      ? `Phone Mode: Auto (${phoneModeActive ? 'On' : 'Off'})`
      : phoneModePref === 'on'
      ? 'Phone Mode: On'
      : 'Phone Mode: Off';

  return (
    <div
      ref={scrollRootRef}
      data-testid="title-scroll-container"
      className="fixed inset-0 z-10 overflow-y-auto pointer-events-auto scroll-smooth"
    >
      {/* Above-the-Fold Hero Section over Live Exhibition Arena */}
      <section className="min-h-[100dvh] flex flex-col justify-between p-5 md:p-12">
        {/* Top telemetry bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono-tabular text-slate-300/90">
          <div className="flex flex-wrap items-center gap-2">
            <FighterAvatar
              handle={save.handle}
              gender={save.gender}
              armorId={save.armorId}
              appearance={save.appearance}
              premadeSkin={save.premadeSkin}
              customSkin={save.customSkin}
              customSkinEquipped={save.customSkinEquipped}
              cyberTier={save.lineage.cyberLimbTier}
              scarsCount={save.lineage.scarsCount}
              size={30}
            />
            <span className="text-amber-400 font-bold">{save.handle}</span>
            <span aria-hidden="true">·</span>
            <span>Spire Rank #{save.spireRank.toLocaleString()}</span>
            <span aria-hidden="true">·</span>
            <span>{stratum.name}</span>
            <span aria-hidden="true">·</span>
            <span>{save.safeCreds} Safe Creds</span>
            <span aria-hidden="true">·</span>
            <span data-testid="title-emeralds" className="text-emerald-400 font-bold">
              {save.emeralds} Emeralds ◈
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-slate-400">
            <div className="hidden lg:flex items-center gap-2">
              <span>Apex Overlord:</span>
              <span className="text-amber-300 font-bold">{OVERLORD_HANDLE}</span>
              <span aria-hidden="true">·</span>
              <span>Immortal 100 Summit</span>
            </div>

            <button
              type="button"
              data-testid="phone-mode-toggle"
              onClick={onCyclePhoneMode}
              title="Toggle on-screen touch buttons & horizontal mobile arena"
              className={`px-2.5 py-1 rounded border text-[11px] font-mono-tabular font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                phoneModeActive
                  ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                  : 'bg-[#11151E]/90 border-white/15 text-slate-300 hover:border-white/30'
              }`}
            >
              {phoneModeLabel}
            </button>

            <VolumeControl
              volume={soundVolume}
              muted={soundMuted}
              onChangeVolume={onChangeVolume}
              onToggleMute={onToggleMute}
            />
          </div>
        </div>

        {/* Main Asymmetric Left-Third Hero Lockup */}
        <div className="max-w-xl my-auto py-6 animate-spire-panel">
          <svg
            viewBox="0 0 460 118"
            className="w-full max-w-[440px] h-auto mb-4"
            aria-label="Iron Spire"
            role="img"
          >
            <g transform="translate(4, 10)">
              <polygon
                points="28,0 52,44 40,94 16,94 4,44"
                fill="#151A24"
                stroke="#F59E0B"
                strokeWidth="2.5"
              />
              <polygon points="28,12 40,42 28,82 16,42" fill="#F59E0B" />
              <line
                x1="12"
                y1="44"
                x2="44"
                y2="44"
                stroke="#0B0D11"
                strokeWidth="2.5"
              />
            </g>
            <text
              x="74"
              y="64"
              fill="#F8FAFC"
              fontFamily="Barlow Condensed, sans-serif"
              fontWeight="800"
              fontSize="66"
              letterSpacing="2"
            >
              IRON SPIRE
            </text>
            <text
              x="76"
              y="95"
              fill="#94A3B8"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="500"
              fontSize="13"
              letterSpacing="1.5"
            >
              1V1 PHYSICS ARENA · LIVE &amp; RIVAL DUELS
            </text>
          </svg>

          <p className="text-sm md:text-base text-slate-300 leading-relaxed mb-6 max-w-md">
            Climb {STRATA.length} vertical strata from the Rust Pit to the Eternity Apex Pinnacle.
            Tune your cybernetic rig, duel players or friends 1v1, and claim
            your place on the Overlord Throne.
          </p>

          {hasUnresolvedRivalry && save.pendingRivalry && (
            <div className="mb-6 bg-[#131720]/95 border border-rose-500/40 rounded px-4 py-3 flex items-center justify-between gap-4">
              <div className="text-xs text-slate-200 leading-snug">
                <div className="font-semibold text-rose-400 mb-0.5">
                  Unfinished Vendetta
                </div>
                <div>{save.pendingRivalry.summary}</div>
              </div>
              <button
                type="button"
                onClick={onFightRivalry}
                className="shrink-0 px-3 py-1.5 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white rounded transition-colors cursor-pointer whitespace-nowrap"
              >
                Demand Rematch
              </button>
            </div>
          )}

          {/* Primary & Secondary Actions */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                data-start="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onStartMatch();
                }}
                className="px-7 py-3.5 bg-amber-500 hover:bg-amber-400 active:translate-y-px text-[#0B0D11] font-display font-extrabold text-xl tracking-wide rounded transition-all cursor-pointer whitespace-nowrap"
              >
                Enter The Pit
              </button>

              <button
                type="button"
                onClick={onOpenQuickMatch}
                className="px-5 py-3.5 bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-200 font-display font-bold text-xl tracking-wide rounded transition-colors cursor-pointer whitespace-nowrap"
              >
                Online 1v1
              </button>

              <button
                type="button"
                data-testid="title-2p-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onStartLocal2P();
                }}
                className="px-5 py-3.5 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200 font-display font-bold text-xl tracking-wide rounded transition-colors cursor-pointer whitespace-nowrap"
              >
                2 Player
              </button>

              <button
                type="button"
                onClick={onOpenFriends}
                className="px-4 py-3.5 bg-[#161B25]/95 hover:bg-[#1E2533] border border-white/15 text-slate-100 text-sm font-semibold rounded transition-colors cursor-pointer whitespace-nowrap flex items-center gap-2"
              >
                <span>Friends ({save.friends.length})</span>
                {pendingInvitesCount > 0 ? (
                  <span className="px-1.5 py-0.5 bg-amber-500 text-[#0B0D11] text-[10px] font-mono-tabular font-bold rounded-xs">
                    {pendingInvitesCount} INVITE
                  </span>
                ) : onlineFriendsCount > 0 ? (
                  <span className="text-[11px] font-mono-tabular text-emerald-400">
                    · {onlineFriendsCount} Online
                  </span>
                ) : null}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onOpenSpire}
                className="px-4 py-2.5 bg-[#161B25]/95 hover:bg-[#1E2533] border border-white/15 text-slate-200 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap"
              >
                The Spire ({save.currentStratum}/{STRATA.length})
              </button>

              <button
                type="button"
                onClick={onOpenArmory}
                className="px-4 py-2.5 bg-[#161B25]/95 hover:bg-[#1E2533] border border-white/15 text-slate-200 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap"
              >
                Rig: {rig.name}
              </button>

              <button
                type="button"
                data-testid="title-tutorial-btn"
                onClick={onStartTutorial}
                className="px-4 py-2.5 bg-[#161B25]/95 hover:bg-[#1E2533] border border-sky-400/35 text-sky-300 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap"
              >
                AI Tutorial
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Scroll Prompt & Control Summary */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 text-xs text-slate-400 font-mono-tabular">
          <div className="hidden md:block">
            A/D Move · W Jump · S Drop · J Strike · K Kick · L Dash · Space Parry · Esc Pause
          </div>
          <button
            type="button"
            data-testid="scroll-to-controls-btn"
            onClick={scrollToControls}
            className="px-3.5 py-1.5 bg-[#131720]/90 hover:bg-[#1C222E] border border-amber-500/40 text-amber-300 text-xs font-mono-tabular font-semibold rounded cursor-pointer flex items-center gap-2"
          >
            <span>Scroll Down: How to Control &amp; Play</span>
            <span aria-hidden="true">↓</span>
          </button>
        </div>
      </section>

      {/* Below-the-Fold Scrollable Control & Arena Guide */}
      <section
        id="controls-guide"
        ref={controlsGuideRef}
        data-testid="controls-guide"
        className="bg-[#0B0D11]/95 border-t border-white/10 px-5 md:px-12 py-10 md:py-14"
      >
        <div className="max-w-5xl mx-auto space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
            <div>
              <div className="text-[11px] font-mono-tabular uppercase tracking-widest text-amber-400 font-bold">
                Combat Manual
              </div>
              <h2 className="font-display font-extrabold text-3xl md:text-4xl tracking-wide text-slate-100">
                HOW TO CONTROL &amp; FIGHT
              </h2>
            </div>
            <button
              type="button"
              onClick={() => scrollRootRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
              className="px-3 py-1.5 bg-[#161B25] hover:bg-[#1E2533] border border-white/15 text-xs font-mono-tabular text-slate-200 rounded cursor-pointer"
            >
              Back to Top ↑
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Desktop Keyboard & Mouse Controls */}
            <div className="bg-[#131720] border border-white/10 rounded-md p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-2xl text-slate-100">
                  DESKTOP KEYBOARD &amp; MOUSE
                </h3>
                <span className="text-[11px] font-mono-tabular text-amber-400">PC / MAC</span>
              </div>
              <div className="space-y-2 text-xs font-mono-tabular">
                <div className="flex items-center justify-between py-1.5 border-b border-white/5">
                  <span className="text-slate-300">Move Left / Right</span>
                  <span className="text-amber-300 font-bold">A / D or ← / →</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-white/5">
                  <span className="text-slate-300">Jump (Hold for higher leap)</span>
                  <span className="text-amber-300 font-bold">W or ↑</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-white/5">
                  <span className="text-slate-300">Drop Down Through Platform</span>
                  <span className="text-amber-300 font-bold">S or ↓</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-white/5">
                  <span className="text-slate-300">Fast Strike (Light Jab)</span>
                  <span className="text-amber-300 font-bold">J / Z / Left Click</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-white/5">
                  <span className="text-slate-300">Heavy Kick (High Knockback)</span>
                  <span className="text-amber-300 font-bold">K / X / Right Click</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-white/5">
                  <span className="text-slate-300">Kinetic Dash (22 Stamina)</span>
                  <span className="text-amber-300 font-bold">L or Shift</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-white/5">
                  <span className="text-slate-300">Parry Shield (20 Stamina, Stuns Rivals)</span>
                  <span className="text-sky-300 font-bold">Spacebar</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-white/5">
                  <span className="text-slate-300">Tactical Relic (Cloak / Heal / Shield / Nova)</span>
                  <span className="text-emerald-300 font-bold">E Key (Once/Match)</span>
                </div>
                <div className="flex items-center justify-between py-1.5">
                  <span className="text-slate-300">Pause / Restart / Mute</span>
                  <span className="text-slate-200 font-bold">P or Esc / R / M</span>
                </div>
              </div>
            </div>

            {/* Phone Mode Touch & Horizontal Controls */}
            <div className="bg-[#131720] border border-sky-500/30 rounded-md p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-2xl text-slate-100">
                  PHONE MODE (TOUCH &amp; HORIZONTAL)
                </h3>
                <span className="text-[11px] font-mono-tabular text-sky-300">MOBILE</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Phone Mode turns on automatically on phones and touch devices (or toggle{' '}
                <span className="text-sky-300 font-semibold">Phone Mode</span> at the top).
                Matches automatically display in a <span className="text-amber-300 font-semibold">horizontal widescreen arena</span> with dual-thumb buttons:
              </p>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="bg-[#0B0D11] border border-white/10 rounded p-2.5">
                  <div className="font-mono-tabular font-bold text-amber-300 mb-1">
                    LEFT THUMB (MOVE)
                  </div>
                  <ul className="space-y-1 text-slate-300 text-[11px]">
                    <li><strong className="text-slate-100">◄ LEFT / ► RIGHT:</strong> Hold to run</li>
                    <li><strong className="text-slate-100">▲ JUMP:</strong> Tap or hold to leap</li>
                    <li><strong className="text-slate-100">▼ DROP:</strong> Drop off catwalks</li>
                  </ul>
                </div>
                <div className="bg-[#0B0D11] border border-white/10 rounded p-2.5">
                  <div className="font-mono-tabular font-bold text-sky-300 mb-1">
                    RIGHT THUMB (COMBAT)
                  </div>
                  <ul className="space-y-1 text-slate-300 text-[11px]">
                    <li><strong className="text-amber-300">STRIKE:</strong> Fast combo jab</li>
                    <li><strong className="text-rose-300">KICK:</strong> Heavy launcher</li>
                    <li><strong className="text-emerald-300">DASH:</strong> Burst gap-closer</li>
                    <li><strong className="text-sky-300">PARRY:</strong> Counter incoming hits</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>

          {/* 2-Player Same-Screen Duel Controls */}
          <div className="bg-[#131720] border border-emerald-500/30 rounded-md p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display font-bold text-2xl text-slate-100">
                2-PLAYER SAME-SCREEN DUEL
              </h3>
              <span className="text-[11px] font-mono-tabular text-emerald-300 font-semibold">
                1 KEYBOARD · NO STAKES
              </span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Fight a friend head-to-head on one screen using <span className="text-emerald-300 font-semibold">2 Player</span>. All Safe Creds, Emeralds, Rank, and Stats stay unchanged when you return to the Title Screen.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono-tabular">
              <div className="bg-[#0B0D11] border border-amber-500/25 rounded p-3 space-y-1">
                <div className="font-bold text-amber-300 mb-1">PLAYER 1 (LEFT)</div>
                <div className="text-slate-300">Move: <span className="text-slate-100 font-bold">A / D</span> · Jump/Drop: <span className="text-slate-100 font-bold">W / S</span></div>
                <div className="text-slate-300">Strike: <span className="text-amber-300 font-bold">F</span> · Kick: <span className="text-amber-300 font-bold">G</span> · Dash: <span className="text-amber-300 font-bold">H / L-Shift</span></div>
                <div className="text-slate-300">Parry: <span className="text-sky-300 font-bold">Spacebar</span> · Relic: <span className="text-emerald-300 font-bold">E</span></div>
              </div>
              <div className="bg-[#0B0D11] border border-sky-500/25 rounded p-3 space-y-1">
                <div className="font-bold text-sky-300 mb-1">PLAYER 2 (RIGHT)</div>
                <div className="text-slate-300">Move: <span className="text-slate-100 font-bold">← / →</span> · Jump/Drop: <span className="text-slate-100 font-bold">↑ / ↓</span></div>
                <div className="text-slate-300">Strike: <span className="text-amber-300 font-bold">J / ,</span> · Kick: <span className="text-amber-300 font-bold">K / .</span> · Dash: <span className="text-amber-300 font-bold">L / R-Shift</span></div>
                <div className="text-slate-300">Parry: <span className="text-sky-300 font-bold">Enter / /</span> · Relic: <span className="text-emerald-300 font-bold">I / \</span></div>
              </div>
            </div>
          </div>

          {/* Arena & Progression Mechanics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-[#131720] border border-white/10 rounded-md p-4 space-y-1.5">
              <div className="text-xs font-mono-tabular font-bold text-amber-400">
                PORTALS &amp; {STRATA.length} SPIRE STRATA
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Higher Spire strata climb up to 6 vertical floors with glowing Warp Portals. Walk or leap into any portal to teleport across upper catwalks and dodge corners.
              </p>
            </div>
            <div className="bg-[#131720] border border-white/10 rounded-md p-4 space-y-1.5">
              <div className="text-xs font-mono-tabular font-bold text-emerald-400">
                HEAL ORBS &amp; BREAKABLE ARMOR
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Green +22 HP Repair Orbs spawn mid-match on platforms. Armor bought in the Rig Workshop boosts Max HP and visibly shatters when you drop below 35% health.
              </p>
            </div>
            <div className="bg-[#131720] border border-white/10 rounded-md p-4 space-y-1.5">
              <div className="text-xs font-mono-tabular font-bold text-emerald-400">
                BOSS EMERALDS &amp; RELICS
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Defeating Spire Bosses awards Emeralds (◈) for the Emerald Vault: spray-painted armor skins, hair, face masks, pets, and active Tactical Relics (Cloak, Self-Heal, Shield, Overdrive &amp; Nova).
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
