import React, { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  CheckCircle2,
  ChefHat,
  Clock,
  ClipboardList,
  Flame,
  MessageSquare,
  RefreshCw,
  ShoppingBag,
  Utensils,
} from 'lucide-react';
import { classifyItemStation, isItemForStation } from '../data/defaults';
import {
  DeviceRole,
  OrderStatus,
  Product,
  SheetConfig,
  TransactionRecord,
} from '../types/pos';
import { parseOrderNumber } from '../lib/googleSheets';

interface OrderStatusViewProps {
  deviceRole: DeviceRole;
  products: Product[];
  transactions: TransactionRecord[];
  sheetConfig: SheetConfig | null;
  isAuthenticated: boolean;
  isSyncing: boolean;
  updatingOrderId: string | null;
  onRequestStatusChange: (record: TransactionRecord, nextStatus: OrderStatus) => void;
  onSyncFromSheet: () => Promise<void>;
  onOpenSheetModal: () => void;
}

type StatusFilter = 'active' | OrderStatus | 'all';
type SortOrder = 'asc' | 'desc';

const STATUS_OPTIONS: OrderStatus[] = ['未完成', '製作中', '完成'];

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getStatusVisual(status: OrderStatus) {
  switch (status) {
    case '完成':
      return {
        topBar: 'bg-emerald-600',
        labelText: 'text-emerald-700',
        activeBtn: 'bg-emerald-600 text-white border-emerald-600',
        icon: CheckCircle2,
      };
    case '製作中':
      return {
        topBar: 'bg-[#1D4ED8]',
        labelText: 'text-[#1D4ED8]',
        activeBtn: 'bg-[#1D4ED8] text-white border-[#1D4ED8]',
        icon: ChefHat,
      };
    case '未完成':
    default:
      return {
        topBar: 'bg-amber-500',
        labelText: 'text-amber-700',
        activeBtn: 'bg-amber-600 text-white border-amber-600',
        icon: Clock,
      };
  }
}

export const OrderStatusView: React.FC<OrderStatusViewProps> = ({
  deviceRole,
  products,
  transactions,
  sheetConfig,
  isAuthenticated,
  isSyncing,
  updatingOrderId,
  onRequestStatusChange,
  onSyncFromSheet,
  onOpenSheetModal,
}) => {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [onlyToday, setOnlyToday] = useState<boolean>(true);
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc');
  const [onlyMyStation, setOnlyMyStation] = useState<boolean>(false);

  const todayStr = useMemo(() => getTodayDateString(), []);
  const isStationMode = deviceRole === 'toast' || deviceRole === 'sausage';

  const stationMeta = useMemo(() => {
    if (deviceRole === 'toast') {
      return {
        title: '熱壓吐司組 — 製作看板',
        subtitle: '已放大強調熱壓吐司與加料品項，香腸品項自動縮小顯示；左欄外帶、右欄內用依序排列。',
        highlightBox: 'bg-amber-50/90 border-amber-300',
        highlightLabel: 'text-amber-900',
        stationTag: '本組負責 · 熱壓吐司',
      };
    }
    if (deviceRole === 'sausage') {
      return {
        title: '烤香腸組 — 製作看板',
        subtitle: '已放大強調香腸相關品項，吐司與其他品項自動縮小顯示；左欄外帶、右欄內用依序排列。',
        highlightBox: 'bg-rose-50/90 border-rose-300',
        highlightLabel: 'text-rose-900',
        stationTag: '本組負責 · 烤香腸',
      };
    }
    return {
      title: '全部訂單狀態看板',
      subtitle: '左欄顯示外帶訂單、右欄顯示內用訂單，由上到下依訂單編號順序排列。',
      highlightBox: '',
      highlightLabel: '',
      stationTag: '',
    };
  }, [deviceRole]);

  const scopedOrders = useMemo(() => {
    return onlyToday
      ? transactions.filter((t) => t.date === todayStr)
      : transactions;
  }, [transactions, onlyToday, todayStr]);

  const counts = useMemo(() => {
    let pending = 0;
    let preparing = 0;
    let completed = 0;
    scopedOrders.forEach((o) => {
      if (o.status === '完成') completed += 1;
      else if (o.status === '製作中') preparing += 1;
      else pending += 1;
    });
    return {
      pending,
      preparing,
      completed,
      active: pending + preparing,
      total: scopedOrders.length,
    };
  }, [scopedOrders]);

  const sortedFilteredOrders = useMemo(() => {
    const filtered = scopedOrders.filter((o) => {
      const matchStatus =
        statusFilter === 'all'
          ? true
          : statusFilter === 'active'
            ? o.status !== '完成'
            : o.status === statusFilter;

      if (!matchStatus) return false;

      if (isStationMode && onlyMyStation) {
        const lines = o.itemsSummary
          .split(/[、,，]/)
          .map((l) => l.trim())
          .filter(Boolean);
        return lines.some((line) =>
          isItemForStation(classifyItemStation(line, products), deviceRole)
        );
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      const dateCmp = a.date.localeCompare(b.date);
      if (dateCmp !== 0) {
        return sortOrder === 'asc' ? dateCmp : -dateCmp;
      }
      const seqA = a.orderNumber ?? parseOrderNumber(a.orderId, 0);
      const seqB = b.orderNumber ?? parseOrderNumber(b.orderId, 0);
      if (seqA !== seqB) {
        return sortOrder === 'asc' ? seqA - seqB : seqB - seqA;
      }
      return sortOrder === 'asc'
        ? a.timestamp.localeCompare(b.timestamp)
        : b.timestamp.localeCompare(a.timestamp);
    });
  }, [scopedOrders, statusFilter, sortOrder, isStationMode, onlyMyStation, products, deviceRole]);

  // Split into Left = 外帶, Right = 內用 (preserving top-to-bottom sequential order)
  const takeoutOrders = useMemo(
    () => sortedFilteredOrders.filter((o) => (o.diningType || '外帶') === '外帶'),
    [sortedFilteredOrders]
  );

  const dineInOrders = useMemo(
    () => sortedFilteredOrders.filter((o) => o.diningType === '內用'),
    [sortedFilteredOrders]
  );

  const canSync = Boolean(isAuthenticated && sheetConfig);

  const renderOrderCard = (order: TransactionRecord) => {
    const visual = getStatusVisual(order.status);
    const StatusIcon = visual.icon;
    const isUpdating = updatingOrderId === order.orderId;
    const itemLines = order.itemsSummary
      .split(/[、,，]/)
      .map((line) => line.trim())
      .filter(Boolean);
    const shortTime = order.timestamp.includes(' ')
      ? order.timestamp.split(' ')[1]
      : order.timestamp;

    const primaryItems: string[] = [];
    const secondaryItems: string[] = [];

    if (isStationMode) {
      itemLines.forEach((line) => {
        const station = classifyItemStation(line, products);
        if (isItemForStation(station, deviceRole)) {
          primaryItems.push(line);
        } else {
          secondaryItems.push(line);
        }
      });
    }

    const hasStationItems = !isStationMode || primaryItems.length > 0;

    return (
      <article
        key={`${order.orderId}-${order.timestamp}`}
        className={`relative bg-white rounded-xl border overflow-hidden flex flex-col justify-between transition-opacity ${
          hasStationItems
            ? 'border-slate-200'
            : 'border-slate-200/80 opacity-65'
        }`}
      >
        <div aria-hidden="true" className={`h-1 w-full ${visual.topBar}`} />

        <div className="p-4 sm:p-5 flex-1 flex flex-col gap-3.5">
          {/* Ticket Header */}
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="font-mono text-2xl font-bold tracking-tight tabular-nums text-slate-900">
                  {order.orderId}
                </span>
                <span
                  className={`text-xs font-bold ${
                    order.diningType === '內用' ? 'text-emerald-700' : 'text-[#1D4ED8]'
                  }`}
                >
                  {order.diningType || '外帶'}
                </span>
                {order.bringOwnUtensils && (
                  <>
                    <span aria-hidden="true" className="text-slate-300 text-xs">
                      ·
                    </span>
                    <span className="text-xs font-bold text-emerald-700">自備餐具</span>
                  </>
                )}
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                <span>{shortTime || order.date}</span>
                <span aria-hidden="true">·</span>
                <span className="font-sans">{order.paymentMethod}</span>
                <span aria-hidden="true">·</span>
                <span>${order.totalAmount.toLocaleString()}</span>
              </div>
            </div>

            <div
              className={`inline-flex items-center gap-1.5 text-sm font-bold shrink-0 ${visual.labelText}`}
            >
              <StatusIcon className="w-4 h-4 shrink-0" />
              <span>{order.status}</span>
            </div>
          </div>

          {/* Itemized Order Body — Station Emphasis vs Shrunk Secondary Items */}
          {isStationMode ? (
            <div className="space-y-3">
              {primaryItems.length > 0 ? (
                <div
                  className={`rounded-lg border px-3.5 py-3 space-y-2 ${stationMeta.highlightBox}`}
                >
                  <div
                    className={`text-[11px] font-bold tracking-wide flex items-center gap-1.5 ${stationMeta.highlightLabel}`}
                  >
                    {deviceRole === 'sausage' ? (
                      <Flame className="w-3.5 h-3.5" />
                    ) : (
                      <ChefHat className="w-3.5 h-3.5" />
                    )}
                    <span>{stationMeta.stationTag}</span>
                  </div>
                  {primaryItems.map((line, idx) => (
                    <div
                      key={`${order.orderId}-pri-${idx}`}
                      className="text-lg sm:text-xl font-bold text-slate-950 leading-snug"
                    >
                      {line}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs font-medium text-slate-400 italic py-1">
                  此單無本組需製作的品項
                </div>
              )}

              {secondaryItems.length > 0 && (
                <div className="pt-2 border-t border-slate-100 space-y-1">
                  <div className="text-[11px] font-medium text-slate-400">
                    其他組別品項
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1">
                    {secondaryItems.map((line, idx) => (
                      <span
                        key={`${order.orderId}-sec-${idx}`}
                        className="text-xs text-slate-400 font-normal leading-tight"
                      >
                        {line}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="border-t border-slate-100 pt-3 space-y-1.5">
              {itemLines.map((line, idx) => (
                <div
                  key={`${order.orderId}-item-${idx}`}
                  className="text-[15px] font-semibold text-slate-900 leading-snug"
                >
                  {line}
                </div>
              ))}
            </div>
          )}

          {/* Pure Communication Note Callout */}
          {order.note && (
            <div className="rounded-lg bg-amber-50/80 border border-amber-200 px-3 py-2 flex items-start gap-2">
              <MessageSquare className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="text-sm font-semibold text-amber-950 leading-snug break-words">
                {order.note}
              </div>
            </div>
          )}
        </div>

        {/* One-Tap Order Status Buttons */}
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200">
          <div className="grid grid-cols-3 gap-2">
            {STATUS_OPTIONS.map((statusOption) => {
              const isSelected = order.status === statusOption;
              const optionVisual = getStatusVisual(statusOption);
              return (
                <button
                  key={statusOption}
                  type="button"
                  disabled={isUpdating || isSelected}
                  onClick={() => onRequestStatusChange(order, statusOption)}
                  className={`min-h-[44px] rounded-lg border text-sm font-bold transition-all active:scale-[0.97] whitespace-nowrap ${
                    isSelected
                      ? optionVisual.activeBtn
                      : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400 hover:text-slate-900 disabled:opacity-50'
                  }`}
                >
                  {statusOption}
                </button>
              );
            })}
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {stationMeta.title}
          </h1>
          <p className="mt-1 text-sm text-slate-500">{stationMeta.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
            className="min-h-[42px] px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <ArrowDownUp className="w-4 h-4" />
            {sortOrder === 'asc' ? '由上到下（單號小 → 大）' : '由上到下（單號大 → 小）'}
          </button>

          {canSync ? (
            <button
              type="button"
              onClick={onSyncFromSheet}
              disabled={isSyncing}
              className="min-h-[42px] px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
              {isSyncing ? '同步中...' : '立即同步'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenSheetModal}
              className="min-h-[42px] px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold whitespace-nowrap"
            >
              連接試算表以跨裝置同步
            </button>
          )}
        </div>
      </div>

      {/* Summary Strip */}
      <div className="bg-white rounded-xl border border-slate-200 grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs font-semibold text-slate-500">未完成</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-amber-600">
            {counts.pending}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs font-semibold text-slate-500">製作中</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#1D4ED8]">
            {counts.preparing}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs font-semibold text-slate-500">已完成</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-600">
            {counts.completed}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs font-semibold text-slate-500">
            外帶 / 內用（目前顯示）
          </div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900">
            <span className="text-[#1D4ED8]">{takeoutOrders.length}</span>
            <span className="text-slate-300 mx-1.5">/</span>
            <span className="text-emerald-600">{dineInOrders.length}</span>
          </div>
        </div>
      </div>

      {/* Filter Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {[
            { id: 'active' as StatusFilter, label: '待製作', count: counts.active },
            { id: '未完成' as StatusFilter, label: '未完成', count: counts.pending },
            { id: '製作中' as StatusFilter, label: '製作中', count: counts.preparing },
            { id: '完成' as StatusFilter, label: '完成', count: counts.completed },
            { id: 'all' as StatusFilter, label: '全部', count: counts.total },
          ].map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`min-h-[40px] px-3.5 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {tab.label}
                <span className="ml-1.5 font-mono text-xs tabular-nums opacity-80">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isStationMode && (
            <button
              type="button"
              onClick={() => setOnlyMyStation((prev) => !prev)}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                onlyMyStation
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {onlyMyStation ? '僅顯示含本組品項：開' : '僅顯示含本組品項：關'}
            </button>
          )}

          <div className="inline-flex rounded-lg bg-slate-200/70 p-1">
            <button
              type="button"
              onClick={() => setOnlyToday(true)}
              className={`min-h-[34px] px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                onlyToday
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              今日訂單
            </button>
            <button
              type="button"
              onClick={() => setOnlyToday(false)}
              className={`min-h-[34px] px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                !onlyToday
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              全部日期
            </button>
          </div>
        </div>
      </div>

      {/* Left = 外帶, Right = 內用, Top-to-Bottom Sequential Order */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
        {/* Left Column: 外帶 */}
        <section aria-label="外帶訂單" className="space-y-3">
          <div className="px-4 py-3 rounded-xl bg-white border border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2 text-base font-bold text-[#1D4ED8]">
              <ShoppingBag className="w-5 h-5" />
              <span>外帶</span>
            </div>
            <span className="font-mono text-sm font-bold tabular-nums text-slate-700">
              {takeoutOrders.length} 筆
            </span>
          </div>

          {takeoutOrders.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 py-12 px-4 text-center">
              <ClipboardList className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <div className="text-sm font-semibold text-slate-600">目前沒有外帶訂單</div>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {takeoutOrders.map((order) => renderOrderCard(order))}
            </div>
          )}
        </section>

        {/* Right Column: 內用 */}
        <section aria-label="內用訂單" className="space-y-3">
          <div className="px-4 py-3 rounded-xl bg-white border border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2 text-base font-bold text-emerald-700">
              <Utensils className="w-5 h-5" />
              <span>內用</span>
            </div>
            <span className="font-mono text-sm font-bold tabular-nums text-slate-700">
              {dineInOrders.length} 筆
            </span>
          </div>

          {dineInOrders.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 py-12 px-4 text-center">
              <ClipboardList className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <div className="text-sm font-semibold text-slate-600">目前沒有內用訂單</div>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {dineInOrders.map((order) => renderOrderCard(order))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
