import { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileWarning,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import type { LoadedPack } from '../core/content/packLoader';
import {
  mergeBackupStores,
  parseAndValidateBackup,
  replaceStoreWithBackup,
  triggerBackupDownload,
  type BackupValidationSummary,
} from '../core/storage/backupManager';
import type { ProgressStoreState } from '../types/schema';

export interface BackupModalProps {
  pack: LoadedPack;
  storeState: ProgressStoreState;
  onClose: () => void;
  onApplyStore: (nextStore: ProgressStoreState) => void;
}

type ImportMode = 'merge' | 'replace';

export function BackupModal({
  pack,
  storeState,
  onClose,
  onApplyStore,
}: BackupModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importMode, setImportMode] = useState<ImportMode>('merge');
  const [replaceConfirmed, setReplaceConfirmed] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    store: ProgressStoreState;
    summary: BackupValidationSummary;
  } | null>(null);

  const handleExport = () => {
    triggerBackupDownload(storeState, pack.packId);
    setSuccessMsg('تم تصدير النسخة الاحتياطية بنجاح إلى جهازك.');
    setErrorMsg(null);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setPendingImport(null);
    setReplaceConfirmed(false);

    const text = await file.text();
    const res = parseAndValidateBackup(text, file.size, pack);
    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }
    setPendingImport({ store: res.store, summary: res.summary });
  };

  const handleApplyImport = () => {
    if (!pendingImport) return;
    if (importMode === 'replace' && !replaceConfirmed) return;

    const nextState =
      importMode === 'merge'
        ? mergeBackupStores(storeState, pendingImport.store, pack)
        : replaceStoreWithBackup(pendingImport.store, pack);

    onApplyStore(nextState);
    setPendingImport(null);
    setReplaceConfirmed(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setSuccessMsg(
      importMode === 'merge'
        ? 'تم الدمج الذكي واستعادة التقدم بنجاح دون تكرار النقاط.'
        : 'تم استبدال البيانات بالنسخة الاحتياطية وإعادة ضبط اللوحة.',
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="النسخ الاحتياطي والاستعادة"
      data-backup-modal="true"
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-teal-700" />
            <h2 className="text-base font-extrabold text-slate-900">
              النسخ الاحتياطي واستعادة التقدم
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {/* Export */}
          <section className="rounded-2xl bg-teal-50/70 border border-teal-200 p-4 space-y-2.5">
            <h3 className="text-sm font-extrabold text-teal-950">
              1. حفظ نسخة احتياطية (تصدير JSON)
            </h3>
            <p className="text-xs font-semibold text-slate-600 leading-relaxed">
              احفظ ملفاً يحتوي على جميع ملفات الأطفال ({storeState.profiles.length}) والنجوم والشارات وسجل المراجعة بحيث لا تضيع عند مسح بيانات المتصفح.
            </p>
            <button
              type="button"
              data-export-backup="true"
              onClick={handleExport}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold cursor-pointer shadow-xs"
            >
              <Download className="w-4 h-4" />
              <span>تصدير النسخة الاحتياطية (.json)</span>
            </button>
          </section>

          {/* Import */}
          <section className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900">
              2. استعادة نسخة محفوظة (استيراد JSON)
            </h3>

            <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-white hover:border-teal-500 p-4 cursor-pointer transition-colors">
              <Upload className="w-6 h-6 text-teal-700" />
              <span className="text-xs font-extrabold text-slate-700">
                اختر ملف النسخة الاحتياطية (.json — بحد أقصى 2 ميجابايت)
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                data-import-file="true"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>

            {errorMsg && (
              <div
                role="alert"
                data-backup-error="true"
                className="rounded-2xl bg-rose-50 border border-rose-200 p-3 flex items-start gap-2 text-xs font-bold text-rose-800"
              >
                <FileWarning className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div
                role="status"
                data-backup-success="true"
                className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3 flex items-start gap-2 text-xs font-bold text-emerald-800"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            {pendingImport && (
              <div
                data-import-preview="true"
                className="rounded-2xl bg-white border border-indigo-200 p-3.5 space-y-3"
              >
                <div className="text-xs font-extrabold text-indigo-950">
                  تم التحقق من الملف ({pendingImport.summary.profileCount} ملف):{' '}
                  <span className="font-bold text-slate-600">
                    {pendingImport.summary.profileNames.join('، ')}
                  </span>
                </div>

                <div className="space-y-2">
                  <label className="flex items-start gap-2 p-2.5 rounded-xl border border-slate-200 cursor-pointer has-[:checked]:border-teal-600 has-[:checked]:bg-teal-50/50">
                    <input
                      type="radio"
                      name="importMode"
                      value="merge"
                      checked={importMode === 'merge'}
                      onChange={() => {
                        setImportMode('merge');
                        setReplaceConfirmed(false);
                      }}
                      className="mt-0.5"
                    />
                    <div>
                      <div className="text-xs font-extrabold text-slate-900">
                        دمج ذكي (موصى به — افتراضي)
                      </div>
                      <div className="text-[11px] font-semibold text-slate-600">
                        يحافظ على الملفات الحالية ويدمج الإنجازات والشارات دون أي تكرار في النجوم أو الأخطاء.
                      </div>
                    </div>
                  </label>

                  <label className="flex items-start gap-2 p-2.5 rounded-xl border border-slate-200 cursor-pointer has-[:checked]:border-rose-500 has-[:checked]:bg-rose-50/50">
                    <input
                      type="radio"
                      name="importMode"
                      value="replace"
                      checked={importMode === 'replace'}
                      onChange={() => setImportMode('replace')}
                      className="mt-0.5"
                    />
                    <div>
                      <div className="text-xs font-extrabold text-rose-900">
                        استبدال كامل
                      </div>
                      <div className="text-[11px] font-semibold text-slate-600">
                        يمسح التقدم المحلي الحالي ويستبدله بمحتوى هذه النسخة بالكامل.
                      </div>
                    </div>
                  </label>
                </div>

                {importMode === 'replace' && (
                  <label className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-xs font-bold text-rose-900 cursor-pointer">
                    <input
                      type="checkbox"
                      data-confirm-replace="true"
                      checked={replaceConfirmed}
                      onChange={(e) => setReplaceConfirmed(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span className="flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-rose-600" />
                      أؤكد استبدال جميع البيانات المحلية الحالية بهذه النسخة
                    </span>
                  </label>
                )}

                <button
                  type="button"
                  data-apply-import="true"
                  disabled={importMode === 'replace' && !replaceConfirmed}
                  onClick={handleApplyImport}
                  className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-extrabold cursor-pointer"
                >
                  تطبيق الاستيراد
                </button>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
