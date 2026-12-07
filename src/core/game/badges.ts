import type { LoadedPack } from '../content/packLoader';
import type { LevelId, PackProgress } from '../../types/schema';

export interface BadgeDefinition {
  id: string;
  title_ar: string;
  description_ar: string;
  category: 'region' | 'mastery' | 'accuracy';
  color: string;
}

const MASTERY_BADGE_META: Record<
  LevelId,
  { id: string; title_ar: string; description_ar: string; color: string }
> = {
  explorer: {
    id: 'mastery:explorer',
    title_ar: 'مكتشف الخريطة',
    description_ar: 'أتممت جميع محافظات الخريطة في مستوى المستكشف',
    color: '#0d9488',
  },
  adventurer: {
    id: 'mastery:adventurer',
    title_ar: 'مغامر الخريطة',
    description_ar: 'أتممت جميع محافظات الخريطة في مستوى المغامر',
    color: '#0284c7',
  },
  expert: {
    id: 'mastery:expert',
    title_ar: 'خبير الجغرافيا',
    description_ar: 'أتممت جميع محافظات الخريطة في مستوى الخبير',
    color: '#4f46e5',
  },
};

export const ACCURACY_BADGE: BadgeDefinition = {
  id: 'accuracy:zero_errors',
  title_ar: 'بطل الدقة',
  description_ar: 'أتممت إقليماً كاملاً أو خريطة كاملة دون أي خطأ في تلك الجولة',
  category: 'accuracy',
  color: '#d97706',
};

/**
 * Dynamically derives all badges from the active content pack without hardcoding
 * pack-specific region IDs or governorate IDs.
 */
export function getBadgeDefinitions(pack: LoadedPack): BadgeDefinition[] {
  const regional: BadgeDefinition[] = pack.manifest.regions.map((region) => ({
    id: `region:${region.id}`,
    title_ar: region.badge_title_ar ?? region.badge_name_ar ?? `بطل ${region.name_ar}`,
    description_ar: `أتممت جميع محافظات ${region.name_ar} في أي مستوى`,
    category: 'region',
    color: region.color,
  }));

  const mastery: BadgeDefinition[] = (['explorer', 'adventurer', 'expert'] as const).map(
    (levelId) => ({
      ...MASTERY_BADGE_META[levelId],
      category: 'mastery',
    }),
  );

  return [...regional, ...mastery, ACCURACY_BADGE];
}

export function evaluateBadges(
  pack: LoadedPack,
  progress: PackProgress,
  options?: { completedRunZeroErrors?: boolean },
): string[] {
  const earned = new Set(progress.badges);

  const completedUnion = new Set([
    ...progress.completedByLevel.explorer,
    ...progress.completedByLevel.adventurer,
    ...progress.completedByLevel.expert,
  ]);

  // 1. Regional Mastery Badges (region:<regionId>)
  for (const region of pack.manifest.regions) {
    const regionGovs = pack.dataset.governorates.filter((g) => g.region === region.id);
    if (regionGovs.length > 0 && regionGovs.every((g) => completedUnion.has(g.id))) {
      earned.add(`region:${region.id}`);
    }
  }

  // 2. Full-Map Mastery Badges per level
  const allGovIds = pack.dataset.governorates.map((g) => g.id);
  if (allGovIds.length > 0) {
    for (const levelId of ['explorer', 'adventurer', 'expert'] as const) {
      const levelSet = new Set(progress.completedByLevel[levelId]);
      if (allGovIds.every((id) => levelSet.has(id))) {
        earned.add(`mastery:${levelId}`);
      }
    }
  }

  // 3. Zero-error current run accuracy badge (never depends on lifetime wrongDrops)
  if (options?.completedRunZeroErrors === true) {
    earned.add(ACCURACY_BADGE.id);
  }

  const validOrder = getBadgeDefinitions(pack).map((b) => b.id);
  const ordered = validOrder.filter((id) => earned.has(id));
  // Preserve any unknown future badge IDs cleanly
  for (const id of earned) {
    if (!ordered.includes(id)) ordered.push(id);
  }
  return ordered;
}

export const STAR_REWARDS = {
  explorerGov: 1,
  adventurerGov: 2,
  expertGov: 3,
  bonusQuiz: 2,
  badge: 5,
} as const;

/**
 * Deterministic star formula — guarantees zero farming and zero merge drift.
 */
export function computeStars(progress: PackProgress): number {
  const explorerPts = new Set(progress.completedByLevel.explorer).size * STAR_REWARDS.explorerGov;
  const adventurerPts =
    new Set(progress.completedByLevel.adventurer).size * STAR_REWARDS.adventurerGov;
  const expertPts = new Set(progress.completedByLevel.expert).size * STAR_REWARDS.expertGov;
  const quizPts = new Set(progress.bonusQuizSolvedIds).size * STAR_REWARDS.bonusQuiz;
  const badgePts = new Set(progress.badges).size * STAR_REWARDS.badge;
  return explorerPts + adventurerPts + expertPts + quizPts + badgePts;
}
