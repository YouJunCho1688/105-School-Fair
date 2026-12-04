export type PaymentMethod = '現金' | '園遊券（教師）';

export type OrderStatus = '未完成' | '製作中' | '完成';

export type DiningType = '外帶' | '內用';

export type DeviceRole = 'ordering' | 'toast' | 'sausage';

export type StationGroup = 'toast' | 'sausage' | 'both' | 'other';

export type AppTab = 'pos' | 'orders' | 'menu' | 'reports';

export type ProductColorKey = 'blue' | 'teal' | 'amber' | 'slate' | 'rose' | 'indigo';

export interface Product {
  id: string;
  name: string;
  category: string;
  price: number;
  colorKey: ProductColorKey;
  active: boolean;
}

export interface CartItem {
  id: string;
  productId: string | null;
  name: string;
  unitPrice: number;
  quantity: number;
  isCustom?: boolean;
}

export interface TransactionRecord {
  orderId: string;
  orderNumber?: number;
  timestamp: string;
  date: string; // YYYY-MM-DD
  itemsSummary: string;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  cashReceived: number;
  changeAmount: number;
  note: string;
  status: OrderStatus;
  diningType: DiningType;
  bringOwnUtensils?: boolean;
  utensilDiscount?: number;
  syncedToSheet: boolean;
  sheetRowNumber?: number;
}

export interface SheetConfig {
  spreadsheetId: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string;
  transactionsSheetName: string;
  menuSheetName: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}
