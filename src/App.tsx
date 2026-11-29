import { useCallback, useEffect, useRef, useState } from 'react';
import { ArmoryModal } from './components/ArmoryModal';
import { HudOverlay } from './components/HudOverlay';
import { OutcomeModal } from './components/OutcomeModal';
import { PauseModal } from './components/PauseModal';
import { SpireModal } from './components/SpireModal';
import { TitleScreen } from './components/TitleScreen';
import { arenaAudio } from './game/audio';
import {
  BOSS_CONTRACT_REQUIRED_WINS,
  DEFAULT_SAVE_DATA,
} from './game/constants';
import { ArenaEngine } from './game/engine';
import {
  applyMatchOutcome,
  cashOutPocket,
  decodeChallengeDNA,
  pickStratumOpponent,
  prepareDoubleDown,
  unlockCustomChroma,
  unlockOrEquipAccessory,
  unlockOrEquipColor,
  unlockOrEquipRig,
} from './game/rules';
import type {
  AuraId,
  BackAccessoryId,
  GamePhase,
  HeadAccessoryId,
  HudLiveState,
  MatchResultSnapshot,
  PhysicsTuning,
  PlayerSaveData,
  RigId,
  RivalFighter,
} from './game/types';

const STORAGE_KEY = 'iron_spire_save_v1';

function loadSaveData(): PlayerSaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SAVE_DATA;
    const parsed = JSON.parse(raw) as Partial<PlayerSaveData>;
    return {
      ...DEFAULT_SAVE_DATA,
      ...parsed,
      tuning: { ...DEFAULT_SAVE_DATA.tuning, ...(parsed.tuning ?? {}) },
      appearance: {
        ...DEFAULT_SAVE_DATA.appearance,
        ...(parsed.appearance ?? {}),
      },
      unlockedAccessories: Array.isArray(parsed.unlockedAccessories)
        ? parsed.unlockedAccessories
        : DEFAULT_SAVE_DATA.unlockedAccessories,
      unlockedColors: Array.isArray(parsed.unlockedColors)
        ? parsed.unlockedColors
        : DEFAULT_SAVE_DATA.unlockedColors,
      lineage: { ...DEFAULT_SAVE_DATA.lineage, ...(parsed.lineage ?? {}) },
      heuristic: { ...DEFAULT_SAVE_DATA.heuristic, ...(parsed.heuristic ?? {}) },
    };
  } catch {
    return DEFAULT_SAVE_DATA;
  }
}

const INITIAL_HUD: HudLiveState = {
  playerHp: 100,
  playerMaxHp: 100,
  playerStamina: 100,
  playerParryReady: true,
  opponentHp: 100,
  opponentMaxHp: 100,
  opponentStamina: 100,
  opponentHandle: '@Viper_X',
  opponentTitle: 'Wire Runner',
  opponentIsBoss: false,
  roundTimeRemaining: 75,
  crowdWatching: 48,
  crowdBackingChallengerPct: 52,
  comboCount: 0,
  combatBanner: null,
  isReplayMode: false,
  replayProgress: 0,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ArenaEngine | null>(null);

  const [save, setSave] = useState<PlayerSaveData>(() => loadSaveData());
  const [phase, setPhase] = useState<GamePhase>('title');
  const [hud, setHud] = useState<HudLiveState>(INITIAL_HUD);
  const [lastResult, setLastResult] = useState<MatchResultSnapshot | null>(null);
  const [showSpire, setShowSpire] = useState(false);
  const [showArmory, setShowArmory] = useState(false);
  const [isReplayActive, setIsReplayActive] = useState(false);

  const activeOpponentRef = useRef<RivalFighter>(pickStratumOpponent(save));
  const saveRef = useRef(save);
  const phaseRef = useRef(phase);

  useEffect(() => {
    saveRef.current = save;
    arenaAudio.setMuted(save.soundMuted);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
    } catch {
      // Ignore storage quota errors
    }
  }, [save]);

  useEffect(() => {
    phaseRef.current = phase;
    document.body.dataset.state = phase;
  }, [phase]);

  useEffect(() => {
    engineRef.current?.setSuspendedForModal(showSpire || showArmory);
  }, [showSpire, showArmory]);

  const startFightWithOpponent = useCallback(
    (nextSave: PlayerSaveData, opponent: RivalFighter) => {
      activeOpponentRef.current = opponent;
      setLastResult(null);
      setIsReplayActive(false);
      setShowSpire(false);
      setShowArmory(false);
      setPhase('playing');
      document.body.dataset.state = 'playing';
      engineRef.current?.startMatch(nextSave, opponent);
      canvasRef.current?.focus();
    },
    []
  );

  const handleStartNormalMatch = useCallback(() => {
    const current = saveRef.current;
    const forceBoss = current.bossContractWins >= BOSS_CONTRACT_REQUIRED_WINS;
    const rival = pickStratumOpponent(current, { forceBoss });
    startFightWithOpponent(current, rival);
  }, [startFightWithOpponent]);

  const handlePauseToggle = useCallback(() => {
    if (phaseRef.current === 'playing') {
      setPhase('paused');
      document.body.dataset.state = 'paused';
      engineRef.current?.setPhase('paused');
    } else if (phaseRef.current === 'paused') {
      setPhase('playing');
      document.body.dataset.state = 'playing';
      engineRef.current?.setPhase('playing');
      canvasRef.current?.focus();
    }
  }, []);

  // Mount Canvas & 60fps Engine once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new ArenaEngine(canvas, {
      onHudUpdate: (nextHud) => {
        setHud(nextHud);
      },
      onPauseToggle: () => {
        handlePauseToggle();
      },
      onMatchEnd: (summary) => {
        const opp = activeOpponentRef.current;
        const currSave = saveRef.current;
        const outcome = applyMatchOutcome(currSave, {
          won: summary.won,
          opponent: opp,
          koMethod: summary.koMethod,
          matchHeuristics: summary.matchHeuristics,
        });

        setSave(outcome.nextSave);
        setLastResult({
          won: summary.won,
          isBossMatch: Boolean(opp.isBoss),
          isRivalryMatch: Boolean(
            currSave.pendingRivalry &&
              currSave.pendingRivalry.rivalHandle === opp.handle
          ),
          isFriendChallenge: Boolean(opp.isFriendChallenge),
          opponentHandle: opp.handle,
          opponentTitle: opp.title,
          opponentRig: opp.rigId,
          stratumId: currSave.currentStratum,
          durationSec: summary.durationSec,
          playerHpRemaining: summary.playerHpRemaining,
          playerMaxHp: summary.playerMaxHp,
          damageDealt: summary.damageDealt,
          parriesLanded: summary.parriesLanded,
          koMethod: summary.koMethod,
          pocketBefore: currSave.pocketCreds,
          rewardEarned: outcome.rewardEarned,
          pocketAfter: outcome.nextSave.pocketCreds,
          streakAfter: outcome.nextSave.currentStreak,
          bossContractProgress: outcome.nextSave.bossContractWins,
          bossContractRequired: BOSS_CONTRACT_REQUIRED_WINS,
          ascendedToStratum: outcome.ascendedToStratum,
          trophyWon: outcome.trophyWon,
          trophyLost: outcome.trophyLost,
          cyberTierUpgraded: outcome.cyberTierUpgraded,
        });
        setPhase('gameover');
        document.body.dataset.state = 'gameover';
        engine.setPhase('gameover');
      },
    });

    engineRef.current = engine;
    engine.start();

    // Check URL query params: ?fight=<dna> (1-Click Fight Me URL) or ?autostart=1
    const params = new URLSearchParams(window.location.search);
    const fightParam = params.get('fight');
    const autostart = params.get('autostart') === '1';

    if (fightParam) {
      const friendGhost = decodeChallengeDNA(fightParam);
      if (friendGhost) {
        const syncedSave = {
          ...saveRef.current,
          currentStratum: friendGhost.stratumId,
        };
        setSave(syncedSave);
        startFightWithOpponent(syncedSave, friendGhost);
      }
    } else if (autostart) {
      handleStartNormalMatch();
    } else {
      document.body.dataset.state = 'title';
      engine.initExhibitionDuel(saveRef.current.currentStratum);
    }

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, [handlePauseToggle, handleStartNormalMatch, startFightWithOpponent]);

  // Global keyboard shortcuts for Title start (Enter/Space), Mute [M], Restart [R]
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      if (e.code === 'KeyM' && !e.repeat) {
        setSave((prev) => ({ ...prev, soundMuted: !prev.soundMuted }));
        return;
      }

      if (phaseRef.current === 'playing' && e.code === 'KeyR' && !e.repeat) {
        startFightWithOpponent(saveRef.current, activeOpponentRef.current);
        return;
      }

      if (
        phaseRef.current === 'title' &&
        !showSpire &&
        !showArmory &&
        (e.code === 'Enter' || e.code === 'Space')
      ) {
        e.preventDefault();
        handleStartNormalMatch();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleStartNormalMatch, showArmory, showSpire, startFightWithOpponent]);

  const handleReturnTitle = () => {
    setLastResult(null);
    setIsReplayActive(false);
    setShowSpire(false);
    setShowArmory(false);
    setPhase('title');
    document.body.dataset.state = 'title';
    engineRef.current?.setPhase('title');
    engineRef.current?.initExhibitionDuel(saveRef.current.currentStratum);
  };

  const handleDoubleDown = () => {
    const doubled = prepareDoubleDown(save);
    setSave(doubled);
    const nextRival = pickStratumOpponent(doubled);
    startFightWithOpponent(doubled, nextRival);
  };

  const handleCashOut = () => {
    const cashed = cashOutPocket(save);
    setSave(cashed);
    handleReturnTitle();
  };

  const handleFightBoss = (stratumId?: number) => {
    const targetSave = stratumId ? { ...save, currentStratum: stratumId } : save;
    setSave(targetSave);
    const boss = pickStratumOpponent(targetSave, { forceBoss: true });
    startFightWithOpponent(targetSave, boss);
  };

  const handleFightRivalry = () => {
    if (!save.pendingRivalry) return;
    const rival = pickStratumOpponent(
      { ...save, currentStratum: save.pendingRivalry.stratumId },
      { forceRivalId: save.pendingRivalry.rivalId }
    );
    startFightWithOpponent(save, rival);
  };

  const handleWatchReplay = () => {
    if (engineRef.current?.startSlowMoReplay()) {
      setIsReplayActive(true);
    }
  };

  const handleExitReplay = () => {
    engineRef.current?.stopSlowMoReplay();
    setIsReplayActive(false);
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0B0D11] select-none">
      {/* Isolated Full-Viewport 60fps Canvas */}
      <canvas
        ref={canvasRef}
        data-testid="arena-canvas"
        tabIndex={0}
        className="block w-full h-full outline-none"
      />

      {/* Title Screen Overlay */}
      {phase === 'title' && (
        <TitleScreen
          save={save}
          onStartMatch={handleStartNormalMatch}
          onOpenSpire={() => setShowSpire(true)}
          onOpenArmory={() => setShowArmory(true)}
          onFightRivalry={handleFightRivalry}
        />
      )}

      {/* Active Playing HUD or Slow-Mo Replay Controls */}
      {(phase === 'playing' || isReplayActive) && (
        <HudOverlay
          hud={hud}
          save={save}
          isMuted={save.soundMuted}
          onToggleMute={() =>
            setSave((prev) => ({ ...prev, soundMuted: !prev.soundMuted }))
          }
          onPause={handlePauseToggle}
          onRestart={() =>
            startFightWithOpponent(saveRef.current, activeOpponentRef.current)
          }
          onExitReplay={handleExitReplay}
        />
      )}

      {/* Pause Modal */}
      {phase === 'paused' && !showSpire && !showArmory && (
        <PauseModal
          save={save}
          onResume={handlePauseToggle}
          onRestart={() =>
            startFightWithOpponent(saveRef.current, activeOpponentRef.current)
          }
          onOpenSpire={() => setShowSpire(true)}
          onOpenArmory={() => setShowArmory(true)}
          onReturnTitle={handleReturnTitle}
        />
      )}

      {/* Victory / Defeat Outcome Modal */}
      {phase === 'gameover' && lastResult && !isReplayActive && !showSpire && !showArmory && (
        <OutcomeModal
          result={lastResult}
          save={save}
          onDoubleDown={handleDoubleDown}
          onCashOut={handleCashOut}
          onFightBoss={() => handleFightBoss()}
          onRematch={() => startFightWithOpponent(save, activeOpponentRef.current)}
          onWatchReplay={handleWatchReplay}
          onOpenSpire={() => setShowSpire(true)}
          onOpenArmory={() => setShowArmory(true)}
          onReturnTitle={handleReturnTitle}
        />
      )}

      {/* The Spire Vertical Hierarchy Drawer */}
      {showSpire && (
        <SpireModal
          save={save}
          onClose={() => setShowSpire(false)}
          onSelectStratum={(stratumId) => {
            setSave((prev) => ({ ...prev, currentStratum: stratumId }));
            if (phaseRef.current === 'title') {
              engineRef.current?.initExhibitionDuel(stratumId);
            }
          }}
          onFightStratumRival={(stratumId) => {
            const next = { ...save, currentStratum: stratumId };
            setSave(next);
            const rival = pickStratumOpponent(next);
            startFightWithOpponent(next, rival);
          }}
          onFightBoss={(stratumId) => handleFightBoss(stratumId)}
        />
      )}

      {/* Rig Workshop & Customizer Drawer */}
      {showArmory && (
        <ArmoryModal
          save={save}
          onClose={() => setShowArmory(false)}
          onSelectOrUnlockRig={(rigId: RigId) => {
            const res = unlockOrEquipRig(save, rigId);
            if (res.ok) {
              setSave(res.nextSave);
            }
          }}
          onUpdateTuning={(tuning: PhysicsTuning) => {
            setSave((prev) => ({ ...prev, tuning }));
          }}
          onUpdateHandle={(handle: string) => {
            setSave((prev) => ({ ...prev, handle }));
          }}
          onEquipTrophy={(trophy) => {
            setSave((prev) => ({
              ...prev,
              lineage: { ...prev.lineage, equippedTrophy: trophy },
            }));
          }}
          onSelectOrUnlockColor={(kind, hex) => {
            const res = unlockOrEquipColor(save, kind, hex);
            if (res.ok) {
              setSave(res.nextSave);
              engineRef.current?.updatePlayerAppearance(res.nextSave.appearance);
            }
          }}
          onUnlockCustomChroma={() => {
            const res = unlockCustomChroma(save);
            if (res.ok) {
              setSave(res.nextSave);
            }
          }}
          onSelectOrUnlockAccessory={(
            category: 'head' | 'back' | 'aura',
            id: HeadAccessoryId | BackAccessoryId | AuraId
          ) => {
            const res = unlockOrEquipAccessory(save, category, id);
            if (res.ok) {
              setSave(res.nextSave);
              engineRef.current?.updatePlayerAppearance(res.nextSave.appearance);
            }
          }}
        />
      )}
    </main>
  );
}
