import React from 'react';
import { Loader2, X } from 'lucide-react';

export interface ConfirmSummaryRow {
  label: string;
  value: string;
  highlight?: boolean;
  mono?: boolean;
}

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  summaryRows?: ConfirmSummaryRow[];
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger' | 'success';
  isLoading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  summaryRows,
  confirmLabel,
  cancelLabel = '取消',
  tone = 'primary',
  isLoading = false,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  const confirmClasses =
    tone === 'danger'
      ? 'bg-red-600 hover:bg-red-700 text-white'
      : tone === 'success'
        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
        : 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
        <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-3">
          <div>
            <h2
              id="confirm-dialog-title"
              className="text-lg font-bold text-slate-900 leading-snug"
            >
              {title}
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              {description}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            aria-label="關閉視窗"
            className="min-w-[40px] min-h-[40px] -mt-1 -mr-2 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {summaryRows && summaryRows.length > 0 && (
          <div className="mx-6 my-3 py-3 border-y border-slate-200 space-y-2">
            {summaryRows.map((row) => (
              <div
                key={row.label}
                className="flex items-baseline justify-between gap-4 text-sm"
              >
                <span className="text-slate-500 shrink-0">{row.label}</span>
                <span
                  className={`text-right break-words ${
                    row.mono ? 'font-mono tabular-nums' : ''
                  } ${
                    row.highlight
                      ? 'text-base font-bold text-slate-900'
                      : 'font-medium text-slate-800'
                  }`}
                >
                  {row.value}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="px-6 py-4 bg-slate-50 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-100 transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoading}
            className={`min-h-[44px] px-5 py-2 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.98] disabled:opacity-60 whitespace-nowrap ${confirmClasses}`}
          >
            {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
