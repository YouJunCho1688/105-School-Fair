import {
  DiningType,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductColorKey,
  SheetConfig,
  TransactionRecord,
} from '../types/pos';
import { clearAccessToken } from './googleAuth';

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

export const DEFAULT_TRANSACTIONS_TAB = '結帳紀錄';
export const DEFAULT_MENU_TAB = '商品清單';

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

export class SheetsAuthError extends Error {
  constructor(message = 'Google 登入授權已過期，請重新登入以繼續同步試算表。') {
    super(message);
    this.name = 'SheetsAuthError';
  }
}

export class SheetsApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'SheetsApiError';
    this.status = status;
  }
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch && urlMatch[1]) {
    return urlMatch[1];
  }

  // Raw spreadsheet ID check
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

function escapeSheetTitle(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
}

async function sheetsFetch<T>(
  url: string,
  accessToken: string,
  options: RequestInit = {}
): Promise<T> {
  const response = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (response.status === 401) {
    clearAccessToken();
    throw new SheetsAuthError();
  }

  if (!response.ok) {
    let detail = `Google 試算表請求失敗 (${response.status})`;
    try {
      const errBody = await response.json();
      if (errBody?.error?.message) {
        detail = errBody.error.message;
      }
    } catch {
      // ignore json parse failure
    }
    throw new SheetsApiError(detail, response.status);
  }

  return (await response.json()) as T;
}

interface SpreadsheetMetadataResponse {
  spreadsheetId: string;
  spreadsheetUrl: string;
  properties: {
    title: string;
  };
  sheets?: Array<{
    properties: {
      sheetId: number;
      title: string;
    };
  }>;
}

export async function createPosSpreadsheet(
  accessToken: string,
  title: string,
  initialProducts: Product[]
): Promise<SheetConfig> {
  const created = await sheetsFetch<SpreadsheetMetadataResponse>(SHEETS_API_BASE, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: {
        title: title.trim() || '雲端收銀台 — 營業帳本',
        locale: 'zh_TW',
      },
      sheets: [
        {
          properties: {
            title: DEFAULT_TRANSACTIONS_TAB,
            gridProperties: { frozenRowCount: 1 },
          },
        },
        {
          properties: {
            title: DEFAULT_MENU_TAB,
            gridProperties: { frozenRowCount: 1 },
          },
        },
      ],
    }),
  });

  const config: SheetConfig = {
    spreadsheetId: created.spreadsheetId,
    spreadsheetTitle: created.properties.title,
    spreadsheetUrl: created.spreadsheetUrl,
    transactionsSheetName: DEFAULT_TRANSACTIONS_TAB,
    menuSheetName: DEFAULT_MENU_TAB,
  };

  // Write headers to both tabs & seed initial products
  const menuRows = [
    MENU_HEADERS,
    ...initialProducts.map((p) => [
      p.id,
      p.name,
      p.category,
      p.price,
      p.colorKey,
      p.active ? '啟用' : '停用',
    ]),
  ];

  await sheetsFetch(
    `${SHEETS_API_BASE}/${config.spreadsheetId}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          {
            range: `${escapeSheetTitle(DEFAULT_TRANSACTIONS_TAB)}!A1:L1`,
            values: [TRANSACTION_HEADERS],
          },
          {
            range: `${escapeSheetTitle(DEFAULT_MENU_TAB)}!A1:F${menuRows.length}`,
            values: menuRows,
          },
        ],
      }),
    }
  );

  return config;
}

export interface InspectedSpreadsheet {
  spreadsheetId: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string;
  sheetTitles: string[];
  hasTransactionsTab: boolean;
  hasMenuTab: boolean;
}

export async function inspectExistingSpreadsheet(
  accessToken: string,
  input: string
): Promise<InspectedSpreadsheet> {
  const spreadsheetId = extractSpreadsheetId(input);
  if (!spreadsheetId) {
    throw new Error('請輸入有效的 Google 試算表網址或試算表 ID。');
  }

  const meta = await sheetsFetch<SpreadsheetMetadataResponse>(
    `${SHEETS_API_BASE}/${spreadsheetId}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties.title`,
    accessToken
  );

  const sheetTitles = (meta.sheets || []).map((s) => s.properties.title);

  return {
    spreadsheetId: meta.spreadsheetId,
    spreadsheetTitle: meta.properties.title,
    spreadsheetUrl: meta.spreadsheetUrl,
    sheetTitles,
    hasTransactionsTab: sheetTitles.includes(DEFAULT_TRANSACTIONS_TAB),
    hasMenuTab: sheetTitles.includes(DEFAULT_MENU_TAB),
  };
}

export async function ensureSpreadsheetTabs(
  accessToken: string,
  spreadsheetId: string,
  tabsToCreate: string[],
  initialProducts?: Product[]
): Promise<void> {
  if (tabsToCreate.length === 0) return;

  await sheetsFetch(
    `${SHEETS_API_BASE}/${spreadsheetId}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: tabsToCreate.map((title) => ({
          addSheet: {
            properties: {
              title,
              gridProperties: { frozenRowCount: 1 },
            },
          },
        })),
      }),
    }
  );

  const dataUpdates: Array<{ range: string; values: (string | number)[][] }> = [];

  if (tabsToCreate.includes(DEFAULT_TRANSACTIONS_TAB)) {
    dataUpdates.push({
      range: `${escapeSheetTitle(DEFAULT_TRANSACTIONS_TAB)}!A1:L1`,
      values: [TRANSACTION_HEADERS],
    });
  }

  if (tabsToCreate.includes(DEFAULT_MENU_TAB)) {
    const rows: (string | number)[][] = [MENU_HEADERS];
    if (initialProducts && initialProducts.length > 0) {
      initialProducts.forEach((p) => {
        rows.push([p.id, p.name, p.category, p.price, p.colorKey, p.active ? '啟用' : '停用']);
      });
    }
    dataUpdates.push({
      range: `${escapeSheetTitle(DEFAULT_MENU_TAB)}!A1:F${rows.length}`,
      values: rows,
    });
  }

  if (dataUpdates.length > 0) {
    await sheetsFetch(
      `${SHEETS_API_BASE}/${spreadsheetId}/values:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          valueInputOption: 'USER_ENTERED',
          data: dataUpdates,
        }),
      }
    );
  }
}

export async function appendTransactionRow(
  accessToken: string,
  config: SheetConfig,
  record: TransactionRecord
): Promise<void> {
  // Ensure J1:L1 headers exist on older spreadsheets before appending
  await sheetsFetch(
    `${SHEETS_API_BASE}/${config.spreadsheetId}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          {
            range: `${escapeSheetTitle(config.transactionsSheetName)}!J1:L1`,
            values: [['訂單狀態', '用餐方式', '自備餐具']],
          },
        ],
      }),
    }
  );

  const utensilLabel = record.bringOwnUtensils
    ? `有 (-$${record.utensilDiscount || 0})`
    : '無';

  const range = encodeURIComponent(`${escapeSheetTitle(config.transactionsSheetName)}!A:L`);
  await sheetsFetch(
    `${SHEETS_API_BASE}/${config.spreadsheetId}/values/${range}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        values: [
          [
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
          ],
        ],
      }),
    }
  );
}

interface ValuesResponse {
  values?: string[][];
}

const VALID_PAYMENTS: PaymentMethod[] = ['現金', '園遊券（教師）'];
const VALID_STATUSES: OrderStatus[] = ['未完成', '製作中', '完成'];
const VALID_DINING: DiningType[] = ['外帶', '內用'];

export function parseOrderNumber(orderId: string, fallbackIndex: number): number {
  const hashMatch = orderId.match(/#(\d+)/);
  if (hashMatch) return parseInt(hashMatch[1], 10);
  const trailingMatch = orderId.match(/(\d+)$/);
  if (trailingMatch) {
    const num = parseInt(trailingMatch[1], 10);
    if (num > 0 && num < 100000) return num;
  }
  return fallbackIndex;
}

export async function fetchTransactionsFromSheet(
  accessToken: string,
  config: SheetConfig
): Promise<TransactionRecord[]> {
  const range = encodeURIComponent(`${escapeSheetTitle(config.transactionsSheetName)}!A2:L1000`);
  const data = await sheetsFetch<ValuesResponse>(
    `${SHEETS_API_BASE}/${config.spreadsheetId}/values/${range}`,
    accessToken
  );

  const rows = data.values || [];
  const records: TransactionRecord[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!row || (!row[0] && !row[3] && !row[4])) continue;

    const rawPayment = (row[5] || '現金').trim();
    const paymentMethod: PaymentMethod = VALID_PAYMENTS.includes(rawPayment as PaymentMethod)
      ? (rawPayment as PaymentMethod)
      : rawPayment.includes('園遊券')
        ? '園遊券（教師）'
        : '現金';
    const rawStatus = (row[9] || '未完成').trim() as OrderStatus;
    const status: OrderStatus = VALID_STATUSES.includes(rawStatus) ? rawStatus : '未完成';
    const noteText = row[8] || '';
    const rawDining = (row[10] || '').trim() as DiningType;
    const diningType: DiningType = VALID_DINING.includes(rawDining)
      ? rawDining
      : noteText.includes('內用')
        ? '內用'
        : '外帶';
    const rawUtensil = (row[11] || '').trim();
    const bringOwnUtensils = rawUtensil.startsWith('有');
    const discountMatch = rawUtensil.match(/(\d+)/);
    const utensilDiscount = bringOwnUtensils && discountMatch ? parseInt(discountMatch[1], 10) : 0;

    const totalAmount = Number(String(row[4] || '0').replace(/[^0-9.-]/g, '')) || 0;
    const cashReceived = Number(String(row[6] || totalAmount).replace(/[^0-9.-]/g, '')) || 0;
    const changeAmount = Number(String(row[7] || '0').replace(/[^0-9.-]/g, '')) || 0;
    const orderId = row[0] || `#${String(i + 1).padStart(3, '0')}`;

    records.push({
      orderId,
      orderNumber: parseOrderNumber(orderId, i + 1),
      timestamp: row[1] || '',
      date: row[2] || (row[1] ? row[1].slice(0, 10) : ''),
      itemsSummary: row[3] || '',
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
      sheetRowNumber: i + 2,
    });
  }

  return records.reverse();
}

export async function updateTransactionStatusInSheet(
  accessToken: string,
  config: SheetConfig,
  record: TransactionRecord,
  newStatus: OrderStatus
): Promise<number> {
  let targetRow = record.sheetRowNumber;

  // Always verify or resolve row number by scanning A2:B1000 if missing or to guarantee accuracy
  const lookupRange = encodeURIComponent(`${escapeSheetTitle(config.transactionsSheetName)}!A2:B1000`);
  const lookupData = await sheetsFetch<ValuesResponse>(
    `${SHEETS_API_BASE}/${config.spreadsheetId}/values/${lookupRange}`,
    accessToken
  );
  const rows = lookupData.values || [];

  // Prefer exact match on both orderId & timestamp, fallback to last matching orderId
  let resolvedRow: number | undefined;
  for (let i = rows.length - 1; i >= 0; i--) {
    const rowOrderId = (rows[i]?.[0] || '').trim();
    const rowTimestamp = (rows[i]?.[1] || '').trim();
    if (rowOrderId === record.orderId && (!record.timestamp || rowTimestamp === record.timestamp)) {
      resolvedRow = i + 2;
      break;
    }
  }
  if (!resolvedRow) {
    for (let i = rows.length - 1; i >= 0; i--) {
      if ((rows[i]?.[0] || '').trim() === record.orderId) {
        resolvedRow = i + 2;
        break;
      }
    }
  }

  if (resolvedRow) {
    targetRow = resolvedRow;
  }

  if (!targetRow) {
    throw new Error(`找不到訂單 ${record.orderId} 在試算表中的對應列，請先重新同步。`);
  }

  // Ensure J1 header is set to 訂單狀態 and update J{targetRow} in one batchUpdate
  await sheetsFetch(
    `${SHEETS_API_BASE}/${config.spreadsheetId}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          {
            range: `${escapeSheetTitle(config.transactionsSheetName)}!J1`,
            values: [['訂單狀態']],
          },
          {
            range: `${escapeSheetTitle(config.transactionsSheetName)}!J${targetRow}`,
            values: [[newStatus]],
          },
        ],
      }),
    }
  );

  return targetRow;
}

const VALID_COLORS: ProductColorKey[] = ['blue', 'teal', 'amber', 'slate', 'rose', 'indigo'];

export async function fetchMenuFromSheet(
  accessToken: string,
  config: SheetConfig
): Promise<Product[]> {
  if (!config.menuSheetName) return [];

  const range = encodeURIComponent(`${escapeSheetTitle(config.menuSheetName)}!A2:F500`);
  const data = await sheetsFetch<ValuesResponse>(
    `${SHEETS_API_BASE}/${config.spreadsheetId}/values/${range}`,
    accessToken
  );

  const rows = data.values || [];
  const products: Product[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!row || !row[1]) continue;
    const rawColor = (row[4] || 'blue').trim() as ProductColorKey;
    const colorKey: ProductColorKey = VALID_COLORS.includes(rawColor) ? rawColor : 'blue';
    const price = Math.max(0, Number(String(row[3] || '0').replace(/[^0-9.-]/g, '')) || 0);
    const activeStr = (row[5] || '啟用').trim();

    products.push({
      id: row[0] || `PRD-${String(i + 1).padStart(3, '0')}`,
      name: row[1].trim(),
      category: (row[2] || '一般分類').trim(),
      price,
      colorKey,
      active: activeStr !== '停用' && activeStr.toLowerCase() !== 'false',
    });
  }

  return products;
}

export async function syncMenuToSheet(
  accessToken: string,
  config: SheetConfig,
  products: Product[]
): Promise<void> {
  if (!config.menuSheetName) return;

  const clearRange = encodeURIComponent(`${escapeSheetTitle(config.menuSheetName)}!A2:F500`);
  await sheetsFetch(
    `${SHEETS_API_BASE}/${config.spreadsheetId}/values/${clearRange}:clear`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({}),
    }
  );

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

  const writeRange = encodeURIComponent(
    `${escapeSheetTitle(config.menuSheetName)}!A1:F${rows.length}`
  );
  await sheetsFetch(
    `${SHEETS_API_BASE}/${config.spreadsheetId}/values/${writeRange}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({
        values: rows,
      }),
    }
  );
}
