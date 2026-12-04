import {
  DiningType,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductColorKey,
  TransactionRecord,
} from '../types/pos';

export const DEFAULT_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbzbDAYqINZfgl0ezdLPom0KNU1oVW3QkxLItX2LQ5VrnXTTTWVVWyl0WeCMmE3z1PBF/exec';

export const DEFAULT_APPS_SCRIPT_LABEL = 'Apps Script 試算表';

export const TRANSACTION_HEADERS = [
  '訂單編號',
  '結帳時間',
  '結帳日期',
  '品項明細',
  '總金額',
  '付款方式',
  '實收金額',
  '找零',
  '備註',
  '訂單狀態',
  '用餐方式',
  '自備餐具',
];

export const MENU_HEADERS = [
  '商品編號',
  '商品名稱',
  '分類',
  '單價',
  '色標',
  '啟用狀態',
];

const VALID_PAYMENTS: PaymentMethod[] = ['現金', '園遊券（教師）'];
const VALID_STATUSES: OrderStatus[] = ['未完成', '製作中', '完成'];
const VALID_DINING: DiningType[] = ['外帶', '內用'];
const VALID_COLORS: ProductColorKey[] = ['blue', 'teal', 'amber', 'slate', 'rose', 'indigo'];

export function isValidAppsScriptUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'script.google.com' ||
        parsed.hostname === 'script.googleusercontent.com')
    );
  } catch {
    return false;
  }
}

export function parseOrderNumber(orderId: string, fallbackIndex: number): number {
  const str = String(orderId || '').trim();
  const hashMatch = str.match(/#(\d+)/);
  if (hashMatch) return parseInt(hashMatch[1], 10);
  const trailingMatch = str.match(/(\d+)$/);
  if (trailingMatch) {
    const num = parseInt(trailingMatch[1], 10);
    if (num > 0 && num < 100000) return num;
  }
  return fallbackIndex;
}

function formatDateLocal(d: Date): { timestamp: string; date: string } {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return {
    timestamp: `${y}-${m}-${day} ${hh}:${mm}:${ss}`,
    date: `${y}-${m}-${day}`,
  };
}

function normalizeTimestampAndDate(
  rawTimestamp: unknown,
  rawDate: unknown
): { timestamp: string; date: string } {
  let timestamp = rawTimestamp != null ? String(rawTimestamp).trim() : '';
  let date = rawDate != null ? String(rawDate).trim() : '';

  // Handle ISO date strings serialized by Google Apps Script from Date cells
  if (timestamp && /^\d{4}-\d{2}-\d{2}T/.test(timestamp)) {
    const parsed = new Date(timestamp);
    if (!Number.isNaN(parsed.getTime())) {
      const formatted = formatDateLocal(parsed);
      timestamp = formatted.timestamp;
      if (!date) date = formatted.date;
    }
  }

  if (date && /^\d{4}-\d{2}-\d{2}T/.test(date)) {
    const parsed = new Date(date);
    if (!Number.isNaN(parsed.getTime())) {
      date = formatDateLocal(parsed).date;
    }
  } else if (date) {
    // Normalize YYYY/M/D to YYYY-MM-DD
    const slashMatch = date.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
    if (slashMatch) {
      date = `${slashMatch[1]}-${slashMatch[2].padStart(2, '0')}-${slashMatch[3].padStart(2, '0')}`;
    }
  }

  if (!date && timestamp) {
    const tsDateMatch = timestamp.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
    if (tsDateMatch) {
      date = `${tsDateMatch[1]}-${tsDateMatch[2].padStart(2, '0')}-${tsDateMatch[3].padStart(2, '0')}`;
    }
  }

  return { timestamp, date };
}

function parseNumberValue(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && !Number.isNaN(value)) return value;
  if (value == null || value === '') return fallback;
  const cleaned = String(value).replace(/[^0-9.-]/g, '');
  const parsed = Number(cleaned);
  return Number.isNaN(parsed) ? fallback : parsed;
}

function parseProductItem(raw: unknown, index: number): Product | null {
  if (!raw) return null;

  if (Array.isArray(raw)) {
    const name = String(raw[1] ?? '').trim();
    if (!name) return null;
    const rawColor = String(raw[4] ?? 'blue').trim() as ProductColorKey;
    const activeStr = String(raw[5] ?? '啟用').trim();
    return {
      id: String(raw[0] ?? '').trim() || `PRD-${String(index + 1).padStart(3, '0')}`,
      name,
      category: String(raw[2] ?? '一般分類').trim() || '一般分類',
      price: Math.max(0, parseNumberValue(raw[3], 0)),
      colorKey: VALID_COLORS.includes(rawColor) ? rawColor : 'blue',
      active: activeStr !== '停用' && activeStr.toLowerCase() !== 'false',
    };
  }

  if (typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    const name = String(obj['商品名稱'] ?? obj.name ?? '').trim();
    if (!name) return null;

    const id =
      String(obj['商品編號'] ?? obj.id ?? '').trim() ||
      `PRD-${String(index + 1).padStart(3, '0')}`;
    const category =
      String(obj['分類'] ?? obj.category ?? '一般分類').trim() || '一般分類';
    const price = Math.max(0, parseNumberValue(obj['單價'] ?? obj.price, 0));
    const rawColor = String(obj['色標'] ?? obj.colorKey ?? 'blue').trim() as ProductColorKey;
    const colorKey: ProductColorKey = VALID_COLORS.includes(rawColor) ? rawColor : 'blue';
    const rawActive = obj['啟用狀態'] ?? obj.active;
    const active =
      typeof rawActive === 'boolean'
        ? rawActive
        : String(rawActive ?? '啟用').trim() !== '停用' &&
          String(rawActive ?? '啟用').trim().toLowerCase() !== 'false';

    return {
      id,
      name,
      category,
      price,
      colorKey,
      active,
    };
  }

  return null;
}

function parseOrderItem(raw: unknown, index: number): TransactionRecord | null {
  if (!raw) return null;

  let orderIdRaw: unknown;
  let timestampRaw: unknown;
  let dateRaw: unknown;
  let itemsRaw: unknown;
  let totalRaw: unknown;
  let paymentRaw: unknown;
  let cashRaw: unknown;
  let changeRaw: unknown;
  let noteRaw: unknown;
  let statusRaw: unknown;
  let diningRaw: unknown;
  let utensilRaw: unknown;
  let utensilDiscountRaw: unknown;
  let rowNumberRaw: unknown;

  if (Array.isArray(raw)) {
    [
      orderIdRaw,
      timestampRaw,
      dateRaw,
      itemsRaw,
      totalRaw,
      paymentRaw,
      cashRaw,
      changeRaw,
      noteRaw,
      statusRaw,
      diningRaw,
      utensilRaw,
    ] = raw;
  } else if (typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    orderIdRaw = obj['訂單編號'] ?? obj.orderId ?? obj.id;
    timestampRaw = obj['結帳時間'] ?? obj.timestamp ?? obj.createdAt;
    dateRaw = obj['結帳日期'] ?? obj.date;
    itemsRaw = obj['品項明細'] ?? obj.itemsSummary ?? obj.items;
    totalRaw = obj['總金額'] ?? obj.totalAmount ?? obj.total;
    paymentRaw = obj['付款方式'] ?? obj.paymentMethod ?? obj.payment;
    cashRaw = obj['實收金額'] ?? obj.cashReceived;
    changeRaw = obj['找零'] ?? obj.changeAmount;
    noteRaw = obj['備註'] ?? obj.note ?? obj.memo;
    statusRaw = obj['訂單狀態'] ?? obj.status;
    diningRaw = obj['用餐方式'] ?? obj.diningType;
    utensilRaw = obj['自備餐具'] ?? obj.bringOwnUtensils ?? obj.utensilLabel;
    utensilDiscountRaw = obj.utensilDiscount;
    rowNumberRaw = obj.sheetRowNumber ?? obj.rowNumber ?? obj.row;
  } else {
    return null;
  }

  const orderIdStr = String(orderIdRaw ?? '').trim();
  const itemsSummary = String(itemsRaw ?? '').trim();
  if (!orderIdStr && !itemsSummary && totalRaw == null) return null;

  const orderId = orderIdStr || `#${String(index + 1).padStart(3, '0')}`;
  const { timestamp, date } = normalizeTimestampAndDate(timestampRaw, dateRaw);
  const totalAmount = parseNumberValue(totalRaw, 0);
  const cashReceived = parseNumberValue(cashRaw, totalAmount);
  const changeAmount = parseNumberValue(changeRaw, 0);
  const noteText = String(noteRaw ?? '').trim();

  const rawPaymentStr = String(paymentRaw ?? '現金').trim();
  const paymentMethod: PaymentMethod = VALID_PAYMENTS.includes(rawPaymentStr as PaymentMethod)
    ? (rawPaymentStr as PaymentMethod)
    : rawPaymentStr.includes('園遊券')
      ? '園遊券（教師）'
      : '現金';

  const rawStatusStr = String(statusRaw ?? '未完成').trim() as OrderStatus;
  const status: OrderStatus = VALID_STATUSES.includes(rawStatusStr) ? rawStatusStr : '未完成';

  const rawDiningStr = String(diningRaw ?? '').trim() as DiningType;
  const diningType: DiningType = VALID_DINING.includes(rawDiningStr)
    ? rawDiningStr
    : noteText.includes('內用')
      ? '內用'
      : '外帶';

  let bringOwnUtensils = false;
  let utensilDiscount = 0;

  if (typeof utensilRaw === 'boolean') {
    bringOwnUtensils = utensilRaw;
    utensilDiscount = parseNumberValue(utensilDiscountRaw, 0);
  } else {
    const utensilStr = String(utensilRaw ?? '').trim();
    bringOwnUtensils =
      utensilStr.startsWith('有') ||
      utensilStr.toLowerCase() === 'true' ||
      utensilStr === '是';
    const discountMatch = utensilStr.match(/(\d+)/);
    utensilDiscount = bringOwnUtensils
      ? parseNumberValue(utensilDiscountRaw, discountMatch ? parseInt(discountMatch[1], 10) : 0)
      : 0;
  }

  const parsedRowNum = parseNumberValue(rowNumberRaw, index + 2);

  return {
    orderId,
    orderNumber: parseOrderNumber(orderId, index + 1),
    timestamp,
    date,
    itemsSummary,
    totalAmount,
    paymentMethod,
    cashReceived,
    changeAmount,
    note: noteText,
    status,
    diningType,
    bringOwnUtensils,
    utensilDiscount,
    syncedToSheet: true,
    sheetRowNumber: parsedRowNum >= 2 ? parsedRowNum : index + 2,
  };
}

export interface AppsScriptSyncPayload {
  products: Product[];
  transactions: TransactionRecord[];
}

export async function fetchAllFromAppsScript(
  scriptUrl: string
): Promise<AppsScriptSyncPayload> {
  const trimmedUrl = scriptUrl.trim();
  if (!isValidAppsScriptUrl(trimmedUrl)) {
    throw new Error('Google Apps Script 網址格式不正確，請確認為 https://script.google.com/.../exec');
  }

  const separator = trimmedUrl.includes('?') ? '&' : '?';
  const requestUrl = `${trimmedUrl}${separator}_ts=${Date.now()}`;

  const response = await fetch(requestUrl, {
    method: 'GET',
    redirect: 'follow',
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error(`Apps Script 讀取失敗 (HTTP ${response.status})，請確認部署權限已設為「所有人」。`);
  }

  const rawText = await response.text();
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    throw new Error('Apps Script 回傳的內容非 JSON 格式，請確認網址為最新的「網頁應用程式」/exec 網址。');
  }

  if (data.status === 'error' || data.ok === false || data.error) {
    const errMsg = String(data.message || data.error || 'Apps Script 回傳錯誤');
    throw new Error(errMsg);
  }

  const rawItems = Array.isArray(data.items)
    ? data.items
    : Array.isArray(data.products)
      ? data.products
      : Array.isArray(data.menu)
        ? data.menu
        : [];

  const rawOrders = Array.isArray(data.orders)
    ? data.orders
    : Array.isArray(data.transactions)
      ? data.transactions
      : Array.isArray(data.records)
        ? data.records
        : [];

  const products: Product[] = [];
  rawItems.forEach((item, idx) => {
    const parsed = parseProductItem(item, idx);
    if (parsed) products.push(parsed);
  });

  const transactions: TransactionRecord[] = [];
  rawOrders.forEach((order, idx) => {
    const parsed = parseOrderItem(order, idx);
    if (parsed) transactions.push(parsed);
  });

  // Return newest orders first to match app ordering expectations
  return {
    products,
    transactions: transactions.reverse(),
  };
}

async function postToAppsScript(
  scriptUrl: string,
  payload: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const trimmedUrl = scriptUrl.trim();
  if (!isValidAppsScriptUrl(trimmedUrl)) {
    throw new Error('Google Apps Script 網址格式不正確。');
  }

  // Use text/plain;charset=utf-8 to avoid browser CORS OPTIONS preflight against script.google.com
  const response = await fetch(trimmedUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`Apps Script 寫入失敗 (HTTP ${response.status})。`);
  }

  const rawText = await response.text();
  if (!rawText.trim()) {
    return { status: 'success' };
  }

  try {
    const data = JSON.parse(rawText) as Record<string, unknown>;
    if (data.status === 'error' || data.ok === false || data.error) {
      throw new Error(String(data.message || data.error || 'Apps Script 寫入失敗'));
    }
    return data;
  } catch (err) {
    if (err instanceof Error && !err.message.includes('JSON')) {
      throw err;
    }
    // Some GAS scripts return plain text "OK" or "Success"
    if (/^(ok|success|成功)/i.test(rawText.trim())) {
      return { status: 'success' };
    }
    throw new Error('Apps Script 回傳格式無法解析，請確認 doPost 是否回傳 JSON。');
  }
}

export async function appendTransactionToAppsScript(
  scriptUrl: string,
  record: TransactionRecord
): Promise<void> {
  const utensilLabel = record.bringOwnUtensils
    ? `有 (-$${record.utensilDiscount || 0})`
    : '無';

  const row = [
    record.orderId,
    record.timestamp,
    record.date,
    record.itemsSummary,
    record.totalAmount,
    record.paymentMethod,
    record.cashReceived,
    record.changeAmount,
    record.note,
    record.status,
    record.diningType,
    utensilLabel,
  ];

  const orderObject = {
    // Chinese header keys matching spreadsheet columns A-L
    訂單編號: record.orderId,
    結帳時間: record.timestamp,
    結帳日期: record.date,
    品項明細: record.itemsSummary,
    總金額: record.totalAmount,
    付款方式: record.paymentMethod,
    實收金額: record.cashReceived,
    找零: record.changeAmount,
    備註: record.note,
    訂單狀態: record.status,
    用餐方式: record.diningType,
    自備餐具: utensilLabel,
    // English keys for convenience
    orderId: record.orderId,
    orderNumber: record.orderNumber,
    timestamp: record.timestamp,
    date: record.date,
    itemsSummary: record.itemsSummary,
    totalAmount: record.totalAmount,
    paymentMethod: record.paymentMethod,
    cashReceived: record.cashReceived,
    changeAmount: record.changeAmount,
    note: record.note,
    status: record.status,
    diningType: record.diningType,
    bringOwnUtensils: Boolean(record.bringOwnUtensils),
    utensilDiscount: record.utensilDiscount || 0,
    utensilLabel,
  };

  await postToAppsScript(scriptUrl, {
    action: 'addOrder',
    ...orderObject,
    order: orderObject,
    row,
  });
}

export async function updateTransactionStatusInAppsScript(
  scriptUrl: string,
  record: TransactionRecord,
  newStatus: OrderStatus
): Promise<void> {
  await postToAppsScript(scriptUrl, {
    action: 'updateStatus',
    orderId: record.orderId,
    訂單編號: record.orderId,
    timestamp: record.timestamp,
    結帳時間: record.timestamp,
    status: newStatus,
    newStatus,
    訂單狀態: newStatus,
    sheetRowNumber: record.sheetRowNumber,
  });
}

export async function syncMenuToAppsScript(
  scriptUrl: string,
  products: Product[]
): Promise<void> {
  const items = products.map((p) => ({
    商品編號: p.id,
    商品名稱: p.name,
    分類: p.category,
    單價: p.price,
    色標: p.colorKey,
    啟用狀態: p.active ? '啟用' : '停用',
    id: p.id,
    name: p.name,
    category: p.category,
    price: p.price,
    colorKey: p.colorKey,
    active: p.active,
  }));

  const rows: (string | number)[][] = [
    MENU_HEADERS,
    ...products.map((p) => [
      p.id,
      p.name,
      p.category,
      p.price,
      p.colorKey,
      p.active ? '啟用' : '停用',
    ]),
  ];

  await postToAppsScript(scriptUrl, {
    action: 'syncMenu',
    items,
    products: items,
    rows,
  });
}

export const REFERENCE_APPS_SCRIPT_CODE = `function doGet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const menuSheet = ss.getSheetByName('商品清單');
  const orderSheet = ss.getSheetByName('結帳紀錄');

  const sheetToObjects = (sheet) => {
    if (!sheet) return [];
    const values = sheet.getDataRange().getValues();
    if (values.length < 2) return [];
    const headers = values[0];
    return values.slice(1)
      .filter((r) => r.some((cell) => cell !== '' && cell !== null))
      .map((r) => {
        const obj = {};
        headers.forEach((h, i) => { obj[String(h).trim()] = r[i]; });
        return obj;
      });
  };

  return ContentService.createTextOutput(JSON.stringify({
    status: 'success',
    items: sheetToObjects(menuSheet),
    orders: sheetToObjects(orderSheet),
  })).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const data = JSON.parse(e.postData.contents);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const action = data.action || 'addOrder';

    if (action === 'addOrder') {
      const sheet = ss.getSheetByName('結帳紀錄') || ss.insertSheet('結帳紀錄');
      const headers = ['訂單編號','結帳時間','結帳日期','品項明細','總金額','付款方式','實收金額','找零','備註','訂單狀態','用餐方式','自備餐具'];
      if (sheet.getLastRow() === 0) sheet.appendRow(headers);
      else sheet.getRange(1, 1, 1, headers.length).setValues([headers]);

      const row = data.row || headers.map((h) => data[h] ?? '');
      sheet.appendRow(row);
      return jsonOut({ status: 'success' });
    }

    if (action === 'updateStatus') {
      const sheet = ss.getSheetByName('結帳紀錄');
      const values = sheet.getDataRange().getValues();
      const targetId = String(data.orderId || data['訂單編號'] || '').trim();
      const targetTs = String(data.timestamp || data['結帳時間'] || '').trim();
      const nextStatus = data.status || data['訂單狀態'];

      for (let i = values.length - 1; i >= 1; i--) {
        if (String(values[i][0]).trim() === targetId && (!targetTs || String(values[i][1]).trim() === targetTs)) {
          sheet.getRange(i + 1, 10).setValue(nextStatus);
          return jsonOut({ status: 'success', row: i + 1 });
        }
      }
      return jsonOut({ status: 'error', message: '找不到對應訂單：' + targetId });
    }

    if (action === 'syncMenu') {
      const sheet = ss.getSheetByName('商品清單') || ss.insertSheet('商品清單');
      const rows = data.rows;
      sheet.clearContents();
      if (rows && rows.length > 0) {
        sheet.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
      }
      return jsonOut({ status: 'success' });
    }

    return jsonOut({ status: 'error', message: '不支援的操作：' + action });
  } catch (err) {
    return jsonOut({ status: 'error', message: err.message });
  } finally {
    lock.releaseLock();
  }
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}`;
