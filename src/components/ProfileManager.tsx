import { useState } from 'react';
import {
  Award,
  Check,
  Clock,
  DatabaseBackup,
  Edit3,
  Lock,
  Plus,
  Star,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type { LoadedPack } from '../core/content/packLoader';
import { getBadgeDefinitions } from '../core/game/badges';
import {
  getActiveProfile,
  getPackProgress,
  getUniqueCompletedCount,
  PROFILE_AVATARS,
} from '../core/storage/progressStore';
import type { LevelId, ProgressStoreState } from '../types/schema';

export interface ProfileManagerProps {
  pack: LoadedPack;
  storeState: ProgressStoreState;
  onClose: () => void;
  onSelectProfile: (profileId: string) => void;
  onCreateProfile: (name: string, avatar: string) => void;
  onUpdateProfile: (profileId: string, name: string, avatar: string) => void;
  onDeleteProfile: (profileId: string) => void;
  onOpenBackup: () => void;
}

const LEVEL_ROWS: { id: LevelId; label: string; colorClass: string }[] = [
  { id: 'explorer', label: 'المستكشف (7–9)', colorClass: 'bg-emerald-500' },
  { id: 'adventurer', label: 'المغامر (10–12)', colorClass: 'bg-sky-500' },
  { id: 'expert', label: 'الخبير (13–14)', colorClass: 'bg-indigo-600' },
];

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function ProfileManager({
  pack,
  storeState,
  onClose,
  onSelectProfile,
  onCreateProfile,
  onUpdateProfile,
  onDeleteProfile,
  onOpenBackup,
}: ProfileManagerProps) {
  const activeProfile = getActiveProfile(storeState);
  const activeProgress = getPackProgress(activeProfile, pack.packId);
  const totalGovs = pack.dataset.governorates.length;
  const allBadges = getBadgeDefinitions(pack);
  const earnedSet = new Set(activeProgress.badges);

  const [formMode, setFormMode] = useState<'none' | 'create' | 'edit'>('none');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [avatarInput, setAvatarInput] = useState<string>(PROFILE_AVATARS[1]);

  const startCreate = () => {
    setFormMode('create');
    setEditingId(null);
    setNameInput('');
    setAvatarInput(PROFILE_AVATARS[1]);
  };

  const startEdit = (id: string, curName: string, curAvatar: string) => {
    setFormMode('edit');
    setEditingId(id);
    setNameInput(curName);
    setAvatarInput(curAvatar);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) return;
    if (formMode === 'create') {
      onCreateProfile(trimmed, avatarInput);
    } else if (formMode === 'edit' && editingId) {
      onUpdateProfile(editingId, trimmed, avatarInput);
    }
    setFormMode('none');
    setEditingId(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ملفات الأطفال ولوحة الإنجاز"
      data-profile-manager="true"
      className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
    >
      <div className="w-full max-w-3xl max-h-[90dvh] rounded-3xl bg-white border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50/80 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="text-2xl">{activeProfile.avatar}</span>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                ملفات المستكشفين ولوحة الإنجاز
              </h2>
              <p className="text-xs font-semibold text-slate-500">
                اختر طفلاً أو أضف ملفاً جديداً لمتابعة التقدم والشارات
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-open-backup="true"
              onClick={onOpenBackup}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-extrabold cursor-pointer"
            >
              <DatabaseBackup className="w-4 h-4" />
              <span>النسخ الاحتياطي والاستعادة</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="p-2 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-6">
          {/* Profiles Row */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-slate-800">
                الأطفال المسجلون ({storeState.profiles.length})
              </h3>
              <button
                type="button"
                data-add-profile-btn="true"
                onClick={startCreate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>طفل جديد</span>
              </button>
            </div>

            {formMode !== 'none' && (
              <form
                onSubmit={handleSubmitForm}
                data-profile-form="true"
                className="rounded-2xl bg-teal-50/70 border border-teal-200 p-4 space-y-3"
              >
                <div className="text-xs font-extrabold text-teal-900">
                  {formMode === 'create' ? 'إضافة ملف طفل جديد' : 'تعديل الملف الشخصي'}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="اكتب اسم الطفل (مثال: عمر، سلمى)"
                    maxLength={28}
                    required
                    data-profile-name-input="true"
                    className="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl bg-white border border-teal-300 text-sm font-bold text-slate-900 select-text focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                  <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-teal-200">
                    {PROFILE_AVATARS.map((av) => (
                      <button
                        key={av}
                        type="button"
                        data-avatar-option={av}
                        aria-label={`اختيار رمز ${av}`}
                        onClick={() => setAvatarInput(av)}
                        className={`w-8 h-8 rounded-lg flex items-center justify-center text-lg cursor-pointer ${
                          avatarInput === av
                            ? 'bg-teal-600 ring-2 ring-teal-300'
                            : 'hover:bg-slate-100'
                        }`}
                      >
                        {av}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    data-profile-save-btn="true"
                    className="px-4 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold cursor-pointer"
                  >
                    {formMode === 'create' ? 'حفظ وبدء اللعب' : 'حفظ التعديل'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormMode('none')}
                    className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-600 text-xs font-bold cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {storeState.profiles.map((prof) => {
                const isActive = prof.id === activeProfile.id;
                const pProg = getPackProgress(prof, pack.packId);
                const mastered = getUniqueCompletedCount(pProg);
                return (
                  <div
                    key={prof.id}
                    data-profile-card={prof.id}
                    className={`rounded-2xl border p-3 flex items-center justify-between gap-2 transition-all ${
                      isActive
                        ? 'bg-teal-50/70 border-teal-500 shadow-xs'
                        : 'bg-white border-slate-200 hover:border-teal-300'
                    }`}
                  >
                    <button
                      type="button"
                      data-select-profile={prof.id}
                      onClick={() => onSelectProfile(prof.id)}
                      className="flex items-center gap-2.5 flex-1 min-w-0 text-right cursor-pointer"
                    >
                      <span className="w-10 h-10 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-xl shrink-0">
                        {prof.avatar}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-extrabold text-slate-900 truncate">
                            {prof.name}
                          </span>
                          {isActive && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold bg-teal-700 text-white px-2 py-0.5 rounded-full">
                              <UserCheck className="w-3 h-3" />
                              نشط
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2.5 text-[11px] font-bold text-slate-500 mt-0.5">
                          <span className="inline-flex items-center gap-0.5 text-amber-600">
                            <Star className="w-3 h-3 fill-amber-400" />
                            {pProg.stars}
                          </span>
                          <span>
                            {mastered}/{totalGovs} محافظة
                          </span>
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEdit(prof.id, prof.name, prof.avatar)}
                        aria-label={`تعديل ${prof.name}`}
                        className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500 cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={storeState.profiles.length <= 1}
                        onClick={() => onDeleteProfile(prof.id)}
                        aria-label={`حذف ${prof.name}`}
                        title={
                          storeState.profiles.length <= 1
                            ? 'لا يمكن حذف الملف الوحيد'
                            : 'حذف الملف'
                        }
                        className="p-1.5 rounded-xl hover:bg-rose-50 text-slate-400 hover:text-rose-600 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Active Profile Mastery Progress */}
          <section className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-slate-800">
                تقدم {activeProfile.name} في {pack.manifest.title_ar}
              </h3>
              <div className="flex items-center gap-2 text-xs font-extrabold">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-100 text-amber-900">
                  <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-600" />
                  <span>{activeProgress.stars} نجمة</span>
                </span>
                <span className="px-2.5 py-1 rounded-xl bg-teal-100 text-teal-900">
                  أسئلة الجوار: {activeProgress.bonusQuizSolvedIds.length}/{totalGovs}
                </span>
              </div>
            </div>

            <div className="space-y-2.5">
              {LEVEL_ROWS.map((row) => {
                const count = activeProgress.completedByLevel[row.id].length;
                const pct = Math.round((count / totalGovs) * 100);
                const bestSec = activeProgress.bestTimesSec[row.id];
                return (
                  <div key={row.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-slate-700">{row.label}</span>
                      <div className="flex items-center gap-2">
                        {bestSec !== undefined && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-lg" dir="ltr">
                            <Clock className="w-3 h-3" />
                            {formatDuration(bestSec)}
                          </span>
                        )}
                        <span className="text-slate-800 font-extrabold">
                          {count} / {totalGovs}
                        </span>
                      </div>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${row.colorClass}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Badges Showcase */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-1.5">
                <Award className="w-4 h-4 text-amber-600" />
                <span>الشارات ({activeProgress.badges.length} / {allBadges.length})</span>
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {allBadges.map((badge) => {
                const unlocked = earnedSet.has(badge.id);
                return (
                  <div
                    key={badge.id}
                    data-badge-card={badge.id}
                    data-badge-unlocked={unlocked ? 'true' : 'false'}
                    className={`rounded-2xl border p-3 flex items-start gap-2.5 transition-colors ${
                      unlocked
                        ? 'bg-amber-50/75 border-amber-300'
                        : 'bg-slate-50 border-slate-200 opacity-75'
                    }`}
                  >
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-white"
                      style={{
                        backgroundColor: unlocked ? badge.color : '#cbd5e1',
                      }}
                    >
                      {unlocked ? (
                        <Check className="w-5 h-5" />
                      ) : (
                        <Lock className="w-4 h-4 text-slate-600" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-900">
                        {badge.title_ar}
                      </div>
                      <p className="text-[11px] font-semibold text-slate-600 leading-snug mt-0.5">
                        {badge.description_ar}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
