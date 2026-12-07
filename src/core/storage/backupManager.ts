import type { LoadedPack } from '../content/packLoader';
import type {
  ChildProfile,
  LevelId,
  PackProgress,
  ProgressStoreState,
} from '../../types/schema';
import {
  createEmptyPackProgress,
  normalizePackProgress,
  PROFILE_AVATARS,
} from './progressStore';

export const MAX_BACKUP_FILE_BYTES = 2 * 1024 * 1024; // 2 MB

export interface BackupValidationSummary {
  profileCount: number;
  profileNames: string[];
}

export type BackupParseResult =
  | { ok: true; store: ProgressStoreState; summary: BackupValidationSummary }
  | { ok: false; error: string };

export function buildBackupFilename(packId: string): string {
  const dateStr = new Date().toISOString().slice(0, 10);
  return `${packId}-geo-backup-${dateStr}.json`;
}

export function serializeBackupJson(state: ProgressStoreState): string {
  return JSON.stringify(state, null, 2);
}

export function triggerBackupDownload(state: ProgressStoreState, packId: string): void {
  const json = serializeBackupJson(state);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = buildBackupFilename(packId);
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function validateStringIdArray(
  arr: unknown,
  label: string,
  validIds?: Map<string, unknown>,
): string | null {
  if (!Array.isArray(arr)) return `الحقل "${label}" يجب أن يكون مصفوفة.`;
  for (const item of arr) {
    if (typeof item !== 'string' || !item.trim()) {
      return `يوجد معرف غير صالح داخل "${label}".`;
    }
    if (validIds && !validIds.has(item)) {
      return `المعرف "${item}" غير موجود في حزمة الخريطة الحالية.`;
    }
  }
  return null;
}

function validatePackProgressForLoadedPack(
  rawProg: unknown,
  pack: LoadedPack,
): string | null {
  if (!isPlainRecord(rawProg)) {
    return 'بيانات التقدم لإحدى الحزم غير صالحة.';
  }

  if (!isPlainRecord(rawProg.completedByLevel)) {
    return 'الحقل "completedByLevel" مفقود أو غير صالح.';
  }
  for (const lvl of ['explorer', 'adventurer', 'expert'] as const) {
    const err = validateStringIdArray(
      rawProg.completedByLevel[lvl],
      `completedByLevel.${lvl}`,
      pack.governoratesById,
    );
    if (err) return err;
  }

  const bonusErr = validateStringIdArray(
    rawProg.bonusQuizSolvedIds,
    'bonusQuizSolvedIds',
    pack.governoratesById,
  );
  if (bonusErr) return bonusErr;

  const badgeErr = validateStringIdArray(rawProg.badges, 'badges');
  if (badgeErr) return badgeErr;

  if (typeof rawProg.stars !== 'number' || !Number.isFinite(rawProg.stars) || rawProg.stars < 0) {
    return 'عدد النجوم غير صالح في الملف.';
  }

  if (!isPlainRecord(rawProg.wrongDrops)) {
    return 'الحقل "wrongDrops" غير صالح.';
  }
  for (const [govId, count] of Object.entries(rawProg.wrongDrops)) {
    if (!pack.governoratesById.has(govId)) {
      return `معرف المحافظة "${govId}" في سجل الأخطاء غير معروف في هذه الخريطة.`;
    }
    if (typeof count !== 'number' || !Number.isFinite(count) || count < 0) {
      return `قيمة عدد الأخطاء للمحافظة "${govId}" غير صالحة.`;
    }
  }

  if (rawProg.bestTimesSec !== undefined) {
    if (!isPlainRecord(rawProg.bestTimesSec)) {
      return 'الحقل "bestTimesSec" غير صالح.';
    }
    for (const [lvl, sec] of Object.entries(rawProg.bestTimesSec)) {
      if (!['explorer', 'adventurer', 'expert'].includes(lvl)) {
        return `اسم مستوى غير معروف في أفضل الأوقات: "${lvl}".`;
      }
      if (sec !== undefined && (typeof sec !== 'number' || !Number.isFinite(sec) || sec <= 0)) {
        return `قيمة الوقت الأفضل للمستوى "${lvl}" غير صالحة.`;
      }
    }
  }

  return null;
}

export function parseAndValidateBackup(
  rawText: string,
  fileSizeBytes: number,
  loadedPack: LoadedPack,
): BackupParseResult {
  if (fileSizeBytes > MAX_BACKUP_FILE_BYTES) {
    return {
      ok: false,
      error: 'حجم الملف يتجاوز الحد الأقصى المسموح به (2 ميجابايت).',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: 'الملف المختار ليس بصيغة JSON صالحة أو قد يكون تالفاً.',
    };
  }

  if (!isPlainRecord(parsed)) {
    return { ok: false, error: 'بنية ملف النسخة الاحتياطية غير صالحة.' };
  }

  if (parsed.schemaVersion !== 1) {
    return {
      ok: false,
      error: 'إصدار النسخة الاحتياطية غير مدعوم (المطلوب schemaVersion = 1).',
    };
  }

  if (!Array.isArray(parsed.profiles) || parsed.profiles.length === 0) {
    return {
      ok: false,
      error: 'لا يحتوي الملف على أي ملفات أطفال صالحة.',
    };
  }

  if (typeof parsed.activeProfileId !== 'string' || !parsed.activeProfileId.trim()) {
    return { ok: false, error: 'معرف الملف النشط (activeProfileId) مفقود.' };
  }

  const normalizedProfiles: ChildProfile[] = [];
  const seenProfileIds = new Set<string>();

  for (const rawProfile of parsed.profiles) {
    if (!isPlainRecord(rawProfile)) {
      return { ok: false, error: 'بيانات أحد الأطفال في الملف غير صالحة.' };
    }
    if (typeof rawProfile.id !== 'string' || !rawProfile.id.trim()) {
      return { ok: false, error: 'أحد ملفات الأطفال يفتقد إلى المعرف (id).' };
    }
    if (seenProfileIds.has(rawProfile.id)) {
      return { ok: false, error: `معرف الطفل مكرر في الملف: ${rawProfile.id}` };
    }
    seenProfileIds.add(rawProfile.id);

    if (typeof rawProfile.name !== 'string' || !rawProfile.name.trim()) {
      return { ok: false, error: 'أحد ملفات الأطفال يفتقد إلى الاسم.' };
    }
    if (!isPlainRecord(rawProfile.packs)) {
      return { ok: false, error: `بيانات الحزم للملف "${rawProfile.name}" غير صالحة.` };
    }

    const packsOut: Record<string, PackProgress> = {};
    for (const [packId, rawProg] of Object.entries(rawProfile.packs)) {
      if (packId === loadedPack.packId) {
        const err = validatePackProgressForLoadedPack(rawProg, loadedPack);
        if (err) return { ok: false, error: err };
        packsOut[packId] = normalizePackProgress(rawProg as PackProgress, loadedPack);
      } else {
        if (!isPlainRecord(rawProg)) {
          return { ok: false, error: `بيانات الحزمة "${packId}" غير صالحة.` };
        }
        // Preserve unknown future packId data cleanly
        packsOut[packId] = rawProg as unknown as PackProgress;
      }
    }

    normalizedProfiles.push({
      id: rawProfile.id,
      name: rawProfile.name.trim(),
      avatar:
        typeof rawProfile.avatar === 'string' && rawProfile.avatar
          ? rawProfile.avatar
          : PROFILE_AVATARS[0],
      createdAt:
        typeof rawProfile.createdAt === 'string'
          ? rawProfile.createdAt
          : new Date().toISOString(),
      updatedAt:
        typeof rawProfile.updatedAt === 'string'
          ? rawProfile.updatedAt
          : new Date().toISOString(),
      packs: packsOut,
    });
  }

  const activeExists = normalizedProfiles.some((p) => p.id === parsed.activeProfileId);
  const store: ProgressStoreState = {
    schemaVersion: 1,
    activeProfileId: activeExists
      ? (parsed.activeProfileId as string)
      : normalizedProfiles[0].id,
    profiles: normalizedProfiles,
  };

  return {
    ok: true,
    store,
    summary: {
      profileCount: normalizedProfiles.length,
      profileNames: normalizedProfiles.map((p) => p.name),
    },
  };
}

function mergeTwoPackProgresses(
  existing: PackProgress | undefined,
  incoming: PackProgress | undefined,
  loadedPack: LoadedPack,
): PackProgress {
  const a = existing ?? createEmptyPackProgress();
  const b = incoming ?? createEmptyPackProgress();

  const union = (x: string[], y: string[]) => Array.from(new Set([...x, ...y]));

  const mergedWrongDrops: Record<string, number> = { ...a.wrongDrops };
  for (const [govId, count] of Object.entries(b.wrongDrops)) {
    mergedWrongDrops[govId] = Math.max(mergedWrongDrops[govId] ?? 0, count);
  }

  const mergedBestTimes: Partial<Record<LevelId, number>> = {};
  for (const lvl of ['explorer', 'adventurer', 'expert'] as const) {
    const tA = a.bestTimesSec[lvl];
    const tB = b.bestTimesSec[lvl];
    const validA = typeof tA === 'number' && Number.isFinite(tA) && tA > 0 ? tA : undefined;
    const validB = typeof tB === 'number' && Number.isFinite(tB) && tB > 0 ? tB : undefined;
    if (validA !== undefined && validB !== undefined) {
      mergedBestTimes[lvl] = Math.min(validA, validB);
    } else if (validA !== undefined) {
      mergedBestTimes[lvl] = validA;
    } else if (validB !== undefined) {
      mergedBestTimes[lvl] = validB;
    }
  }

  const mergedRaw: PackProgress = {
    completedByLevel: {
      explorer: union(a.completedByLevel.explorer, b.completedByLevel.explorer),
      adventurer: union(a.completedByLevel.adventurer, b.completedByLevel.adventurer),
      expert: union(a.completedByLevel.expert, b.completedByLevel.expert),
    },
    bonusQuizSolvedIds: union(a.bonusQuizSolvedIds, b.bonusQuizSolvedIds),
    badges: union(a.badges, b.badges),
    stars: 0,
    wrongDrops: mergedWrongDrops,
    bestTimesSec: mergedBestTimes,
  };

  return normalizePackProgress(mergedRaw, loadedPack);
}

function isUntouchedDefaultProfile(profile: ChildProfile): boolean {
  if (profile.name !== 'المستكشف الصغير') return false;
  return Object.values(profile.packs).every(
    (p) =>
      p.stars === 0 &&
      Object.keys(p.wrongDrops ?? {}).length === 0 &&
      (p.completedByLevel?.explorer?.length ?? 0) === 0 &&
      (p.completedByLevel?.adventurer?.length ?? 0) === 0 &&
      (p.completedByLevel?.expert?.length ?? 0) === 0 &&
      (p.bonusQuizSolvedIds?.length ?? 0) === 0,
  );
}

/**
 * Strictly idempotent Smart Merge: re-importing the exact same backup file twice
 * produces identical completedByLevel, bonusQuizSolvedIds, badges, wrongDrops, and stars.
 */
export function mergeBackupStores(
  currentState: ProgressStoreState,
  importedState: ProgressStoreState,
  loadedPack: LoadedPack,
): ProgressStoreState {
  // If local storage only holds a fresh untouched auto-created default placeholder,
  // avoid creating a duplicate blank default profile alongside the restored backup.
  if (
    currentState.profiles.length === 1 &&
    isUntouchedDefaultProfile(currentState.profiles[0]) &&
    importedState.profiles.length > 0
  ) {
    return replaceStoreWithBackup(importedState, loadedPack);
  }

  const byId = new Map<string, ChildProfile>();
  for (const prof of currentState.profiles) {
    byId.set(prof.id, prof);
  }

  for (const inc of importedState.profiles) {
    const cur = byId.get(inc.id);
    if (!cur) {
      const normalizedPacks: Record<string, PackProgress> = { ...inc.packs };
      if (normalizedPacks[loadedPack.packId]) {
        normalizedPacks[loadedPack.packId] = normalizePackProgress(
          normalizedPacks[loadedPack.packId],
          loadedPack,
        );
      }
      byId.set(inc.id, { ...inc, packs: normalizedPacks });
      continue;
    }

    const allPackIds = new Set([...Object.keys(cur.packs), ...Object.keys(inc.packs)]);
    const mergedPacks: Record<string, PackProgress> = {};
    for (const pId of allPackIds) {
      if (pId === loadedPack.packId) {
        mergedPacks[pId] = mergeTwoPackProgresses(cur.packs[pId], inc.packs[pId], loadedPack);
      } else {
        mergedPacks[pId] = cur.packs[pId] ?? inc.packs[pId];
      }
    }

    byId.set(inc.id, {
      ...cur,
      name: cur.name || inc.name,
      avatar: cur.avatar || inc.avatar,
      updatedAt: new Date().toISOString(),
      packs: mergedPacks,
    });
  }

  const profiles = Array.from(byId.values());
  const activeValid = profiles.some((p) => p.id === currentState.activeProfileId);

  return {
    schemaVersion: 1,
    activeProfileId: activeValid ? currentState.activeProfileId : profiles[0].id,
    profiles,
  };
}

export function replaceStoreWithBackup(
  importedState: ProgressStoreState,
  loadedPack: LoadedPack,
): ProgressStoreState {
  const profiles = importedState.profiles.map((prof) => {
    const nextPacks: Record<string, PackProgress> = { ...prof.packs };
    if (nextPacks[loadedPack.packId]) {
      nextPacks[loadedPack.packId] = normalizePackProgress(
        nextPacks[loadedPack.packId],
        loadedPack,
      );
    }
    return {
      ...prof,
      packs: nextPacks,
    };
  });

  const activeValid = profiles.some((p) => p.id === importedState.activeProfileId);
  return {
    schemaVersion: 1,
    activeProfileId: activeValid ? importedState.activeProfileId : profiles[0].id,
    profiles,
  };
}
