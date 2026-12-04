import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudUpload,
  Code2,
  Copy,
  Link2,
  Loader2,
  RefreshCw,
  RotateCcw,
  Unlink,
  X,
} from 'lucide-react';
import { SheetConfig } from '../types/pos';
import {
  DEFAULT_APPS_SCRIPT_LABEL,
  DEFAULT_APPS_SCRIPT_URL,
  REFERENCE_APPS_SCRIPT_CODE,
  fetchAllFromAppsScript,
  isValidAppsScriptUrl,
} from '../lib/appsScript';

interface SheetConnectionModalProps {
  open: boolean;
  sheetConfig: SheetConfig | null;
  lastSyncedAt: string | null;
  isSyncing: boolean;
  onClose: () => void;
  onConfigSaved: (config: SheetConfig) => void;
  onDisconnectSheet: () => void;
  onSyncFromSheet: () => Promise<void>;
  onWriteCurrentMenu: () => void;
}

export const SheetConnectionModal: React.FC<SheetConnectionModalProps> = ({
  open,
  sheetConfig,
  lastSyncedAt,
  isSyncing,
  onClose,
  onConfigSaved,
  onDisconnectSheet,
  onSyncFromSheet,
  onWriteCurrentMenu,
}) => {
  const [urlInput, setUrlInput] = useState(
    sheetConfig?.scriptUrl || DEFAULT_APPS_SCRIPT_URL
  );
  const [labelInput, setLabelInput] = useState(
    sheetConfig?.label || DEFAULT_APPS_SCRIPT_LABEL
  );
  const [isTesting, setIsTesting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [testSummary, setTestSummary] = useState<string | null>(null);
  const [showRefCode, setShowRefCode] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    if (open) {
      setUrlInput(sheetConfig?.scriptUrl || DEFAULT_APPS_SCRIPT_URL);
      setLabelInput(sheetConfig?.label || DEFAULT_APPS_SCRIPT_LABEL);
      setErrorMsg(null);
      setTestSummary(null);
    }
  }, [open, sheetConfig]);

  if (!open) return null;

  const isConnected = Boolean(sheetConfig?.scriptUrl);

  const handleTestAndSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUrl = urlInput.trim();
    const trimmedLabel = labelInput.trim() || DEFAULT_APPS_SCRIPT_LABEL;

    if (!isValidAppsScriptUrl(trimmedUrl)) {
      setErrorMsg(
        '請輸入有效的 Google Apps Script 網頁應用程式網址（開頭為 https://script.google.com/macros/s/.../exec）。'
      );
      return;
    }

    setIsTesting(true);
    setErrorMsg(null);
    setTestSummary(null);

    try {
      const result = await fetchAllFromAppsScript(trimmedUrl);
      setTestSummary(
        `連線成功！已讀取 ${result.products.length} 項商品與 ${result.transactions.length} 筆訂單。`
      );
      onConfigSaved({
        scriptUrl: trimmedUrl,
        label: trimmedLabel,
      });
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : '無法連線至 Google Apps Script，請確認網址與權限。'
      );
    } finally {
      setIsTesting(false);
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(REFERENCE_APPS_SCRIPT_CODE);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // ignore clipboard errors in restricted contexts
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-modal-title"
    >
      <div className="w-full max-w-xl bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden max-h-[90dvh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 id="sheet-modal-title" className="text-lg font-bold text-slate-900">
            Google Apps Script 連線設定
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉視窗"
            className="min-w-[40px] min-h-[40px] -mr-2 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5">
          {/* Current Status Card */}
          {isConnected && sheetConfig && (
            <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-bold text-emerald-950">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="truncate">{sheetConfig.label}（已連線）</span>
                  </div>
                  <div className="mt-1 text-xs font-mono text-emerald-800/80 break-all">
                    {sheetConfig.scriptUrl}
                  </div>
                  {lastSyncedAt && (
                    <div className="mt-1 text-xs text-emerald-700 font-mono tabular-nums">
                      上次同步：{lastSyncedAt} · 每 10 秒自動更新
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-2.5 border-t border-emerald-200/70 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onSyncFromSheet}
                  disabled={isSyncing}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 whitespace-nowrap"
                >
                  <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                  {isSyncing ? '同步中...' : '立即同步資料'}
                </button>
                <button
                  type="button"
                  onClick={onWriteCurrentMenu}
                  disabled={isSyncing}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 whitespace-nowrap"
                >
                  <CloudUpload className="w-4 h-4 text-[#1D4ED8]" />
                  將目前菜單寫入試算表
                </button>
                <button
                  type="button"
                  onClick={onDisconnectSheet}
                  className="min-h-[40px] px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-red-50 hover:border-red-200 text-slate-600 hover:text-red-700 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Unlink className="w-3.5 h-3.5" />
                  停用雲端同步
                </button>
              </div>
            </div>
          )}

          {/* URL Editor Form */}
          <form onSubmit={handleTestAndSave} className="space-y-4">
            <div>
              <label
                htmlFor="gas-label-input"
                className="block text-sm font-semibold text-slate-800 mb-1.5"
              >
                連線名稱
              </label>
              <input
                id="gas-label-input"
                type="text"
                value={labelInput}
                onChange={(e) => setLabelInput(e.target.value)}
                placeholder="例如：熱愛105度的你 — 試算表"
                maxLength={40}
                className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="gas-url-input"
                  className="block text-sm font-semibold text-slate-800"
                >
                  Google Apps Script 網頁應用程式網址（/exec）
                </label>
                {urlInput.trim() !== DEFAULT_APPS_SCRIPT_URL && (
                  <button
                    type="button"
                    onClick={() => {
                      setUrlInput(DEFAULT_APPS_SCRIPT_URL);
                      setErrorMsg(null);
                    }}
                    className="text-xs font-semibold text-[#1D4ED8] hover:underline inline-flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" />
                    還原預設網址
                  </button>
                )}
              </div>
              <textarea
                id="gas-url-input"
                rows={3}
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="w-full p-3 rounded-lg border border-slate-300 text-xs font-mono text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 break-all"
              />
              <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">
                免登入 Google 帳號即可於多台平板直接同步「商品清單」與「結帳紀錄」。部署 Apps Script 時請將存取權限設為「所有人」。
              </p>
            </div>

            {errorMsg && (
              <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700 leading-relaxed">
                {errorMsg}
              </div>
            )}

            {testSummary && (
              <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">
                {testSummary}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                關閉
              </button>
              <button
                type="submit"
                disabled={isTesting || !urlInput.trim()}
                className="min-h-[44px] px-5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50"
              >
                {isTesting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Link2 className="w-4 h-4" />
                )}
                {isTesting ? '測試連線中...' : '測試並儲存連線'}
              </button>
            </div>
          </form>

          {/* Optional Collapsible Reference Apps Script Code */}
          <div className="border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setShowRefCode((prev) => !prev)}
              className="w-full flex items-center justify-between text-xs font-semibold text-slate-600 hover:text-slate-900 py-1"
            >
              <span className="inline-flex items-center gap-1.5">
                <Code2 className="w-4 h-4 text-slate-400" />
                檢視對應的 Google Apps Script 範例程式碼（doGet / doPost）
              </span>
              {showRefCode ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>

            {showRefCode && (
              <div className="mt-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-500">
                    支援讀取菜單與訂單、寫入新訂單、更新訂單狀態及同步菜單。
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="min-h-[32px] px-2.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 shrink-0"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        已複製
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        複製程式碼
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-3.5 rounded-xl bg-slate-900 text-slate-100 text-[11px] font-mono overflow-x-auto max-h-56 leading-relaxed">
                  {REFERENCE_APPS_SCRIPT_CODE}
                </pre>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
