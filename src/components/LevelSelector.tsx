import { BookOpen, CheckCircle2, Compass, Map as MapIcon, Trophy } from 'lucide-react';
import type { LoadedPack } from '../core/content/packLoader';
import type { GameMode, PackProgress, RegionId } from '../types/schema';

export interface LevelSelectorProps {
  pack: LoadedPack;
  mode: GameMode;
  selectedRegion: RegionId;
  packProgress: PackProgress;
  onChangeMode: (mode: GameMode) => void;
  onChangeRegion: (region: RegionId) => void;
}

const MODE_OPTIONS: { id: GameMode; label: string; icon: typeof BookOpen }[] = [
  { id: 'learn', label: 'وضع التعلّم', icon: BookOpen },
  { id: 'explorer', label: 'المستكشف (7–9)', icon: Compass },
  { id: 'adventurer', label: 'المغامر (10–12)', icon: MapIcon },
  { id: 'expert', label: 'الخبير (13–14)', icon: Trophy },
];

export function LevelSelector({
  pack,
  mode,
  selectedRegion,
  packProgress,
  onChangeMode,
  onChangeRegion,
}: LevelSelectorProps) {
  const explorerCompletedSet = new Set(packProgress.completedByLevel.explorer);

  return (
    <div className="flex flex-col gap-2">
      <nav
        aria-label="أوضاع اللعب"
        className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-2xl"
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
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                isActive
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'text-slate-600 hover:text-teal-900 hover:bg-white/70'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{opt.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Level 1 Region Picker with subtle mastery indicators */}
      {mode === 'explorer' && (
        <div
          aria-label="اختيار إقليم اللعب"
          className="flex flex-wrap items-center gap-1.5"
        >
          <span className="text-xs font-extrabold text-slate-500 ms-1">اختر الإقليم:</span>
          {pack.manifest.regions.map((region) => {
            const regionGovs = pack.dataset.governorates.filter((g) => g.region === region.id);
            const count = regionGovs.length;
            const isMastered =
              count > 0 && regionGovs.every((g) => explorerCompletedSet.has(g.id));
            const isSelected = selectedRegion === region.id;
            return (
              <button
                key={region.id}
                type="button"
                data-level1-region={region.id}
                data-region-mastered={isMastered ? 'true' : 'false'}
                onClick={() => onChangeRegion(region.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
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
                <span>{region.name_ar}</span>
                <span
                  className={`text-[10px] px-1.5 rounded-full ${
                    isSelected ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {count}
                </span>
                {isMastered && (
                  <CheckCircle2
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isSelected ? 'text-white' : 'text-emerald-600'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
