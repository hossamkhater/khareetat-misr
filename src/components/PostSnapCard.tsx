import { CheckCircle2, HelpCircle, MapPin, MessageCircle, Sparkles, Users, Volume2, X, XCircle } from 'lucide-react';
import { resolvePackAssetUrl, type LoadedPack } from '../core/content/packLoader';
import type { GovernorateData, LevelId } from '../types/schema';

export interface PostSnapCardProps {
  pack: LoadedPack;
  governorate: GovernorateData;
  levelId: LevelId;
  activeVoiceUrl: string | null;
  /** Recorded answer id for this governorate's Level 2 bonus neighbor question, if answered */
  bonusSelectedOptionId?: string;
  onAnswerBonus: (govId: string, optionId: string, isCorrect: boolean) => void;
  onPlayVoice: (relativeAudioPath: string) => void;
  onClose: () => void;
}

function formatArabicNumber(n: number): string {
  return new Intl.NumberFormat('ar-EG').format(n);
}

export function PostSnapCard({
  pack,
  governorate,
  levelId,
  activeVoiceUrl,
  bonusSelectedOptionId,
  onAnswerBonus,
  onPlayVoice,
  onClose,
}: PostSnapCardProps) {
  const region = pack.manifest.regions.find((r) => r.id === governorate.region);
  const card =
    governorate.knowledge_cards.find((c) => c.level_id === levelId) ??
    governorate.knowledge_cards[0];

  const nameAudioUrl = resolvePackAssetUrl(pack.packId, governorate.audio_file);
  const factAudioUrl = card?.audio_file
    ? resolvePackAssetUrl(pack.packId, card.audio_file)
    : null;
  const imageUrl = resolvePackAssetUrl(pack.packId, governorate.image_file);

  const isPlayingName = activeVoiceUrl === nameAudioUrl;
  const isPlayingFact = factAudioUrl !== null && activeVoiceUrl === factAudioUrl;
  const bonusQuestion = levelId === 'adventurer' ? card?.neighbor_question : undefined;
  const hasAnsweredBonus = Boolean(bonusSelectedOptionId);

  return (
    <div
      data-post-snap-card={governorate.id}
      className="absolute bottom-3 start-3 z-20 w-[calc(100%-24px)] sm:w-[390px] max-h-[85%] overflow-y-auto rounded-3xl bg-white/97 backdrop-blur-md border border-teal-200 shadow-2xl p-3.5 space-y-2.5"
    >
      <div className="flex items-start gap-3">
        <img
          src={imageUrl}
          alt={`معلم ${governorate.name_ar}`}
          width={56}
          height={56}
          className="w-14 h-14 rounded-2xl shrink-0 object-contain bg-slate-50 border border-slate-200"
        />
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
              <CheckCircle2 className="w-3 h-3" />
              تم التثبيت
            </span>
            {region && (
              <span
                className="text-[11px] font-bold px-2 py-0.5 rounded-full"
                style={{ backgroundColor: region.soft_color, color: region.accent_color }}
              >
                {region.name_ar}
              </span>
            )}
          </div>
          <h3 className="text-lg font-extrabold text-slate-900 mt-1 leading-tight">
            {governorate.name_ar}
          </h3>
          <p className="text-xs font-semibold text-slate-600 flex items-center gap-1">
            <MapPin className="w-3 h-3 text-teal-600" />
            <span>العاصمة: {governorate.capital_ar}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق البطاقة"
          className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Audio Buttons */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => onPlayVoice(governorate.audio_file)}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
            isPlayingName
              ? 'bg-teal-700 text-white border-teal-700'
              : 'bg-teal-50 text-teal-800 border-teal-200 hover:bg-teal-100'
          }`}
        >
          <Volume2 className="w-3.5 h-3.5" />
          <span>استمع للاسم</span>
        </button>

        {card?.audio_file && (
          <button
            type="button"
            onClick={() => onPlayVoice(card.audio_file!)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
              isPlayingFact
                ? 'bg-amber-600 text-white border-amber-600'
                : 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>استمع للمعلومة</span>
          </button>
        )}
      </div>

      {/* Knowledge Summary */}
      {card && (
        <div className="rounded-2xl bg-teal-50/70 border border-teal-200/80 p-2.5 text-xs font-semibold text-slate-800 leading-relaxed">
          <span className="inline-flex items-center gap-1 text-teal-800 font-extrabold mb-0.5">
            <Sparkles className="w-3.5 h-3.5" />
            معلومة سريعة:
          </span>
          <p>{card.summary}</p>
        </div>
      )}

      {/* Level 2 Optional 1-Click Bonus Neighbor Question (placed prominently above secondary metadata) */}
      {bonusQuestion && (
        <div
          data-bonus-quiz={governorate.id}
          className="rounded-2xl bg-amber-50/90 border border-amber-200 p-2.5 space-y-1.5"
        >
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-900">
            <HelpCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>سؤال إضافي (+١ نجمة):</span>
          </div>
          <p className="text-xs font-bold text-slate-800 leading-snug">
            {bonusQuestion.question}
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {bonusQuestion.options.map((opt) => {
              const isChosen = bonusSelectedOptionId === opt.id;
              const isRight = opt.id === bonusQuestion.correct_id;

              let btnClass =
                'bg-white hover:bg-amber-100 text-slate-800 border-amber-200';
              if (hasAnsweredBonus) {
                if (isRight) {
                  btnClass = 'bg-emerald-600 text-white border-emerald-600';
                } else if (isChosen) {
                  btnClass = 'bg-rose-600 text-white border-rose-600';
                } else {
                  btnClass = 'bg-white/60 text-slate-400 border-slate-200';
                }
              }

              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={hasAnsweredBonus}
                  data-bonus-opt={opt.id}
                  onClick={() => onAnswerBonus(governorate.id, opt.id, isRight)}
                  className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-colors flex items-center justify-center gap-1 ${
                    hasAnsweredBonus ? 'cursor-default' : 'cursor-pointer'
                  } ${btnClass}`}
                >
                  {hasAnsweredBonus && isRight && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                  {hasAnsweredBonus && isChosen && !isRight && <XCircle className="w-3.5 h-3.5 shrink-0" />}
                  <span>{opt.name_ar}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Level 2 Rich Stats & Dialect */}
      {levelId !== 'explorer' && (
        <div className="space-y-1.5 text-xs">
          <div className="grid grid-cols-2 gap-1.5">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-2">
              <div className="text-[10px] text-slate-500 font-bold">السكان (تقريبي)</div>
              <div className="font-extrabold text-slate-800 flex items-center gap-1">
                <Users className="w-3 h-3 text-teal-600" />
                <span>{formatArabicNumber(governorate.population_approx)}</span>
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-2">
              <div className="text-[10px] text-slate-500 font-bold">البيئة</div>
              <div className="font-extrabold text-slate-800 line-clamp-1">{governorate.environment}</div>
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-2 flex items-start gap-1.5 text-slate-700">
            <MessageCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
            <span>{governorate.dialect_note}</span>
          </div>
          <div className="flex flex-wrap gap-1">
            {governorate.famous_for.map((item) => (
              <span
                key={item}
                className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold"
              >
                {item}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
