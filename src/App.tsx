import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArmoryModal } from './components/ArmoryModal';
import { CustomSkinModal } from './components/CustomSkinModal';
import { GiftRevealModal } from './components/GiftRevealModal';
import { HudOverlay } from './components/HudOverlay';
import { OnboardingModal } from './components/OnboardingModal';
import { OutcomeModal } from './components/OutcomeModal';
import { PauseModal } from './components/PauseModal';
import { SocialModal } from './components/SocialModal';
import { SpireModal } from './components/SpireModal';
import { TitleScreen, type PhoneModePref } from './components/TitleScreen';
import { TouchControls } from './components/TouchControls';
import { TutorialOverlay } from './components/TutorialOverlay';
import { arenaAudio } from './game/audio';
import {
  BOSS_CONTRACT_REQUIRED_WINS,
  DEFAULT_APPEARANCE,
  DEFAULT_CUSTOM_SKIN,
  DEFAULT_SAVE_DATA,
  MATCHMAKING_WAIT_SECONDS,
  RIG_DEFINITIONS,
  TUTORIAL_STEPS,
} from './game/constants';
import { ArenaEngine } from './game/engine';
import {
  applyMatchOutcome,
  applyReceivedGift,
  calculateGiftCartTotal,
  cashOutPocket,
  completeAccountOnboarding,
  decodeChallengeDNA,
  deductCredsForGift,
  ensurePlayerIdentity,
  equipGiftedItem,
  getStratum,
  isSelfChallengeGhost,
  pickDisguisedOnlineOpponent,
  pickRandomArenaId,
  pickStratumOpponent,
  prepareDoubleDown,
  removeFriendFromSave,
  saveCustomSkinDesign,
  toggleCustomSkinEquipped,
  toggleSavedArena,
  unlockCustomChroma,
  unlockCustomSkinStudio,
  unlockOrEquipAccessory,
  unlockOrEquipArmor,
  unlockOrEquipColor,
  unlockOrEquipEmeraldItem,
  unlockOrEquipPremadeSkin,
  unlockOrEquipRig,
  unlockOrEquipTacticalRelic,
  updatePlayerGender,
  upsertFriend,
  type EmeraldItemCategory,
} from './game/rules';
import type {
  ArmorId,
  AuraId,
  BackAccessoryId,
  CustomSkinDesign,
  FighterGender,
  FriendEntry,
  GamePhase,
  GiftCartItem,
  GiftPayload,
  HeadAccessoryId,
  HudLiveState,
  IncomingDuelInvite,
  MatchResultSnapshot,
  OnlineFighterSnapshot,
  OnlinePlayerSummary,
  PhysicsTuning,
  PlayerSaveData,
  PremadeSkinId,
  RigId,
  RivalFighter,
  TacticalRelicId,
  TutorialActionKey,
} from './game/types';
import { OnlineClient } from './services/onlineClient';

const STORAGE_KEY = 'iron_spire_save_v1';
const PHONE_MODE_KEY = 'iron_spire_phone_mode_v1';

function createFreshSaveData(): PlayerSaveData {
  const withId = ensurePlayerIdentity(DEFAULT_SAVE_DATA);
  return {
    ...withId,
    handle: `SPIRE_${withId.friendCode.slice(-4)}`,
  };
}

function loadPhoneModePref(): PhoneModePref {
  try {
    const val = localStorage.getItem(PHONE_MODE_KEY);
    if (val === 'auto' || val === 'on' || val === 'off') return val;
  } catch {
    // Ignore
  }
  return 'auto';
}

function detectTouchMobileViewport(): {
  width: number;
  height: number;
  isTouchOrNarrow: boolean;
} {
  if (typeof window === 'undefined') {
    return { width: 1280, height: 720, isTouchOrNarrow: false };
  }
  const width = window.innerWidth;
  const height = window.innerHeight;
  const coarse =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const maxTouch = typeof navigator !== 'undefined' ? navigator.maxTouchPoints > 0 : false;
  const isTouchOrNarrow = coarse || maxTouch || Math.min(width, height) <= 680;
  return { width, height, isTouchOrNarrow };
}

function loadSaveData(): PlayerSaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createFreshSaveData();
    const parsed = JSON.parse(raw) as Partial<PlayerSaveData>;
    const merged: PlayerSaveData = {
      ...DEFAULT_SAVE_DATA,
      ...parsed,
      hasCompletedOnboarding:
        typeof parsed.hasCompletedOnboarding === 'boolean'
          ? parsed.hasCompletedOnboarding
          : true,
      tutorialCompleted: Boolean(parsed.tutorialCompleted),
      birthYear:
        typeof parsed.birthYear === 'number' ? parsed.birthYear : null,
      gender: parsed.gender === 'girl' ? 'girl' : 'boy',
      unlockedPremadeSkins: Array.isArray(parsed.unlockedPremadeSkins)
        ? parsed.unlockedPremadeSkins
        : DEFAULT_SAVE_DATA.unlockedPremadeSkins,
      premadeSkin: parsed.premadeSkin ?? 'none',
      hasCustomSkinStudio: Boolean(parsed.hasCustomSkinStudio),
      customSkin: parsed.customSkin
        ? { ...DEFAULT_CUSTOM_SKIN, ...parsed.customSkin }
        : { ...DEFAULT_CUSTOM_SKIN },
      customSkinEquipped: Boolean(parsed.customSkinEquipped),
      tuning: { ...DEFAULT_SAVE_DATA.tuning, ...(parsed.tuning ?? {}) },
      appearance: {
        ...DEFAULT_SAVE_DATA.appearance,
        ...(parsed.appearance ?? {}),
      },
      emeralds:
        typeof parsed.emeralds === 'number'
          ? Math.max(0, Math.round(parsed.emeralds))
          : DEFAULT_SAVE_DATA.emeralds,
      armorId: parsed.armorId ?? DEFAULT_SAVE_DATA.armorId,
      unlockedArmors: Array.isArray(parsed.unlockedArmors)
        ? parsed.unlockedArmors
        : DEFAULT_SAVE_DATA.unlockedArmors,
      unlockedAccessories: Array.isArray(parsed.unlockedAccessories)
        ? parsed.unlockedAccessories
        : DEFAULT_SAVE_DATA.unlockedAccessories,
      unlockedEmeraldItems: Array.isArray(parsed.unlockedEmeraldItems)
        ? parsed.unlockedEmeraldItems
        : DEFAULT_SAVE_DATA.unlockedEmeraldItems,
      unlockedRelics: (() => {
        const list = Array.isArray(parsed.unlockedRelics)
          ? [...parsed.unlockedRelics]
          : [...DEFAULT_SAVE_DATA.unlockedRelics];
        if (parsed.hasInvisibilityCloak && !list.includes('cloak')) {
          list.push('cloak');
        }
        return list;
      })(),
      equippedRelic:
        parsed.equippedRelic && parsed.equippedRelic !== 'none'
          ? parsed.equippedRelic
          : parsed.hasInvisibilityCloak && parsed.cloakEquipped
          ? 'cloak'
          : 'none',
      hasInvisibilityCloak: Boolean(
        parsed.hasInvisibilityCloak ||
          (Array.isArray(parsed.unlockedRelics) && parsed.unlockedRelics.includes('cloak'))
      ),
      cloakEquipped: Boolean(
        parsed.equippedRelic === 'cloak' ||
          (parsed.hasInvisibilityCloak && parsed.cloakEquipped && !parsed.equippedRelic)
      ),
      unlockedColors: Array.isArray(parsed.unlockedColors)
        ? parsed.unlockedColors
        : DEFAULT_SAVE_DATA.unlockedColors,
      savedArenas: Array.isArray(parsed.savedArenas)
        ? parsed.savedArenas
        : DEFAULT_SAVE_DATA.savedArenas,
      friends: Array.isArray(parsed.friends)
        ? parsed.friends
        : DEFAULT_SAVE_DATA.friends,
      soundVolume:
        typeof parsed.soundVolume === 'number'
          ? Math.max(0, Math.min(1, parsed.soundVolume))
          : DEFAULT_SAVE_DATA.soundVolume,
      lineage: { ...DEFAULT_SAVE_DATA.lineage, ...(parsed.lineage ?? {}) },
      heuristic: { ...DEFAULT_SAVE_DATA.heuristic, ...(parsed.heuristic ?? {}) },
    };
    return ensurePlayerIdentity(merged);
  } catch {
    return createFreshSaveData();
  }
}

const INITIAL_HUD: HudLiveState = {
  playerHp: 100,
  playerMaxHp: 100,
  playerStamina: 100,
  playerParryReady: true,
  playerArmorBroken: false,
  playerEquippedRelic: 'none',
  playerRelicUsed: false,
  playerRelicRemaining: 0,
  playerHasCloak: false,
  playerCloakUsed: false,
  playerCloakRemaining: 0,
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
  arenaName: 'The Rust Pit',
  isReplayMode: false,
  replayProgress: 0,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ArenaEngine | null>(null);
  const onlineClientRef = useRef<OnlineClient | null>(null);

  const [save, setSave] = useState<PlayerSaveData>(() => loadSaveData());
  const [phase, setPhase] = useState<GamePhase>('title');
  const [hud, setHud] = useState<HudLiveState>(INITIAL_HUD);
  const [lastResult, setLastResult] = useState<MatchResultSnapshot | null>(null);
  const [showSpire, setShowSpire] = useState(false);
  const [showArmory, setShowArmory] = useState(false);
  const [armoryPreset, setArmoryPreset] = useState<{
    tab: 'chassis' | 'armor' | 'appearance' | 'emeralds';
    giftRecipientId?: string;
  }>({ tab: 'chassis' });
  const [showSocial, setShowSocial] = useState(false);
  const [showCustomSkinStudio, setShowCustomSkinStudio] = useState(false);
  const [socialInitialTab, setSocialInitialTab] = useState<'quickmatch' | 'friends'>(
    'quickmatch'
  );
  const [isReplayActive, setIsReplayActive] = useState(false);

  // Interactive Tutorial & Onboarding State
  const [hasUrlOverride] = useState(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1' || Boolean(params.get('fight'));
  });
  const [isTutorialActive, setIsTutorialActive] = useState(false);
  const [tutorialStepIndex, setTutorialStepIndex] = useState(0);
  const [tutorialCompletedActions, setTutorialCompletedActions] = useState<
    Set<TutorialActionKey>
  >(() => new Set());

  // Online & Social State
  const [isOnlineConnected, setIsOnlineConnected] = useState(false);
  const [onlinePlayers, setOnlinePlayers] = useState<OnlinePlayerSummary[]>([]);
  const [incomingInvites, setIncomingInvites] = useState<IncomingDuelInvite[]>([]);
  const [isSearchingMatch, setIsSearchingMatch] = useState(false);
  const [searchDeadlineMs, setSearchDeadlineMs] = useState<number>(0);
  const [searchSecondsLeft, setSearchSecondsLeft] = useState(MATCHMAKING_WAIT_SECONDS);
  const [socialStatusMsg, setSocialStatusMsg] = useState<string | null>(null);
  const [giftToast, setGiftToast] = useState<string | null>(null);
  const [pendingRevealGifts, setPendingRevealGifts] = useState<GiftPayload[]>([]);
  const seenGiftIdsRef = useRef<Set<string>>(new Set());
  const [phoneModePref, setPhoneModePref] = useState<PhoneModePref>(() =>
    loadPhoneModePref()
  );
  const [viewport, setViewport] = useState(() => detectTouchMobileViewport());

  const activeOpponentRef = useRef<RivalFighter>(pickStratumOpponent(save));
  const activeOnlineMatchRef = useRef<{
    matchId: string;
    opponent: OnlineFighterSnapshot;
    isFriendDuel: boolean;
  } | null>(null);
  const recentBotHandlesRef = useRef<string[]>([]);
  const saveRef = useRef(save);
  const phaseRef = useRef(phase);
  const isTutorialActiveRef = useRef(isTutorialActive);
  const isLocal2PRef = useRef(false);
  const tutorialStepRef = useRef(tutorialStepIndex);

  useEffect(() => {
    isTutorialActiveRef.current = isTutorialActive;
  }, [isTutorialActive]);

  useEffect(() => {
    tutorialStepRef.current = tutorialStepIndex;
  }, [tutorialStepIndex]);

  useEffect(() => {
    saveRef.current = save;
    arenaAudio.setVolume(save.soundVolume);
    arenaAudio.setMuted(save.soundMuted);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
    } catch {
      // Ignore storage quota errors
    }
    onlineClientRef.current?.syncProfile(save);
  }, [save]);

  const handleToggleMute = useCallback(() => {
    setSave((prev) => {
      const nextMuted = !prev.soundMuted;
      return {
        ...prev,
        soundMuted: nextMuted,
        soundVolume: !nextMuted && prev.soundVolume === 0 ? 0.5 : prev.soundVolume,
      };
    });
  }, []);

  const handleChangeVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    setSave((prev) => ({
      ...prev,
      soundVolume: clamped,
      soundMuted: clamped === 0,
    }));
  }, []);

  useEffect(() => {
    phaseRef.current = phase;
    document.body.dataset.state = phase;
  }, [phase]);

  useEffect(() => {
    const onboardingBlocking =
      !save.hasCompletedOnboarding && !hasUrlOverride && phase === 'title';
    const giftRevealBlocking =
      pendingRevealGifts.length > 0 &&
      phase !== 'playing' &&
      save.hasCompletedOnboarding;
    engineRef.current?.setSuspendedForModal(
      ((showSpire ||
        showArmory ||
        showSocial ||
        showCustomSkinStudio ||
        onboardingBlocking ||
        giftRevealBlocking) &&
        !activeOnlineMatchRef.current)
    );
  }, [
    showSpire,
    showArmory,
    showSocial,
    showCustomSkinStudio,
    save.hasCompletedOnboarding,
    hasUrlOverride,
    phase,
    pendingRevealGifts.length,
  ]);

  useEffect(() => {
    const updateViewport = () => setViewport(detectTouchMobileViewport());
    window.addEventListener('resize', updateViewport);
    window.addEventListener('orientationchange', updateViewport);
    return () => {
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('orientationchange', updateViewport);
    };
  }, []);

  const phoneModeActive =
    phoneModePref === 'on' || (phoneModePref === 'auto' && viewport.isTouchOrNarrow);
  const isPortrait = viewport.height > viewport.width;
  const rotateToLandscape =
    phoneModeActive && isPortrait && (phase === 'playing' || phase === 'paused');

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      engineRef.current?.forceResize();
    });
    return () => cancelAnimationFrame(raf);
  }, [rotateToLandscape, viewport.width, viewport.height, phase]);

  const handleCyclePhoneMode = useCallback(() => {
    setPhoneModePref((prev) => {
      const next: PhoneModePref =
        prev === 'auto' ? 'on' : prev === 'on' ? 'off' : 'auto';
      try {
        localStorage.setItem(PHONE_MODE_KEY, next);
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const tryLockMobileLandscape = useCallback(() => {
    if (!phoneModeActive) return;
    try {
      const ori = (
        screen as unknown as {
          orientation?: { lock?: (mode: string) => Promise<void> };
        }
      ).orientation;
      void ori?.lock?.('landscape')?.catch(() => {});
    } catch {
      // Orientation lock unsupported in desktop or non-fullscreen browsers; CSS landscape rotation handles it
    }
  }, [phoneModeActive]);

  const processIncomingGifts = useCallback((gifts: GiftPayload[]) => {
    if (!gifts || gifts.length === 0) return;
    const freshGifts = gifts.filter((g) => !seenGiftIdsRef.current.has(g.id));
    if (freshGifts.length === 0) return;

    for (const g of freshGifts) {
      seenGiftIdsRef.current.add(g.id);
    }

    setSave((prev) => {
      let updated = prev;
      for (const g of freshGifts) {
        updated = applyReceivedGift(updated, g);
      }
      return updated;
    });

    setPendingRevealGifts((prev) => {
      const existingIds = new Set(prev.map((item) => item.id));
      const merged = [...prev];
      for (const g of freshGifts) {
        if (!existingIds.has(g.id)) {
          merged.push(g);
        }
      }
      return merged;
    });

    const latest = freshGifts[freshGifts.length - 1];
    setGiftToast(
      freshGifts.length === 1
        ? `Present waiting from ${latest.fromHandle}: ${latest.itemName}!`
        : `${freshGifts.length} presents waiting from friends!`
    );
    setTimeout(() => setGiftToast(null), 5000);
  }, []);

  const startFightWithOpponent = useCallback(
    (nextSave: PlayerSaveData, opponent: RivalFighter) => {
      activeOnlineMatchRef.current = null;
      activeOpponentRef.current = opponent;
      isLocal2PRef.current = false;
      setIsTutorialActive(false);
      isTutorialActiveRef.current = false;
      setIsSearchingMatch(false);
      setLastResult(null);
      setIsReplayActive(false);
      setShowSpire(false);
      setShowArmory(false);
      setShowSocial(false);
      setShowCustomSkinStudio(false);
      setPhase('playing');
      document.body.dataset.state = 'playing';
      tryLockMobileLandscape();
      engineRef.current?.startMatch(nextSave, opponent);
      canvasRef.current?.focus();
    },
    [tryLockMobileLandscape]
  );

  const handleStartTutorial = useCallback((overrideSave?: PlayerSaveData) => {
    const targetSave = overrideSave ?? saveRef.current;
    activeOnlineMatchRef.current = null;
    isLocal2PRef.current = false;
    setIsSearchingMatch(false);
    setLastResult(null);
    setIsReplayActive(false);
    setShowSpire(false);
    setShowArmory(false);
    setShowSocial(false);
    setShowCustomSkinStudio(false);
    setTutorialStepIndex(0);
    setTutorialCompletedActions(new Set());
    setIsTutorialActive(true);
    isTutorialActiveRef.current = true;
    setPhase('playing');
    document.body.dataset.state = 'playing';
    tryLockMobileLandscape();
    engineRef.current?.startTutorialMatch(targetSave);
    canvasRef.current?.focus();
  }, [tryLockMobileLandscape]);

  const handleCompleteTutorial = useCallback((koTrainer?: boolean) => {
    const alreadyRewarded = saveRef.current.tutorialCompleted;
    setSave((prev) => ({
      ...prev,
      tutorialCompleted: true,
      safeCreds: prev.tutorialCompleted ? prev.safeCreds : prev.safeCreds + 100,
    }));
    setIsTutorialActive(false);
    isTutorialActiveRef.current = false;
    setLastResult(null);
    setPhase('title');
    document.body.dataset.state = 'title';
    engineRef.current?.setPhase('title');
    engineRef.current?.initExhibitionDuel(saveRef.current.currentStratum, saveRef.current.gender);
    arenaAudio.playBell();
    setGiftToast(
      koTrainer
        ? alreadyRewarded
          ? 'Training Drone KO! Ready for the Spire!'
          : 'Training Drone KO! Tutorial Complete (+100 Safe Creds)!'
        : alreadyRewarded
        ? 'Tutorial Complete! Good luck in the Spire!'
        : 'Tutorial Complete! +100 Safe Creds awarded to your Locker!'
    );
    setTimeout(() => setGiftToast(null), 5000);
  }, []);

  const handleSkipTutorial = useCallback(() => {
    setSave((prev) => ({ ...prev, tutorialCompleted: true }));
    setIsTutorialActive(false);
    isTutorialActiveRef.current = false;
    setLastResult(null);
    setPhase('title');
    document.body.dataset.state = 'title';
    engineRef.current?.setPhase('title');
    engineRef.current?.initExhibitionDuel(saveRef.current.currentStratum, saveRef.current.gender);
  }, []);

  const handleCompleteOnboarding = useCallback(
    (input: { handle: string; birthYear: number; gender: FighterGender }) => {
      const res = completeAccountOnboarding(saveRef.current, input);
      if (!res.ok) {
        return { ok: false, reason: res.reason };
      }
      setSave(res.nextSave);
      onlineClientRef.current?.syncProfile(res.nextSave);
      handleStartTutorial(res.nextSave);
      return { ok: true };
    },
    [handleStartTutorial]
  );

  const handleStartNormalMatch = useCallback(() => {
    const current = saveRef.current;
    const forceBoss = current.bossContractWins >= BOSS_CONTRACT_REQUIRED_WINS;
    const rival = pickStratumOpponent(current, { forceBoss });
    startFightWithOpponent(current, rival);
  }, [startFightWithOpponent]);

  const handleStartLocal2P = useCallback(() => {
    activeOnlineMatchRef.current = null;
    isLocal2PRef.current = true;
    setIsTutorialActive(false);
    isTutorialActiveRef.current = false;
    setIsSearchingMatch(false);
    setLastResult(null);
    setIsReplayActive(false);
    setShowSpire(false);
    setShowArmory(false);
    setShowSocial(false);
    setShowCustomSkinStudio(false);
    setPhase('playing');
    document.body.dataset.state = 'playing';
    tryLockMobileLandscape();
    engineRef.current?.startLocal2PMatch(saveRef.current);
    canvasRef.current?.focus();
  }, [tryLockMobileLandscape]);

  const handleStartQuickMatch = useCallback(() => {
    setSocialInitialTab('quickmatch');
    setShowSocial(true);
    setSocialStatusMsg(null);
    setIsSearchingMatch(true);
    setSearchSecondsLeft(MATCHMAKING_WAIT_SECONDS);
    setSearchDeadlineMs(Date.now() + MATCHMAKING_WAIT_SECONDS * 1000);

    if (onlineClientRef.current && isOnlineConnected) {
      onlineClientRef.current.joinMatchmaking(
        saveRef.current.currentStratum,
        recentBotHandlesRef.current
      );
    }
  }, [isOnlineConnected]);

  const handleCancelQuickMatch = useCallback(() => {
    setIsSearchingMatch(false);
    onlineClientRef.current?.leaveMatchmaking();
  }, []);

  // Countdown tick for 10-second matchmaking wait
  useEffect(() => {
    if (!isSearchingMatch) return;
    const interval = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((searchDeadlineMs - Date.now()) / 1000));
      setSearchSecondsLeft(remaining);
      // Fallback safety if offline/disconnected when countdown reaches 0
      if (remaining <= 0 && !isOnlineConnected) {
        const randomArenaId = pickRandomArenaId();
        const opp = pickDisguisedOnlineOpponent(
          randomArenaId,
          [...recentBotHandlesRef.current, saveRef.current.handle]
        );
        recentBotHandlesRef.current = [
          opp.handle,
          ...recentBotHandlesRef.current,
        ].slice(0, 12);
        startFightWithOpponent(saveRef.current, opp);
      }
    }, 250);
    return () => clearInterval(interval);
  }, [isOnlineConnected, isSearchingMatch, searchDeadlineMs, startFightWithOpponent]);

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
      onOnlineInput: (matchId, input) => {
        onlineClientRef.current?.sendCombatInput(matchId, input);
      },
      onTutorialAction: (action) => {
        if (!isTutorialActiveRef.current) return;
        setTutorialCompletedActions((prev) => {
          if (prev.has(action)) return prev;
          const next = new Set(prev);
          next.add(action);
          return next;
        });
        const currStep = TUTORIAL_STEPS[tutorialStepRef.current];
        if (
          currStep &&
          (currStep.actionKey === action ||
            (currStep.actionKey === 'strike' && action === 'kick') ||
            (currStep.actionKey === 'jump' && action === 'drop'))
        ) {
          setTutorialStepIndex((idx) =>
            idx < TUTORIAL_STEPS.length - 1 ? idx + 1 : idx
          );
        }
      },
      onMatchEnd: (summary) => {
        if (isTutorialActiveRef.current) {
          handleCompleteTutorial(summary.won);
          return;
        }
        if (summary.isLocal2P || isLocal2PRef.current) {
          const currSave = saveRef.current;
          const p1App = currSave.appearance ?? DEFAULT_APPEARANCE;
          const p2Accent =
            p1App.accentColor.toUpperCase() === '#38BDF8' ? '#F43F5E' : '#38BDF8';
          const p2Chassis =
            p1App.chassisColor.toUpperCase() === '#475569' ? '#E2E8F0' : '#475569';
          setLastResult({
            won: summary.won,
            winnerHandle: summary.won ? `${currSave.handle} (P1)` : 'PLAYER 2',
            isBossMatch: false,
            isRivalryMatch: false,
            isFriendChallenge: false,
            isOnlineMatch: false,
            isLocal2P: true,
            opponentHandle: 'PLAYER 2',
            opponentTitle: `P2 · ${RIG_DEFINITIONS[currSave.rigId].name}`,
            opponentRig: currSave.rigId,
            opponentArmorId: currSave.armorId ?? 'none',
            opponentGender: currSave.gender ?? 'boy',
            opponentAppearance: {
              ...p1App,
              chassisColor: p2Chassis,
              accentColor: p2Accent,
            },
            opponentCyberTier: currSave.lineage.cyberLimbTier,
            opponentScarsCount: 0,
            stratumId: currSave.currentStratum,
            durationSec: summary.durationSec,
            playerHpRemaining: summary.playerHpRemaining,
            playerMaxHp: summary.playerMaxHp,
            damageDealt: summary.damageDealt,
            parriesLanded: summary.parriesLanded,
            koMethod: summary.koMethod,
            pocketBefore: currSave.pocketCreds,
            rewardEarned: 0,
            emeraldsEarned: 0,
            pocketAfter: currSave.pocketCreds,
            streakAfter: currSave.currentStreak,
            bossContractProgress: currSave.bossContractWins,
            bossContractRequired: BOSS_CONTRACT_REQUIRED_WINS,
            ascendedToStratum: null,
            trophyWon: null,
            trophyLost: null,
            cyberTierUpgraded: false,
          });
          setPhase('gameover');
          document.body.dataset.state = 'gameover';
          engine.setPhase('gameover');
          return;
        }
        const opp = activeOpponentRef.current;
        const currSave = saveRef.current;
        const outcome = applyMatchOutcome(currSave, {
          won: summary.won,
          opponent: opp,
          koMethod: summary.koMethod,
          matchHeuristics: summary.matchHeuristics,
        });

        const isOnline = Boolean(
          activeOnlineMatchRef.current || opp.isOnlineHuman || opp.isDisguisedOnlineBot
        );
        activeOnlineMatchRef.current = null;
        const matchStratumId =
          isOnline || opp.isFriendChallenge ? opp.stratumId : currSave.currentStratum;

        setSave(outcome.nextSave);
        setLastResult({
          won: summary.won,
          winnerHandle: summary.won ? currSave.handle : opp.handle,
          isBossMatch: Boolean(opp.isBoss),
          isRivalryMatch: Boolean(
            currSave.pendingRivalry &&
              currSave.pendingRivalry.rivalHandle === opp.handle
          ),
          isFriendChallenge: Boolean(opp.isFriendChallenge),
          isOnlineMatch: isOnline,
          opponentHandle: opp.handle,
          opponentTitle: opp.title,
          opponentRig: opp.rigId,
          opponentArmorId: opp.armorId ?? 'none',
          opponentGender: opp.gender ?? 'boy',
          opponentPremadeSkin: opp.premadeSkin ?? 'none',
          opponentCustomSkin: opp.customSkin,
          opponentCustomSkinEquipped: Boolean(opp.customSkinEquipped),
          opponentAppearance: opp.appearance,
          opponentCyberTier: opp.cyberLimbTier,
          opponentScarsCount: opp.scarsCount,
          opponentFriendCode: opp.friendCode,
          opponentPlayerId: opp.playerId,
          stratumId: matchStratumId,
          durationSec: summary.durationSec,
          playerHpRemaining: summary.playerHpRemaining,
          playerMaxHp: summary.playerMaxHp,
          damageDealt: summary.damageDealt,
          parriesLanded: summary.parriesLanded,
          koMethod: summary.koMethod,
          pocketBefore: currSave.pocketCreds,
          rewardEarned: outcome.rewardEarned,
          emeraldsEarned: outcome.emeraldsEarned,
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
      if (friendGhost && isSelfChallengeGhost(saveRef.current, friendGhost)) {
        document.body.dataset.state = 'title';
        engine.initExhibitionDuel(saveRef.current.currentStratum, saveRef.current.gender);
        try {
          window.history.replaceState({}, '', window.location.pathname);
        } catch {
          // Ignore
        }
        setGiftToast(
          'That is your own Fight Me link — send it to a friend to challenge your build!'
        );
        setTimeout(() => setGiftToast(null), 5000);
      } else if (friendGhost) {
        const syncedSave = {
          ...saveRef.current,
          currentStratum: friendGhost.stratumId,
        };
        setSave(syncedSave);
        startFightWithOpponent(syncedSave, friendGhost);
      } else {
        document.body.dataset.state = 'title';
        engine.initExhibitionDuel(saveRef.current.currentStratum, saveRef.current.gender);
      }
    } else if (autostart) {
      handleStartNormalMatch();
    } else {
      document.body.dataset.state = 'title';
      engine.initExhibitionDuel(saveRef.current.currentStratum, saveRef.current.gender);
      if (!saveRef.current.hasCompletedOnboarding) {
        engine.setSuspendedForModal(true);
      }
    }

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, [handlePauseToggle, handleStartNormalMatch, startFightWithOpponent]);

  // Mount WebSocket + REST OnlineClient once
  useEffect(() => {
    const client = new OnlineClient(saveRef.current, {
      onConnectionChange: (connected) => {
        setIsOnlineConnected(connected);
      },
      onPresenceList: (players) => {
        setOnlinePlayers(players);
        if (players.length > 0) {
          setSave((prev) => {
            if (prev.friends.length === 0) return prev;
            let changed = false;
            const nextFriends = prev.friends.map((f) => {
              const live =
                players.find((p) => p.playerId === f.playerId) ??
                players.find(
                  (p) =>
                    f.friendCode &&
                    p.friendCode.toUpperCase() === f.friendCode.toUpperCase()
                );
              if (
                live &&
                (live.playerId !== f.playerId ||
                  live.handle !== f.handle ||
                  live.rigId !== f.rigId ||
                  live.armorId !== f.armorId ||
                  live.spireRank !== f.spireRank ||
                  live.gender !== f.gender ||
                  live.premadeSkin !== f.premadeSkin)
              ) {
                changed = true;
                return {
                  ...f,
                  playerId: live.playerId,
                  handle: live.handle,
                  rigId: live.rigId,
                  armorId: live.armorId,
                  spireRank: live.spireRank,
                  gender: live.gender,
                  appearance: live.appearance,
                  premadeSkin: live.premadeSkin,
                  customSkin: live.customSkin,
                  customSkinEquipped: live.customSkinEquipped,
                };
              }
              return f;
            });
            return changed ? { ...prev, friends: nextFriends } : prev;
          });
        }
      },
      onFriendsUpdated: (friends) => {
        setSave((prev) => {
          let next = prev;
          for (const f of friends) {
            next = upsertFriend(next, f);
          }
          return next;
        });
      },
      onGiftsReceived: (gifts) => {
        processIncomingGifts(gifts);
      },
      onInviteReceived: (invite) => {
        setIncomingInvites((prev) => {
          const filtered = prev.filter((i) => i.inviteId !== invite.inviteId);
          return [invite, ...filtered];
        });
      },
      onInviteSent: (toHandle) => {
        setSocialStatusMsg(`1v1 challenge sent to ${toHandle}. Waiting for response...`);
      },
      onInviteDeclined: (fromHandle) => {
        setSocialStatusMsg(`${fromHandle} declined your 1v1 challenge.`);
      },
      onInviteError: (message) => {
        setSocialStatusMsg(message);
      },
      onMatchmakingQueued: (timeoutMs, queuedAt) => {
        setIsSearchingMatch(true);
        const deadline = queuedAt + timeoutMs;
        setSearchDeadlineMs(deadline);
        setSearchSecondsLeft(Math.max(1, Math.ceil((deadline - Date.now()) / 1000)));
      },
      onMatchmakingBotReady: (opponent) => {
        recentBotHandlesRef.current = [
          opponent.handle,
          ...recentBotHandlesRef.current,
        ].slice(0, 12);
        startFightWithOpponent(saveRef.current, opponent);
      },
      onOnlineMatchStart: ({
        matchId,
        stratumId,
        youPlayerId,
        opponent,
        isFriendDuel,
        initialState,
      }) => {
        setIsSearchingMatch(false);
        setSocialStatusMsg(null);
        setIncomingInvites((prev) =>
          prev.filter((i) => i.fromPlayerId !== opponent.playerId)
        );
        activeOnlineMatchRef.current = { matchId, opponent, isFriendDuel };
        isLocal2PRef.current = false;

        const syncedSave =
          saveRef.current.currentStratum !== stratumId
            ? { ...saveRef.current, currentStratum: stratumId }
            : saveRef.current;
        if (syncedSave !== saveRef.current) {
          setSave(syncedSave);
        }

        const rivalProxy: RivalFighter = {
          id: opponent.playerId,
          playerId: opponent.playerId,
          friendCode: opponent.friendCode,
          handle: opponent.handle,
          title: opponent.title,
          stratumId,
          rankPosition: opponent.spireRank,
          rigId: opponent.rigId,
          tuning: { centerOfGravity: 50, limbMass: 50, dashImpulse: 50 },
          heuristic: {
            aggression: 0.5,
            jumpRate: 0.3,
            kickRatio: 0.4,
            parryReflex: 0.3,
            dashFrequency: 0.4,
            matchesSampled: 1,
          },
          cyberLimbTier: opponent.cyberTier,
          scarsCount: opponent.scarsCount,
          trophyHeld: null,
          accentColor: opponent.appearance.accentColor,
          gender: opponent.gender ?? 'boy',
          premadeSkin: opponent.premadeSkin ?? 'none',
          customSkin: opponent.customSkin,
          customSkinEquipped: Boolean(opponent.customSkinEquipped),
          appearance: opponent.appearance,
          armorId: opponent.armorId,
          isOnlineHuman: true,
        };
        activeOpponentRef.current = rivalProxy;

        setLastResult(null);
        setIsReplayActive(false);
        setShowSpire(false);
        setShowArmory(false);
        setShowSocial(false);
        setPhase('playing');
        document.body.dataset.state = 'playing';
        tryLockMobileLandscape();
        engineRef.current?.startOnlineMatch(youPlayerId, initialState);
        canvasRef.current?.focus();
      },
      onOnlineMatchState: (state) => {
        engineRef.current?.applyOnlineSnapshot(state);
      },
      onOnlineMatchEnded: ({
        matchId,
        winnerPlayerId,
        koMethod,
        durationSec,
        fighters,
      }) => {
        if (!activeOnlineMatchRef.current || activeOnlineMatchRef.current.matchId !== matchId) {
          return;
        }
        engineRef.current?.finishOnlineMatch({
          won: winnerPlayerId === saveRef.current.playerId,
          durationSec,
          koMethod,
          fighters,
        });
      },
    });

    onlineClientRef.current = client;
    client.connect();
    void client.syncWithServer(saveRef.current).then((res) => {
      if (!res) return;
      if (res.friends.length > 0) {
        setSave((prev) => {
          let next = prev;
          for (const f of res.friends) {
            next = upsertFriend(next, f);
          }
          return next;
        });
      }
      if (res.pendingGifts.length > 0) {
        processIncomingGifts(res.pendingGifts);
      }
    });

    return () => {
      client.destroy();
      onlineClientRef.current = null;
    };
  }, [processIncomingGifts, startFightWithOpponent]);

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
        if (!activeOnlineMatchRef.current && !isTutorialActiveRef.current) {
          if (isLocal2PRef.current) {
            handleStartLocal2P();
          } else {
            startFightWithOpponent(saveRef.current, activeOpponentRef.current);
          }
        }
        return;
      }

      if (
        phaseRef.current === 'title' &&
        (saveRef.current.hasCompletedOnboarding || hasUrlOverride) &&
        !showSpire &&
        !showArmory &&
        !showSocial &&
        !showCustomSkinStudio &&
        (e.code === 'Enter' || e.code === 'Space')
      ) {
        e.preventDefault();
        handleStartNormalMatch();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleStartLocal2P,
    handleStartNormalMatch,
    hasUrlOverride,
    showArmory,
    showCustomSkinStudio,
    showSocial,
    showSpire,
    startFightWithOpponent,
  ]);

  const handleReturnTitle = () => {
    if (activeOnlineMatchRef.current && phaseRef.current !== 'gameover') {
      onlineClientRef.current?.forfeitMatch(activeOnlineMatchRef.current.matchId);
      activeOnlineMatchRef.current = null;
    }
    isLocal2PRef.current = false;
    setIsTutorialActive(false);
    isTutorialActiveRef.current = false;
    setLastResult(null);
    setIsReplayActive(false);
    setShowSpire(false);
    setShowArmory(false);
    setShowSocial(false);
    setShowCustomSkinStudio(false);
    setPhase('title');
    document.body.dataset.state = 'title';
    engineRef.current?.setPhase('title');
    engineRef.current?.initExhibitionDuel(saveRef.current.currentStratum, saveRef.current.gender);
  };

  const handleDoubleDown = () => {
    const doubled = prepareDoubleDown(save);
    setSave(doubled);
    if (lastResult?.isOnlineMatch) {
      setLastResult(null);
      setPhase('title');
      document.body.dataset.state = 'title';
      engineRef.current?.setPhase('title');
      handleStartQuickMatch();
      return;
    }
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

  const handleAddFriend = useCallback(async (query: string) => {
    const cleanQ = query.trim();
    if (!cleanQ) {
      return { ok: false, reason: 'Enter a valid Friend Code or Callsign.' };
    }

    if (onlineClientRef.current) {
      const res = await onlineClientRef.current.addFriendByQuery(saveRef.current, cleanQ);
      if (res.ok) {
        setSave((prev) => {
          let next = prev;
          if (res.friend) next = upsertFriend(next, res.friend);
          if (res.friends) {
            for (const f of res.friends) {
              next = upsertFriend(next, f);
            }
          }
          return next;
        });
        return { ok: true };
      }
    }

    // Fallback for Quick-Match / Fight Me Ghost opponents not registered on server
    const opp = activeOpponentRef.current;
    const matchesOpponent =
      opp &&
      ((opp.friendCode && opp.friendCode.toUpperCase() === cleanQ.toUpperCase()) ||
        (opp.playerId && opp.playerId === cleanQ) ||
        opp.handle.replace(/^@/, '').toUpperCase() === cleanQ.replace(/^@/, '').toUpperCase());

    if (matchesOpponent && opp.playerId && opp.friendCode) {
      const entry = {
        playerId: opp.playerId,
        friendCode: opp.friendCode,
        handle: opp.handle.replace(/^@/, ''),
        rigId: opp.rigId,
        armorId: opp.armorId ?? ('none' as const),
        spireRank: opp.rankPosition,
        addedAt: Date.now(),
      };
      setSave((prev) => {
        const next = upsertFriend(prev, entry);
        void onlineClientRef.current?.syncWithServer(next);
        return next;
      });
      return { ok: true };
    }

    return { ok: false, reason: 'Player not found. Check their Friend Code or Callsign.' };
  }, []);

  const handleToggleSaveArena = useCallback((stratumId: number) => {
    setSave((prev) => toggleSavedArena(prev, stratumId));
  }, []);

  const handleRemoveFriend = useCallback((friendPlayerId: string) => {
    setSave((prev) => removeFriendFromSave(prev, friendPlayerId));
    void onlineClientRef.current?.removeFriend(saveRef.current.playerId, friendPlayerId);
  }, []);

  const handleChallengeFriend = useCallback(
    (
      target: { playerId: string; friendCode?: string; handle: string },
      stratumId?: number
    ) => {
      if (!onlineClientRef.current) return;
      const arenaLabel = stratumId ? getStratum(stratumId).name : 'Random Arena';
      setSocialStatusMsg(`Sending 1v1 Me invite (${arenaLabel}) to ${target.handle}...`);
      onlineClientRef.current.sendDuelInvite(target, stratumId);
    },
    []
  );

  const handleFightOfflineFriendGhost = useCallback(
    (friend: FriendEntry, stratumId?: number) => {
      const chosenStratum = stratumId ?? pickRandomArenaId();
      const rigDef = RIG_DEFINITIONS[friend.rigId] ?? RIG_DEFINITIONS.striker;
      const cleanHandle = friend.handle.startsWith('@')
        ? friend.handle
        : `@${friend.handle}`;
      const ghost: RivalFighter = {
        id: `friend-ghost-${friend.playerId}`,
        playerId: friend.playerId,
        friendCode: friend.friendCode,
        handle: cleanHandle,
        title: `${rigDef.name} (Friend Ghost)`,
        stratumId: chosenStratum,
        rankPosition: friend.spireRank,
        rigId: friend.rigId,
        armorId: friend.armorId,
        tuning: { centerOfGravity: 50, limbMass: 50, dashImpulse: 50 },
        heuristic: {
          aggression: 0.68,
          jumpRate: 0.45,
          kickRatio: 0.45,
          parryReflex: 0.42,
          dashFrequency: 0.52,
          matchesSampled: 10,
        },
        cyberLimbTier: 1,
        scarsCount: 2,
        trophyHeld: null,
        accentColor: friend.appearance?.accentColor ?? rigDef.accentHex,
        gender: friend.gender ?? 'boy',
        premadeSkin: friend.premadeSkin ?? 'none',
        customSkin: friend.customSkin,
        customSkinEquipped: Boolean(friend.customSkinEquipped),
        appearance: friend.appearance ?? {
          ...DEFAULT_APPEARANCE,
          accentColor: rigDef.accentHex,
        },
        isFriendChallenge: true,
      };
      const nextSave =
        saveRef.current.currentStratum !== chosenStratum
          ? { ...saveRef.current, currentStratum: chosenStratum }
          : saveRef.current;
      if (nextSave !== saveRef.current) {
        setSave(nextSave);
      }
      startFightWithOpponent(nextSave, ghost);
    },
    [startFightWithOpponent]
  );

  const handleRespondInvite = useCallback((inviteId: string, accepted: boolean) => {
    setIncomingInvites((prev) => prev.filter((i) => i.inviteId !== inviteId));
    onlineClientRef.current?.respondToInvite(inviteId, accepted);
  }, []);

  const handleGiftBundle = useCallback(
    async (
      toPlayerId: string,
      items: GiftCartItem[]
    ): Promise<{ ok: boolean; sentCount?: number; reason?: string }> => {
      if (!onlineClientRef.current) {
        return { ok: false, reason: 'Server offline.' };
      }
      const { totalCost, validItems } = calculateGiftCartTotal(items);
      if (validItems.length === 0 || totalCost <= 0) {
        return { ok: false, reason: 'Select at least one valid item to gift.' };
      }
      const deduct = deductCredsForGift(saveRef.current, totalCost);
      if (!deduct.ok) {
        return { ok: false, reason: deduct.reason };
      }
      setSave(deduct.nextSave);
      const res = await onlineClientRef.current.sendGiftBatch({
        save: deduct.nextSave,
        toPlayerId,
        items: validItems.map(({ category, itemId }) => ({ category, itemId })),
      });
      if (!res.ok) {
        setSave((prev) => ({ ...prev, safeCreds: prev.safeCreds + totalCost }));
        return { ok: false, reason: res.reason ?? 'Could not deliver gift bundle.' };
      }
      return { ok: true, sentCount: res.gifts?.length ?? validItems.length };
    },
    []
  );

  const handleUnwrapGifts = useCallback(() => {
    arenaAudio.playHeal();
    const ids = pendingRevealGifts.map((g) => g.id);
    if (ids.length > 0) {
      void onlineClientRef.current?.ackGifts(saveRef.current.playerId, ids);
    }
  }, [pendingRevealGifts]);

  const handleEquipGiftedItem = useCallback((gift: GiftPayload) => {
    setSave((prev) => {
      const next = equipGiftedItem(prev, gift);
      engineRef.current?.updatePlayerArmor(next.armorId);
      engineRef.current?.updatePlayerAppearance(next.appearance);
      return next;
    });
  }, []);

  const onlineFriendsCount = useMemo(() => {
    const onlineIds = new Set(onlinePlayers.map((p) => p.playerId));
    const onlineCodes = new Set(
      onlinePlayers.map((p) => p.friendCode.toUpperCase()).filter(Boolean)
    );
    const onlineHandles = new Set(
      onlinePlayers.map((p) => p.handle.replace(/^@/, '').toUpperCase()).filter(Boolean)
    );
    return save.friends.filter(
      (f) =>
        onlineIds.has(f.playerId) ||
        onlineCodes.has(f.friendCode.toUpperCase()) ||
        onlineHandles.has(f.handle.replace(/^@/, '').toUpperCase())
    ).length;
  }, [onlinePlayers, save.friends]);

  const mainStageClass = rotateToLandscape
    ? 'fixed top-0 left-full w-[100dvh] h-[100dvw] origin-top-left rotate-90 overflow-hidden bg-[#0B0D11] select-none'
    : 'relative w-[100dvw] h-[100dvh] overflow-hidden bg-[#0B0D11] select-none';

  return (
    <main data-landscape-rotated={rotateToLandscape ? 'true' : 'false'} className={mainStageClass}>
      {/* Isolated Full-Viewport 60fps Canvas */}
      <canvas
        ref={canvasRef}
        data-testid="arena-canvas"
        tabIndex={0}
        className="block w-full h-full outline-none"
      />

      {/* Gift Toast Notification */}
      {giftToast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-[#131720] border border-emerald-400/60 text-emerald-300 px-4 py-2.5 rounded shadow-2xl text-xs font-mono-tabular font-semibold">
          {giftToast}
        </div>
      )}

      {/* Floating Incoming 1v1 Challenge Notification (when Social modal is closed) */}
      {incomingInvites.length > 0 && !showSocial && (!activeOnlineMatchRef.current || phase !== 'playing') && (
        <div className="fixed bottom-6 right-6 z-40 w-full max-w-sm bg-[#131720] border border-amber-500/60 rounded-md p-4 shadow-2xl space-y-2.5">
          <div className="text-[11px] font-mono-tabular text-amber-400 font-bold">
            1V1 ME CHALLENGE RECEIVED
          </div>
          <div className="text-sm font-semibold text-slate-100">
            {incomingInvites[0].fromHandle} ({incomingInvites[0].fromFriendCode}) wants a live 1v1 match!
          </div>
          <div className="text-xs font-mono-tabular text-sky-300">
            Arena:{' '}
            {incomingInvites[0].stratumName ||
              getStratum(incomingInvites[0].stratumId ?? incomingInvites[0].fromStratumId).name}
          </div>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => handleRespondInvite(incomingInvites[0].inviteId, true)}
              className="flex-1 py-1.5 bg-amber-500 hover:bg-amber-400 text-[#0B0D11] text-xs font-bold rounded cursor-pointer"
            >
              Accept 1v1
            </button>
            <button
              type="button"
              onClick={() => handleRespondInvite(incomingInvites[0].inviteId, false)}
              className="px-3 py-1.5 bg-[#1C222E] hover:bg-[#252D3D] border border-white/15 text-xs text-slate-300 rounded cursor-pointer"
            >
              Decline
            </button>
          </div>
        </div>
      )}

      {/* Title Screen Overlay */}
      {phase === 'title' && (
        <TitleScreen
          save={save}
          soundMuted={save.soundMuted}
          soundVolume={save.soundVolume}
          onlineFriendsCount={onlineFriendsCount}
          pendingInvitesCount={incomingInvites.length}
          phoneModePref={phoneModePref}
          phoneModeActive={phoneModeActive}
          onCyclePhoneMode={handleCyclePhoneMode}
          onToggleMute={handleToggleMute}
          onChangeVolume={handleChangeVolume}
          onStartMatch={handleStartNormalMatch}
          onStartLocal2P={handleStartLocal2P}
          onStartTutorial={() => handleStartTutorial()}
          onOpenQuickMatch={() => {
            setSocialInitialTab('quickmatch');
            setShowSocial(true);
          }}
          onOpenFriends={() => {
            setSocialInitialTab('friends');
            setShowSocial(true);
          }}
          onOpenSpire={() => setShowSpire(true)}
          onOpenArmory={() => {
            setArmoryPreset({ tab: 'chassis' });
            setShowArmory(true);
          }}
          onFightRivalry={handleFightRivalry}
        />
      )}

      {/* Active Playing HUD or Slow-Mo Replay Controls */}
      {(phase === 'playing' || isReplayActive) && (
        <HudOverlay
          hud={hud}
          save={save}
          isMuted={save.soundMuted}
          soundVolume={save.soundVolume}
          touchControlsActive={phoneModeActive && phase === 'playing' && !isReplayActive}
          onToggleMute={handleToggleMute}
          onChangeVolume={handleChangeVolume}
          onPause={handlePauseToggle}
          onRestart={() => {
            if (isTutorialActive) {
              handleStartTutorial();
            } else if (isLocal2PRef.current || hud.isLocal2P) {
              handleStartLocal2P();
            } else if (activeOnlineMatchRef.current) {
              handleReturnTitle();
            } else {
              startFightWithOpponent(saveRef.current, activeOpponentRef.current);
            }
          }}
          onOpenFriends={() => {
            setSocialInitialTab('friends');
            setShowSocial(true);
          }}
          onTriggerCloak={() => {
            engineRef.current?.triggerVirtualAction('cloak');
          }}
          onExitReplay={handleExitReplay}
        />
      )}

      {/* Interactive AI Coach Overlay during Tutorial */}
      {phase === 'playing' &&
        isTutorialActive &&
        !isReplayActive &&
        !showSpire &&
        !showArmory &&
        !showSocial &&
        !showCustomSkinStudio && (
          <TutorialOverlay
            stepIndex={tutorialStepIndex}
            completedActions={tutorialCompletedActions}
            touchControlsActive={phoneModeActive}
            onSelectStep={(idx) => setTutorialStepIndex(idx)}
            onCompleteTutorial={() => handleCompleteTutorial(false)}
            onSkipTutorial={handleSkipTutorial}
          />
        )}

      {/* Phone Mode Dual-Thumb On-Screen Touch Controls */}
      {phase === 'playing' &&
        phoneModeActive &&
        !isReplayActive &&
        !showSpire &&
        !showArmory &&
        !showSocial &&
        !showCustomSkinStudio && (
          <TouchControls
            parryReady={hud.playerParryReady}
            equippedRelic={hud.playerEquippedRelic}
            relicUsed={hud.playerRelicUsed}
            relicRemaining={hud.playerRelicRemaining}
            hasCloak={hud.playerHasCloak}
            cloakUsed={hud.playerCloakUsed}
            cloakRemaining={hud.playerCloakRemaining}
            onHoldChange={(ctrl, active) => {
              engineRef.current?.setVirtualHold(ctrl, active);
            }}
            onTriggerAction={(action) => {
              engineRef.current?.triggerVirtualAction(action);
            }}
          />
        )}

      {/* Pause Modal */}
      {phase === 'paused' && !showSpire && !showArmory && !showSocial && !showCustomSkinStudio && (
        <PauseModal
          save={save}
          isLocal2P={Boolean(hud.isLocal2P || isLocal2PRef.current)}
          phoneModePref={phoneModePref}
          phoneModeActive={phoneModeActive}
          onCyclePhoneMode={handleCyclePhoneMode}
          onResume={handlePauseToggle}
          onRestart={() => {
            if (isTutorialActive) {
              handleStartTutorial();
            } else if (isLocal2PRef.current || hud.isLocal2P) {
              handleStartLocal2P();
            } else if (activeOnlineMatchRef.current) {
              handleReturnTitle();
            } else {
              startFightWithOpponent(saveRef.current, activeOpponentRef.current);
            }
          }}
          onOpenSpire={() => setShowSpire(true)}
          onOpenArmory={() => {
            setArmoryPreset({ tab: 'chassis' });
            setShowArmory(true);
          }}
          onOpenFriends={() => {
            setSocialInitialTab('friends');
            setShowSocial(true);
          }}
          onStartTutorial={() => handleStartTutorial()}
          onReturnTitle={handleReturnTitle}
        />
      )}

      {/* Victory / Defeat Outcome Modal */}
      {phase === 'gameover' &&
        lastResult &&
        !isReplayActive &&
        !showSpire &&
        !showArmory &&
        !showSocial && (
          <OutcomeModal
            result={lastResult}
            save={save}
            onDoubleDown={handleDoubleDown}
            onCashOut={handleCashOut}
            onFightBoss={() => handleFightBoss()}
            onRematch={() => {
              if (lastResult.isLocal2P) {
                handleStartLocal2P();
              } else if (lastResult.isOnlineMatch) {
                handleStartQuickMatch();
              } else {
                startFightWithOpponent(save, activeOpponentRef.current);
              }
            }}
            onWatchReplay={handleWatchReplay}
            onOpenSpire={() => setShowSpire(true)}
            onOpenArmory={() => {
              setArmoryPreset({ tab: 'chassis' });
              setShowArmory(true);
            }}
            onOpenFriends={() => {
              setSocialInitialTab('friends');
              setShowSocial(true);
            }}
            onToggleSaveArena={handleToggleSaveArena}
            onReturnTitle={handleReturnTitle}
            onAddOpponentFriend={handleAddFriend}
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
              engineRef.current?.initExhibitionDuel(stratumId, saveRef.current.gender);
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

      {/* Online 1v1 & Friends Drawer */}
      {showSocial && (
        <SocialModal
          initialTab={socialInitialTab}
          save={save}
          isConnected={isOnlineConnected}
          isMatchActive={phase === 'playing' || phase === 'paused'}
          onlinePlayers={onlinePlayers}
          isSearchingMatch={isSearchingMatch}
          searchSecondsLeft={searchSecondsLeft}
          incomingInvites={incomingInvites}
          statusMessage={socialStatusMsg}
          onClose={() => {
            if (isSearchingMatch) {
              handleCancelQuickMatch();
            }
            setShowSocial(false);
          }}
          onStartQuickMatch={handleStartQuickMatch}
          onCancelQuickMatch={handleCancelQuickMatch}
          onAddFriend={handleAddFriend}
          onRemoveFriend={handleRemoveFriend}
          onChallengeFriend={handleChallengeFriend}
          onFightOfflineFriendGhost={handleFightOfflineFriendGhost}
          onRespondInvite={handleRespondInvite}
          onOpenArmoryForGift={(friendPlayerId) => {
            setShowSocial(false);
            setArmoryPreset({ tab: 'armor', giftRecipientId: friendPlayerId });
            setShowArmory(true);
          }}
          onLaunchFightUrl={(ghost) => {
            startFightWithOpponent(saveRef.current, ghost);
          }}
        />
      )}

      {/* Rig Workshop & Customizer Drawer */}
      {showArmory && (
        <ArmoryModal
          save={save}
          initialTab={armoryPreset.tab}
          initialGiftRecipientId={armoryPreset.giftRecipientId}
          onClose={() => setShowArmory(false)}
          onSelectOrUnlockRig={(rigId: RigId) => {
            const res = unlockOrEquipRig(saveRef.current, rigId);
            if (res.ok) {
              setSave(res.nextSave);
            }
          }}
          onSelectOrUnlockArmor={(armorId: ArmorId) => {
            const res = unlockOrEquipArmor(saveRef.current, armorId);
            if (res.ok) {
              setSave(res.nextSave);
              engineRef.current?.updatePlayerArmor(res.nextSave.armorId);
            }
          }}
          onUpdateTuning={(tuning: PhysicsTuning) => {
            setSave((prev) => ({ ...prev, tuning }));
          }}
          onUpdateHandle={(handle: string) => {
            setSave((prev) => ({ ...prev, handle }));
          }}
          onChangeGender={(gender: FighterGender) => {
            const next = updatePlayerGender(saveRef.current, gender);
            saveRef.current = next;
            setSave(next);
            engineRef.current?.updatePlayerSkinProfile({
              gender: next.gender,
              premadeSkin: next.premadeSkin,
              customSkin: next.customSkin,
              customSkinEquipped: next.customSkinEquipped,
            });
          }}
          onEquipTrophy={(trophy) => {
            setSave((prev) => ({
              ...prev,
              lineage: { ...prev.lineage, equippedTrophy: trophy },
            }));
          }}
          onSelectOrUnlockColor={(kind, hex) => {
            const res = unlockOrEquipColor(saveRef.current, kind, hex);
            if (res.ok) {
              setSave(res.nextSave);
              engineRef.current?.updatePlayerAppearance(res.nextSave.appearance);
            }
          }}
          onUnlockCustomChroma={() => {
            const res = unlockCustomChroma(saveRef.current);
            if (res.ok) {
              setSave(res.nextSave);
            }
          }}
          onSelectOrUnlockAccessory={(
            category: 'head' | 'back' | 'aura',
            id: HeadAccessoryId | BackAccessoryId | AuraId
          ) => {
            const res = unlockOrEquipAccessory(saveRef.current, category, id);
            if (res.ok) {
              setSave(res.nextSave);
              engineRef.current?.updatePlayerAppearance(res.nextSave.appearance);
            }
          }}
          onSelectOrUnlockEmeraldItem={(
            category: EmeraldItemCategory,
            id: string
          ) => {
            const res = unlockOrEquipEmeraldItem(saveRef.current, category, id);
            if (res.ok) {
              setSave(res.nextSave);
              engineRef.current?.updatePlayerAppearance(res.nextSave.appearance);
            }
          }}
          onSelectOrUnlockRelic={(relicId: TacticalRelicId) => {
            const res = unlockOrEquipTacticalRelic(saveRef.current, relicId);
            if (res.ok) {
              setSave(res.nextSave);
              engineRef.current?.updatePlayerRelic(res.nextSave.equippedRelic);
            }
          }}
          onSelectOrUnlockPremadeSkin={(skinId: PremadeSkinId) => {
            const res = unlockOrEquipPremadeSkin(saveRef.current, skinId);
            if (res.ok) {
              saveRef.current = res.nextSave;
              setSave(res.nextSave);
              engineRef.current?.updatePlayerSkinProfile({
                gender: res.nextSave.gender,
                premadeSkin: res.nextSave.premadeSkin,
                customSkin: res.nextSave.customSkin,
                customSkinEquipped: res.nextSave.customSkinEquipped,
              });
            }
          }}
          onToggleCustomSkin={(equipped: boolean) => {
            const next = toggleCustomSkinEquipped(saveRef.current, equipped);
            saveRef.current = next;
            setSave(next);
            engineRef.current?.updatePlayerSkinProfile({
              gender: next.gender,
              premadeSkin: next.premadeSkin,
              customSkin: next.customSkin,
              customSkinEquipped: next.customSkinEquipped,
            });
          }}
          onOpenCustomSkinStudio={() => {
            setShowCustomSkinStudio(true);
          }}
          onGiftBundle={handleGiftBundle}
          onOpenFriends={() => {
            setShowArmory(false);
            setSocialInitialTab('friends');
            setShowSocial(true);
          }}
        />
      )}

      {/* Custom Skin Studio Designer Modal (>50,000 Creds) */}
      {showCustomSkinStudio && (
        <CustomSkinModal
          save={save}
          onClose={() => setShowCustomSkinStudio(false)}
          onUnlockStudio={() => {
            const res = unlockCustomSkinStudio(saveRef.current);
            if (res.ok) {
              saveRef.current = res.nextSave;
              setSave(res.nextSave);
              engineRef.current?.updatePlayerSkinProfile({
                gender: res.nextSave.gender,
                premadeSkin: res.nextSave.premadeSkin,
                customSkin: res.nextSave.customSkin,
                customSkinEquipped: res.nextSave.customSkinEquipped,
              });
            }
            return { ok: res.ok, reason: res.reason };
          }}
          onSaveDesign={(design: CustomSkinDesign, equip: boolean) => {
            const next = saveCustomSkinDesign(saveRef.current, design, equip);
            saveRef.current = next;
            setSave(next);
            engineRef.current?.updatePlayerSkinProfile({
              gender: next.gender,
              premadeSkin: next.premadeSkin,
              customSkin: next.customSkin,
              customSkinEquipped: next.customSkinEquipped,
            });
          }}
          onChangeGender={(gender: FighterGender) => {
            const next = updatePlayerGender(saveRef.current, gender);
            saveRef.current = next;
            setSave(next);
            engineRef.current?.updatePlayerSkinProfile({
              gender: next.gender,
              premadeSkin: next.premadeSkin,
              customSkin: next.customSkin,
              customSkinEquipped: next.customSkinEquipped,
            });
          }}
        />
      )}

      {/* First-Time Account Setup Modal */}
      {!save.hasCompletedOnboarding && !hasUrlOverride && phase === 'title' && (
        <OnboardingModal save={save} onComplete={handleCompleteOnboarding} />
      )}

      {/* Big Clickable Gift Present Modal on Login / Gift Delivery */}
      {pendingRevealGifts.length > 0 && phase !== 'playing' && save.hasCompletedOnboarding && (
        <GiftRevealModal
          gifts={pendingRevealGifts}
          save={save}
          onUnwrapGifts={handleUnwrapGifts}
          onEquipGift={handleEquipGiftedItem}
          onOpenShop={(tab) => {
            handleUnwrapGifts();
            setPendingRevealGifts([]);
            setArmoryPreset({ tab });
            setShowArmory(true);
          }}
          onClose={() => {
            handleUnwrapGifts();
            setPendingRevealGifts([]);
          }}
        />
      )}
    </main>
  );
}
