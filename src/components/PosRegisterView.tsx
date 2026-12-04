import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronUp,
  Delete,
  Image as ImageIcon,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  COLOR_SWATCHES,
  CUSTOM_BASE_FILLINGS,
  DINING_TYPES,
  PAYMENT_METHODS,
  TOAST_ADDONS,
  UTENSIL_DISCOUNT_PER_ITEM,
  isCustomPickTwoToast,
  isCustomizableBaseToast,
} from '../data/defaults';
import { CartItem, DiningType, PaymentMethod, Product } from '../types/pos';

interface PosRegisterViewProps {
  products: Product[];
  quickNotes: string[];
  cart: CartItem[];
  note: string;
  paymentMethod: PaymentMethod;
  diningType: DiningType;
  bringOwnUtensils: boolean;
  nextOrderId: string;
  onAddProduct: (product: Product) => void;
  onAddConfiguredProduct: (
    product: Product,
    displayName: string,
    unitPrice: number,
    quantity: number
  ) => void;
  onAddCustomAmount: (amount: number, label?: string) => void;
  onUpdateCartQuantity: (cartItemId: string, delta: number) => void;
  onClearCart: () => void;
  onChangeNote: (nextNote: string) => void;
  onChangePaymentMethod: (method: PaymentMethod) => void;
  onChangeDiningType: (type: DiningType) => void;
  onChangeBringOwnUtensils: (val: boolean) => void;
  onRequestCheckout: (cashReceived: number, changeAmount: number) => void;
}

type KeypadMode = 'cash' | 'custom';

export const PosRegisterView: React.FC<PosRegisterViewProps> = ({
  products,
  quickNotes,
  cart,
  note,
  paymentMethod,
  diningType,
  bringOwnUtensils,
  nextOrderId,
  onAddProduct,
  onAddConfiguredProduct,
  onAddCustomAmount,
  onUpdateCartQuantity,
  onClearCart,
  onChangeNote,
  onChangePaymentMethod,
  onChangeDiningType,
  onChangeBringOwnUtensils,
  onRequestCheckout,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('全部');
  const [searchQuery, setSearchQuery] = useState('');
  const [keypadMode, setKeypadMode] = useState<KeypadMode>('cash');
  const [keypadInput, setKeypadInput] = useState<string>('');
  const [customItemName, setCustomItemName] = useState<string>('');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [posterModalOpen, setPosterModalOpen] = useState(false);

  // Toast customizer modal state
  const [customizingProduct, setCustomizingProduct] = useState<Product | null>(null);
  const [selectedBaseFillings, setSelectedBaseFillings] = useState<string[]>([]);
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [customizerQty, setCustomizerQty] = useState<number>(1);

  const activeProducts = useMemo(
    () => products.filter((p) => p.active),
    [products]
  );

  const categories = useMemo(() => {
    const unique = Array.from(new Set(activeProducts.map((p) => p.category)));
    return ['全部', ...unique];
  }, [activeProducts]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeProducts.filter((p) => {
      const matchCat = selectedCategory === '全部' || p.category === selectedCategory;
      const matchQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        String(p.price).includes(q);
      return matchCat && matchQuery;
    });
  }, [activeProducts, selectedCategory, searchQuery]);

  const cartQuantityByProduct = useMemo(() => {
    const map = new Map<string, number>();
    cart.forEach((item) => {
      if (item.productId) {
        map.set(item.productId, (map.get(item.productId) || 0) + item.quantity);
      }
    });
    return map;
  }, [cart]);

  const subtotalAmount = useMemo(
    () => cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [cart]
  );

  const utensilDiscount = useMemo(() => {
    if (!bringOwnUtensils) return 0;
    return cart.reduce(
      (sum, item) => sum + Math.min(item.unitPrice, UTENSIL_DISCOUNT_PER_ITEM) * item.quantity,
      0
    );
  }, [cart, bringOwnUtensils]);

  const totalAmount = Math.max(0, subtotalAmount - utensilDiscount);

  const totalQuantity = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const numericKeypadValue = useMemo(() => {
    const parsed = parseInt(keypadInput, 10);
    return Number.isNaN(parsed) ? 0 : parsed;
  }, [keypadInput]);

  const effectiveCashReceived = useMemo(() => {
    if (paymentMethod !== '現金') return totalAmount;
    if (keypadMode === 'cash' && keypadInput.length > 0) {
      return numericKeypadValue;
    }
    return totalAmount;
  }, [paymentMethod, keypadMode, keypadInput, numericKeypadValue, totalAmount]);

  const changeAmount = effectiveCashReceived - totalAmount;
  const isCashInsufficient =
    paymentMethod === '現金' &&
    keypadMode === 'cash' &&
    keypadInput.length > 0 &&
    numericKeypadValue < totalAmount;

  const handleProductCardClick = (product: Product) => {
    if (isCustomizableBaseToast(product) || isCustomPickTwoToast(product)) {
      setCustomizingProduct(product);
      setSelectedBaseFillings([]);
      setSelectedAddonIds([]);
      setCustomizerQty(1);
    } else {
      onAddProduct(product);
    }
  };

  const handleToggleBaseFilling = (filling: string) => {
    setSelectedBaseFillings((prev) => {
      if (prev.includes(filling)) {
        return prev.filter((f) => f !== filling);
      }
      if (prev.length >= 2) {
        return [prev[1], filling];
      }
      return [...prev, filling];
    });
  };

  const handleToggleAddon = (addonId: string) => {
    setSelectedAddonIds((prev) =>
      prev.includes(addonId) ? prev.filter((id) => id !== addonId) : [...prev, addonId]
    );
  };

  const selectedAddons = useMemo(
    () => TOAST_ADDONS.filter((a) => selectedAddonIds.includes(a.id)),
    [selectedAddonIds]
  );

  const customizerAddonsTotal = useMemo(
    () => selectedAddons.reduce((sum, a) => sum + a.price, 0),
    [selectedAddons]
  );

  const customizerUnitPrice = customizingProduct
    ? customizingProduct.price + customizerAddonsTotal
    : 0;

  const isPickTwoModal = customizingProduct ? isCustomPickTwoToast(customizingProduct) : false;

  const handleConfirmCustomizer = () => {
    if (!customizingProduct) return;

    const addonSuffix =
      selectedAddons.length > 0
        ? selectedAddons.map((a) => `+${a.name}`).join('')
        : '';

    let displayName = customizingProduct.name;

    if (isPickTwoModal) {
      const basePart =
        selectedBaseFillings.length > 0 ? selectedBaseFillings.join('/') : '自選2料';
      displayName = addonSuffix
        ? `自定(${basePart} ${addonSuffix})`
        : `自定(${basePart})`;
    } else if (addonSuffix) {
      displayName = `${customizingProduct.name}(${addonSuffix})`;
    }

    onAddConfiguredProduct(
      customizingProduct,
      displayName,
      customizerUnitPrice,
      customizerQty
    );
    setCustomizingProduct(null);
  };

  const handleDigitPress = (val: string) => {
    if (keypadInput.length >= 7) return;
    if (keypadInput === '' && (val === '0' || val === '00')) return;
    setKeypadInput((prev) => `${prev}${val}`.slice(0, 7));
  };

  const handleBackspace = () => {
    setKeypadInput((prev) => prev.slice(0, -1));
  };

  const handleClearKeypad = () => {
    setKeypadInput('');
  };

  const handleQuickAddAmount = (delta: number) => {
    const next = Math.min(9999999, numericKeypadValue + delta);
    setKeypadInput(String(next));
  };

  const handleExactCash = () => {
    if (totalAmount > 0) {
      setKeypadInput(String(totalAmount));
    }
  };

  const handleCommitCustomAmount = () => {
    if (numericKeypadValue <= 0) return;
    onAddCustomAmount(numericKeypadValue, customItemName.trim() || undefined);
    setKeypadInput('');
    setCustomItemName('');
  };

  const handleToggleQuickNote = (tag: string) => {
    const parts = note
      .split(/[、,，]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const exists = parts.includes(tag);
    const nextParts = exists ? parts.filter((p) => p !== tag) : [...parts, tag];
    onChangeNote(nextParts.join('、'));
  };

  const isTagActive = (tag: string) => {
    const parts = note
      .split(/[、,，]/)
      .map((s) => s.trim())
      .filter(Boolean);
    return parts.includes(tag);
  };

  const handleTriggerCheckout = () => {
    if (cart.length === 0 || isCashInsufficient) return;
    onRequestCheckout(effectiveCashReceived, Math.max(0, changeAmount));
    setMobileDrawerOpen(false);
    if (keypadMode === 'cash') {
      setKeypadInput('');
    }
  };

  const renderCheckoutPanel = () => (
    <div className="flex flex-col h-full bg-white">
      {/* Top-Right Live Next Order Number + Cart Header */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-200 shrink-0 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-sm font-bold text-slate-900 whitespace-nowrap">結帳明細</h2>
          <span className="text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap">
            {totalQuantity} 件
          </span>
          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onClearCart();
                setKeypadInput('');
              }}
              className="min-h-[32px] px-2 rounded-md text-xs font-semibold text-red-600 hover:bg-red-50 inline-flex items-center gap-1 transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              清空
            </button>
          )}
        </div>

        {/* Real-time Next Order Number displayed at top-right */}
        <div
          aria-live="polite"
          className="flex items-baseline gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 shrink-0"
        >
          <span className="text-xs font-semibold text-slate-600 whitespace-nowrap">本筆單號</span>
          <span className="font-mono text-lg font-bold tabular-nums text-[#1D4ED8] leading-none">
            {nextOrderId}
          </span>
        </div>
      </div>

      {/* Dedicated 外帶/內用 + 自備餐具 Selector */}
      <div className="px-4 py-2 border-b border-slate-200 bg-slate-50/60 shrink-0 space-y-1.5">
        <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="用餐方式">
          {DINING_TYPES.map((type) => {
            const active = diningType === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => onChangeDiningType(type)}
                className={`h-9 rounded-lg text-sm font-bold border transition-colors active:scale-[0.98] whitespace-nowrap ${
                  active
                    ? type === '外帶'
                      ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                      : 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                }`}
              >
                {type}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="是否自備餐具">
          <button
            type="button"
            onClick={() => onChangeBringOwnUtensils(false)}
            className={`h-9 rounded-lg text-xs font-bold border transition-colors active:scale-[0.98] whitespace-nowrap ${
              !bringOwnUtensils
                ? 'bg-slate-800 text-white border-slate-800'
                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
            }`}
          >
            無自備餐具
          </button>
          <button
            type="button"
            onClick={() => onChangeBringOwnUtensils(true)}
            className={`h-9 rounded-lg text-xs font-bold border transition-colors active:scale-[0.98] whitespace-nowrap ${
              bringOwnUtensils
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
            }`}
          >
            自備餐具（每項 -$5）
          </button>
        </div>
      </div>

      {/* Section 1: Cart Items */}
      <div className="flex-1 min-h-[100px] overflow-y-auto divide-y divide-slate-100 px-4">
        {cart.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-5 px-4">
            <ShoppingBag className="w-7 h-7 text-slate-300 mb-2" />
            <p className="text-sm font-medium text-slate-500">尚未選取商品</p>
            <p className="text-xs text-slate-400 mt-1">
              點選左側商品加入；4 款熱壓吐司點入即可自訂加料
            </p>
          </div>
        ) : (
          cart.map((item) => (
            <div
              key={item.id}
              className="py-2 flex items-center justify-between gap-2"
            >
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-slate-900 break-words leading-snug">
                  {item.name}
                </div>
                <div className="text-xs text-slate-500 font-mono tabular-nums">
                  {bringOwnUtensils ? (
                    <>
                      <span className="line-through text-slate-400 mr-1">
                        ${item.unitPrice.toLocaleString()}
                      </span>
                      <span className="text-emerald-700 font-semibold">
                        ${Math.max(0, item.unitPrice - UTENSIL_DISCOUNT_PER_ITEM).toLocaleString()}
                      </span>{' '}
                      × {item.quantity}
                    </>
                  ) : (
                    <>
                      ${item.unitPrice.toLocaleString()} × {item.quantity}
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onUpdateCartQuantity(item.id, -1)}
                  aria-label={`減少 ${item.name} 數量`}
                  className="w-9 h-9 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 flex items-center justify-center text-slate-700 active:scale-95 transition-transform"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-7 text-center text-sm font-mono font-semibold tabular-nums text-slate-900">
                  {item.quantity}
                </span>
                <button
                  type="button"
                  onClick={() => onUpdateCartQuantity(item.id, 1)}
                  aria-label={`增加 ${item.name} 數量`}
                  className="w-9 h-9 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 flex items-center justify-center text-slate-700 active:scale-95 transition-transform"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <div className="w-16 text-right font-mono text-sm font-bold tabular-nums text-slate-900 shrink-0">
                $
                {(
                  (bringOwnUtensils
                    ? Math.max(0, item.unitPrice - UTENSIL_DISCOUNT_PER_ITEM)
                    : item.unitPrice) * item.quantity
                ).toLocaleString()}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Section 2: Notes Field + Quick Pure Communication Tags */}
      <div className="px-4 py-2 border-t border-slate-200 bg-slate-50/70 shrink-0 space-y-1.5">
        <div className="relative">
          <input
            type="text"
            value={note}
            onChange={(e) => onChangeNote(e.target.value)}
            placeholder="備註欄（例如：不加蒜、對切、客人溝通訊息）"
            aria-label="訂單備註"
            className="w-full h-9 pl-3 pr-9 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
          />
          {note && (
            <button
              type="button"
              onClick={() => onChangeNote('')}
              aria-label="清除備註"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5 max-h-[64px] overflow-y-auto">
          {quickNotes.map((tag) => {
            const active = isTagActive(tag);
            return (
              <button
                key={tag}
                type="button"
                onClick={() => handleToggleQuickNote(tag)}
                className={`h-7 px-2.5 rounded-md text-xs font-medium border transition-colors active:scale-[0.97] whitespace-nowrap ${
                  active
                    ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400 hover:text-slate-900'
                }`}
              >
                {tag}
              </button>
            );
          })}
        </div>
      </div>

      {/* Section 3: Payment Methods + Dual-Mode Virtual Numeric Keypad */}
      <div className="px-4 pt-2 pb-3 border-t border-slate-200 bg-white shrink-0 space-y-2">
        {/* Payment Method Selector (現金 / 園遊券（教師）) */}
        <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="付款方式">
          {PAYMENT_METHODS.map((method) => {
            const selected = paymentMethod === method;
            return (
              <button
                key={method}
                type="button"
                onClick={() => {
                  onChangePaymentMethod(method);
                  if (method !== '現金' && keypadMode === 'cash') {
                    setKeypadInput('');
                  }
                }}
                className={`h-9 rounded-lg text-xs sm:text-sm font-bold border transition-colors whitespace-nowrap ${
                  selected
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {method}
              </button>
            );
          })}
        </div>

        {/* Keypad Mode Switcher & Readout Display */}
        <div className="rounded-xl bg-slate-100 p-2 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-lg bg-slate-200/80 p-0.5">
              <button
                type="button"
                onClick={() => {
                  setKeypadMode('cash');
                  setKeypadInput('');
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  keypadMode === 'cash'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                實收找零
              </button>
              <button
                type="button"
                onClick={() => {
                  setKeypadMode('custom');
                  setKeypadInput('');
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  keypadMode === 'custom'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                自訂金額
              </button>
            </div>

            <div className="flex items-center gap-2 min-w-0">
              {keypadMode === 'cash' ? (
                <div className="text-right font-mono tabular-nums leading-tight">
                  <div className="text-xs text-slate-500">
                    實收 ${effectiveCashReceived.toLocaleString()}
                  </div>
                  <div
                    className={`text-xs font-bold ${
                      isCashInsufficient
                        ? 'text-red-600'
                        : changeAmount > 0
                          ? 'text-emerald-600'
                          : 'text-slate-700'
                    }`}
                  >
                    {isCashInsufficient
                      ? `不足 $${Math.abs(changeAmount).toLocaleString()}`
                      : `找零 $${Math.max(0, changeAmount).toLocaleString()}`}
                  </div>
                </div>
              ) : (
                <div className="text-right font-mono tabular-nums text-base font-bold text-[#1D4ED8]">
                  ${numericKeypadValue.toLocaleString()}
                </div>
              )}

              <button
                type="button"
                onClick={handleBackspace}
                aria-label="退格刪除一位數字"
                className="w-9 h-9 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 flex items-center justify-center text-slate-700 active:scale-95 transition-transform shrink-0"
              >
                <Delete className="w-4 h-4" />
              </button>
            </div>
          </div>

          {keypadMode === 'custom' && (
            <input
              type="text"
              value={customItemName}
              onChange={(e) => setCustomItemName(e.target.value)}
              placeholder="自訂品項名稱（選填，預設「自訂金額」）"
              className="w-full h-8 px-2.5 rounded-md border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8]"
            />
          )}

          {/* 4x4 Virtual Numeric Keypad */}
          <div className="grid grid-cols-4 gap-1.5 select-none">
            {['7', '8', '9'].map((digit) => (
              <button
                key={digit}
                type="button"
                onClick={() => handleDigitPress(digit)}
                className="h-10 xl:h-11 rounded-lg bg-white border border-slate-200/90 text-lg font-mono font-semibold text-slate-900 hover:bg-slate-50 active:scale-[0.97] active:bg-slate-100 transition-transform"
              >
                {digit}
              </button>
            ))}
            <button
              type="button"
              onClick={() => handleQuickAddAmount(keypadMode === 'cash' ? 100 : 50)}
              className="h-10 xl:h-11 rounded-lg bg-slate-200/75 hover:bg-slate-200 text-xs font-mono font-bold text-slate-800 active:scale-[0.97] transition-transform"
            >
              {keypadMode === 'cash' ? '+$100' : '+$50'}
            </button>

            {['4', '5', '6'].map((digit) => (
              <button
                key={digit}
                type="button"
                onClick={() => handleDigitPress(digit)}
                className="h-10 xl:h-11 rounded-lg bg-white border border-slate-200/90 text-lg font-mono font-semibold text-slate-900 hover:bg-slate-50 active:scale-[0.97] active:bg-slate-100 transition-transform"
              >
                {digit}
              </button>
            ))}
            <button
              type="button"
              onClick={() => handleQuickAddAmount(keypadMode === 'cash' ? 500 : 100)}
              className="h-10 xl:h-11 rounded-lg bg-slate-200/75 hover:bg-slate-200 text-xs font-mono font-bold text-slate-800 active:scale-[0.97] transition-transform"
            >
              {keypadMode === 'cash' ? '+$500' : '+$100'}
            </button>

            {['1', '2', '3'].map((digit) => (
              <button
                key={digit}
                type="button"
                onClick={() => handleDigitPress(digit)}
                className="h-10 xl:h-11 rounded-lg bg-white border border-slate-200/90 text-lg font-mono font-semibold text-slate-900 hover:bg-slate-50 active:scale-[0.97] active:bg-slate-100 transition-transform"
              >
                {digit}
              </button>
            ))}
            <button
              type="button"
              onClick={() => handleQuickAddAmount(keypadMode === 'cash' ? 1000 : 500)}
              className="h-10 xl:h-11 rounded-lg bg-slate-200/75 hover:bg-slate-200 text-xs font-mono font-bold text-slate-800 active:scale-[0.97] transition-transform"
            >
              {keypadMode === 'cash' ? '+$1000' : '+$500'}
            </button>

            <button
              type="button"
              onClick={() => handleDigitPress('0')}
              className="h-10 xl:h-11 rounded-lg bg-white border border-slate-200/90 text-lg font-mono font-semibold text-slate-900 hover:bg-slate-50 active:scale-[0.97] active:bg-slate-100 transition-transform"
            >
              0
            </button>
            <button
              type="button"
              onClick={() => handleDigitPress('00')}
              className="h-10 xl:h-11 rounded-lg bg-white border border-slate-200/90 text-base font-mono font-semibold text-slate-900 hover:bg-slate-50 active:scale-[0.97] active:bg-slate-100 transition-transform"
            >
              00
            </button>
            <button
              type="button"
              onClick={handleClearKeypad}
              className="h-10 xl:h-11 rounded-lg bg-white border border-slate-200/90 text-sm font-semibold text-slate-700 hover:bg-slate-50 active:scale-[0.97] transition-transform"
            >
              清除
            </button>
            {keypadMode === 'cash' ? (
              <button
                type="button"
                onClick={handleExactCash}
                className="h-10 xl:h-11 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold active:scale-[0.97] transition-transform"
              >
                剛好
              </button>
            ) : (
              <button
                type="button"
                onClick={handleCommitCustomAmount}
                disabled={numericKeypadValue <= 0}
                className="h-10 xl:h-11 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-300 text-white text-xs font-semibold active:scale-[0.97] transition-transform"
              >
                加入明細
              </button>
            )}
          </div>
        </div>

        {/* Utensil Discount Breakdown Line */}
        {bringOwnUtensils && cart.length > 0 && (
          <div className="flex items-center justify-between text-xs font-medium text-emerald-700 px-1">
            <span>自備餐具折扣（共 {totalQuantity} 項 × -$5）</span>
            <span className="font-mono font-bold tabular-nums">
              原價 ${subtotalAmount.toLocaleString()} → 折 -${utensilDiscount.toLocaleString()}
            </span>
          </div>
        )}

        {/* Primary Checkout CTA */}
        <button
          type="button"
          onClick={handleTriggerCheckout}
          disabled={cart.length === 0 || isCashInsufficient}
          className="w-full h-12 px-5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold flex items-center justify-between transition-colors active:scale-[0.99]"
        >
          <span className="text-base truncate">
            {isCashInsufficient
              ? '實收金額不足'
              : `結帳收款（${diningType}${bringOwnUtensils ? '·自備餐具' : ''}）`}
          </span>
          <span className="font-mono text-xl tabular-nums shrink-0 ml-2">
            NT$ {totalAmount.toLocaleString()}
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="lg:h-[calc(100dvh-112px)] lg:overflow-hidden grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_404px] xl:grid-cols-[minmax(0,1fr)_440px]">
      {/* Left Workspace: Categorized Product Menu */}
      <section
        aria-label="商品分類菜單"
        className="flex flex-col min-h-[calc(100dvh-112px)] lg:min-h-0 lg:h-full bg-[#F8FAFC] pb-20 lg:pb-0"
      >
        {/* Category Bar + Search + Portrait Next Order Number */}
        <div className="px-4 sm:px-6 py-3 bg-white border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0">
              {categories.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`min-h-[40px] px-3.5 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#1D4ED8] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {/* Mobile / Portrait Top-Right Order Number Indicator */}
            <div className="lg:hidden flex items-baseline gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 shrink-0">
              <span className="text-xs font-semibold text-slate-600">單號</span>
              <span className="font-mono text-base font-bold tabular-nums text-[#1D4ED8]">
                {nextOrderId}
              </span>
            </div>
          </div>

          <div className="relative sm:w-52 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜尋品名或價格..."
              aria-label="搜尋商品"
              className="w-full h-10 pl-9 pr-8 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8]"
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

        {/* Subtle Unboxed Meta Line + Original Menu Poster Button */}
        <div className="px-4 sm:px-6 pt-3 pb-1 flex items-center justify-between gap-2 text-xs text-slate-500 shrink-0">
          <div className="flex items-center gap-2">
            <span>熱愛 105 度的你</span>
            <span aria-hidden="true">·</span>
            <span>{selectedCategory}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{filteredProducts.length} 項商品</span>
          </div>

          <button
            type="button"
            onClick={() => setPosterModalOpen(true)}
            className="min-h-[30px] px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <ImageIcon className="w-3.5 h-3.5" />
            檢視原圖菜單
          </button>
        </div>

        {/* Touch Product Grid */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-3">
          {filteredProducts.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center bg-white rounded-2xl border border-slate-200 p-6">
              <p className="text-sm font-semibold text-slate-700">找不到符合條件的商品</p>
              <p className="text-xs text-slate-500 mt-1">
                請切換分類、清除搜尋條件，或前往「商品管理」新增品項。
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {filteredProducts.map((product) => {
                const qtyInCart = cartQuantityByProduct.get(product.id) || 0;
                const swatch = COLOR_SWATCHES[product.colorKey] || COLOR_SWATCHES.blue;
                const canCustomize =
                  isCustomizableBaseToast(product) || isCustomPickTwoToast(product);

                return (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => handleProductCardClick(product)}
                    className={`relative text-left min-h-[118px] p-4 rounded-xl bg-white border transition-all active:scale-[0.98] flex flex-col justify-between overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                      qtyInCart > 0
                        ? 'border-[#1D4ED8] ring-2 ring-[#1D4ED8]/15'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute top-0 left-0 right-0 h-[3px] ${swatch.dotClass}`}
                    />

                    <div className="flex items-start justify-between gap-2 pt-0.5">
                      <span className="text-xs font-medium text-slate-500 truncate">
                        {product.category}
                      </span>
                      {qtyInCart > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-[#1D4ED8] text-white text-xs font-mono font-bold tabular-nums shrink-0">
                          ×{qtyInCart}
                        </span>
                      )}
                    </div>

                    <div className="mt-2">
                      <div className="text-base font-bold text-slate-900 leading-snug line-clamp-2">
                        {product.name}
                      </div>
                      <div className="mt-2 flex items-baseline justify-between gap-2">
                        <span className="font-mono text-lg font-bold tabular-nums text-slate-900">
                          ${product.price.toLocaleString()}
                        </span>
                        {canCustomize && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D4ED8] whitespace-nowrap">
                            <SlidersHorizontal className="w-3 h-3" />
                            {isCustomPickTwoToast(product) ? '自選料' : '可加料'}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Right Workspace (11" Tablet Landscape & Desktop) */}
      <aside
        aria-label="結帳面板與虛擬鍵盤"
        className="hidden lg:block h-full border-l border-slate-200 overflow-hidden"
      >
        {renderCheckoutPanel()}
      </aside>

      {/* Compact Sticky Checkout Bar for Portrait Tablet / Mobile (< 1024px) */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-16 bg-white border-t border-slate-200 px-4 flex items-center justify-between gap-3 shadow-lg">
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          className="flex items-center gap-3 min-w-0 text-left"
        >
          <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-slate-800 shrink-0">
            <ShoppingBag className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs text-slate-500">
              {diningType} · <span className="font-mono font-semibold text-[#1D4ED8]">{nextOrderId}</span> ·{' '}
              <span className="font-mono font-semibold tabular-nums">{totalQuantity}</span> 件
            </div>
            <div className="font-mono text-lg font-bold tabular-nums text-slate-900 leading-tight">
              NT$ {totalAmount.toLocaleString()}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          className="h-11 px-5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-bold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
        >
          <span>鍵盤與結帳</span>
          <ChevronUp className="w-4 h-4" />
        </button>
      </div>

      {/* Slide-up Checkout & Keypad Sheet for Portrait Tablet / Mobile */}
      {mobileDrawerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-[2px] flex flex-col justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="行動結帳面板"
        >
          <div className="h-[92dvh] bg-white rounded-t-2xl overflow-hidden flex flex-col shadow-2xl">
            <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between shrink-0">
              <span className="text-sm font-bold text-slate-900">
                收銀結帳與虛擬鍵盤 · {nextOrderId}
              </span>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="收合結帳面板"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 min-h-0">{renderCheckoutPanel()}</div>
          </div>
        </div>
      )}

      {/* Toast Add-on / Filling Customizer Modal */}
      {customizingProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="toast-customizer-title"
          onClick={() => setCustomizingProduct(null)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h2
                  id="toast-customizer-title"
                  className="text-lg font-bold text-slate-900"
                >
                  {customizingProduct.name}
                </h2>
                <div className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                  基底價格 NT$ {customizingProduct.price}
                  {customizerAddonsTotal > 0 && ` + 加料 NT$ ${customizerAddonsTotal}`}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCustomizingProduct(null)}
                aria-label="關閉自訂視窗"
                className="min-w-[40px] min-h-[40px] -mr-2 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto space-y-5">
              {/* Base 2 fillings selector for 自定（自選2個料） */}
              {isPickTwoModal && (
                <div className="space-y-2.5">
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm font-bold text-slate-900">
                      自選 2 個基本配料（含在 $50 內）
                    </span>
                    <span className="text-xs font-mono font-semibold text-[#1D4ED8] tabular-nums">
                      已選 {selectedBaseFillings.length} / 2
                    </span>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                    {CUSTOM_BASE_FILLINGS.map((filling) => {
                      const active = selectedBaseFillings.includes(filling);
                      return (
                        <button
                          key={filling}
                          type="button"
                          onClick={() => handleToggleBaseFilling(filling)}
                          className={`min-h-[48px] px-3 rounded-xl border text-sm font-bold flex items-center justify-center gap-1.5 transition-all active:scale-[0.97] ${
                            active
                              ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                              : 'bg-white text-slate-800 border-slate-200 hover:border-slate-400'
                          }`}
                        >
                          {active && <Check className="w-4 h-4 shrink-0" />}
                          <span>{filling}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Extra Paid Add-on Toppings */}
              <div className="space-y-2.5">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-bold text-slate-900">
                    配料可多加（選填，可複選）
                  </span>
                  {selectedAddons.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedAddonIds([])}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-900"
                    >
                      清除加料
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {TOAST_ADDONS.map((addon) => {
                    const selected = selectedAddonIds.includes(addon.id);
                    return (
                      <button
                        key={addon.id}
                        type="button"
                        onClick={() => handleToggleAddon(addon.id)}
                        className={`min-h-[58px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition-all active:scale-[0.97] ${
                          selected
                            ? 'bg-amber-50 border-amber-500 ring-2 ring-amber-500/20 text-amber-950'
                            : 'bg-white border-slate-200 hover:border-slate-400 text-slate-900'
                        }`}
                      >
                        <div>
                          <div className="text-sm font-bold leading-snug">
                            加{addon.name}
                          </div>
                          <div className="text-xs font-mono font-semibold tabular-nums text-slate-500 mt-0.5">
                            +${addon.price}
                          </div>
                        </div>
                        <div
                          className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 ${
                            selected
                              ? 'bg-amber-600 border-amber-600 text-white'
                              : 'border-slate-300 bg-slate-50'
                          }`}
                        >
                          {selected && <Check className="w-4 h-4" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quantity Selector */}
              <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
                <span className="text-sm font-bold text-slate-900">份數</span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setCustomizerQty((q) => Math.max(1, q - 1))}
                    aria-label="減少份數"
                    className="w-11 h-11 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 flex items-center justify-center text-slate-800 active:scale-95"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-8 text-center font-mono text-lg font-bold tabular-nums text-slate-900">
                    {customizerQty}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCustomizerQty((q) => Math.min(99, q + 1))}
                    aria-label="增加份數"
                    className="w-11 h-11 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 flex items-center justify-center text-slate-800 active:scale-95"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Footer Actions */}
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setCustomizingProduct(null)}
                className="min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleConfirmCustomizer}
                disabled={isPickTwoModal && selectedBaseFillings.length < 2}
                className="flex-1 min-h-[48px] px-5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-300 text-white text-sm font-bold flex items-center justify-between gap-2 active:scale-[0.99] transition-transform"
              >
                <span className="truncate">
                  {isPickTwoModal && selectedBaseFillings.length < 2
                    ? '請先選擇 2 個基本配料'
                    : selectedAddons.length === 0
                      ? '原味加入明細'
                      : `加料加入明細（+${selectedAddons.map((a) => a.name).join('、')}）`}
                </span>
                <span className="font-mono text-base tabular-nums shrink-0">
                  NT$ {(customizerUnitPrice * customizerQty).toLocaleString()}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Original Menu Poster Modal */}
      {posterModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-label="熱愛 105 度的你 原始菜單"
          onClick={() => setPosterModalOpen(false)}
        >
          <div
            className="relative max-w-lg w-full max-h-[90dvh] bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">熱愛 105 度的你 — 原始菜單</span>
              <button
                type="button"
                onClick={() => setPosterModalOpen(false)}
                aria-label="關閉菜單圖"
                className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3 overflow-y-auto flex items-center justify-center bg-slate-50">
              <img
                src="/assets/aistudio/IMG_7302_721dd169.JPG"
                alt="熱愛 105 度的你 完整菜單"
                referrerPolicy="no-referrer"
                className="max-h-[78dvh] w-auto rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
