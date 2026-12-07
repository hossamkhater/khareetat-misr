import { AlertCircle, Lightbulb, X } from 'lucide-react';

export interface ToastMessage {
  id: number;
  kind: 'hint' | 'error';
  text: string;
}

export interface HintToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function HintToast({ toast, onDismiss }: HintToastProps) {
  if (!toast) return null;

  const isError = toast.kind === 'error';

  return (
    <div
      role="status"
      aria-live="polite"
      data-hint-toast={toast.kind}
      className={`absolute bottom-3 left-1/2 -translate-x-1/2 z-30 max-w-[92%] sm:max-w-md flex items-center gap-2.5 px-4 py-2.5 rounded-2xl border shadow-lg backdrop-blur-sm transition-all ${
        isError
          ? 'bg-rose-50/95 border-rose-300 text-rose-900'
          : 'bg-amber-50/95 border-amber-300 text-amber-950'
      }`}
    >
      {isError ? (
        <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
      ) : (
        <Lightbulb className="w-5 h-5 text-amber-600 shrink-0" />
      )}
      <p className="text-xs sm:text-sm font-bold leading-snug">{toast.text}</p>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="إغلاق التنبيه"
        className="p-1 rounded-lg hover:bg-black/5 shrink-0 cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
