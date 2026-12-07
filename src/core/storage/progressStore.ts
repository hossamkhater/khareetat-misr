import type { LoadedPack } from '../content/packLoader';
import {
  computeStars,
  evaluateBadges,
  getBadgeDefinitions,
  type BadgeDefinition,
} from '../game/badges';
import type {
  ChildProfile,
  LevelId,
  PackProgress,
  ProgressStoreState,
} from '../../types/schema';

export const PROGRESS_STORAGE_KEY = 'khareetat_misr_progress_v1';
export const DEFAULT_PROFILE_NAME = 'المستكشف الصغير';
export const PROFILE_AVATARS = ['🧭', '🦁', '🦅', '🌴', '⛵', '🌟', '🦉', '🐪'] as const;

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createEmptyPackProgress(): PackProgress {
  return {
    completedByLevel: {
      explorer: [],
      adventurer: [],
      expert: [],
    },
    bonusQuizSolvedIds: [],
    badges: [],
    stars: 0,
    wrongDrops: {},
    bestTimesSec: {},
  };
}

export function createDefaultProfile(
  name = DEFAULT_PROFILE_NAME,
  avatar: string = PROFILE_AVATARS[0],
): ChildProfile {
  const now = new Date().toISOString();
  return {
    id: makeId('child'),
    name: name.trim() || DEFAULT_PROFILE_NAME,
    avatar,
    createdAt: now,
    updatedAt: now,
    packs: {},
  };
}

export function getPackProgress(profile: ChildProfile, packId: string): PackProgress {
  return profile.packs[packId] ?? createEmptyPackProgress();
}

export function getUniqueCompletedCount(progress: PackProgress): number {
  return new Set([
    ...progress.completedByLevel.explorer,
    ...progress.completedByLevel.adventurer,
    ...progress.completedByLevel.expert,
  ]).size;
}

export function normalizePackProgress(
  raw: Partial<PackProgress> | undefined,
  pack: LoadedPack,
  options?: { completedRunZeroErrors?: boolean },
): PackProgress {
  const base = createEmptyPackProgress();
  const dedup = (arr: unknown): string[] => {
    if (!Array.isArray(arr)) return [];
    return Array.from(new Set(arr.filter((x): x is string => typeof x === 'string' && x.length > 0)));
  };

  base.completedByLevel = {
    explorer: dedup(raw?.completedByLevel?.explorer),
    adventurer: dedup(raw?.completedByLevel?.adventurer),
    expert: dedup(raw?.completedByLevel?.expert),
  };
  base.bonusQuizSolvedIds = dedup(raw?.bonusQuizSolvedIds);
  base.badges = dedup(raw?.badges);

  if (raw?.wrongDrops && typeof raw.wrongDrops === 'object') {
    for (const [k, v] of Object.entries(raw.wrongDrops)) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        base.wrongDrops[k] = Math.floor(v);
      }
    }
  }

  if (raw?.bestTimesSec && typeof raw.bestTimesSec === 'object') {
    for (const lvl of ['explorer', 'adventurer', 'expert'] as const) {
      const val = raw.bestTimesSec[lvl];
      if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
        base.bestTimesSec[lvl] = Math.round(val);
      }
    }
  }

  base.badges = evaluateBadges(pack, base, options);
  base.stars = computeStars(base);
  return base;
}

export function loadProgressStore(pack: LoadedPack): {
  state: ProgressStoreState;
  storageWarning: string | null;
} {
  try {
    const rawStr = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!rawStr) {
      const def = createDefaultProfile();
      const initial: ProgressStoreState = {
        schemaVersion: 1,
        activeProfileId: def.id,
        profiles: [def],
      };
      saveProgressStore(initial);
      return { state: initial, storageWarning: null };
    }

    const parsed = JSON.parse(rawStr) as Partial<ProgressStoreState>;
    if (
      parsed?.schemaVersion !== 1 ||
      !Array.isArray(parsed.profiles) ||
      parsed.profiles.length === 0
    ) {
      throw new Error('Invalid store schema');
    }

    const profiles: ChildProfile[] = parsed.profiles.map((p) => {
      const normalizedPacks: Record<string, PackProgress> = {};
      if (p.packs && typeof p.packs === 'object') {
        for (const [pId, pProg] of Object.entries(p.packs)) {
          normalizedPacks[pId] =
            pId === pack.packId
              ? normalizePackProgress(pProg, pack)
              : (pProg as PackProgress);
        }
      }
      return {
        id: typeof p.id === 'string' && p.id ? p.id : makeId('child'),
        name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : DEFAULT_PROFILE_NAME,
        avatar: typeof p.avatar === 'string' && p.avatar ? p.avatar : PROFILE_AVATARS[0],
        createdAt: typeof p.createdAt === 'string' ? p.createdAt : new Date().toISOString(),
        updatedAt: typeof p.updatedAt === 'string' ? p.updatedAt : new Date().toISOString(),
        packs: normalizedPacks,
      };
    });

    const activeValid = profiles.some((p) => p.id === parsed.activeProfileId);
    const state: ProgressStoreState = {
      schemaVersion: 1,
      activeProfileId: activeValid ? (parsed.activeProfileId as string) : profiles[0].id,
      profiles,
    };
    return { state, storageWarning: null };
  } catch {
    const def = createDefaultProfile();
    const fallback: ProgressStoreState = {
      schemaVersion: 1,
      activeProfileId: def.id,
      profiles: [def],
    };
    const saveRes = saveProgressStore(fallback);
    return {
      state: fallback,
      storageWarning: saveRes.warning,
    };
  }
}

export function saveProgressStore(state: ProgressStoreState): {
  ok: boolean;
  warning: string | null;
} {
  try {
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(state));
    return { ok: true, warning: null };
  } catch {
    return {
      ok: false,
      warning: 'تعذر حفظ التقدم في ذاكرة المتصفح (قد تكون ممتلئة أو محجوبة). يُنصح بتصدير نسخة احتياطية.',
    };
  }
}

export function getActiveProfile(state: ProgressStoreState): ChildProfile {
  return (
    state.profiles.find((p) => p.id === state.activeProfileId) ??
    state.profiles[0]
  );
}

function updateActivePackProgress(
  state: ProgressStoreState,
  pack: LoadedPack,
  updater: (current: PackProgress) => PackProgress,
  options?: { completedRunZeroErrors?: boolean },
): { state: ProgressStoreState; newlyUnlockedBadges: BadgeDefinition[] } {
  const active = getActiveProfile(state);
  const prevProgress = getPackProgress(active, pack.packId);
  const prevBadgeSet = new Set(prevProgress.badges);

  const updatedRaw = updater(prevProgress);
  const normalized = normalizePackProgress(updatedRaw, pack, options);

  const defsById = new Map(getBadgeDefinitions(pack).map((b) => [b.id, b]));
  const newlyUnlockedBadges: BadgeDefinition[] = [];
  for (const badgeId of normalized.badges) {
    if (!prevBadgeSet.has(badgeId)) {
      const def = defsById.get(badgeId);
      if (def) newlyUnlockedBadges.push(def);
    }
  }

  const now = new Date().toISOString();
  const nextState: ProgressStoreState = {
    ...state,
    profiles: state.profiles.map((p) =>
      p.id === active.id
        ? {
            ...p,
            updatedAt: now,
            packs: {
              ...p.packs,
              [pack.packId]: normalized,
            },
          }
        : p,
    ),
  };

  return { state: nextState, newlyUnlockedBadges };
}

export function recordWrongDrop(
  state: ProgressStoreState,
  pack: LoadedPack,
  govId: string,
): ProgressStoreState {
  const { state: next } = updateActivePackProgress(state, pack, (prev) => ({
    ...prev,
    wrongDrops: {
      ...prev.wrongDrops,
      [govId]: (prev.wrongDrops[govId] ?? 0) + 1,
    },
  }));
  return next;
}

export function recordGovernoratePlaced(
  state: ProgressStoreState,
  pack: LoadedPack,
  levelId: LevelId,
  govId: string,
): { state: ProgressStoreState; newlyUnlockedBadges: BadgeDefinition[] } {
  return updateActivePackProgress(state, pack, (prev) => {
    const prevLevelList = prev.completedByLevel[levelId];
    if (prevLevelList.includes(govId)) return prev;
    return {
      ...prev,
      completedByLevel: {
        ...prev.completedByLevel,
        [levelId]: [...prevLevelList, govId],
      },
    };
  });
}

export function recordBonusQuizSolved(
  state: ProgressStoreState,
  pack: LoadedPack,
  govId: string,
): ProgressStoreState {
  const { state: next } = updateActivePackProgress(state, pack, (prev) => {
    if (prev.bonusQuizSolvedIds.includes(govId)) return prev;
    return {
      ...prev,
      bonusQuizSolvedIds: [...prev.bonusQuizSolvedIds, govId],
    };
  });
  return next;
}

export function recordLevelCompletion(
  state: ProgressStoreState,
  pack: LoadedPack,
  levelId: LevelId,
  opts: {
    elapsedSec: number;
    isFullMap: boolean;
    timerValid: boolean;
    sessionWrongDropsCount: number;
  },
): { state: ProgressStoreState; newlyUnlockedBadges: BadgeDefinition[] } {
  return updateActivePackProgress(
    state,
    pack,
    (prev) => {
      const nextBest = { ...prev.bestTimesSec };
      if (opts.isFullMap && opts.timerValid && opts.elapsedSec > 0) {
        const currentBest = nextBest[levelId];
        if (currentBest === undefined || opts.elapsedSec < currentBest) {
          nextBest[levelId] = Math.round(opts.elapsedSec);
        }
      }
      return {
        ...prev,
        bestTimesSec: nextBest,
      };
    },
    { completedRunZeroErrors: opts.sessionWrongDropsCount === 0 },
  );
}

export function addChildProfile(
  state: ProgressStoreState,
  name: string,
  avatar: string,
): ProgressStoreState {
  const created = createDefaultProfile(name, avatar);
  return {
    ...state,
    activeProfileId: created.id,
    profiles: [...state.profiles, created],
  };
}

export function updateChildProfile(
  state: ProgressStoreState,
  profileId: string,
  name: string,
  avatar: string,
): ProgressStoreState {
  const cleanName = name.trim();
  if (!cleanName) return state;
  const now = new Date().toISOString();
  return {
    ...state,
    profiles: state.profiles.map((p) =>
      p.id === profileId ? { ...p, name: cleanName, avatar, updatedAt: now } : p,
    ),
  };
}

export function switchChildProfile(
  state: ProgressStoreState,
  profileId: string,
): ProgressStoreState {
  if (!state.profiles.some((p) => p.id === profileId)) return state;
  return {
    ...state,
    activeProfileId: profileId,
  };
}

export function deleteChildProfile(
  state: ProgressStoreState,
  profileId: string,
): ProgressStoreState {
  const remaining = state.profiles.filter((p) => p.id !== profileId);
  if (remaining.length === 0) {
    const fresh = createDefaultProfile();
    return {
      schemaVersion: 1,
      activeProfileId: fresh.id,
      profiles: [fresh],
    };
  }
  const activeStillExists = remaining.some((p) => p.id === state.activeProfileId);
  return {
    ...state,
    activeProfileId: activeStillExists ? state.activeProfileId : remaining[0].id,
    profiles: remaining,
  };
}
