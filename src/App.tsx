import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  GraduationCap,
  Map as MapIcon,
  Pause,
  Play,
  RefreshCw,
  Sparkles,
  Star,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { BackupModal } from './components/BackupModal';
import { CompletionModal } from './components/CompletionModal';
import { HintToast, type ToastMessage } from './components/HintToast';
import { LearnDrawer } from './components/LearnDrawer';
import {
  ExplorerRegionStrip,
  formatShortRegionName,
  LevelSelector,
} from './components/LevelSelector';
import { MagnifierLens } from './components/MagnifierLens';
import { MapBoard } from './components/MapBoard';
import { PieceTray } from './components/PieceTray';
import { PostSnapCard } from './components/PostSnapCard';
import { ProfileManager } from './components/ProfileManager';
import { soundManager } from './core/audio/soundManager';
import { loadContentPack, resolvePackAssetUrl, type LoadedPack } from './core/content/packLoader';
import type { BadgeDefinition } from './core/game/badges';
import {
  buildProgressiveHint,
  getExpertTargetQueue,
  getRoundGovernorates,
} from './core/game/levelEngine';
import { buildProjectedMap, TRAY_ICON_SIZE, type MapTransform } from './core/map/projection';
import { MAP_COLORS } from './core/map/mapPalette';
import {
  clientToMapSvgPoint,
  evaluateSnapDrop,
  getPxPerSvgUnit,
  getVisualDragClientPoint,
  isClientPointInsideElement,
  shouldActivateMagnifier,
} from './core/map/snapEngine';
import {
  addChildProfile,
  createEmptyPackProgress,
  deleteChildProfile,
  getActiveProfile,
  getPackProgress,
  getUniqueCompletedCount,
  loadProgressStore,
  recordBonusQuizSolved,
  recordGovernoratePlaced,
  recordLevelCompletion,
  recordWrongDrop,
  saveProgressStore,
  switchChildProfile,
  updateChildProfile,
} from './core/storage/progressStore';
import type { AgeGroup, GameMode, LevelId, ProgressStoreState, RegionId } from './types/schema';

const DEFAULT_PACK_ID = 'egypt';

const AGE_GROUPS: { id: AgeGroup; label: string }[] = [
  { id: '7-9', label: '7–9 سنوات' },
  { id: '10-12', label: '10–12 سنة' },
  { id: '13-14', label: '13–14 سنة' },
];

interface DragSession {
  govId: string;
  clientX: number;
  clientY: number;
  pointerType: string;
  pointerId: number;
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function App() {
  const [pack, setPack] = useState<LoadedPack | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Persistent multi-child store
  const [storeState, setStoreState] = useState<ProgressStoreState | null>(null);
  const storeStateRef = useRef<ProgressStoreState | null>(null);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [backupModalOpen, setBackupModalOpen] = useState(false);

  // Mode & Learn State
  const [mode, setMode] = useState<GameMode>('learn');
  const [learnSelectedId, setLearnSelectedId] = useState<string | null>(null);
  const [ageGroup, setAgeGroup] = useState<AgeGroup>('7-9');
  const [activeRegionFilter, setActiveRegionFilter] = useState<RegionId | 'all'>('all');

  // Play Session State
  const [playRegion, setPlayRegion] = useState<RegionId>('delta');
  const [roundSeed, setRoundSeed] = useState(1);
  const [placedIds, setPlacedIds] = useState<Set<string>>(() => new Set());
  const [activeFeedbackId, setActiveFeedbackId] = useState<string | null>(null);
  const [consecutiveWrongs, setConsecutiveWrongs] = useState<Record<string, number>>({});
  const [sessionWrongDrops, setSessionWrongDrops] = useState<Record<string, number>>({});
  const [bonusAnswers, setBonusAnswers] = useState<
    Record<string, { optionId: string; isCorrect: boolean }>
  >({});
  const [pulsingTargetId, setPulsingTargetId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [roundCompleted, setRoundCompleted] = useState(false);
  const [sessionNewBadges, setSessionNewBadges] = useState<BadgeDefinition[]>([]);

  // Level 3 Reverse Challenge & Optional Timer State
  const [expertQueue, setExpertQueue] = useState<string[]>([]);
  const [expertIndex, setExpertIndex] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [timerVisible, setTimerVisible] = useState(true);
  const [timerPaused, setTimerPaused] = useState(false);
  const timerCompromisedRef = useRef(false);

  // Drag & Zoom State
  const [dragSession, setDragSession] = useState<DragSession | null>(null);
  const [mapTransform, setMapTransform] = useState<MapTransform>({ tx: 0, ty: 0, scale: 1 });
  const svgRef = useRef<SVGSVGElement | null>(null);
  const mapGroupRef = useRef<SVGGElement | null>(null);

  const [audioState, setAudioState] = useState({
    muted: soundManager.isMuted(),
    activeVoiceUrl: soundManager.getActiveVoiceUrl(),
  });

  useEffect(() => soundManager.subscribe(setAudioState), []);

  // Offline status, SW controller readiness, and prompt-only SW update flow
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [hasSwController, setHasSwController] = useState<boolean>(() =>
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    Boolean(navigator.serviceWorker.controller),
  );
  const swIntervalRef = useRef<number | null>(null);

  const {
    offlineReady: [offlineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (registration && swIntervalRef.current === null) {
        swIntervalRef.current = window.setInterval(() => {
          if (navigator.onLine) {
            void registration.update().catch(() => {});
          }
        }, 60 * 60 * 1000);
      }
    },
  });

  useEffect(() => {
    const syncOnline = () => setIsOnline(navigator.onLine);
    window.addEventListener('online', syncOnline);
    window.addEventListener('offline', syncOnline);

    const sw = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined;
    const syncController = () => setHasSwController(Boolean(sw?.controller));
    sw?.addEventListener('controllerchange', syncController);

    return () => {
      window.removeEventListener('online', syncOnline);
      window.removeEventListener('offline', syncOnline);
      sw?.removeEventListener('controllerchange', syncController);
      if (swIntervalRef.current !== null) {
        window.clearInterval(swIntervalRef.current);
        swIntervalRef.current = null;
      }
    };
  }, []);

  // Close stacked layers cleanly on Escape (strictly one topmost layer per press)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (backupModalOpen) {
        setBackupModalOpen(false);
      } else if (profileModalOpen) {
        setProfileModalOpen(false);
      } else if (roundCompleted && mode !== 'learn') {
        setRoundCompleted(false);
      } else if (mode !== 'learn' && activeFeedbackId !== null && !dragSession) {
        setActiveFeedbackId(null);
      } else if (mode === 'learn' && learnSelectedId !== null) {
        setLearnSelectedId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    backupModalOpen,
    profileModalOpen,
    roundCompleted,
    mode,
    activeFeedbackId,
    dragSession,
    learnSelectedId,
  ]);

  const commitStore = useCallback((next: ProgressStoreState) => {
    storeStateRef.current = next;
    setStoreState(next);
    const saveRes = saveProgressStore(next);
    if (saveRes.warning) {
      setStorageWarning(saveRes.warning);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadContentPack(DEFAULT_PACK_ID)
      .then((loaded) => {
        if (cancelled) return;
        const { state, storageWarning: warn } = loadProgressStore(loaded);
        storeStateRef.current = state;
        setStoreState(state);
        setStorageWarning(warn);
        setPack(loaded);

        const sfxUrls = [
          loaded.manifest.audio.sfx.click,
          loaded.manifest.audio.sfx.snap,
          loaded.manifest.audio.sfx.wrong,
          loaded.manifest.audio.sfx.hint,
          loaded.manifest.audio.sfx.win,
          loaded.manifest.audio.sfx.retry,
          ...loaded.manifest.audio.praise,
        ].map((rel) => resolvePackAssetUrl(loaded.packId, rel));
        soundManager.preloadSfx(sfxUrls);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoadError(
          err instanceof Error ? err.message : 'حدث خطأ غير متوقع أثناء تحميل الخريطة',
        );
      });

    return () => {
      cancelled = true;
      soundManager.stopVoice();
    };
  }, []);

  const projectedMap = useMemo(() => (pack ? buildProjectedMap(pack) : null), [pack]);

  const roundOrder = useMemo(() => {
    if (!pack || mode === 'learn') return [];
    void roundSeed;
    return getRoundGovernorates(pack, mode, playRegion);
  }, [pack, mode, playRegion, roundSeed]);

  const unplacedPieces = useMemo(
    () => roundOrder.filter((g) => !placedIds.has(g.id)),
    [roundOrder, placedIds],
  );

  // Timer tick during active play
  useEffect(() => {
    if (mode === 'learn' || roundCompleted || timerPaused) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [mode, roundCompleted, timerPaused]);

  const startFreshPlayRound = useCallback(
    (targetMode: LevelId, targetRegion: RegionId) => {
      if (!pack) return;
      soundManager.stopVoice();
      setPlacedIds(new Set());
      setActiveFeedbackId(null);
      setConsecutiveWrongs({});
      setSessionWrongDrops({});
      setBonusAnswers({});
      setPulsingTargetId(null);
      setToast(null);
      setRoundCompleted(false);
      setSessionNewBadges([]);
      setElapsedSeconds(0);
      setTimerPaused(false);
      timerCompromisedRef.current = !timerVisible;
      setDragSession(null);
      setRoundSeed((n) => n + 1);
      if (targetMode === 'expert') {
        setExpertQueue(getExpertTargetQueue(pack));
        setExpertIndex(0);
      } else {
        setExpertQueue([]);
        setExpertIndex(0);
      }
      if (targetMode === 'explorer') {
        setPlayRegion(targetRegion);
      }
    },
    [pack, timerVisible],
  );

  const resetActiveBoardSession = useCallback(() => {
    soundManager.stopVoice();
    setLearnSelectedId(null);
    setPlacedIds(new Set());
    setActiveFeedbackId(null);
    setConsecutiveWrongs({});
    setSessionWrongDrops({});
    setBonusAnswers({});
    setPulsingTargetId(null);
    setToast(null);
    setRoundCompleted(false);
    setSessionNewBadges([]);
    setElapsedSeconds(0);
    setTimerPaused(false);
    timerCompromisedRef.current = false;
    setDragSession(null);
    setRoundSeed((n) => n + 1);
    if (mode === 'expert' && pack) {
      setExpertQueue(getExpertTargetQueue(pack));
      setExpertIndex(0);
    }
  }, [mode, pack]);

  const handleChangeMode = useCallback(
    (nextMode: GameMode) => {
      if (pack) {
        soundManager.playSfx(resolvePackAssetUrl(pack.packId, pack.manifest.audio.sfx.click));
      }
      setMode(nextMode);
      if (nextMode === 'learn') {
        soundManager.stopVoice();
        setDragSession(null);
        setToast(null);
        setPulsingTargetId(null);
        setActiveFeedbackId(null);
        setRoundCompleted(false);
      } else {
        startFreshPlayRound(nextMode, playRegion);
      }
    },
    [pack, playRegion, startFreshPlayRound],
  );

  const handleChangeRegion = useCallback(
    (region: RegionId) => {
      if (pack) {
        soundManager.playSfx(resolvePackAssetUrl(pack.packId, pack.manifest.audio.sfx.click));
      }
      setPlayRegion(region);
      startFreshPlayRound('explorer', region);
    },
    [pack, startFreshPlayRound],
  );

  const handlePlayVoice = useCallback(
    (relativeAudioPath: string) => {
      if (!pack) return;
      soundManager.playVoice(resolvePackAssetUrl(pack.packId, relativeAudioPath));
    },
    [pack],
  );

  const handleSelectGovernorateOnMap = useCallback(
    (govId: string) => {
      if (!pack) return;
      const gov = pack.governoratesById.get(govId);
      if (!gov) return;

      soundManager.playSfx(resolvePackAssetUrl(pack.packId, pack.manifest.audio.sfx.click));
      soundManager.playVoice(resolvePackAssetUrl(pack.packId, gov.audio_file));

      if (mode === 'learn') {
        setLearnSelectedId(govId);
      } else if (placedIds.has(govId)) {
        setActiveFeedbackId(govId);
      }
    },
    [pack, mode, placedIds],
  );

  const handleSelectNeighborInLearn = useCallback(
    (neighborId: string) => {
      if (!pack) return;
      const neighbor = pack.governoratesById.get(neighborId);
      if (!neighbor) return;

      if (activeRegionFilter !== 'all' && neighbor.region !== activeRegionFilter) {
        setActiveRegionFilter('all');
      }
      handleSelectGovernorateOnMap(neighborId);
    },
    [pack, activeRegionFilter, handleSelectGovernorateOnMap],
  );

  const currentExpertTargetId =
    mode === 'expert' && expertIndex < expertQueue.length ? expertQueue[expertIndex] : null;
  const currentExpertTargetGov =
    currentExpertTargetId && pack ? pack.governoratesById.get(currentExpertTargetId) ?? null : null;
  const currentExpertCard = currentExpertTargetGov?.knowledge_cards.find(
    (c) => c.level_id === 'expert',
  );

  const showToast = useCallback((kind: 'hint' | 'error', text: string) => {
    setToast({ id: Date.now(), kind, text });
  }, []);

  const handleStartDrag = useCallback(
    (govId: string, clientX: number, clientY: number, pointerType: string, pointerId: number) => {
      if (mode === 'learn' || roundCompleted) return;
      setDragSession({ govId, clientX, clientY, pointerType, pointerId });
    },
    [mode, roundCompleted],
  );

  const recordWrongDropAndPersist = useCallback(
    (govId: string) => {
      setSessionWrongDrops((prev) => ({
        ...prev,
        [govId]: (prev[govId] ?? 0) + 1,
      }));
      if (pack && storeStateRef.current) {
        commitStore(recordWrongDrop(storeStateRef.current, pack, govId));
      }
    },
    [pack, commitStore],
  );

  const finalizePlacedGovernorate = useCallback(
    (govId: string, levelId: LevelId, nextPlacedSize: number, nextSessionWrongTotal: number) => {
      if (!pack || !storeStateRef.current) return;

      const placedRes = recordGovernoratePlaced(storeStateRef.current, pack, levelId, govId);
      let finalState = placedRes.state;
      const unlocked: BadgeDefinition[] = [...placedRes.newlyUnlockedBadges];

      if (nextPlacedSize >= roundOrder.length) {
        const isFullMap = levelId === 'adventurer' || levelId === 'expert';
        const timerValid = !timerCompromisedRef.current && timerVisible && !timerPaused;
        const compRes = recordLevelCompletion(finalState, pack, levelId, {
          elapsedSec: elapsedSeconds,
          isFullMap,
          timerValid,
          sessionWrongDropsCount: nextSessionWrongTotal,
        });
        finalState = compRes.state;
        for (const b of compRes.newlyUnlockedBadges) {
          if (!unlocked.some((x) => x.id === b.id)) {
            unlocked.push(b);
          }
        }
        setSessionNewBadges(unlocked);
        setRoundCompleted(true);
        soundManager.playSfx(resolvePackAssetUrl(pack.packId, pack.manifest.audio.sfx.win));
      }

      commitStore(finalState);
    },
    [pack, roundOrder.length, timerVisible, timerPaused, elapsedSeconds, commitStore],
  );

  // Global drag tracking & drop evaluation
  useLayoutEffect(() => {
    if (!dragSession || !pack || !projectedMap || mode === 'learn') return;

    const handleMove = (e: PointerEvent) => {
      if (e.pointerId !== dragSession.pointerId) return;
      setDragSession((prev) =>
        prev ? { ...prev, clientX: e.clientX, clientY: e.clientY } : null,
      );
    };

    const handleDrop = (e: PointerEvent, cancelled: boolean) => {
      if (e.pointerId !== dragSession.pointerId) return;

      const droppedGovId = dragSession.govId;
      const visualPt = getVisualDragClientPoint(e.clientX, e.clientY, dragSession.pointerType);
      setDragSession(null);

      if (cancelled) return;

      const trayEl = document.querySelector('[data-piece-tray="true"]');
      const releasedOverTray = isClientPointInsideElement(e.clientX, e.clientY, trayEl);
      const insideMap = isClientPointInsideElement(visualPt.x, visualPt.y, svgRef.current);

      // Safe Cancel Drop: outside map board or back over PieceTray
      if (!insideMap || releasedOverTray) {
        return;
      }

      const svgPt = clientToMapSvgPoint(mapGroupRef.current, visualPt.x, visualPt.y);
      if (!svgPt) return;

      const playLevel = mode;
      const currentSessionWrongTotal = Object.values(sessionWrongDrops).reduce(
        (sum, n) => sum + n,
        0,
      );

      // Level 3 Strict Validation Order: check piece identity FIRST before running snapEngine
      if (playLevel === 'expert') {
        const targetId = currentExpertTargetId;
        if (!targetId) return;
        const targetGov = pack.governoratesById.get(targetId);
        const targetProj = projectedMap.byId.get(targetId);
        if (!targetGov || !targetProj) return;

        if (droppedGovId !== targetId) {
          soundManager.playSfx(resolvePackAssetUrl(pack.packId, pack.manifest.audio.sfx.wrong));
          soundManager.playVoice(resolvePackAssetUrl(pack.packId, pack.manifest.audio.sfx.retry));

          const nextWrongCount = (consecutiveWrongs[targetId] ?? 0) + 1;
          setConsecutiveWrongs((prev) => ({ ...prev, [targetId]: nextWrongCount }));
          recordWrongDropAndPersist(targetId);

          const hint = buildProgressiveHint(targetGov, nextWrongCount, 'expert', pack);
          if (hint.shouldPulseTarget) setPulsingTargetId(targetId);
          showToast('error', `هذه ليست المحافظة المطلوبة، اقرأ التلميح مرة أخرى · ${hint.text}`);
          return;
        }

        const evalRes = evaluateSnapDrop(
          svgPt[0],
          svgPt[1],
          targetProj,
          mapGroupRef.current,
          mapTransform.scale,
        );
        if (!evalRes.snapped) {
          soundManager.playSfx(resolvePackAssetUrl(pack.packId, pack.manifest.audio.sfx.wrong));
          const nextWrongCount = (consecutiveWrongs[targetId] ?? 0) + 1;
          setConsecutiveWrongs((prev) => ({ ...prev, [targetId]: nextWrongCount }));
          recordWrongDropAndPersist(targetId);

          const hint = buildProgressiveHint(targetGov, nextWrongCount, 'expert', pack);
          soundManager.playSfx(resolvePackAssetUrl(pack.packId, pack.manifest.audio.sfx.hint));
          if (hint.shouldPulseTarget) setPulsingTargetId(targetId);
          showToast('hint', `الموقع غير دقيق! ${hint.text}`);
          return;
        }

        // Level 3 Snap Success!
        const nextPlaced = new Set(placedIds);
        nextPlaced.add(targetId);
        setPlacedIds(nextPlaced);
        setActiveFeedbackId(targetId);
        setPulsingTargetId(null);
        setToast(null);
        setConsecutiveWrongs((prev) => ({ ...prev, [targetId]: 0 }));
        setExpertIndex((idx) => idx + 1);

        soundManager.playSfx(resolvePackAssetUrl(pack.packId, pack.manifest.audio.sfx.snap));
        const praiseList = pack.manifest.audio.praise;
        const randomPraise = praiseList[Math.floor(Math.random() * praiseList.length)];
        soundManager.playVoiceSequence([
          resolvePackAssetUrl(pack.packId, randomPraise),
          resolvePackAssetUrl(pack.packId, targetGov.audio_file),
        ]);

        finalizePlacedGovernorate(targetId, 'expert', nextPlaced.size, currentSessionWrongTotal);
        return;
      }

      // Levels 1 & 2 Snap Evaluation
      const draggedGov = pack.governoratesById.get(droppedGovId);
      const draggedProj = projectedMap.byId.get(droppedGovId);
      if (!draggedGov || !draggedProj) return;

      const evalRes = evaluateSnapDrop(
        svgPt[0],
        svgPt[1],
        draggedProj,
        mapGroupRef.current,
        mapTransform.scale,
      );

      if (!evalRes.snapped) {
        soundManager.playSfx(resolvePackAssetUrl(pack.packId, pack.manifest.audio.sfx.wrong));
        const nextWrongCount = (consecutiveWrongs[droppedGovId] ?? 0) + 1;
        setConsecutiveWrongs((prev) => ({ ...prev, [droppedGovId]: nextWrongCount }));
        recordWrongDropAndPersist(droppedGovId);

        const hint = buildProgressiveHint(draggedGov, nextWrongCount, playLevel, pack);
        soundManager.playSfx(resolvePackAssetUrl(pack.packId, pack.manifest.audio.sfx.hint));
        if (hint.shouldPulseTarget) setPulsingTargetId(droppedGovId);
        showToast('hint', hint.text);
        return;
      }

      // Snap Success (Levels 1 & 2)
      const nextPlaced = new Set(placedIds);
      nextPlaced.add(droppedGovId);
      setPlacedIds(nextPlaced);
      setActiveFeedbackId(droppedGovId);
      setPulsingTargetId(null);
      setToast(null);
      setConsecutiveWrongs((prev) => ({ ...prev, [droppedGovId]: 0 }));

      soundManager.playSfx(resolvePackAssetUrl(pack.packId, pack.manifest.audio.sfx.snap));
      const praiseList = pack.manifest.audio.praise;
      const randomPraise = praiseList[Math.floor(Math.random() * praiseList.length)];
      soundManager.playVoiceSequence([
        resolvePackAssetUrl(pack.packId, randomPraise),
        resolvePackAssetUrl(pack.packId, draggedGov.audio_file),
      ]);

      finalizePlacedGovernorate(
        droppedGovId,
        playLevel,
        nextPlaced.size,
        currentSessionWrongTotal,
      );
    };

    const onUp = (e: PointerEvent) => handleDrop(e, false);
    const onCancel = (e: PointerEvent) => handleDrop(e, true);
    const preventTouchHijack = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
    };

    if (dragSession.pointerType !== 'mouse') {
      window.addEventListener('touchmove', preventTouchHijack, { passive: false });
    }
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      if (dragSession.pointerType !== 'mouse') {
        window.removeEventListener('touchmove', preventTouchHijack);
      }
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, [
    dragSession,
    pack,
    projectedMap,
    mode,
    currentExpertTargetId,
    consecutiveWrongs,
    placedIds,
    mapTransform.scale,
    sessionWrongDrops,
    recordWrongDropAndPersist,
    finalizePlacedGovernorate,
    showToast,
  ]);

  const handleBonusAnswer = useCallback(
    (govId: string, optionId: string, isCorrect: boolean) => {
      if (!pack) return;
      setBonusAnswers((prev) => ({ ...prev, [govId]: { optionId, isCorrect } }));
      const sfxRel = isCorrect ? pack.manifest.audio.sfx.snap : pack.manifest.audio.sfx.wrong;
      soundManager.playSfx(resolvePackAssetUrl(pack.packId, sfxRel));

      if (isCorrect && storeStateRef.current) {
        commitStore(recordBonusQuizSolved(storeStateRef.current, pack, govId));
      }
    },
    [pack, commitStore],
  );

  // Profile CRUD & Backup Restore Handlers (with clean board isolation)
  const handleSelectProfile = useCallback(
    (profileId: string) => {
      const cur = storeStateRef.current;
      if (!cur || cur.activeProfileId === profileId) return;
      commitStore(switchChildProfile(cur, profileId));
      resetActiveBoardSession();
    },
    [commitStore, resetActiveBoardSession],
  );

  const handleCreateProfile = useCallback(
    (name: string, avatar: string) => {
      const cur = storeStateRef.current;
      if (!cur) return;
      commitStore(addChildProfile(cur, name, avatar));
      resetActiveBoardSession();
    },
    [commitStore, resetActiveBoardSession],
  );

  const handleUpdateProfile = useCallback(
    (profileId: string, name: string, avatar: string) => {
      const cur = storeStateRef.current;
      if (!cur) return;
      commitStore(updateChildProfile(cur, profileId, name, avatar));
    },
    [commitStore],
  );

  const handleDeleteProfile = useCallback(
    (profileId: string) => {
      const cur = storeStateRef.current;
      if (!cur) return;
      const wasActive = cur.activeProfileId === profileId;
      commitStore(deleteChildProfile(cur, profileId));
      if (wasActive) {
        resetActiveBoardSession();
      }
    },
    [commitStore, resetActiveBoardSession],
  );

  const handleApplyBackupStore = useCallback(
    (nextStore: ProgressStoreState) => {
      commitStore(nextStore);
      resetActiveBoardSession();
    },
    [commitStore, resetActiveBoardSession],
  );

  // Compute live drag coordinates for MapBoard floating SVG + MagnifierLens
  const dragOverlayInfo = useMemo(() => {
    if (!dragSession || !projectedMap || mode === 'learn') return null;

    const visualPt = getVisualDragClientPoint(
      dragSession.clientX,
      dragSession.clientY,
      dragSession.pointerType,
    );
    const svgEl = svgRef.current;
    const svgRect = svgEl?.getBoundingClientRect() ?? null;
    const insideMap = isClientPointInsideElement(visualPt.x, visualPt.y, svgEl);
    const svgPt = insideMap
      ? clientToMapSvgPoint(mapGroupRef.current, visualPt.x, visualPt.y)
      : null;

    const draggedProj = projectedMap.byId.get(dragSession.govId) ?? null;
    const pxPerSvgUnit = getPxPerSvgUnit(mapGroupRef.current, mapTransform.scale);
    const showMagnifier =
      Boolean(svgPt && svgRect && draggedProj) &&
      shouldActivateMagnifier(mode, draggedProj!, mapGroupRef.current, mapTransform.scale);

    return {
      govId: dragSession.govId,
      visualPt,
      insideMap,
      svgPt,
      svgRect,
      pxPerSvgUnit,
      showMagnifier,
    };
  }, [dragSession, projectedMap, mode, mapTransform.scale]);

  if (loadError) {
    return (
      <main className="min-h-dvh flex items-center justify-center p-6">
        <div className="max-w-md rounded-3xl bg-white p-7 border border-rose-200 shadow-lg text-center space-y-4">
          <h1 className="text-xl font-extrabold text-rose-700">تعذر تحميل بيانات الخريطة</h1>
          <p className="text-sm text-slate-600">{loadError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-5 py-2.5 rounded-2xl bg-teal-700 text-white font-bold text-sm hover:bg-teal-800 cursor-pointer"
          >
            إعادة المحاولة
          </button>
        </div>
      </main>
    );
  }

  if (!pack || !projectedMap || !storeState) {
    return (
      <main className="min-h-dvh flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="w-12 h-12 rounded-full border-4 border-teal-200 border-t-teal-700 animate-spin" />
          <p className="text-base font-bold text-teal-900">جاري تجهيز الخريطة التفاعلية...</p>
        </div>
      </main>
    );
  }

  const activeProfile = getActiveProfile(storeState);
  const activePackProgress = getPackProgress(activeProfile, pack.packId) ?? createEmptyPackProgress();
  const uniqueMasteredCount = getUniqueCompletedCount(activePackProgress);
  const totalGovs = pack.dataset.governorates.length;

  const learnSelectedGov = learnSelectedId ? pack.governoratesById.get(learnSelectedId) ?? null : null;
  const activeFeedbackGov = activeFeedbackId ? pack.governoratesById.get(activeFeedbackId) ?? null : null;
  const activeRegionMeta = pack.manifest.regions.find((r) => r.id === playRegion);

  const showDockedPostSnap =
    mode !== 'learn' &&
    activeFeedbackGov !== null &&
    dragSession === null &&
    !roundCompleted;

  const activeFeedbackHasBonusQuiz =
    mode === 'adventurer' &&
    Boolean(
      activeFeedbackGov?.knowledge_cards.find((c) => c.level_id === 'adventurer')
        ?.neighbor_question,
    );
  const activeFeedbackQuizAnswered = activeFeedbackGov
    ? Boolean(bonusAnswers[activeFeedbackGov.id])
    : false;
  const suppressLevel2Neighbors =
    mode === 'adventurer' &&
    showDockedPostSnap &&
    activeFeedbackHasBonusQuiz &&
    !activeFeedbackQuizAnswered;

  const totalWrongCount = Object.values(sessionWrongDrops).reduce((sum, n) => sum + n, 0);
  const bonusValues = Object.values(bonusAnswers);
  const bonusCorrectCount = bonusValues.filter((b) => b.isCorrect).length;

  const roundTitleAr =
    mode === 'explorer'
      ? `مستوى المستكشف (${activeRegionMeta?.name_ar ?? ''})`
      : mode === 'adventurer'
        ? 'مستوى المغامر (كل مصر)'
        : 'مستوى الخبير (التحدي العكسي)';

  const nextLevelAction =
    mode === 'explorer'
      ? () => handleChangeMode('adventurer')
      : mode === 'adventurer'
        ? () => handleChangeMode('expert')
        : null;

  return (
    <div className="h-screen [height:100dvh] flex flex-col bg-[#fdfbf7] text-slate-900 overflow-hidden select-none">
      {/* Storage Fallback Warning Banner (if browser blocks localStorage) */}
      {storageWarning && (
        <div
          role="alert"
          className="bg-amber-50 border-b border-amber-200 px-4 py-1.5 text-xs font-bold text-amber-900 flex items-center justify-center gap-2 shrink-0"
        >
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>{storageWarning}</span>
        </div>
      )}

      {/* Top Bar */}
      <header className="shrink-0 bg-white border-b border-slate-200/90 px-2.5 sm:px-4 py-1.5 lg:py-2.5 shadow-2xs z-20">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
          {/* Row 1 Start: Brand Icon + Title */}
          <div className="order-1 flex items-center gap-2 shrink-0 max-h-[44px] lg:max-h-none">
            <div className="w-8 h-8 lg:w-9 lg:h-9 rounded-xl lg:rounded-2xl bg-teal-700 text-white flex items-center justify-center shadow-xs shrink-0">
              <MapIcon className="w-4 h-4 lg:w-5 lg:h-5" />
            </div>
            <div>
              <h1 className="text-sm sm:text-base lg:text-lg font-extrabold text-teal-950 leading-tight whitespace-nowrap">
                <span className="sm:hidden">خريطة مصر</span>
                <span className="hidden sm:inline">{pack.manifest.title_ar}</span>
              </h1>
              <p className="text-[11px] font-semibold text-slate-500 hidden xl:block">
                {pack.manifest.subtitle_ar}
              </p>
            </div>
          </div>

          {/* Row 2 on < lg / Inline center on lg+: Mode & Level Switcher */}
          <div className="order-3 lg:order-2 w-full lg:w-auto lg:flex-1 lg:min-w-0">
            <LevelSelector mode={mode} onChangeMode={handleChangeMode} />
          </div>

          {/* Row 1 End: Desktop Age Switcher + Mobile Offline Badge + Profile Pill + Mute */}
          <div className="order-2 lg:order-3 flex items-center gap-1.5 sm:gap-2 shrink-0 max-h-[44px] lg:max-h-none">
            {mode === 'learn' && (
              <div
                className="hidden lg:inline-flex items-center gap-1 bg-amber-50 border border-amber-200/80 p-1 rounded-2xl"
                role="group"
                aria-label="الفئة العمرية"
              >
                <GraduationCap className="w-4 h-4 text-amber-700 ms-1" aria-hidden="true" />
                {AGE_GROUPS.map((grp) => (
                  <button
                    key={grp.id}
                    type="button"
                    onClick={() => setAgeGroup(grp.id)}
                    className={`px-2 py-1 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                      ageGroup === grp.id
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'text-amber-900 hover:bg-amber-100'
                    }`}
                  >
                    {grp.label}
                  </button>
                ))}
              </div>
            )}

            {/* Mobile/Portrait-Tablet Offline Badge in Header (keeps map bottom uncluttered on < lg) */}
            {!isOnline && (
              <span
                role="status"
                data-offline-pill="true"
                aria-label="يعمل بدون إنترنت"
                title="يعمل بدون إنترنت"
                className="lg:hidden inline-flex items-center justify-center gap-1 min-w-[32px] h-8 px-1.5 sm:px-2 rounded-full bg-emerald-50 border border-emerald-300 text-emerald-800 text-[11px] font-bold shrink-0"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                <WifiOff className="w-3.5 h-3.5 shrink-0" />
                <span className="sr-only md:not-sr-only">يعمل بدون إنترنت</span>
              </span>
            )}

            {/* Compact Child Profile Pill (hides verbose name on < sm so stars/mastery never clip) */}
            <button
              type="button"
              data-profile-pill="true"
              onClick={() => setProfileModalOpen(true)}
              aria-label={`ملف الطفل ${activeProfile.name}`}
              className="inline-flex items-center gap-1 lg:gap-1.5 min-h-[38px] lg:min-h-0 px-2 lg:px-2.5 py-1 lg:py-1.5 rounded-xl lg:rounded-2xl bg-slate-100 hover:bg-teal-50 border border-slate-200 hover:border-teal-300 text-xs font-extrabold text-slate-800 transition-colors cursor-pointer shrink-0"
            >
              <span className="text-base leading-none">{activeProfile.avatar}</span>
              <span className="hidden sm:inline max-w-[110px] lg:max-w-[130px] truncate">
                {activeProfile.name}
              </span>
              <span
                data-header-stars="true"
                className="inline-flex items-center gap-0.5 text-amber-700 bg-amber-100/90 px-1.5 py-0.5 rounded-lg"
              >
                <Star className="w-3 h-3 fill-amber-500 text-amber-600" />
                <span>{activePackProgress.stars}</span>
              </span>
              <span
                data-header-mastery="true"
                className="text-teal-800 bg-teal-100/90 px-1.5 py-0.5 rounded-lg"
                dir="ltr"
              >
                {uniqueMasteredCount}/{totalGovs}
              </span>
            </button>

            <button
              type="button"
              onClick={() => soundManager.toggleMuted()}
              aria-label={audioState.muted ? 'تشغيل الصوت' : 'كتم الصوت'}
              className={`inline-flex items-center justify-center gap-1.5 min-w-[44px] min-h-[44px] lg:min-w-0 lg:min-h-0 px-2 lg:px-2.5 py-1.5 lg:py-2 rounded-xl lg:rounded-2xl text-xs font-bold border transition-colors cursor-pointer shrink-0 ${
                audioState.muted
                  ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
              }`}
            >
              {audioState.muted ? (
                <>
                  <VolumeX className="w-4 h-4" />
                  <span className="hidden lg:inline">مكتوم</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-4 h-4" />
                  <span className="hidden lg:inline">الصوت</span>
                </>
              )}
            </button>
          </div>

          {/* Row 3 Context Strip: Learn Mode regions OR Level 1 regions with remaining count (omitted in Level 2/3) */}
          {mode === 'learn' && (
            <div className="order-4 w-full flex flex-nowrap lg:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <button
                type="button"
                onClick={() => setActiveRegionFilter('all')}
                className={`min-h-[36px] lg:min-h-0 px-2.5 lg:px-3 py-1 rounded-full text-[13px] lg:text-xs font-bold shrink-0 whitespace-nowrap border transition-colors cursor-pointer ${
                  activeRegionFilter === 'all'
                    ? 'bg-slate-800 text-white border-slate-800'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span className="lg:hidden">كل مصر</span>
                <span className="hidden lg:inline">كل مصر ({totalGovs})</span>
              </button>
              {pack.manifest.regions.map((region) => {
                const isActive = activeRegionFilter === region.id;
                return (
                  <button
                    key={region.id}
                    type="button"
                    onClick={() => setActiveRegionFilter(region.id)}
                    className={`inline-flex items-center gap-1.5 min-h-[36px] lg:min-h-0 px-2.5 lg:px-3 py-1 rounded-full text-[13px] lg:text-xs font-bold shrink-0 whitespace-nowrap border transition-colors cursor-pointer ${
                      isActive
                        ? 'text-white shadow-xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                    style={
                      isActive
                        ? { backgroundColor: region.color, borderColor: region.color }
                        : undefined
                    }
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: isActive ? '#ffffff' : region.color }}
                    />
                    <span className="lg:hidden">{formatShortRegionName(region.name_ar)}</span>
                    <span className="hidden lg:inline">{region.name_ar}</span>
                  </button>
                );
              })}
            </div>
          )}

          {mode === 'explorer' && (
            <div className="order-4 w-full">
              <ExplorerRegionStrip
                pack={pack}
                selectedRegion={playRegion}
                packProgress={activePackProgress}
                placedIds={placedIds}
                onChangeRegion={handleChangeRegion}
              />
            </div>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 min-h-0 max-w-[1440px] w-full mx-auto p-2 sm:p-3 lg:p-4 flex flex-col lg:flex-row gap-2 lg:gap-3.5">
        {mode !== 'learn' &&
          (showDockedPostSnap && activeFeedbackGov ? (
            <PostSnapCard
              key={`${activeProfile.id}:${activeFeedbackGov.id}`}
              pack={pack}
              governorate={activeFeedbackGov}
              levelId={mode}
              activeVoiceUrl={audioState.activeVoiceUrl}
              bonusSelectedOptionId={bonusAnswers[activeFeedbackGov.id]?.optionId}
              isBonusAlreadySolved={activePackProgress.bonusQuizSolvedIds.includes(
                activeFeedbackGov.id,
              )}
              onAnswerBonus={handleBonusAnswer}
              onPlayVoice={handlePlayVoice}
              onClose={() => setActiveFeedbackId(null)}
            />
          ) : (
            <PieceTray
              pack={pack}
              projectedMap={projectedMap}
              levelId={mode}
              pieces={unplacedPieces}
              totalCount={roundOrder.length}
              placedCount={placedIds.size}
              activeDraggedId={dragSession?.govId ?? null}
              onStartDrag={handleStartDrag}
            />
          ))}

        <div className="flex-1 min-h-0 flex flex-col gap-1.5 lg:gap-2.5">
          {/* Level 3 Reverse Challenge Clue + Compact Timer Bar */}
          {mode === 'expert' && currentExpertTargetGov && currentExpertCard && (
            <div
              data-expert-clue-bar="true"
              className="shrink-0 rounded-2xl bg-gradient-to-l from-indigo-50 via-white to-amber-50 border border-indigo-200 px-2.5 py-1.5 lg:px-4 lg:py-2.5 shadow-2xs flex items-center justify-between gap-2"
            >
              <div className="flex items-start gap-2 flex-1 min-w-0">
                <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 lg:px-2.5 lg:py-1 rounded-xl bg-indigo-700 text-white text-[11px] lg:text-xs font-extrabold">
                  <Sparkles className="w-3 h-3 lg:w-3.5 lg:h-3.5" />
                  <span>
                    {Math.min(expertIndex + 1, roundOrder.length)}/{roundOrder.length}
                  </span>
                </span>
                <p className="text-[13px] lg:text-sm font-extrabold text-slate-900 leading-snug line-clamp-2 lg:line-clamp-none">
                  {currentExpertCard.clue}
                </p>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {timerVisible && (
                  <span
                    data-expert-timer="true"
                    className="inline-flex items-center gap-1 px-2 py-1 lg:px-3 rounded-xl bg-white border border-slate-200 text-xs font-extrabold text-slate-700"
                    dir="ltr"
                  >
                    <Clock className="w-3.5 h-3.5 text-indigo-600" />
                    <span>{formatTimer(elapsedSeconds)}</span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    timerCompromisedRef.current = true;
                    setTimerPaused((p) => !p);
                  }}
                  aria-label={timerPaused ? 'استئناف المؤقت' : 'إيقاف المؤقت مؤقتاً'}
                  className="p-1.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  {timerPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    timerCompromisedRef.current = true;
                    setTimerVisible((v) => !v);
                  }}
                  aria-label={timerVisible ? 'إخفاء المؤقت' : 'إظهار المؤقت'}
                  className="hidden sm:inline-flex p-1.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  {timerVisible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          <MapBoard
            pack={pack}
            projectedMap={projectedMap}
            mode={mode}
            selectedId={mode === 'learn' ? learnSelectedId : dragSession ? null : activeFeedbackId}
            activeRegionFilter={activeRegionFilter}
            playRegion={playRegion}
            placedIds={placedIds}
            pulsingTargetId={pulsingTargetId}
            activeDragVisual={
              dragOverlayInfo?.insideMap && dragOverlayInfo.svgPt
                ? {
                    govId: dragOverlayInfo.govId,
                    svgX: dragOverlayInfo.svgPt[0],
                    svgY: dragOverlayInfo.svgPt[1],
                  }
                : null
            }
            isDraggingPiece={dragSession !== null}
            suppressNeighbors={suppressLevel2Neighbors}
            onSelectGovernorate={handleSelectGovernorateOnMap}
            mapGroupRef={mapGroupRef}
            svgRef={svgRef}
            onTransformChange={setMapTransform}
          >
            <HintToast
              toast={toast}
              onDismiss={() => setToast(null)}
              hasTopPresetsMobile={mode !== 'explorer'}
            />
          </MapBoard>
        </div>

        {mode === 'learn' && (
          <LearnDrawer
            pack={pack}
            governorate={learnSelectedGov}
            ageGroup={ageGroup}
            activeVoiceUrl={audioState.activeVoiceUrl}
            onPlayVoice={handlePlayVoice}
            onSelectNeighbor={handleSelectNeighborInLearn}
            onChangeAgeGroup={setAgeGroup}
            onClose={() => setLearnSelectedId(null)}
          />
        )}
      </main>

      {/* Screen-space Floating Piece Preview when dragging over PieceTray before entering MapBoard */}
      {dragOverlayInfo && !dragOverlayInfo.insideMap && (() => {
        const proj = projectedMap.byId.get(dragOverlayInfo.govId);
        const gov = pack.governoratesById.get(dragOverlayInfo.govId);
        if (!proj || !gov) return null;
        return (
          <div
            className="fixed z-50 pointer-events-none -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white/95 border-2 border-[#2563eb] shadow-xl drop-shadow-md px-2.5 py-1.5 flex flex-col items-center gap-0.5"
            style={{
              left: `${dragOverlayInfo.visualPt.x}px`,
              top: `${dragOverlayInfo.visualPt.y}px`,
            }}
          >
            <svg viewBox={`0 0 ${TRAY_ICON_SIZE} ${TRAY_ICON_SIZE}`} className="w-12 h-10 overflow-visible">
              <path
                d={proj.trayPathD}
                fill="none"
                stroke={MAP_COLORS.draggedHaloStroke}
                strokeWidth={4.2}
                strokeLinejoin="round"
              />
              <path
                d={proj.trayPathD}
                fill={MAP_COLORS.draggedFill}
                fillOpacity={0.96}
                stroke={MAP_COLORS.draggedInnerStroke}
                strokeWidth={1.8}
                strokeLinejoin="round"
              />
            </svg>
            <span className="text-[11px] font-extrabold text-[#1e3a8a]">{gov.name_ar}</span>
          </div>
        );
      })()}

      {/* Non-Spoiling Viewport-Clamped Magnifier Lens for Small Governorates */}
      {dragOverlayInfo?.showMagnifier &&
        dragOverlayInfo.svgPt &&
        dragOverlayInfo.svgRect &&
        mode !== 'learn' && (
          <MagnifierLens
            pack={pack}
            projectedMap={projectedMap}
            levelId={mode}
            playRegion={playRegion}
            placedIds={placedIds}
            draggedGovId={dragOverlayInfo.govId}
            pointerSvgPos={dragOverlayInfo.svgPt}
            visualClientPos={dragOverlayInfo.visualPt}
            mapContainerRect={dragOverlayInfo.svgRect}
            pxPerSvgUnit={dragOverlayInfo.pxPerSvgUnit}
          />
        )}

      {/* Level / Region Completion Summary Modal */}
      {roundCompleted && mode !== 'learn' && (
        <CompletionModal
          levelId={mode}
          titleAr={roundTitleAr}
          placedCount={placedIds.size}
          wrongCount={totalWrongCount}
          bonusCorrectCount={bonusCorrectCount}
          bonusTotalCount={bonusValues.length}
          elapsedSeconds={elapsedSeconds}
          newlyUnlockedBadges={sessionNewBadges}
          totalStars={activePackProgress.stars}
          onReplay={() => startFreshPlayRound(mode, playRegion)}
          onNextLevel={nextLevelAction}
          onSwitchToLearn={() => handleChangeMode('learn')}
          onClose={() => setRoundCompleted(false)}
        />
      )}

      {/* Multi-Child Profile Manager & Mastery Dashboard */}
      {profileModalOpen && (
        <ProfileManager
          pack={pack}
          storeState={storeState}
          onClose={() => setProfileModalOpen(false)}
          onSelectProfile={handleSelectProfile}
          onCreateProfile={handleCreateProfile}
          onUpdateProfile={handleUpdateProfile}
          onDeleteProfile={handleDeleteProfile}
          onOpenBackup={() => setBackupModalOpen(true)}
        />
      )}

      {/* Export / Import Backup Modal */}
      {backupModalOpen && (
        <BackupModal
          pack={pack}
          storeState={storeState}
          onClose={() => setBackupModalOpen(false)}
          onApplyStore={handleApplyBackupStore}
        />
      )}

      {/* Prompted SW Update Toast (top-end on < lg so bottom tray & zoom stay clear; bottom-end on lg+) */}
      {needRefresh && (
        <div className="fixed top-14 end-2 lg:top-auto lg:bottom-11 lg:end-2.5 z-40 pointer-events-auto">
          <div
            role="status"
            data-pwa-update-pill="true"
            className="flex items-center gap-2 rounded-2xl bg-teal-900 text-white px-3 py-2 text-xs font-extrabold shadow-lg border border-teal-700"
          >
            <span>يتوفر إصدار جديد —</span>
            <button
              type="button"
              onClick={() => void updateServiceWorker(true)}
              aria-label="تحديث التطبيق للإصدار الجديد"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>تحديث</span>
            </button>
            <button
              type="button"
              onClick={() => setNeedRefresh(false)}
              aria-label="تجاهل إشعار التحديث"
              className="px-1.5 py-0.5 rounded-lg text-teal-200 hover:text-white hover:bg-teal-800 cursor-pointer"
            >
              ×
            </button>
          </div>
        </div>
      )}

      {/* Desktop lg+ Floating Bottom-Corner Offline Status Pill (< lg shows compact header badge instead) */}
      {(!isOnline || offlineReady || hasSwController) && (
        <div className="hidden lg:flex fixed bottom-2.5 end-2.5 z-30 pointer-events-none">
          <div
            role="status"
            data-offline-pill="true"
            className={`pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border shadow-xs backdrop-blur-xs ${
              !isOnline
                ? 'bg-emerald-50/95 border-emerald-300 text-emerald-900'
                : 'bg-white/90 border-slate-200/90 text-slate-600'
            }`}
          >
            {!isOnline ? (
              <WifiOff className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
            )}
            <span>يعمل بدون إنترنت</span>
          </div>
        </div>
      )}
    </div>
  );
}
