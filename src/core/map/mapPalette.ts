/**
 * Non-colliding, high-contrast visual role palette shared across MapBoard, MagnifierLens,
 * PieceTray, and the HTML drag layer:
 * - Sea / canvas background: cool sea-blue (#bae6fd .. #e0f2fe)
 * - Active dragged / selected piece: vivid cobalt royal blue (#2563eb) with double halo (#ffffff + #0f172a)
 * - Neighbors & progressive hints: warm amber/gold (#f59e0b) with dark bronze border (#78350f)
 * - Placed governorates: saturated non-amber jewel palette with #0f172a border
 * - Level 2/3 unplaced land: high-contrast neutral/ivory (#fffbeb / #f8fafc)
 * - Level 1 inactive surroundings: muted slate (#cbd5e1 fill, #94a3b8 stroke)
 */

const PLACED_JEWEL_BY_REGION: Record<string, string> = {
  delta: '#10b981', // saturated emerald
  canal_sinai: '#0d9488', // saturated teal
  greater_cairo: '#e11d48', // saturated rose (explicitly non-amber)
  upper_egypt: '#db2777', // saturated magenta-crimson
  frontier: '#7c3aed', // saturated royal violet
};

const FALLBACK_JEWEL_PALETTE = ['#10b981', '#0d9488', '#e11d48', '#7c3aed', '#0891b2'];

export function getPlacedJewelFill(regionId: string): string {
  if (PLACED_JEWEL_BY_REGION[regionId]) {
    return PLACED_JEWEL_BY_REGION[regionId];
  }
  let hash = 0;
  for (let i = 0; i < regionId.length; i += 1) {
    hash = (hash * 31 + regionId.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_JEWEL_PALETTE[hash % FALLBACK_JEWEL_PALETTE.length];
}

export const MAP_COLORS = {
  seaBgHex: '#bae6fd',
  surroundingMutedFill: '#cbd5e1',
  surroundingMutedStroke: '#94a3b8',
  level1UnplacedStroke: '#334155',
  level2UnplacedFill: '#fffbeb',
  level2UnplacedStroke: '#475569',
  level3BlankFill: '#f8fafc',
  level3OuterStroke: '#0f172a',
  placedStroke: '#0f172a',
  neighborFill: '#f59e0b',
  neighborStroke: '#78350f',
  activeSelectedFill: '#2563eb',
  draggedFill: '#2563eb',
  draggedHaloStroke: '#ffffff',
  draggedInnerStroke: '#0f172a',
  labelPillFill: '#ffffff',
  labelPillBorder: '#94a3b8',
  labelText: '#0f172a',
  trayNeutralFill: '#64748b',
  trayStroke: '#0f172a',
} as const;
