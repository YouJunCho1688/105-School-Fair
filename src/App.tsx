import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { AlertCircle, CheckCircle2, CloudUpload, Info, X } from 'lucide-react';
import { ConfirmDialog, ConfirmSummaryRow } from './components/ConfirmDialog';
import { MenuManagerView } from './components/MenuManagerView';
import { OrderStatusView } from './components/OrderStatusView';
import { PosRegisterView } from './components/PosRegisterView';
import { SalesReportView } from './components/SalesReportView';
import { SheetConnectionModal } from './components/SheetConnectionModal';
import { TopBar } from './components/TopBar';
import { WorkspaceModeBar } from './components/WorkspaceModeBar';
import {
  DEFAULT_PRODUCTS,
  DEFAULT_QUICK_NOTES,
  MENU_BRAND_TITLE,
  UTENSIL_DISCOUNT_PER_ITEM,
} from './data/defaults';
import { getAccessToken, googleSignIn, initAuth, logout } from './lib/googleAuth';
import {
  DEFAULT_MENU_TAB,
  SheetsAuthError,
  appendTransactionRow,
  ensureSpreadsheetTabs,
  fetchMenuFromSheet,
  fetchTransactionsFromSheet,
  inspectExistingSpreadsheet,
  parseOrderNumber,
  syncMenuToSheet,
  updateTransactionStatusInSheet,
} from './lib/googleSheets';
import {
  AppTab,
  CartItem,
  DeviceRole,
  DiningType,
  OrderStatus,
  PaymentMethod,
  Product,
  SheetConfig,
  ToastMessage,
  TransactionRecord,
} from './types/pos';

const SYNC_INTERVAL_SECONDS = 10;

const STORAGE_KEYS = {
  PRODUCTS: 'pos_products_v4_105deg_base',
  QUICK_NOTES: 'pos_quick_notes_v2_105deg',
  TRANSACTIONS: 'pos_transactions_v1',
  SHEET_CONFIG: 'pos_sheet_config_v1',
  DEVICE_ROLE: 'pos_device_role_v2',
};

function hasOfficial105Menu(list: Product[]): boolean {
  if (list.length === 0) return false;
  const names = new Set(list.map((p) => p.name));
  const hasStandaloneAddons = list.some(
    (p) => p.category === '配料加購' || p.name.startsWith('加料：')
  );
  return (
    !hasStandaloneAddons &&
    names.has('蒜味香腸') &&
    names.has('香蕉巧克力') &&
    names.has('爆漿巧克力') &&
    names.has('鮪魚沙拉') &&
    names.has('玉米起司')
  );
}

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function normalizeRole(raw: unknown): DeviceRole {
  if (raw === 'toast' || raw === 'sausage' || raw === 'ordering') return raw;
  if (raw === 'kitchen') return 'toast';
  return 'ordering';
}

function normalizeTransactions(list: TransactionRecord[]): TransactionRecord[] {
  return list.map((item, idx) => {
    const rawPay = String(item.paymentMethod || '現金');
    const paymentMethod: PaymentMethod =
      rawPay === '園遊券（教師）' || rawPay.includes('園遊券') ? '園遊券（教師）' : '現金';
    return {
      ...item,
      paymentMethod,
      status: item.status || '未完成',
      diningType: item.diningType || (item.note?.includes('內用') ? '內用' : '外帶'),
      bringOwnUtensils: Boolean(item.bringOwnUtensils),
      utensilDiscount: item.utensilDiscount || 0,
      orderNumber: item.orderNumber ?? parseOrderNumber(item.orderId, list.length - idx),
    };
  });
}

function formatNow(): { timestamp: string; date: string; clockTime: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return {
    timestamp: `${y}-${m}-${d} ${hh}:${mm}:${ss}`,
    date: `${y}-${m}-${d}`,
    clockTime: `${hh}:${mm}:${ss}`,
  };
}

function getNextSequentialOrder(
  existingTransactions: TransactionRecord[],
  todayDate: string
): { orderId: string; orderNumber: number } {
  let maxNumber = 0;
  existingTransactions.forEach((tx) => {
    if (tx.date === todayDate) {
      const seq = tx.orderNumber ?? parseOrderNumber(tx.orderId, 0);
      if (seq > maxNumber) {
        maxNumber = seq;
      }
    }
  });
  const nextNumber = maxNumber + 1;
  return {
    orderId: `#${String(nextNumber).padStart(3, '0')}`,
    orderNumber: nextNumber,
  };
}

interface PendingConfirmState {
  title: string;
  description: string;
  summaryRows?: ConfirmSummaryRow[];
  confirmLabel: string;
  tone?: 'primary' | 'danger' | 'success';
  onConfirm: () => Promise<void>;
}

export default function App() {
  const [deviceRole, setDeviceRole] = useState<DeviceRole>(() =>
    normalizeRole(loadFromStorage<unknown>(STORAGE_KEYS.DEVICE_ROLE, 'ordering'))
  );

  const [activeTab, setActiveTab] = useState<AppTab>(() => {
    const role = normalizeRole(loadFromStorage<unknown>(STORAGE_KEYS.DEVICE_ROLE, 'ordering'));
    return role === 'ordering' ? 'pos' : 'orders';
  });

  // Persisted non-sensitive POS state (OAuth tokens are NEVER stored here)
  const [products, setProducts] = useState<Product[]>(() => {
    const saved = loadFromStorage<Product[]>(STORAGE_KEYS.PRODUCTS, DEFAULT_PRODUCTS);
    return saved.length > 0 ? saved : DEFAULT_PRODUCTS;
  });
  const [quickNotes, setQuickNotes] = useState<string[]>(() =>
    loadFromStorage(STORAGE_KEYS.QUICK_NOTES, DEFAULT_QUICK_NOTES)
  );
  const [transactions, setTransactions] = useState<TransactionRecord[]>(() =>
    normalizeTransactions(loadFromStorage(STORAGE_KEYS.TRANSACTIONS, []))
  );
  const [sheetConfig, setSheetConfig] = useState<SheetConfig | null>(() =>
    loadFromStorage<SheetConfig | null>(STORAGE_KEYS.SHEET_CONFIG, null)
  );

  // Active checkout session state
  const [cart, setCart] = useState<CartItem[]>([]);
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('現金');
  const [diningType, setDiningType] = useState<DiningType>('外帶');
  const [bringOwnUtensils, setBringOwnUtensils] = useState<boolean>(false);

  // Google Auth & 10-second Auto-Sync state (in-memory token only)
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(true);
  const [nextSyncInSeconds, setNextSyncInSeconds] = useState(SYNC_INTERVAL_SECONDS);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [sheetMenuNeedsUpdate, setSheetMenuNeedsUpdate] = useState(false);

  // Modals & Toasts
  const [sheetModalOpen, setSheetModalOpen] = useState(false);
  const [confirmState, setConfirmState] = useState<PendingConfirmState | null>(null);
  const [isConfirmLoading, setIsConfirmLoading] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const isSyncingRef = useRef(false);
  const isSheetConnected = Boolean(user && accessToken && sheetConfig);

  // Real-time next order ID calculated from today's transactions (updates on every sync & checkout)
  const nextOrderId = useMemo(() => {
    const todayDate = formatNow().date;
    return getNextSequentialOrder(transactions, todayDate).orderId;
  }, [transactions]);

  const pushToast = useCallback(
    (type: ToastMessage['type'], title: string, description?: string) => {
      const id = `${Date.now()}-${Math.random()}`;
      setToasts((prev) => [...prev.slice(-2), { id, type, title, description }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3800);
    },
    []
  );

  // 3-Role Switcher: 點餐 -> pos, 熱壓吐司組 / 烤香腸組 -> orders
  const handleChangeDeviceRole = (nextRole: DeviceRole) => {
    setDeviceRole(nextRole);
    setActiveTab(nextRole === 'ordering' ? 'pos' : 'orders');
    const roleLabel =
      nextRole === 'ordering'
        ? '點餐'
        : nextRole === 'toast'
          ? '熱壓吐司組'
          : '烤香腸組';
    pushToast(
      'info',
      `已切換至「${roleLabel}」模式`,
      nextRole === 'ordering'
        ? '預設顯示收銀點餐畫面。'
        : '預設顯示訂單狀態看板（左外帶、右內用），並已放大本組品項。'
    );
  };

  // Save non-sensitive local caches
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.DEVICE_ROLE, JSON.stringify(deviceRole));
    } catch {
      // ignore
    }
  }, [deviceRole]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(products));
    } catch {
      // ignore
    }
  }, [products]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.QUICK_NOTES, JSON.stringify(quickNotes));
    } catch {
      // ignore
    }
  }, [quickNotes]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.TRANSACTIONS,
        JSON.stringify(transactions.slice(0, 500))
      );
    } catch {
      // ignore
    }
  }, [transactions]);

  useEffect(() => {
    try {
      if (sheetConfig) {
        window.localStorage.setItem(STORAGE_KEYS.SHEET_CONFIG, JSON.stringify(sheetConfig));
      } else {
        window.localStorage.removeItem(STORAGE_KEYS.SHEET_CONFIG);
      }
    } catch {
      // ignore
    }
  }, [sheetConfig]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsubscribe = initAuth(
      (authedUser, token) => {
        setUser(authedUser);
        setAccessToken(token);
      },
      (maybeUser) => {
        setUser(maybeUser);
        setAccessToken(null);
      }
    );
    return () => unsubscribe();
  }, []);

  const handleAuthError = useCallback(
    (err: unknown): boolean => {
      if (err instanceof SheetsAuthError) {
        setAccessToken(null);
        pushToast('error', 'Google 授權已逾時', '請重新登入 Google 帳號，目前資料已完整保留。');
        setSheetModalOpen(true);
        return true;
      }
      return false;
    },
    [pushToast]
  );

  const syncAllFromSheet = useCallback(
    async (options?: {
      overrideToken?: string;
      overrideConfig?: SheetConfig;
      silent?: boolean;
    }) => {
      const token = options?.overrideToken || getAccessToken() || accessToken;
      const cfg = options?.overrideConfig || sheetConfig;
      const silent = Boolean(options?.silent);

      if (!token || !cfg || isSyncingRef.current) return;

      isSyncingRef.current = true;
      setIsSyncing(true);
      try {
        const [remoteTx, remoteMenu] = await Promise.all([
          fetchTransactionsFromSheet(token, cfg),
          !silent && cfg.menuSheetName
            ? fetchMenuFromSheet(token, cfg)
            : Promise.resolve<Product[] | null>(null),
        ]);

        // Preserve unsynced local transactions so nothing is ever lost
        setTransactions((prev) => {
          const unsyncedLocal = prev.filter((item) => !item.syncedToSheet);
          const seenKeys = new Set(remoteTx.map((r) => `${r.orderId}|${r.timestamp}`));
          const uniqueLocal = unsyncedLocal.filter(
            (u) => !seenKeys.has(`${u.orderId}|${u.timestamp}`)
          );
          return [...uniqueLocal, ...remoteTx];
        });

        // Only check menu on manual / initial sync; never let old remote rows overwrite 《熱愛105度的你》
        if (!silent) {
          if (!cfg.menuSheetName) {
            setSheetMenuNeedsUpdate(true);
          } else if (remoteMenu !== null) {
            if (!hasOfficial105Menu(remoteMenu)) {
              setSheetMenuNeedsUpdate(true);
            } else {
              setProducts(remoteMenu);
              setSheetMenuNeedsUpdate(false);
            }
          }
        }

        setLastSyncedAt(formatNow().clockTime);
        setNextSyncInSeconds(SYNC_INTERVAL_SECONDS);

        if (!silent) {
          pushToast(
            'success',
            '試算表同步完成',
            `已載入 ${remoteTx.length} 筆訂單紀錄。`
          );
        }
      } catch (err: unknown) {
        if (!handleAuthError(err) && !silent) {
          pushToast(
            'error',
            '讀取試算表失敗',
            err instanceof Error ? err.message : '請確認試算表權限與網路連線。'
          );
        }
      } finally {
        isSyncingRef.current = false;
        setIsSyncing(false);
      }
    },
    [accessToken, sheetConfig, handleAuthError, pushToast]
  );

  // Automatic 10-second Google Sheets Refresh Polling
  useEffect(() => {
    if (!isSheetConnected || !autoSyncEnabled) {
      setNextSyncInSeconds(SYNC_INTERVAL_SECONDS);
      return;
    }

    const timer = window.setInterval(() => {
      if (document.hidden || isSyncingRef.current || isConfirmLoading) {
        return;
      }

      setNextSyncInSeconds((prev) => {
        if (prev <= 1) {
          void syncAllFromSheet({ silent: true });
          return SYNC_INTERVAL_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);

    const handleVisibility = () => {
      if (!document.hidden && !isSyncingRef.current) {
        void syncAllFromSheet({ silent: true });
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isSheetConnected, autoSyncEnabled, isConfirmLoading, syncAllFromSheet]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    try {
      const result = await googleSignIn();
      setUser(result.user);
      setAccessToken(result.accessToken);
      pushToast('success', '已完成 Google 帳號登入', result.user.email || undefined);
      if (sheetConfig) {
        await syncAllFromSheet({
          overrideToken: result.accessToken,
          overrideConfig: sheetConfig,
        });
      }
    } catch (err: unknown) {
      pushToast(
        'error',
        'Google 登入未完成',
        err instanceof Error ? err.message : '請允許彈出視窗並再試一次。'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setUser(null);
    setAccessToken(null);
    setSheetMenuNeedsUpdate(false);
    pushToast('info', '已登出 Google 帳號');
  };

  // Cart Handlers
  const handleAddProduct = (product: Product) => {
    setCart((prev) => {
      const existing = prev.find(
        (item) =>
          item.productId === product.id &&
          item.name === product.name &&
          item.unitPrice === product.price &&
          !item.isCustom
      );
      if (existing) {
        return prev.map((item) =>
          item.id === existing.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [
        ...prev,
        {
          id: `${product.id}-${Date.now()}`,
          productId: product.id,
          name: product.name,
          unitPrice: product.price,
          quantity: 1,
        },
      ];
    });
  };

  const handleAddConfiguredProduct = (
    product: Product,
    displayName: string,
    unitPrice: number,
    quantity: number
  ) => {
    if (quantity <= 0) return;
    setCart((prev) => {
      const existing = prev.find(
        (item) =>
          item.productId === product.id &&
          item.name === displayName &&
          item.unitPrice === unitPrice &&
          !item.isCustom
      );
      if (existing) {
        return prev.map((item) =>
          item.id === existing.id ? { ...item, quantity: item.quantity + quantity } : item
        );
      }
      return [
        ...prev,
        {
          id: `${product.id}-${displayName}-${Date.now()}`,
          productId: product.id,
          name: displayName,
          unitPrice,
          quantity,
        },
      ];
    });
  };

  const handleAddCustomAmount = (amount: number, label?: string) => {
    if (amount <= 0) return;
    setCart((prev) => [
      ...prev,
      {
        id: `CUSTOM-${Date.now()}-${Math.random()}`,
        productId: null,
        name: label || '自訂金額',
        unitPrice: amount,
        quantity: 1,
        isCustom: true,
      },
    ]);
  };

  const handleUpdateCartQuantity = (cartItemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.id === cartItemId ? { ...item, quantity: item.quantity + delta } : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleClearCart = () => {
    setCart([]);
    setNote('');
    setBringOwnUtensils(false);
  };

  // Explicit Confirmation Flow for Checkout with Sequential Order ID (#001, #002...), DiningType & Utensil Discount
  const handleRequestCheckout = (cashReceived: number, changeAmount: number) => {
    if (cart.length === 0) return;
    const subtotalAmount = cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
    const totalQuantity = cart.reduce((sum, item) => sum + item.quantity, 0);
    const utensilDiscount = bringOwnUtensils
      ? cart.reduce(
          (sum, item) => sum + Math.min(item.unitPrice, UTENSIL_DISCOUNT_PER_ITEM) * item.quantity,
          0
        )
      : 0;
    const totalAmount = Math.max(0, subtotalAmount - utensilDiscount);
    const itemsSummary = cart.map((item) => `${item.name}×${item.quantity}`).join('、');
    const isSheetReady = Boolean(accessToken && sheetConfig);
    const { date: todayDate } = formatNow();
    const previewOrder = getNextSequentialOrder(transactions, todayDate);

    const summaryRows: ConfirmSummaryRow[] = [
      { label: '訂單編號', value: previewOrder.orderId, highlight: true, mono: true },
      { label: '用餐方式', value: diningType, highlight: true },
      {
        label: '自備餐具',
        value: bringOwnUtensils
          ? `有（${totalQuantity} 項 × -$5，折抵 -$${utensilDiscount.toLocaleString()}）`
          : '無',
      },
      { label: '品項明細', value: itemsSummary },
      { label: '付款方式', value: paymentMethod },
    ];

    if (bringOwnUtensils && utensilDiscount > 0) {
      summaryRows.push({
        label: '折扣前小計',
        value: `NT$ ${subtotalAmount.toLocaleString()}`,
        mono: true,
      });
    }

    summaryRows.push({
      label: '應收總額',
      value: `NT$ ${totalAmount.toLocaleString()}`,
      highlight: true,
      mono: true,
    });

    if (paymentMethod === '現金') {
      summaryRows.push(
        { label: '實收金額', value: `NT$ ${cashReceived.toLocaleString()}`, mono: true },
        { label: '應找金額', value: `NT$ ${changeAmount.toLocaleString()}`, mono: true }
      );
    }

    if (note.trim()) {
      summaryRows.push({ label: '備註訊息', value: note.trim() });
    }

    summaryRows.push({
      label: '寫入位置',
      value: isSheetReady
        ? `${sheetConfig?.spreadsheetTitle}（${sheetConfig?.transactionsSheetName}）`
        : '本機暫存（尚未連接 Google 試算表）',
    });

    setConfirmState({
      title: isSheetReady
        ? `確認送出 ${previewOrder.orderId}（${diningType}）並寫入試算表？`
        : `確認完成本機訂單 ${previewOrder.orderId}（${diningType}）？`,
      description: isSheetReady
        ? '確認後將寫入 Google 試算表，熱壓吐司組與烤香腸組於 10 秒內將自動同步看到此訂單。'
        : '目前尚未登入或綁定試算表，訂單將先儲存於本機紀錄中，連線後可隨時補同步。',
      summaryRows,
      confirmLabel: isSheetReady ? '確認寫入試算表' : '確認記錄（本機）',
      tone: 'success',
      onConfirm: async () => {
        const { timestamp, date } = formatNow();
        const seq = getNextSequentialOrder(transactions, date);
        const record: TransactionRecord = {
          orderId: seq.orderId,
          orderNumber: seq.orderNumber,
          timestamp,
          date,
          itemsSummary,
          totalAmount,
          paymentMethod,
          cashReceived,
          changeAmount,
          note: note.trim(),
          status: '未完成',
          diningType,
          bringOwnUtensils,
          utensilDiscount,
          syncedToSheet: false,
        };

        const token = getAccessToken() || accessToken;
        if (token && sheetConfig) {
          try {
            await appendTransactionRow(token, sheetConfig, record);
            const syncedRecord: TransactionRecord = { ...record, syncedToSheet: true };
            setTransactions((prev) => [syncedRecord, ...prev]);
            setCart([]);
            setNote('');
            setBringOwnUtensils(false);
            setLastSyncedAt(formatNow().clockTime);
            setNextSyncInSeconds(SYNC_INTERVAL_SECONDS);
            pushToast(
              'success',
              `訂單 ${seq.orderId}（${diningType}）結帳完成 · NT$ ${totalAmount.toLocaleString()}`,
              `已寫入試算表「${sheetConfig.transactionsSheetName}」。`
            );
          } catch (err: unknown) {
            if (!handleAuthError(err)) {
              setTransactions((prev) => [record, ...prev]);
              setCart([]);
              setNote('');
              setBringOwnUtensils(false);
              pushToast(
                'error',
                '寫入試算表失敗，已先暫存本機',
                err instanceof Error ? err.message : '可至「營收與紀錄」補同步。'
              );
            }
          }
        } else {
          setTransactions((prev) => [record, ...prev]);
          setCart([]);
          setNote('');
          setBringOwnUtensils(false);
          pushToast(
            'info',
            `已完成本機訂單 ${seq.orderId}（${diningType}）· NT$ ${totalAmount.toLocaleString()}`,
            '連接 Google 試算表後即可每 10 秒跨裝置同步。'
          );
        }
      },
    });
  };

  // Order Status Update (with Explicit Confirmation before Google Sheets write)
  const handleRequestStatusChange = (record: TransactionRecord, nextStatus: OrderStatus) => {
    if (record.status === nextStatus) return;

    const token = getAccessToken() || accessToken;
    const canWriteToSheet = Boolean(token && sheetConfig && record.syncedToSheet);

    if (!canWriteToSheet) {
      setTransactions((prev) =>
        prev.map((item) =>
          item.orderId === record.orderId && item.timestamp === record.timestamp
            ? { ...item, status: nextStatus }
            : item
        )
      );
      pushToast('success', `訂單 ${record.orderId} 已更新為「${nextStatus}」`);
      return;
    }

    setConfirmState({
      title: `確認將訂單 ${record.orderId} 更新為「${nextStatus}」？`,
      description: `確認後將同步更新 Google 試算表「${sheetConfig?.spreadsheetTitle}」中此筆訂單的狀態欄位。`,
      summaryRows: [
        { label: '訂單編號', value: `${record.orderId}（${record.diningType || '外帶'}）`, highlight: true, mono: true },
        { label: '品項明細', value: record.itemsSummary },
        ...(record.note ? [{ label: '備註訊息', value: record.note }] : []),
        { label: '狀態變更', value: `${record.status} → ${nextStatus}`, highlight: true },
      ],
      confirmLabel: `確認更新為「${nextStatus}」`,
      tone: nextStatus === '完成' ? 'success' : 'primary',
      onConfirm: async () => {
        const currentToken = getAccessToken() || accessToken;
        if (!currentToken || !sheetConfig) return;
        setUpdatingOrderId(record.orderId);
        try {
          const updatedRow = await updateTransactionStatusInSheet(
            currentToken,
            sheetConfig,
            record,
            nextStatus
          );
          setTransactions((prev) =>
            prev.map((item) =>
              item.orderId === record.orderId && item.timestamp === record.timestamp
                ? { ...item, status: nextStatus, sheetRowNumber: updatedRow }
                : item
            )
          );
          setLastSyncedAt(formatNow().clockTime);
          setNextSyncInSeconds(SYNC_INTERVAL_SECONDS);
          pushToast(
            'success',
            `訂單 ${record.orderId} 已更新為「${nextStatus}」`,
            '已同步至 Google 試算表。'
          );
        } catch (err: unknown) {
          if (!handleAuthError(err)) {
            pushToast(
              'error',
              '更新試算表訂單狀態失敗',
              err instanceof Error ? err.message : '請稍後再試或先手動同步。'
            );
          }
        } finally {
          setUpdatingOrderId(null);
        }
      },
    });
  };

  // Explicit Confirmation for Pushing Menu Updates to Google Sheets
  const requestSyncMenuToSheet = (targetProducts: Product[], customTitle?: string) => {
    if (!accessToken || !sheetConfig) {
      setSheetModalOpen(true);
      pushToast('info', '請先連接 Google 試算表', '登入並綁定試算表後即可一鍵寫入完整菜單。');
      return;
    }

    const targetTabName = sheetConfig.menuSheetName || DEFAULT_MENU_TAB;

    setConfirmState({
      title: customTitle || `確認將《${MENU_BRAND_TITLE}》菜單寫入 Google 試算表？`,
      description: `此操作會將目前的 ${targetProducts.length} 項主菜單（蒜味香腸、特價3根100元與6款熱壓吐司；加料改為點入吐司自訂）寫入試算表「${sheetConfig.spreadsheetTitle}」的「${targetTabName}」分頁。`,
      summaryRows: [
        { label: '目標試算表', value: sheetConfig.spreadsheetTitle },
        { label: '目標分頁', value: targetTabName },
        { label: '寫入商品數', value: `${targetProducts.length} 項`, mono: true },
      ],
      confirmLabel: '確認寫入試算表',
      tone: 'primary',
      onConfirm: async () => {
        const token = getAccessToken() || accessToken;
        if (!token || !sheetConfig) return;
        try {
          let activeConfig = sheetConfig;
          if (!activeConfig.menuSheetName) {
            const inspected = await inspectExistingSpreadsheet(token, activeConfig.spreadsheetId);
            if (!inspected.sheetTitles.includes(DEFAULT_MENU_TAB)) {
              await ensureSpreadsheetTabs(token, activeConfig.spreadsheetId, [DEFAULT_MENU_TAB]);
            }
            activeConfig = { ...activeConfig, menuSheetName: DEFAULT_MENU_TAB };
            setSheetConfig(activeConfig);
          }

          await syncMenuToSheet(token, activeConfig, targetProducts);
          setProducts(targetProducts);
          setSheetMenuNeedsUpdate(false);
          setLastSyncedAt(formatNow().clockTime);
          pushToast(
            'success',
            `已將《${MENU_BRAND_TITLE}》菜單寫入試算表`,
            `共更新 ${targetProducts.length} 項商品。`
          );
        } catch (err: unknown) {
          if (!handleAuthError(err)) {
            pushToast(
              'error',
              '寫入商品至試算表失敗',
              err instanceof Error ? err.message : '請稍後再試。'
            );
          }
        }
      },
    });
  };

  const handleApplyOfficialMenu = () => {
    setProducts(DEFAULT_PRODUCTS);
    if (accessToken && sheetConfig) {
      requestSyncMenuToSheet(
        DEFAULT_PRODUCTS,
        `確認將《${MENU_BRAND_TITLE}》8 項主菜單寫入試算表？`
      );
    } else {
      pushToast(
        'success',
        `已套用《${MENU_BRAND_TITLE}》主菜單`,
        '連接 Google 試算表後點擊「寫入 Google 試算表」即可同步。'
      );
    }
  };

  const handleSaveProduct = (product: Product, isNew: boolean) => {
    const nextProducts = isNew
      ? [...products, product]
      : products.map((p) => (p.id === product.id ? product : p));
    setProducts(nextProducts);
    pushToast('success', isNew ? `已新增商品「${product.name}」` : `已更新商品「${product.name}」`);
  };

  const handleToggleProductActive = (product: Product) => {
    setProducts((prev) =>
      prev.map((p) => (p.id === product.id ? { ...p, active: !p.active } : p))
    );
  };

  const handleDeleteProduct = (product: Product) => {
    const canSyncMenu = Boolean(accessToken && sheetConfig && sheetConfig.menuSheetName);
    setConfirmState({
      title: `確認刪除商品「${product.name}」？`,
      description: canSyncMenu
        ? '此操作會從收銀菜單移除該商品；若需同步移除試算表內的商品，可於刪除後點擊「寫入 Google 試算表」。'
        : '確認後將從收銀菜單移除該商品項目，且無法復原。',
      summaryRows: [
        { label: '商品名稱', value: product.name },
        { label: '分類', value: product.category },
        { label: '單價', value: `NT$ ${product.price.toLocaleString()}`, mono: true },
      ],
      confirmLabel: '確認刪除',
      tone: 'danger',
      onConfirm: async () => {
        setProducts((prev) => prev.filter((p) => p.id !== product.id));
        pushToast('info', `已刪除商品「${product.name}」`);
      },
    });
  };

  const handlePullMenuFromSheet = async () => {
    const token = getAccessToken() || accessToken;
    if (!token || !sheetConfig || !sheetConfig.menuSheetName) return;
    setIsSyncing(true);
    try {
      const remoteMenu = await fetchMenuFromSheet(token, sheetConfig);
      if (remoteMenu.length === 0) {
        pushToast('info', '試算表商品清單為空', '未覆蓋您目前的本機商品。');
      } else {
        setProducts(remoteMenu);
        setSheetMenuNeedsUpdate(false);
        setLastSyncedAt(formatNow().clockTime);
        pushToast('success', '已從試算表載入最新菜單', `共讀取 ${remoteMenu.length} 項商品。`);
      }
    } catch (err: unknown) {
      if (!handleAuthError(err)) {
        pushToast(
          'error',
          '載入商品失敗',
          err instanceof Error ? err.message : '請稍後再試。'
        );
      }
    } finally {
      setIsSyncing(false);
    }
  };

  const handleRequestRetrySyncOrder = (record: TransactionRecord) => {
    if (!accessToken || !sheetConfig) {
      setSheetModalOpen(true);
      return;
    }

    setConfirmState({
      title: '確認補寫入此筆結帳紀錄至試算表？',
      description: `將把本機暫存訂單 ${record.orderId} 寫入試算表「${sheetConfig.spreadsheetTitle}」。`,
      summaryRows: [
        { label: '訂單編號', value: `${record.orderId}（${record.diningType || '外帶'}）`, mono: true },
        { label: '品項明細', value: record.itemsSummary },
        { label: '訂單狀態', value: record.status || '未完成' },
        { label: '總金額', value: `NT$ ${record.totalAmount.toLocaleString()}`, highlight: true, mono: true },
      ],
      confirmLabel: '確認寫入試算表',
      tone: 'primary',
      onConfirm: async () => {
        const token = getAccessToken() || accessToken;
        if (!token || !sheetConfig) return;
        try {
          await appendTransactionRow(token, sheetConfig, record);
          setTransactions((prev) =>
            prev.map((item) =>
              item.orderId === record.orderId && item.timestamp === record.timestamp
                ? { ...item, syncedToSheet: true }
                : item
            )
          );
          setLastSyncedAt(formatNow().clockTime);
          pushToast('success', '補同步成功', `訂單 ${record.orderId} 已寫入 Google 試算表。`);
        } catch (err: unknown) {
          if (!handleAuthError(err)) {
            pushToast(
              'error',
              '補同步失敗',
              err instanceof Error ? err.message : '請稍後再試。'
            );
          }
        }
      },
    });
  };

  const executeConfirmDialog = async () => {
    if (!confirmState) return;
    setIsConfirmLoading(true);
    try {
      await confirmState.onConfirm();
      setConfirmState(null);
    } finally {
      setIsConfirmLoading(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#F8FAFC] text-slate-900 flex flex-col">
      <TopBar
        activeTab={activeTab}
        deviceRole={deviceRole}
        onSelectTab={setActiveTab}
        isSignedIn={Boolean(user && accessToken)}
        sheetConfig={sheetConfig}
        onOpenSheetModal={() => setSheetModalOpen(true)}
      />

      <WorkspaceModeBar
        deviceRole={deviceRole}
        onChangeRole={handleChangeDeviceRole}
        isSheetConnected={isSheetConnected}
        autoSyncEnabled={autoSyncEnabled}
        onToggleAutoSync={() => setAutoSyncEnabled((prev) => !prev)}
        nextSyncInSeconds={nextSyncInSeconds}
        lastSyncedAt={lastSyncedAt}
        isSyncing={isSyncing}
        onManualSync={() => void syncAllFromSheet()}
      />

      {/* Prompt Banner when connected Google Sheet still doesn't have the latest 《熱愛105度的你》 base menu */}
      {sheetMenuNeedsUpdate && isSheetConnected && sheetConfig && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm font-medium text-amber-950">
            已更新為《{MENU_BRAND_TITLE}》8 項主菜單（加料改為點入吐司自訂），點擊即可同步覆寫 Google 試算表「{sheetConfig.menuSheetName || DEFAULT_MENU_TAB}」。
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                requestSyncMenuToSheet(
                  DEFAULT_PRODUCTS,
                  `確認將《${MENU_BRAND_TITLE}》8 項主菜單寫入 Google 試算表？`
                )
              }
              className="min-h-[34px] px-3.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              立即寫入試算表
            </button>
            <button
              type="button"
              onClick={() => setSheetMenuNeedsUpdate(false)}
              aria-label="關閉提醒"
              className="w-8 h-8 rounded-md flex items-center justify-center text-amber-700 hover:bg-amber-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 min-h-0">
        {activeTab === 'pos' && (
          <PosRegisterView
            products={products}
            quickNotes={quickNotes}
            cart={cart}
            note={note}
            paymentMethod={paymentMethod}
            diningType={diningType}
            bringOwnUtensils={bringOwnUtensils}
            nextOrderId={nextOrderId}
            onAddProduct={handleAddProduct}
            onAddConfiguredProduct={handleAddConfiguredProduct}
            onAddCustomAmount={handleAddCustomAmount}
            onUpdateCartQuantity={handleUpdateCartQuantity}
            onClearCart={handleClearCart}
            onChangeNote={setNote}
            onChangePaymentMethod={setPaymentMethod}
            onChangeDiningType={setDiningType}
            onChangeBringOwnUtensils={setBringOwnUtensils}
            onRequestCheckout={handleRequestCheckout}
          />
        )}

        {activeTab === 'orders' && (
          <OrderStatusView
            deviceRole={deviceRole}
            products={products}
            transactions={transactions}
            sheetConfig={sheetConfig}
            isAuthenticated={Boolean(user && accessToken)}
            isSyncing={isSyncing}
            updatingOrderId={updatingOrderId}
            onRequestStatusChange={handleRequestStatusChange}
            onSyncFromSheet={() => syncAllFromSheet()}
            onOpenSheetModal={() => setSheetModalOpen(true)}
          />
        )}

        {activeTab === 'menu' && (
          <MenuManagerView
            products={products}
            quickNotes={quickNotes}
            sheetConfig={sheetConfig}
            isAuthenticated={Boolean(user && accessToken)}
            isSyncing={isSyncing}
            onSaveProduct={handleSaveProduct}
            onDeleteProduct={handleDeleteProduct}
            onToggleProductActive={handleToggleProductActive}
            onUpdateQuickNotes={(next) => {
              setQuickNotes(next);
              pushToast('success', '已更新快捷備註標籤');
            }}
            onRequestPushMenuToSheet={() => requestSyncMenuToSheet(products)}
            onPullMenuFromSheet={handlePullMenuFromSheet}
            onApplyOfficialMenu={handleApplyOfficialMenu}
            onOpenSheetModal={() => setSheetModalOpen(true)}
          />
        )}

        {activeTab === 'reports' && (
          <SalesReportView
            transactions={transactions}
            sheetConfig={sheetConfig}
            isAuthenticated={Boolean(user && accessToken)}
            isSyncing={isSyncing}
            onSyncFromSheet={() => syncAllFromSheet()}
            onRequestRetrySyncOrder={handleRequestRetrySyncOrder}
            onOpenSheetModal={() => setSheetModalOpen(true)}
          />
        )}
      </main>

      {/* Google Sheets Connection Modal */}
      <SheetConnectionModal
        open={sheetModalOpen}
        user={user}
        accessToken={accessToken}
        isLoggingIn={isLoggingIn}
        sheetConfig={sheetConfig}
        products={products}
        onClose={() => setSheetModalOpen(false)}
        onLogin={handleLogin}
        onLogout={handleLogout}
        onConfigSaved={(newConfig, shouldSyncAfter) => {
          setSheetConfig(newConfig);
          setSheetModalOpen(false);
          pushToast('success', '已綁定 Google 試算表', newConfig.spreadsheetTitle);
          if (shouldSyncAfter) {
            void syncAllFromSheet({ overrideConfig: newConfig });
          }
        }}
        onDisconnectSheet={() => {
          setSheetConfig(null);
          setSheetMenuNeedsUpdate(false);
          pushToast('info', '已解除試算表連結');
        }}
        onSyncFromSheet={() => syncAllFromSheet()}
        onWriteOfficialMenu={() => {
          setSheetModalOpen(false);
          requestSyncMenuToSheet(
            DEFAULT_PRODUCTS,
            `確認將《${MENU_BRAND_TITLE}》8 項主菜單寫入 Google 試算表？`
          );
        }}
        isSyncing={isSyncing}
      />

      {/* Explicit Confirmation Dialog for Mutating Operations */}
      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        summaryRows={confirmState?.summaryRows}
        confirmLabel={confirmState?.confirmLabel || '確認'}
        tone={confirmState?.tone || 'primary'}
        isLoading={isConfirmLoading}
        onConfirm={executeConfirmDialog}
        onCancel={() => {
          if (!isConfirmLoading) setConfirmState(null);
        }}
      />

      {/* Non-blocking Toast Notifications */}
      <div
        aria-live="polite"
        className="fixed top-20 right-4 z-50 flex flex-col gap-2 w-full max-w-sm pointer-events-none"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="pointer-events-auto bg-white border border-slate-200 rounded-xl shadow-lg p-3.5 flex items-start gap-3"
          >
            {toast.type === 'success' && (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            )}
            {toast.type === 'error' && (
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            )}
            {toast.type === 'info' && (
              <Info className="w-5 h-5 text-[#1D4ED8] shrink-0 mt-0.5" />
            )}
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold text-slate-900">{toast.title}</div>
              {toast.description && (
                <div className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                  {toast.description}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
              aria-label="關閉提示"
              className="text-slate-400 hover:text-slate-700 p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
