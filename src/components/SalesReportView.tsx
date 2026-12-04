import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  CloudUpload,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { PAYMENT_METHODS } from '../data/defaults';
import { PaymentMethod, SheetConfig, TransactionRecord } from '../types/pos';

interface SalesReportViewProps {
  transactions: TransactionRecord[];
  sheetConfig: SheetConfig | null;
  isAuthenticated: boolean;
  isSyncing: boolean;
  onSyncFromSheet: () => Promise<void>;
  onRequestRetrySyncOrder: (record: TransactionRecord) => void;
  onOpenSheetModal: () => void;
}

type DateFilter = 'today' | 'week' | 'all';

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDaysAgoDateString(days: number): string {
  const target = new Date();
  target.setDate(target.getDate() - days);
  const y = target.getFullYear();
  const m = String(target.getMonth() + 1).padStart(2, '0');
  const d = String(target.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const SalesReportView: React.FC<SalesReportViewProps> = ({
  transactions,
  sheetConfig,
  isAuthenticated,
  isSyncing,
  onSyncFromSheet,
  onRequestRetrySyncOrder,
  onOpenSheetModal,
}) => {
  const [dateFilter, setDateFilter] = useState<DateFilter>('today');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<TransactionRecord | null>(null);

  const todayStr = useMemo(() => getTodayDateString(), []);
  const weekStartStr = useMemo(() => getDaysAgoDateString(6), []);

  const todayTransactions = useMemo(
    () => transactions.filter((t) => t.date === todayStr),
    [transactions, todayStr]
  );

  const todayStats = useMemo(() => {
    const totalRevenue = todayTransactions.reduce((sum, t) => sum + t.totalAmount, 0);
    const count = todayTransactions.length;
    const avgOrder = count > 0 ? Math.round(totalRevenue / count) : 0;
    const unsyncedCount = transactions.filter((t) => !t.syncedToSheet).length;

    const byPayment: Record<PaymentMethod, { amount: number; count: number }> = {
      現金: { amount: 0, count: 0 },
      '園遊券（教師）': { amount: 0, count: 0 },
    };

    todayTransactions.forEach((t) => {
      if (byPayment[t.paymentMethod]) {
        byPayment[t.paymentMethod].amount += t.totalAmount;
        byPayment[t.paymentMethod].count += 1;
      }
    });

    return { totalRevenue, count, avgOrder, unsyncedCount, byPayment };
  }, [todayTransactions, transactions]);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((t) => {
      const matchDate =
        dateFilter === 'all'
          ? true
          : dateFilter === 'today'
            ? t.date === todayStr
            : t.date >= weekStartStr;

      const matchQuery =
        !q ||
        t.orderId.toLowerCase().includes(q) ||
        t.itemsSummary.toLowerCase().includes(q) ||
        t.note.toLowerCase().includes(q) ||
        t.paymentMethod.toLowerCase().includes(q);

      return matchDate && matchQuery;
    });
  }, [transactions, dateFilter, searchQuery, todayStr, weekStartStr]);

  const canSync = Boolean(isAuthenticated && sheetConfig);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            當日營收與結帳紀錄
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            統計基準日期：<span className="font-mono tabular-nums">{todayStr}</span>
            {sheetConfig ? ` · 來源試算表：${sheetConfig.spreadsheetTitle}` : ' · 目前顯示本機暫存紀錄'}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {canSync ? (
            <button
              type="button"
              onClick={onSyncFromSheet}
              disabled={isSyncing}
              className="min-h-[42px] px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
              {isSyncing ? '同步試算表中...' : '從試算表重新同步'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenSheetModal}
              className="min-h-[42px] px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold whitespace-nowrap"
            >
              連接 Google 試算表
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip — Clean Single-Elevation Divided Grid */}
      <div className="bg-white rounded-xl border border-slate-200 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-slate-200">
        <div className="p-5">
          <div className="text-xs font-semibold text-slate-500">今日總營業額</div>
          <div className="mt-2 font-mono text-2xl sm:text-3xl font-bold tabular-nums text-slate-900">
            NT$ {todayStats.totalRevenue.toLocaleString()}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-semibold text-slate-500">今日結帳筆數</div>
          <div className="mt-2 font-mono text-2xl sm:text-3xl font-bold tabular-nums text-slate-900">
            {todayStats.count} <span className="text-sm font-sans font-medium text-slate-500">筆</span>
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-semibold text-slate-500">今日平均客單價</div>
          <div className="mt-2 font-mono text-2xl sm:text-3xl font-bold tabular-nums text-slate-900">
            NT$ {todayStats.avgOrder.toLocaleString()}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-semibold text-slate-500">本機待同步筆數</div>
          <div
            className={`mt-2 font-mono text-2xl sm:text-3xl font-bold tabular-nums ${
              todayStats.unsyncedCount > 0 ? 'text-amber-600' : 'text-emerald-600'
            }`}
          >
            {todayStats.unsyncedCount}{' '}
            <span className="text-sm font-sans font-medium text-slate-500">筆</span>
          </div>
        </div>
      </div>

      {/* Today Payment Breakdown */}
      <section className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-sm font-bold text-slate-900 mb-4">
          今日付款方式統計
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          {PAYMENT_METHODS.map((method) => {
            const stat = todayStats.byPayment[method];
            const pct =
              todayStats.totalRevenue > 0
                ? Math.round((stat.amount / todayStats.totalRevenue) * 100)
                : 0;
            return (
              <div key={method} className="space-y-2">
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="font-semibold text-slate-800">{method}</span>
                  <span className="font-mono font-bold tabular-nums text-slate-900">
                    ${stat.amount.toLocaleString()}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#1D4ED8] transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums">
                  <span>{stat.count} 筆</span>
                  <span>{pct}%</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Filter & Transaction Ledger Table */}
      <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex rounded-lg bg-slate-100 p-1 self-start">
            {[
              { id: 'today' as DateFilter, label: '今日紀錄' },
              { id: 'week' as DateFilter, label: '近 7 天' },
              { id: 'all' as DateFilter, label: '全部紀錄' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDateFilter(tab.id)}
                className={`min-h-[36px] px-3.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  dateFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜尋單號、品項或備註..."
              aria-label="搜尋結帳紀錄"
              className="w-full h-10 pl-9 pr-8 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="清除搜尋"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-500">
                <th className="py-3 px-4">訂單編號 / 時間</th>
                <th className="py-3 px-4">品項明細</th>
                <th className="py-3 px-4">備註</th>
                <th className="py-3 px-4">付款方式</th>
                <th className="py-3 px-4">訂單狀態</th>
                <th className="py-3 px-4 text-right">總金額</th>
                <th className="py-3 px-4">試算表狀態</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-14 text-center text-slate-500">
                    此篩選範圍內尚無結帳紀錄。完成收銀結帳後，交易將立即顯示於此處。
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((tx) => (
                  <tr
                    key={`${tx.orderId}-${tx.timestamp}`}
                    onClick={() => setSelectedOrder(tx)}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-900">
                          {tx.orderId}
                        </span>
                        <span
                          className={`text-xs font-bold ${
                            tx.diningType === '內用' ? 'text-emerald-700' : 'text-[#1D4ED8]'
                          }`}
                        >
                          {tx.diningType || '外帶'}
                        </span>
                        {tx.bringOwnUtensils && (
                          <span className="text-xs font-semibold text-emerald-700">
                            · 自備餐具
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-xs text-slate-500 tabular-nums mt-0.5">
                        {tx.timestamp}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 max-w-xs">
                      <div className="text-slate-800 line-clamp-2">
                        {tx.itemsSummary}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 max-w-[200px]">
                      <div className="text-slate-600 truncate">
                        {tx.note || '—'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-slate-700 font-medium">
                      {tx.paymentMethod}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`text-xs font-bold ${
                          tx.status === '完成'
                            ? 'text-emerald-700'
                            : tx.status === '製作中'
                              ? 'text-[#1D4ED8]'
                              : 'text-amber-700'
                        }`}
                      >
                        {tx.status || '未完成'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-bold tabular-nums text-slate-900 whitespace-nowrap">
                      ${tx.totalAmount.toLocaleString()}
                    </td>
                    <td
                      className="py-3.5 px-4 whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {tx.syncedToSheet ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          已寫入試算表
                        </span>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            僅存本機
                          </span>
                          {canSync && (
                            <button
                              type="button"
                              onClick={() => onRequestRetrySyncOrder(tx)}
                              className="px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 hover:bg-amber-100 text-xs font-semibold text-amber-800 inline-flex items-center gap-1"
                            >
                              <CloudUpload className="w-3.5 h-3.5" />
                              補同步
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Order Detail Modal */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="order-detail-title"
        >
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <div>
                <h2 id="order-detail-title" className="text-base font-bold text-slate-900">
                  結帳紀錄詳情
                </h2>
                <div className="text-xs font-mono text-slate-500 mt-0.5">
                  {selectedOrder.orderId}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                aria-label="關閉詳情"
                className="min-w-[40px] min-h-[40px] -mr-2 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">結帳時間</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {selectedOrder.timestamp}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">用餐方式</span>
                <span className="font-semibold text-slate-900">
                  {selectedOrder.diningType || '外帶'}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">自備餐具</span>
                <span className="font-semibold text-slate-900">
                  {selectedOrder.bringOwnUtensils
                    ? `有（折抵 -$${(selectedOrder.utensilDiscount || 0).toLocaleString()}）`
                    : '無'}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">付款方式</span>
                <span className="font-semibold text-slate-900">
                  {selectedOrder.paymentMethod}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">訂單狀態</span>
                <span
                  className={`font-bold ${
                    selectedOrder.status === '完成'
                      ? 'text-emerald-700'
                      : selectedOrder.status === '製作中'
                        ? 'text-[#1D4ED8]'
                        : 'text-amber-700'
                  }`}
                >
                  {selectedOrder.status || '未完成'}
                </span>
              </div>
              <div className="pt-3 border-t border-slate-100">
                <div className="text-xs font-semibold text-slate-500 mb-1">品項明細</div>
                <div className="text-slate-900 leading-relaxed">
                  {selectedOrder.itemsSummary}
                </div>
              </div>
              <div className="pt-3 border-t border-slate-100">
                <div className="text-xs font-semibold text-slate-500 mb-1">備註訊息</div>
                <div className="text-slate-800">{selectedOrder.note || '無備註'}</div>
              </div>
              <div className="pt-3 border-t border-slate-200 space-y-1.5 font-mono tabular-nums">
                <div className="flex justify-between">
                  <span className="font-sans text-slate-500">應收總額</span>
                  <span className="font-bold text-base text-slate-900">
                    NT$ {selectedOrder.totalAmount.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-slate-600">
                  <span className="font-sans">實收金額</span>
                  <span>NT$ {selectedOrder.cashReceived.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-xs text-slate-600">
                  <span className="font-sans">找零</span>
                  <span>NT$ {selectedOrder.changeAmount.toLocaleString()}</span>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 flex items-center justify-end gap-2">
              {!selectedOrder.syncedToSheet && canSync && (
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedOrder;
                    setSelectedOrder(null);
                    onRequestRetrySyncOrder(target);
                  }}
                  className="min-h-[42px] px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold"
                >
                  補寫入 Google 試算表
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="min-h-[42px] px-4 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-100"
              >
                關閉
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
