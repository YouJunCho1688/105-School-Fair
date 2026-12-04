import React from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { AppTab, DeviceRole, SheetConfig } from '../types/pos';

interface TopBarProps {
  activeTab: AppTab;
  deviceRole: DeviceRole;
  onSelectTab: (tab: AppTab) => void;
  isSignedIn: boolean;
  sheetConfig: SheetConfig | null;
  onOpenSheetModal: () => void;
}

const ORDERING_NAV: Array<{ id: AppTab; label: string }> = [
  { id: 'pos', label: '收銀結帳' },
  { id: 'orders', label: '訂單狀態' },
  { id: 'menu', label: '商品管理' },
  { id: 'reports', label: '營收與紀錄' },
];

const KITCHEN_NAV: Array<{ id: AppTab; label: string }> = [
  { id: 'orders', label: '訂單狀態' },
  { id: 'pos', label: '收銀結帳' },
  { id: 'menu', label: '商品管理' },
  { id: 'reports', label: '營收與紀錄' },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  deviceRole,
  onSelectTab,
  isSignedIn,
  sheetConfig,
  onOpenSheetModal,
}) => {
  const isConnected = isSignedIn && Boolean(sheetConfig);
  const isStationRole = deviceRole === 'toast' || deviceRole === 'sausage';
  const navItems = isStationRole ? KITCHEN_NAV : ORDERING_NAV;
  const homeTab: AppTab = isStationRole ? 'orders' : 'pos';

  return (
    <header className="sticky top-0 z-30 h-16 w-full bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8">
      {/* Zone 1: Single text element wordmark */}
      <button
        type="button"
        onClick={() => onSelectTab(homeTab)}
        className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded"
      >
        雲端收銀台
      </button>

      {/* Zone 2: Clean single-line text navigation links */}
      <nav aria-label="主導覽" className="flex items-center gap-5 sm:gap-7 h-full overflow-x-auto">
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`relative h-full inline-flex items-center text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:text-[#1D4ED8] ${
                isActive
                  ? 'text-[#1D4ED8] font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#1D4ED8]"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Single primary action */}
      <div className="shrink-0">
        <button
          type="button"
          onClick={onOpenSheetModal}
          className={`min-h-[40px] px-4 py-2 rounded-lg text-sm font-semibold inline-flex items-center gap-2 transition-colors active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-[#1D4ED8] ${
            isConnected
              ? 'bg-slate-100 text-slate-900 hover:bg-slate-200 border border-slate-200'
              : 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF]'
          }`}
        >
          <FileSpreadsheet className="w-4 h-4 shrink-0" />
          <span className="max-w-[140px] truncate">
            {isConnected
              ? sheetConfig?.spreadsheetTitle || '試算表已連線'
              : isSignedIn
                ? '綁定試算表'
                : '連接試算表'}
          </span>
        </button>
      </div>
    </header>
  );
};
