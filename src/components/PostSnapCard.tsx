import { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  HelpCircle,
  MapPin,
  MessageCircle,
  Sparkles,
  Users,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import { resolvePackAssetUrl, type LoadedPack } from '../core/content/packLoader';
import { STAR_REWARDS } from '../core/game/badges';
import type { GovernorateData, LevelId } from '../types/schema';

export interface PostSnapCardProps {
  pack: LoadedPack;
  governorate: GovernorateData;
  levelId: LevelId;
  activeVoiceUrl: string | null;
  /** Recorded answer id for this governorate's Level 2 bonus neighbor question in the current round */
  bonusSelectedOptionId?: string;
  /** Whether this governorate's bonus quiz was already rewarded before opening/switching to this card */
  isBonusAlreadySolved: boolean;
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
  isBonusAlreadySolved,
  onAnswerBonus,
  onPlayVoice,
  onClose,
}: PostSnapCardProps) {
  // Capture once per card mount (keyed by profileId:govId) so answering never flickers header/feedback copy mid-view
  const [wasAlreadySolvedOnOpen] = useState(() => isBonusAlreadySolved);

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
  const chosenIsCorrect =
    Boolean(bonusQuestion) && bonusSelectedOptionId === bonusQuestion?.correct_id;

  return (
    <aside
      aria-label={`معلومات محافظة ${governorate.name_ar}`}
      data-post-snap-card={governorate.id}
      className="fixed inset-x-0 bottom-0 z-30 max-h-[60dvh] rounded-t-3xl border-t border-teal-200 bg-white shadow-[0_-10px_30px_rgba(15,23,42,0.16)] flex flex-col overflow-hidden lg:static lg:inset-auto lg:z-auto lg:w-[320px] xl:w-[340px] lg:shrink-0 lg:h-full lg:max-h-full lg:rounded-3xl lg:border lg:shadow-sm"
    >
      {/* Pinned Header */}
      <div className="shrink-0 p-3 sm:p-3.5 pb-2.5 border-b border-slate-100 flex items-start gap-2.5 bg-slate-50/60">
        <img
          src={imageUrl}
          alt={`معلم ${governorate.name_ar}`}
          width={52}
          height={52}
          className="w-12 h-12 rounded-2xl shrink-0 object-contain bg-white border border-slate-200"
        />
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
              <CheckCircle2 className="w-3 h-3" />
              تم التثبيت
            </span>
            {region && (
              <span
                className="text-[11px] font-bold px-2 py-0.5 rounded-full truncate max-w-[140px]"
                style={{ backgroundColor: region.soft_color, color: region.accent_color }}
              >
                {region.name_ar}
              </span>
            )}
          </div>
          <h3 className="text-base sm:text-lg font-extrabold text-slate-900 mt-1 leading-tight truncate">
            {governorate.name_ar}
          </h3>
          <p className="text-xs font-semibold text-slate-600 flex items-center gap-1">
            <MapPin className="w-3 h-3 text-teal-600 shrink-0" />
            <span className="truncate">العاصمة: {governorate.capital_ar}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق البطاقة"
          className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Compact Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-3.5 py-2.5 space-y-2.5">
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

        {/* Level 2 Non-Spoiling 1-Click Bonus Neighbor Question */}
        {bonusQuestion && (
          <div
            data-bonus-quiz={governorate.id}
            className="rounded-2xl bg-amber-50/90 border border-amber-200 p-2.5 space-y-2"
          >
            <div
              data-bonus-reward-label="true"
              className="flex items-center gap-1.5 text-xs font-extrabold text-amber-900"
            >
              <HelpCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                {wasAlreadySolvedOnOpen
                  ? 'سؤال إضافي للمراجعة:'
                  : `سؤال إضافي (+${STAR_REWARDS.bonusQuiz} ★):`}
              </span>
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

            {hasAnsweredBonus && (
              <div
                data-bonus-feedback="true"
                className={`rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold flex items-center gap-1.5 ${
                  chosenIsCorrect
                    ? 'bg-emerald-100 text-emerald-900 border border-emerald-200'
                    : 'bg-rose-100 text-rose-900 border border-rose-200'
                }`}
              >
                {chosenIsCorrect ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span>
                      {wasAlreadySolvedOnOpen
                        ? 'إجابة صحيحة! (مراجعة)'
                        : `إجابة صحيحة! +${STAR_REWARDS.bonusQuiz} ★`}
                    </span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-3.5 h-3.5 text-rose-700 shrink-0" />
                    <span>إجابة غير صحيحة — لاحظ المحافظات المجاورة على الخريطة</span>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {/* Level 2/3 Rich Stats & Dialect */}
        {levelId !== 'explorer' && (
          <div className="space-y-1.5 text-xs">
            <div className="grid grid-cols-2 gap-1.5">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-2">
                <div className="text-[10px] text-slate-500 font-bold">السكان (تقريبي)</div>
                <div className="font-extrabold text-slate-800 flex items-center gap-1">
                  <Users className="w-3 h-3 text-teal-600 shrink-0" />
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

      {/* Pinned Bottom Footer (always visible in 1 click without scrolling) */}
      <div className="shrink-0 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:pb-3 border-t border-slate-100 bg-slate-50/80">
        <button
          type="button"
          data-post-snap-continue="true"
          onClick={onClose}
          className="w-full py-2.5 px-4 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white font-extrabold text-sm shadow-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <span>متابعة اللعب</span>
          <ArrowLeft className="w-4 h-4" />
        </button>
      </div>
    </aside>
  );
}
