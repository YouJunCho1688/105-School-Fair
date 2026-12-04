import { DiningType, PaymentMethod, Product, ProductColorKey, StationGroup } from '../types/pos';

export const MENU_BRAND_TITLE = '熱愛105度的你';

export const PAYMENT_METHODS: PaymentMethod[] = ['現金', '園遊券（教師）'];

export const UTENSIL_DISCOUNT_PER_ITEM = 5;

export const DINING_TYPES: DiningType[] = ['外帶', '內用'];

export interface ToastAddonOption {
  id: string;
  name: string;
  price: number;
}

// Add-on toppings selectable inside the 4 base toasts & custom toast modal
export const TOAST_ADDONS: ToastAddonOption[] = [
  { id: 'addon-sausage', name: '香腸', price: 15 },
  { id: 'addon-banana', name: '香蕉', price: 10 },
  { id: 'addon-choco', name: '巧克力', price: 10 },
  { id: 'addon-tuna', name: '鮪魚', price: 10 },
  { id: 'addon-corn', name: '玉米', price: 10 },
  { id: 'addon-cheese', name: '起司', price: 10 },
];

// Base fillings for 自定（自選2個料）
export const CUSTOM_BASE_FILLINGS: string[] = ['香蕉', '巧克力', '鮪魚', '玉米', '起司'];

// Exact menu from 《熱愛105度的你 Menu》 (no standalone add-on products)
export const DEFAULT_PRODUCTS: Product[] = [
  // 香腸 Sausage
  { id: 'SAU-001', name: '蒜味香腸', category: '香腸', price: 35, colorKey: 'rose', active: true },
  { id: 'SAU-002', name: '蒜味香腸（特價3根）', category: '香腸', price: 100, colorKey: 'rose', active: true },

  // 熱壓吐司 Toast
  { id: 'TST-001', name: '香蕉巧克力', category: '熱壓吐司', price: 50, colorKey: 'amber', active: true },
  { id: 'TST-002', name: '爆漿巧克力', category: '熱壓吐司', price: 50, colorKey: 'amber', active: true },
  { id: 'TST-003', name: '鮪魚沙拉', category: '熱壓吐司', price: 50, colorKey: 'blue', active: true },
  { id: 'TST-004', name: '玉米起司', category: '熱壓吐司', price: 50, colorKey: 'amber', active: true },
  { id: 'TST-005', name: '隱藏款', category: '熱壓吐司', price: 60, colorKey: 'indigo', active: true },
  { id: 'TST-006', name: '自定（自選2個料）', category: '熱壓吐司', price: 50, colorKey: 'teal', active: true },
];

const CUSTOMIZABLE_BASE_TOAST_NAMES = new Set([
  '香蕉巧克力',
  '爆漿巧克力',
  '鮪魚沙拉',
  '玉米起司',
]);

export function isCustomizableBaseToast(product: Product): boolean {
  return CUSTOMIZABLE_BASE_TOAST_NAMES.has(product.name);
}

export function isCustomPickTwoToast(product: Product): boolean {
  return product.id === 'TST-006' || product.name.includes('自定');
}

// Pure message communication quick notes
export const DEFAULT_QUICK_NOTES: string[] = [
  '不加蒜',
  '要加蒜',
  '要辣',
  '對切',
  '不切',
  '分開裝',
  '不要袋子',
  '急單',
  '現場等',
];

const TOAST_KEYWORDS = [
  '吐司',
  '香蕉',
  '巧克力',
  '鮪魚',
  '玉米',
  '起司',
  '隱藏款',
  '自定',
  '自選',
];

/**
 * Classifies an order line item (e.g. "香蕉巧克力(+香腸+起司)×1" or "蒜味香腸×2")
 * into its kitchen station. If a toast includes "+香腸" add-on, both stations see it emphasized.
 */
export function classifyItemStation(itemLine: string, products: Product[]): StationGroup {
  const withoutQty = itemLine.split(/[×xX]/)[0]?.trim() || itemLine.trim();
  const baseName = withoutQty.split('(')[0]?.split('（')[0]?.trim() || withoutQty;
  const addonPart = withoutQty.slice(baseName.length);

  const matchedProduct = products.find(
    (p) => p.name === withoutQty || p.name === baseName || p.name.startsWith(baseName)
  );

  if (matchedProduct) {
    const cat = matchedProduct.category;
    const name = matchedProduct.name;
    if (cat.includes('香腸') || name.includes('香腸')) {
      return 'sausage';
    }
    if (cat.includes('吐司')) {
      return addonPart.includes('香腸') ? 'both' : 'toast';
    }
  }

  // Fallback keyword classification
  if (TOAST_KEYWORDS.some((kw) => baseName.includes(kw))) {
    return addonPart.includes('香腸') ? 'both' : 'toast';
  }
  if (baseName.includes('香腸')) {
    return 'sausage';
  }
  if (withoutQty.includes('加料') && withoutQty.includes('香腸')) {
    return 'both';
  }
  if (withoutQty.includes('加料')) {
    return 'toast';
  }

  return 'other';
}

export function isItemForStation(
  station: StationGroup,
  targetRole: 'toast' | 'sausage'
): boolean {
  if (station === 'both') return true;
  return station === targetRole;
}

export const COLOR_SWATCHES: Record<
  ProductColorKey,
  { label: string; dotClass: string; activeRing: string; textClass: string }
> = {
  blue: {
    label: '商務藍',
    dotClass: 'bg-blue-600',
    activeRing: 'ring-blue-600/20',
    textClass: 'text-blue-700',
  },
  teal: {
    label: '青瓷綠',
    dotClass: 'bg-teal-600',
    activeRing: 'ring-teal-600/20',
    textClass: 'text-teal-700',
  },
  amber: {
    label: '琥珀金',
    dotClass: 'bg-amber-600',
    activeRing: 'ring-amber-600/20',
    textClass: 'text-amber-700',
  },
  indigo: {
    label: '靛青藍',
    dotClass: 'bg-indigo-600',
    activeRing: 'ring-indigo-600/20',
    textClass: 'text-indigo-700',
  },
  rose: {
    label: '莓果紅',
    dotClass: 'bg-rose-600',
    activeRing: 'ring-rose-600/20',
    textClass: 'text-rose-700',
  },
  slate: {
    label: '深石板',
    dotClass: 'bg-slate-700',
    activeRing: 'ring-slate-700/20',
    textClass: 'text-slate-700',
  },
};
