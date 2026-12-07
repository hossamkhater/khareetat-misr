import type { LoadedPack } from '../content/packLoader';
import type { GovernorateData, LevelId, RegionId } from '../../types/schema';

export interface ProgressiveHint {
  step: number;
  text: string;
  shouldPulseTarget: boolean;
}

export function shuffleArray<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function getRoundGovernorates(
  pack: LoadedPack,
  levelId: LevelId,
  regionId: RegionId,
): GovernorateData[] {
  if (levelId === 'explorer') {
    return shuffleArray(pack.dataset.governorates.filter((g) => g.region === regionId));
  }
  if (levelId === 'adventurer') {
    return shuffleArray(pack.dataset.governorates);
  }
  // Level 3 (expert): sorted alphabetically (أ -> ي) in tray for fast scanning
  return [...pack.dataset.governorates].sort((a, b) => a.name_ar.localeCompare(b.name_ar, 'ar'));
}

export function getExpertTargetQueue(pack: LoadedPack): string[] {
  return shuffleArray(pack.dataset.governorates.map((g) => g.id));
}

function findNonSpoilingFamousFor(gov: GovernorateData): string | null {
  const bareName = gov.name_ar.replace(/^ال/, '');
  for (const item of gov.famous_for) {
    if (!item.includes(gov.name_ar) && !item.includes(bareName)) {
      return item;
    }
  }
  return null;
}

function buildCapitalOrLandmarkHint(gov: GovernorateData): string {
  if (gov.capital_ar !== gov.name_ar) {
    return `عاصمة هذه المحافظة هي مدينة ${gov.capital_ar}.`;
  }
  const safeHighlight = findNonSpoilingFamousFor(gov);
  if (safeHighlight) {
    return `بيئتها ${gov.environment}، وتشتهر بـ: ${safeHighlight}.`;
  }
  return `تتميز هذه المحافظة ببيئة ${gov.environment}.`;
}

function buildNeighborHint(gov: GovernorateData, pack: LoadedPack): string {
  const advCard = gov.knowledge_cards.find((c) => c.level_id === 'adventurer');
  const preferredNeighborId = advCard?.neighbor_question?.correct_id ?? gov.neighbors[0];
  const neighbor = preferredNeighborId ? pack.governoratesById.get(preferredNeighborId) : null;
  if (neighbor) {
    return `تجاور محافظة ${neighbor.name_ar}.`;
  }
  return 'انظر إلى موقعها بين المحافظات المجاورة على الخريطة.';
}

/**
 * Generates non-redundant, non-spoiling progressive hints:
 * - Level 1 (region already chosen): Attempt 1 -> Capital/Environment -> Attempt 2 -> Neighbor -> Attempt 3+ -> Pulse
 * - Levels 2 & 3: Attempt 1 -> Region -> Attempt 2 -> Capital/Environment -> Attempt 3 -> Neighbor -> Attempt 4+ -> Pulse
 */
export function buildProgressiveHint(
  gov: GovernorateData,
  attemptNumber: number,
  levelId: LevelId,
  pack: LoadedPack,
): ProgressiveHint {
  if (levelId === 'explorer') {
    if (attemptNumber <= 1) {
      return {
        step: 1,
        text: `تلميح (١): ${buildCapitalOrLandmarkHint(gov)}`,
        shouldPulseTarget: false,
      };
    }
    if (attemptNumber === 2) {
      return {
        step: 2,
        text: `تلميح (٢): ${buildNeighborHint(gov, pack)}`,
        shouldPulseTarget: false,
      };
    }
    return {
      step: 3,
      text: 'تلميح (٣): راقب الوميض الذهبي اللطيف على الخريطة لتعرف مكانها!',
      shouldPulseTarget: true,
    };
  }

  // Levels 2 & 3
  if (attemptNumber <= 1) {
    const region = pack.manifest.regions.find((r) => r.id === gov.region);
    return {
      step: 1,
      text: `تلميح (١): تقع هذه المحافظة في ${region?.name_ar ?? gov.region}.`,
      shouldPulseTarget: false,
    };
  }
  if (attemptNumber === 2) {
    return {
      step: 2,
      text: `تلميح (٢): ${buildCapitalOrLandmarkHint(gov)}`,
      shouldPulseTarget: false,
    };
  }
  if (attemptNumber === 3) {
    return {
      step: 3,
      text: `تلميح (٣): ${buildNeighborHint(gov, pack)}`,
      shouldPulseTarget: false,
    };
  }
  return {
    step: 4,
    text: 'تلميح (٤): راقب الوميض الذهبي اللطيف على الخريطة!',
    shouldPulseTarget: true,
  };
}
