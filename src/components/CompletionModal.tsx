import { ArrowLeft, Award, Clock, RotateCcw, Sparkles, Star, X } from 'lucide-react';
import type { BadgeDefinition } from '../core/game/badges';
import type { LevelId } from '../types/schema';

export interface CompletionModalProps {
  levelId: LevelId;
  titleAr: string;
  placedCount: number;
  wrongCount: number;
  bonusCorrectCount: number;
  bonusTotalCount: number;
  elapsedSeconds: number;
  newlyUnlockedBadges: BadgeDefinition[];
  totalStars: number;
  onReplay: () => void;
  onNextLevel: (() => void) | null;
  onSwitchToLearn: () => void;
  onClose?: () => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function CompletionModal({
  levelId,
  titleAr,
  placedCount,
  wrongCount,
  bonusCorrectCount,
  bonusTotalCount,
  elapsedSeconds,
  newlyUnlockedBadges,
  totalStars,
  onReplay,
  onNextLevel,
  onSwitchToLearn,
  onClose,
}: CompletionModalProps) {
  const attempts = placedCount + wrongCount;
  const accuracy = attempts > 0 ? Math.round((placedCount / attempts) * 100) : 100;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ملخص إتمام المرحلة"
      data-completion-modal="true"
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="relative w-full max-w-md rounded-3xl bg-white border border-amber-200 shadow-2xl p-6 text-center space-y-4">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق ملخص المرحلة"
            className="absolute top-4 end-4 p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
        <div className="w-16 h-16 mx-auto rounded-3xl bg-gradient-to-br from-amber-400 to-amber-600 text-white flex items-center justify-center shadow-lg">
          <Award className="w-9 h-9" />
        </div>

        <div>
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-extrabold mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            إنجاز رائع!
          </span>
          <h2 className="text-2xl font-extrabold text-slate-900">
            أتممت {titleAr} بنجاح!
          </h2>
          <p className="text-xs font-bold text-amber-700 mt-1 inline-flex items-center gap-1">
            <Star className="w-3.5 h-3.5 fill-amber-400" />
            مجموع نجومك الآن: {totalStars} نجمة
          </p>
        </div>

        {newlyUnlockedBadges.length > 0 && (
          <div
            data-unlocked-badges="true"
            className="rounded-2xl bg-amber-50/90 border border-amber-200 p-3 space-y-2 text-right"
          >
            <div className="text-xs font-extrabold text-amber-900">
              شارات جديدة مكتسبة:
            </div>
            <div className="flex flex-wrap gap-1.5">
              {newlyUnlockedBadges.map((b) => (
                <span
                  key={b.id}
                  data-unlocked-badge={b.id}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold text-white shadow-2xs"
                  style={{ backgroundColor: b.color }}
                >
                  <Award className="w-3.5 h-3.5" />
                  {b.title_ar}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3">
            <div className="text-[11px] font-bold text-slate-500">المحافظات</div>
            <div className="text-lg font-extrabold text-teal-800">{placedCount}</div>
          </div>
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3">
            <div className="text-[11px] font-bold text-slate-500">الدقة</div>
            <div className="text-lg font-extrabold text-emerald-700">{accuracy}%</div>
          </div>
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3">
            {levelId === 'adventurer' ? (
              <>
                <div className="text-[11px] font-bold text-slate-500">أسئلة الجوار</div>
                <div className="text-lg font-extrabold text-amber-600">
                  {bonusCorrectCount}/{bonusTotalCount}
                </div>
              </>
            ) : (
              <>
                <div className="text-[11px] font-bold text-slate-500 flex items-center justify-center gap-1">
                  <Clock className="w-3 h-3" />
                  <span>الوقت</span>
                </div>
                <div className="text-lg font-extrabold text-indigo-700" dir="ltr">
                  {formatDuration(elapsedSeconds)}
                </div>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 pt-1">
          <button
            type="button"
            onClick={onReplay}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-sm cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>إعادة اللعب</span>
          </button>

          {onNextLevel ? (
            <button
              type="button"
              onClick={onNextLevel}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white font-extrabold text-sm shadow-sm cursor-pointer"
            >
              <span>المستوى التالي</span>
              <ArrowLeft className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onSwitchToLearn}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white font-extrabold text-sm shadow-sm cursor-pointer"
            >
              <span>العودة للتعلّم</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
