import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  CheckCircle2,
  CloudUpload,
  ExternalLink,
  FilePlus2,
  Link2,
  Loader2,
  LogOut,
  RefreshCw,
  Unlink,
  X,
} from 'lucide-react';
import { Product, SheetConfig } from '../types/pos';
import {
  DEFAULT_MENU_TAB,
  DEFAULT_TRANSACTIONS_TAB,
  InspectedSpreadsheet,
  createPosSpreadsheet,
  ensureSpreadsheetTabs,
  inspectExistingSpreadsheet,
} from '../lib/googleSheets';
import { GoogleSignInButton } from './GoogleSignInButton';

interface SheetConnectionModalProps {
  open: boolean;
  user: User | null;
  accessToken: string | null;
  isLoggingIn: boolean;
  sheetConfig: SheetConfig | null;
  products: Product[];
  onClose: () => void;
  onLogin: () => Promise<void>;
  onLogout: () => Promise<void>;
  onConfigSaved: (config: SheetConfig, shouldSyncAfter?: boolean) => void;
  onDisconnectSheet: () => void;
  onSyncFromSheet: () => Promise<void>;
  onWriteOfficialMenu: () => void;
  isSyncing: boolean;
}

export const SheetConnectionModal: React.FC<SheetConnectionModalProps> = ({
  open,
  user,
  accessToken,
  isLoggingIn,
  sheetConfig,
  products,
  onClose,
  onLogin,
  onLogout,
  onConfigSaved,
  onDisconnectSheet,
  onSyncFromSheet,
  onWriteOfficialMenu,
  isSyncing,
}) => {
  const [setupMode, setSetupMode] = useState<'create' | 'link'>('create');
  const [newTitle, setNewTitle] = useState('雲端收銀台 — 營業帳本');
  const [existingUrl, setExistingUrl] = useState('');
  const [inspected, setInspected] = useState<InspectedSpreadsheet | null>(null);
  const [selectedTxTab, setSelectedTxTab] = useState<string>(DEFAULT_TRANSACTIONS_TAB);
  const [selectedMenuTab, setSelectedMenuTab] = useState<string>(DEFAULT_MENU_TAB);
  const [isWorking, setIsWorking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingCreateConfirm, setPendingCreateConfirm] = useState(false);

  if (!open) return null;

  const isAuthenticated = Boolean(user && accessToken);

  const handleCreateSpreadsheet = async () => {
    if (!accessToken) return;
    setIsWorking(true);
    setErrorMsg(null);
    try {
      const config = await createPosSpreadsheet(accessToken, newTitle, products);
      setPendingCreateConfirm(false);
      onConfigSaved(config, true);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : '建立試算表失敗，請稍後再試。');
    } finally {
      setIsWorking(false);
    }
  };

  const handleInspectSpreadsheet = async () => {
    if (!accessToken) return;
    setIsWorking(true);
    setErrorMsg(null);
    setInspected(null);
    try {
      const info = await inspectExistingSpreadsheet(accessToken, existingUrl);
      setInspected(info);
      setSelectedTxTab(
        info.hasTransactionsTab
          ? DEFAULT_TRANSACTIONS_TAB
          : info.sheetTitles[0] || DEFAULT_TRANSACTIONS_TAB
      );
      setSelectedMenuTab(
        info.hasMenuTab ? DEFAULT_MENU_TAB : '__CREATE_MENU__'
      );
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : '無法讀取該試算表，請確認網址與權限。');
    } finally {
      setIsWorking(false);
    }
  };

  const handleConfirmBindExisting = async () => {
    if (!accessToken || !inspected) return;
    setIsWorking(true);
    setErrorMsg(null);
    try {
      const tabsToCreate: string[] = [];
      let finalTxTab = selectedTxTab;
      let finalMenuTab = selectedMenuTab;

      if (selectedTxTab === '__CREATE_TX__') {
        finalTxTab = DEFAULT_TRANSACTIONS_TAB;
        if (!inspected.sheetTitles.includes(DEFAULT_TRANSACTIONS_TAB)) {
          tabsToCreate.push(DEFAULT_TRANSACTIONS_TAB);
        }
      }

      if (selectedMenuTab === '__CREATE_MENU__') {
        finalMenuTab = DEFAULT_MENU_TAB;
        if (!inspected.sheetTitles.includes(DEFAULT_MENU_TAB)) {
          tabsToCreate.push(DEFAULT_MENU_TAB);
        }
      }

      if (tabsToCreate.length > 0) {
        await ensureSpreadsheetTabs(accessToken, inspected.spreadsheetId, tabsToCreate, products);
      }

      const config: SheetConfig = {
        spreadsheetId: inspected.spreadsheetId,
        spreadsheetTitle: inspected.spreadsheetTitle,
        spreadsheetUrl: inspected.spreadsheetUrl,
        transactionsSheetName: finalTxTab,
        menuSheetName: finalMenuTab === '__NONE__' ? '' : finalMenuTab,
      };
      setInspected(null);
      setExistingUrl('');
      onConfigSaved(config, true);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : '綁定試算表時發生錯誤。');
    } finally {
      setIsWorking(false);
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
            Google 試算表連線設定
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
        <div className="p-6 overflow-y-auto space-y-6">
          {/* Step 1: Google Account Auth */}
          <div>
            <div className="text-xs font-semibold text-slate-500 mb-2">
              步驟 1 · Google 帳號授權
            </div>
            {!isAuthenticated ? (
              <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-slate-900">
                    {user ? '請重新驗證試算表存取權限' : '登入 Google 帳號以啟用試算表同步'}
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    登入後可直接將每筆結帳紀錄寫入您的 Google 試算表，並於多台平板共用商品清單。
                  </p>
                </div>
                <GoogleSignInButton
                  onClick={onLogin}
                  disabled={isLoggingIn}
                  label={isLoggingIn ? '登入中...' : 'Sign in with Google'}
                  className="shrink-0"
                />
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="truncate">{user?.displayName || '已登入 Google 帳號'}</span>
                  </div>
                  <div className="text-xs text-slate-500 truncate mt-0.5">
                    {user?.email}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onLogout}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  登出
                </button>
              </div>
            )}
          </div>

          {/* Step 2: Spreadsheet Binding */}
          {isAuthenticated && (
            <div>
              <div className="text-xs font-semibold text-slate-500 mb-2">
                步驟 2 · 綁定目標試算表
              </div>

              {sheetConfig ? (
                <div className="p-5 rounded-xl bg-white border border-slate-200 space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-base font-bold text-slate-900 truncate">
                        {sheetConfig.spreadsheetTitle}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                        <span>結帳分頁：{sheetConfig.transactionsSheetName}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          商品分頁：{sheetConfig.menuSheetName || '未綁定（僅本機管理）'}
                        </span>
                      </div>
                    </div>
                    <a
                      href={sheetConfig.spreadsheetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-[#1D4ED8] hover:bg-blue-50 inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
                    >
                      開啟試算表
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={onWriteOfficialMenu}
                      disabled={isSyncing}
                      className="min-h-[42px] px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60 whitespace-nowrap"
                    >
                      <CloudUpload className="w-4 h-4" />
                      寫入《熱愛105度的你》菜單
                    </button>
                    <button
                      type="button"
                      onClick={onSyncFromSheet}
                      disabled={isSyncing}
                      className="min-h-[42px] px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60 whitespace-nowrap"
                    >
                      <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                      {isSyncing ? '同步中...' : '從試算表重新同步'}
                    </button>
                    <button
                      type="button"
                      onClick={onDisconnectSheet}
                      className="min-h-[42px] px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap"
                    >
                      <Unlink className="w-4 h-4" />
                      更換試算表
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Segmented switcher */}
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setSetupMode('create');
                        setErrorMsg(null);
                        setPendingCreateConfirm(false);
                      }}
                      className={`min-h-[42px] rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                        setupMode === 'create'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <FilePlus2 className="w-4 h-4" />
                      建立全新試算表
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSetupMode('link');
                        setErrorMsg(null);
                        setPendingCreateConfirm(false);
                      }}
                      className={`min-h-[42px] rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                        setupMode === 'link'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Link2 className="w-4 h-4" />
                      連結現有試算表
                    </button>
                  </div>

                  {setupMode === 'create' ? (
                    <div className="p-5 rounded-xl border border-slate-200 space-y-4">
                      <div>
                        <label
                          htmlFor="new-sheet-title"
                          className="block text-sm font-semibold text-slate-800 mb-1.5"
                        >
                          新試算表名稱
                        </label>
                        <input
                          id="new-sheet-title"
                          type="text"
                          value={newTitle}
                          onChange={(e) => setNewTitle(e.target.value)}
                          placeholder="例如：門市收銀紀錄 2026"
                          className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
                        />
                        <p className="mt-1.5 text-xs text-slate-500">
                          將自動於您的 Google 帳號下建立包含「結帳紀錄」與「商品清單」兩張分頁的試算表，並寫入表頭與初始商品。
                        </p>
                      </div>

                      {!pendingCreateConfirm ? (
                        <button
                          type="button"
                          onClick={() => setPendingCreateConfirm(true)}
                          disabled={isWorking || !newTitle.trim()}
                          className="w-full min-h-[46px] rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold transition-colors disabled:opacity-50"
                        >
                          建立並綁定新試算表
                        </button>
                      ) : (
                        <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 space-y-3">
                          <div className="text-sm font-semibold text-slate-900">
                            確認於 Google 帳號建立試算表「{newTitle.trim()}」？
                          </div>
                          <p className="text-xs text-slate-600">
                            系統將新增一份 Google 試算表並寫入「結帳紀錄」與「商品清單」（共 {products.length} 項商品）表頭資料。
                          </p>
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setPendingCreateConfirm(false)}
                              disabled={isWorking}
                              className="min-h-[40px] px-4 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              取消
                            </button>
                            <button
                              type="button"
                              onClick={handleCreateSpreadsheet}
                              disabled={isWorking}
                              className="min-h-[40px] px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                            >
                              {isWorking && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                              確認建立
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-5 rounded-xl border border-slate-200 space-y-4">
                      <div>
                        <label
                          htmlFor="existing-sheet-url"
                          className="block text-sm font-semibold text-slate-800 mb-1.5"
                        >
                          貼上 Google 試算表網址或 ID
                        </label>
                        <div className="flex gap-2">
                          <input
                            id="existing-sheet-url"
                            type="text"
                            value={existingUrl}
                            onChange={(e) => setExistingUrl(e.target.value)}
                            placeholder="https://docs.google.com/spreadsheets/d/..."
                            className="flex-1 h-11 px-3.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
                          />
                          <button
                            type="button"
                            onClick={handleInspectSpreadsheet}
                            disabled={isWorking || !existingUrl.trim()}
                            className="min-h-[44px] px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                          >
                            {isWorking && <Loader2 className="w-4 h-4 animate-spin" />}
                            讀取分頁
                          </button>
                        </div>
                      </div>

                      {inspected && (
                        <div className="pt-4 border-t border-slate-200 space-y-3">
                          <div className="text-sm font-bold text-slate-900">
                            已讀取試算表：{inspected.spreadsheetTitle}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-semibold text-slate-600 mb-1">
                                結帳紀錄寫入分頁
                              </label>
                              <select
                                value={selectedTxTab}
                                onChange={(e) => setSelectedTxTab(e.target.value)}
                                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm bg-white text-slate-900"
                              >
                                {inspected.sheetTitles.map((title) => (
                                  <option key={title} value={title}>
                                    {title}
                                  </option>
                                ))}
                                {!inspected.hasTransactionsTab && (
                                  <option value="__CREATE_TX__">
                                    + 新增「{DEFAULT_TRANSACTIONS_TAB}」分頁
                                  </option>
                                )}
                              </select>
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-slate-600 mb-1">
                                商品清單同步分頁
                              </label>
                              <select
                                value={selectedMenuTab}
                                onChange={(e) => setSelectedMenuTab(e.target.value)}
                                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm bg-white text-slate-900"
                              >
                                {inspected.sheetTitles.map((title) => (
                                  <option key={title} value={title}>
                                    {title}
                                  </option>
                                ))}
                                {!inspected.hasMenuTab && (
                                  <option value="__CREATE_MENU__">
                                    + 新增「{DEFAULT_MENU_TAB}」分頁
                                  </option>
                                )}
                                <option value="__NONE__">不同步商品（僅本機管理）</option>
                              </select>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={handleConfirmBindExisting}
                            disabled={isWorking}
                            className="w-full min-h-[44px] rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
                          >
                            {isWorking && <Loader2 className="w-4 h-4 animate-spin" />}
                            確認綁定此試算表並開始同步
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700">
              {errorMsg}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
