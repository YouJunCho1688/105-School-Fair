import React from 'react';
import { ChefHat, Flame, Pause, Play, RefreshCw, Store } from 'lucide-react';
import { DeviceRole } from '../types/pos';

interface WorkspaceModeBarProps {
  deviceRole: DeviceRole;
  onChangeRole: (role: DeviceRole) => void;
  isSheetConnected: boolean;
  autoSyncEnabled: boolean;
  onToggleAutoSync: () => void;
  nextSyncInSeconds: number;
  lastSyncedAt: string | null;
  isSyncing: boolean;
  onManualSync: () => void;
}

export const WorkspaceModeBar: React.FC<WorkspaceModeBarProps> = ({
  deviceRole,
  onChangeRole,
  isSheetConnected,
  autoSyncEnabled,
  onToggleAutoSync,
  nextSyncInSeconds,
  lastSyncedAt,
  isSyncing,
  onManualSync,
}) => {
  return (
    <div className="w-full min-h-[48px] bg-slate-50 border-b border-slate-200 px-4 sm:px-6 py-1.5 flex flex-wrap items-center justify-between gap-3">
      {/* Left: 3-Mode Switcher (點餐 / 熱壓吐司組 / 烤香腸組) */}
      <div className="flex items-center gap-2.5 overflow-x-auto">
        <span className="text-xs font-semibold text-slate-500 hidden sm:inline whitespace-nowrap">
          工作模式
        </span>
        <div
          role="group"
          aria-label="切換點餐、熱壓吐司組或烤香腸組模式"
          className="inline-flex items-center rounded-lg bg-slate-200/80 p-0.5 shrink-0"
        >
          <button
            type="button"
            onClick={() => onChangeRole('ordering')}
            className={`min-h-[34px] px-3 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              deviceRole === 'ordering'
                ? 'bg-white text-[#1D4ED8] shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Store className="w-3.5 h-3.5 shrink-0" />
            <span>點餐</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeRole('toast')}
            className={`min-h-[34px] px-3 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              deviceRole === 'toast'
                ? 'bg-white text-amber-700 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ChefHat className="w-3.5 h-3.5 shrink-0" />
            <span>熱壓吐司組</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeRole('sausage')}
            className={`min-h-[34px] px-3 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              deviceRole === 'sausage'
                ? 'bg-white text-rose-700 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Flame className="w-3.5 h-3.5 shrink-0" />
            <span>烤香腸組</span>
          </button>
        </div>
      </div>

      {/* Right: 10-Second Google Sheets Auto-Refresh Control */}
      <div className="flex items-center gap-2.5 text-xs text-slate-600">
        {isSheetConnected ? (
          <>
            <div className="flex items-center gap-2 font-mono tabular-nums whitespace-nowrap">
              <span className="font-sans text-slate-600">
                {isSyncing
                  ? '同步試算表中...'
                  : autoSyncEnabled
                    ? `每 10 秒自動同步 · ${nextSyncInSeconds}s`
                    : '自動同步已暫停'}
              </span>
              {lastSyncedAt && (
                <>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="text-slate-500 hidden sm:inline">
                    上次 {lastSyncedAt}
                  </span>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={onToggleAutoSync}
              aria-label={autoSyncEnabled ? '暫停每 10 秒自動同步' : '開啟每 10 秒自動同步'}
              className="min-h-[32px] px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
            >
              {autoSyncEnabled ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">暫停</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">開啟</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onManualSync}
              disabled={isSyncing}
              aria-label="立即同步 Google 試算表"
              className="min-h-[32px] px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold inline-flex items-center gap-1 transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">同步</span>
            </button>
          </>
        ) : (
          <span className="text-slate-500 whitespace-nowrap">
            連接 Google 試算表後將每 10 秒自動同步訂單狀態
          </span>
        )}
      </div>
    </div>
  );
};
