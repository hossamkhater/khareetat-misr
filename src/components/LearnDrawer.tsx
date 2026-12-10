import { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  MapPin,
  MessageCircle,
  Sparkles,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { resolvePackAssetUrl, type LoadedPack } from '../core/content/packLoader';
import type { AgeGroup, GovernorateData } from '../types/schema';

export interface LearnDrawerProps {
  pack: LoadedPack;
  governorate: GovernorateData | null;
  ageGroup: AgeGroup;
  activeVoiceUrl: string | null;
  onPlayVoice: (relativeAudioPath: string) => void;
  onSelectNeighbor: (neighborId: string) => void;
  onChangeAgeGroup?: (age: AgeGroup) => void;
  onClose: () => void;
}

const MOBILE_AGE_GROUPS: { id: AgeGroup; label: string }[] = [
  { id: '7-9', label: '7–9 سنوات' },
  { id: '10-12', label: '10–12 سنة' },
  { id: '13-14', label: '13–14 سنة' },
];

function formatArabicNumber(n: number): string {
  return new Intl.NumberFormat('ar-EG').format(n);
}

export function LearnDrawer({
  pack,
  governorate,
  ageGroup,
  activeVoiceUrl,
  onPlayVoice,
  onSelectNeighbor,
  onChangeAgeGroup,
  onClose,
}: LearnDrawerProps) {
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const swipeStartYRef = useRef<number | null>(null);

  if (!governorate) {
    return (
      <aside className="hidden lg:flex lg:w-[390px] xl:w-[420px] shrink-0 flex-col justify-center items-center text-center rounded-3xl bg-white/95 border border-slate-200 p-8 shadow-sm">
        <div className="w-16 h-16 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700 mb-4">
          <Compass className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-extrabold text-slate-800 mb-2">
          مرحباً بك في وضع التعلّم
        </h2>
        <p className="text-slate-600 leading-relaxed text-sm">
          اضغط على أي محافظة على الخريطة لتستمع إلى اسمها، وتشاهد المحافظات المجاورة لها، وتقرأ بطاقة المعرفة المناسبة لعمرك.
        </p>
        <div className="mt-6 w-full rounded-2xl bg-amber-50 border border-amber-200/80 p-4 text-xs text-amber-900 font-semibold leading-relaxed">
          تلميح: استخدم أزرار «تكبير الدلتا والقناة» أو اسحب الخريطة لاستكشاف المحافظات الصغيرة بسهولة.
        </div>
      </aside>
    );
  }

  const region = pack.manifest.regions.find((r) => r.id === governorate.region);
  const activeCard =
    governorate.knowledge_cards.find((c) => c.age_group === ageGroup) ??
    governorate.knowledge_cards[0];

  const nameAudioUrl = resolvePackAssetUrl(pack.packId, governorate.audio_file);
  const cardAudioUrl = activeCard?.audio_file
    ? resolvePackAssetUrl(pack.packId, activeCard.audio_file)
    : null;
  const imageUrl = resolvePackAssetUrl(pack.packId, governorate.image_file);

  const isPlayingName = activeVoiceUrl === nameAudioUrl;
  const isPlayingFact = cardAudioUrl !== null && activeVoiceUrl === cardAudioUrl;

  const isExplorer = ageGroup === '7-9';
  const displayedFamous = isExplorer
    ? governorate.famous_for.slice(0, 2)
    : governorate.famous_for;

  const handleTouchStart = (e: React.PointerEvent<HTMLDivElement>) => {
    swipeStartYRef.current = e.clientY;
  };

  const handleTouchEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (swipeStartYRef.current === null) return;
    const dy = e.clientY - swipeStartYRef.current;
    swipeStartYRef.current = null;
    if (dy < -36) setSheetExpanded(true);
    else if (dy > 36) setSheetExpanded(false);
  };

  const content = (
    <div className="space-y-4">
      {/* Header: Badge + Name + Capital + Region */}
      <div className="flex items-start gap-3.5">
        <img
          src={imageUrl}
          alt={`معلم ${governorate.name_ar}`}
          width={76}
          height={76}
          className="w-[72px] h-[72px] rounded-2xl shrink-0 object-contain bg-slate-50 border border-slate-200/80 shadow-xs"
        />
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            {region && (
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold"
                style={{
                  backgroundColor: region.soft_color,
                  color: region.accent_color,
                }}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: region.color }}
                />
                {region.name_ar}
              </span>
            )}
            {ageGroup === '13-14' && (
              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-bold" dir="ltr">
                {governorate.iso_like_code}
              </span>
            )}
          </div>
          <h2 className="text-2xl font-extrabold text-slate-900 leading-tight">
            {governorate.name_ar}
          </h2>
          <p className="text-sm font-semibold text-slate-600 mt-0.5 flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" />
            <span>العاصمة: {governorate.capital_ar}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق البطاقة"
          className="lg:hidden p-1.5 rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Audio Action Buttons */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onPlayVoice(governorate.audio_file)}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl text-sm font-bold border transition-all cursor-pointer ${
            isPlayingName
              ? 'bg-teal-700 text-white border-teal-700 shadow-sm'
              : 'bg-teal-50 text-teal-800 border-teal-200 hover:bg-teal-100'
          }`}
        >
          <Volume2 className="w-4 h-4 shrink-0" />
          <span>استمع للاسم</span>
        </button>

        {activeCard?.audio_file && (
          <button
            type="button"
            onClick={() => onPlayVoice(activeCard.audio_file!)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl text-sm font-bold border transition-all cursor-pointer ${
              isPlayingFact
                ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                : 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100'
            }`}
          >
            <Volume2 className="w-4 h-4 shrink-0" />
            <span>استمع للمعلومة</span>
          </button>
        )}
      </div>

      {/* Age-Calibrated Knowledge Summary */}
      {activeCard && (
        <div className="rounded-2xl bg-gradient-to-br from-teal-50/90 to-emerald-50/70 border border-teal-200/80 p-4">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-teal-800">
              <Sparkles className="w-3.5 h-3.5" />
              بطاقة المعرفة ({activeCard.age_group} سنة)
            </span>
          </div>
          <p className="text-slate-800 font-semibold leading-relaxed text-[15px]">
            {activeCard.summary}
          </p>
        </div>
      )}

      {/* Scaled Geography & Cultural Details for 10–12 & 13–14 */}
      {!isExplorer && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3">
              <div className="text-[11px] font-bold text-slate-500">المساحة التقريبية</div>
              <div className="text-sm font-extrabold text-slate-800 mt-0.5">
                {formatArabicNumber(governorate.area_km2)} كم²
              </div>
            </div>
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3">
              <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                <Users className="w-3 h-3" />
                <span>السكان (تقريبي)</span>
              </div>
              <div className="text-sm font-extrabold text-slate-800 mt-0.5">
                {formatArabicNumber(governorate.population_approx)} نسمة
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3 space-y-2 text-xs">
            <div>
              <span className="font-extrabold text-slate-700">البيئة الجغرافية: </span>
              <span className="font-semibold text-slate-600">{governorate.environment}</span>
            </div>
            <div className="flex items-start gap-1.5 text-slate-600 leading-relaxed">
              <MessageCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
              <span>
                <strong className="text-slate-700">ملاحظة عن اللهجة: </strong>
                {governorate.dialect_note}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Famous Landmarks / Industries */}
      <div>
        <h3 className="text-xs font-extrabold text-slate-500 mb-2">
          أشهر المعالم والأنشطة
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {displayedFamous.map((item) => (
            <span
              key={item}
              className="px-2.5 py-1 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold border border-slate-200/70"
            >
              {item}
            </span>
          ))}
        </div>
      </div>

      {/* Clickable Neighbor Chips */}
      <div className="pt-1 border-t border-slate-100">
        <h3 className="text-xs font-extrabold text-slate-500 mb-2">
          المحافظات المجاورة ({governorate.neighbors.length}) — اضغط للاستكشاف:
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {governorate.neighbors.map((nId) => {
            const neighbor = pack.governoratesById.get(nId);
            if (!neighbor) return null;
            return (
              <button
                key={nId}
                type="button"
                onClick={() => onSelectNeighbor(nId)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300/80 text-xs font-bold transition-colors cursor-pointer"
              >
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                <span>{neighbor.name_ar}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop RTL Side Panel */}
      <aside className="hidden lg:block lg:w-[390px] xl:w-[420px] shrink-0 rounded-3xl bg-white border border-slate-200 p-5 shadow-sm overflow-y-auto max-h-full">
        {content}
      </aside>

      {/* Tablet / Mobile Swipe-Friendly Bottom Sheet (max 60dvh, upper map visible) */}
      <section
        aria-label={`معلومات محافظة ${governorate.name_ar}`}
        data-learn-bottom-sheet="true"
        className={`lg:hidden fixed inset-x-0 bottom-0 z-30 bg-white rounded-t-3xl border-t border-slate-200 shadow-[0_-10px_30px_rgba(15,23,42,0.14)] transition-[max-height] duration-200 flex flex-col overflow-hidden ${
          sheetExpanded ? 'max-h-[60dvh]' : 'max-h-[46dvh]'
        }`}
      >
        <div
          onPointerDown={handleTouchStart}
          onPointerUp={handleTouchEnd}
          onClick={() => setSheetExpanded((v) => !v)}
          className="flex items-center justify-between px-4 py-2 border-b border-slate-100 cursor-pointer touch-pan-y shrink-0"
        >
          <span className="text-xs font-bold text-slate-400">
            {sheetExpanded ? 'اسحب للأسفل للتصغير' : 'اسحب للأعلى للمزيد'}
          </span>
          <div className="w-10 h-1.5 rounded-full bg-slate-300" />
          <span className="text-teal-700 flex items-center gap-0.5 text-xs font-bold">
            {sheetExpanded ? (
              <>
                <span>تصغير</span>
                <ChevronDown className="w-4 h-4" />
              </>
            ) : (
              <>
                <span>توسيع</span>
                <ChevronUp className="w-4 h-4" />
              </>
            )}
          </span>
        </div>

        <div className="flex-1 min-h-0 p-4 overflow-y-auto space-y-3">
          {onChangeAgeGroup && (
            <div className="flex items-center gap-1 bg-amber-50 border border-amber-200/80 p-1 rounded-xl w-fit">
              {MOBILE_AGE_GROUPS.map((grp) => (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() => onChangeAgeGroup(grp.id)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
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
          {content}
        </div>

        <div className="shrink-0 px-4 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] border-t border-slate-100 bg-slate-50/80">
          <button
            type="button"
            data-learn-sheet-close="true"
            onClick={onClose}
            className="w-full py-2 px-4 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white font-extrabold text-sm cursor-pointer"
          >
            متابعة الاستكشاف
          </button>
        </div>
      </section>
    </>
  );
}
