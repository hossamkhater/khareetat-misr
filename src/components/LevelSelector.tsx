import { BookOpen, CheckCircle2, Compass, Map as MapIcon, Trophy } from 'lucide-react';
import type { LoadedPack } from '../core/content/packLoader';
import type { GameMode, PackProgress, RegionId } from '../types/schema';

export interface LevelSelectorProps {
  mode: GameMode;
  onChangeMode: (mode: GameMode) => void;
  className?: string;
}

const MODE_OPTIONS: {
  id: GameMode;
  shortLabel: string;
  fullLabel: string;
  icon: typeof BookOpen;
}[] = [
  { id: 'learn', shortLabel: 'التعلّم', fullLabel: 'وضع التعلّم', icon: BookOpen },
  { id: 'explorer', shortLabel: 'المستكشف', fullLabel: 'المستكشف (7–9)', icon: Compass },
  { id: 'adventurer', shortLabel: 'المغامر', fullLabel: 'المغامر (10–12)', icon: MapIcon },
  { id: 'expert', shortLabel: 'الخبير', fullLabel: 'الخبير (13–14)', icon: Trophy },
];

export function formatShortRegionName(nameAr: string): string {
  return nameAr
    .replace(/^إقليم\s+/, '')
    .replace(' الكبرى', '')
    .replace(/^المحافظات\s+ال/, 'ال');
}

export function LevelSelector({ mode, onChangeMode, className = '' }: LevelSelectorProps) {
  return (
    <nav
      aria-label="أوضاع اللعب"
      className={`flex flex-nowrap lg:flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-2xl overflow-x-auto no-scrollbar ${className}`}
    >
      {MODE_OPTIONS.map((opt) => {
        const Icon = opt.icon;
        const isActive = mode === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            data-mode-tab={opt.id}
            onClick={() => onChangeMode(opt.id)}
            className={`inline-flex items-center justify-center gap-1 sm:gap-1.5 min-h-[44px] lg:min-h-0 px-2.5 sm:px-3 py-1.5 rounded-xl text-[14px] lg:text-xs font-extrabold transition-all shrink-0 whitespace-nowrap cursor-pointer ${
              isActive
                ? 'bg-teal-700 text-white shadow-xs'
                : 'text-slate-700 hover:text-teal-900 hover:bg-white/70'
            }`}
          >
            <Icon className="w-4 h-4 lg:w-3.5 lg:h-3.5 shrink-0" />
            <span className="sm:hidden">{opt.shortLabel}</span>
            <span className="hidden sm:inline">{opt.fullLabel}</span>
          </button>
        );
      })}
    </nav>
  );
}

export interface ExplorerRegionStripProps {
  pack: LoadedPack;
  selectedRegion: RegionId;
  packProgress: PackProgress;
  placedIds: Set<string>;
  onChangeRegion: (region: RegionId) => void;
}

export function ExplorerRegionStrip({
  pack,
  selectedRegion,
  packProgress,
  placedIds,
  onChangeRegion,
}: ExplorerRegionStripProps) {
  const explorerCompletedSet = new Set(packProgress.completedByLevel.explorer);

  return (
    <div
      aria-label="اختيار إقليم اللعب"
      className="flex flex-nowrap lg:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
    >
      <span className="hidden lg:inline text-xs font-extrabold text-slate-500 ms-1 shrink-0">
        اختر الإقليم:
      </span>
      {pack.manifest.regions.map((region) => {
        const regionGovs = pack.dataset.governorates.filter((g) => g.region === region.id);
        const count = regionGovs.length;
        const isMastered =
          count > 0 && regionGovs.every((g) => explorerCompletedSet.has(g.id));
        const isSelected = selectedRegion === region.id;
        const remaining = isSelected
          ? regionGovs.filter((g) => !placedIds.has(g.id)).length
          : regionGovs.filter((g) => !explorerCompletedSet.has(g.id)).length;
        const showCheck = remaining === 0;

        return (
          <button
            key={region.id}
            type="button"
            data-level1-region={region.id}
            data-region-mastered={isMastered ? 'true' : 'false'}
            onClick={() => onChangeRegion(region.id)}
            className={`inline-flex items-center gap-1.5 min-h-[36px] lg:min-h-0 px-2.5 lg:px-3 py-1 rounded-full text-[13px] lg:text-xs font-bold border transition-colors shrink-0 whitespace-nowrap cursor-pointer ${
              isSelected
                ? 'text-white shadow-xs'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
            style={
              isSelected
                ? { backgroundColor: region.color, borderColor: region.color }
                : undefined
            }
          >
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: isSelected ? '#ffffff' : region.color }}
            />
            <span className="lg:hidden">{formatShortRegionName(region.name_ar)}</span>
            <span className="hidden lg:inline">{region.name_ar}</span>
            {showCheck ? (
              <CheckCircle2
                className={`w-3.5 h-3.5 shrink-0 ${
                  isSelected ? 'text-white' : 'text-emerald-600'
                }`}
              />
            ) : (
              <span
                className={`text-[11px] lg:text-[10px] px-1.5 rounded-full font-extrabold ${
                  isSelected ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {remaining}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
