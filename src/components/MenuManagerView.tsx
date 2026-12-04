import React, { useMemo, useState } from 'react';
import {
  CloudDownload,
  CloudUpload,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { COLOR_SWATCHES, DEFAULT_QUICK_NOTES } from '../data/defaults';
import { Product, ProductColorKey, SheetConfig } from '../types/pos';

interface MenuManagerViewProps {
  products: Product[];
  quickNotes: string[];
  sheetConfig: SheetConfig | null;
  isAuthenticated: boolean;
  isSyncing: boolean;
  onSaveProduct: (product: Product, isNew: boolean) => void;
  onDeleteProduct: (product: Product) => void;
  onToggleProductActive: (product: Product) => void;
  onUpdateQuickNotes: (nextNotes: string[]) => void;
  onRequestPushMenuToSheet: () => void;
  onPullMenuFromSheet: () => Promise<void>;
  onApplyOfficialMenu: () => void;
  onOpenSheetModal: () => void;
}

const COLOR_KEYS: ProductColorKey[] = ['blue', 'teal', 'amber', 'indigo', 'rose', 'slate'];

export const MenuManagerView: React.FC<MenuManagerViewProps> = ({
  products,
  quickNotes,
  sheetConfig,
  isAuthenticated,
  isSyncing,
  onSaveProduct,
  onDeleteProduct,
  onToggleProductActive,
  onUpdateQuickNotes,
  onRequestPushMenuToSheet,
  onPullMenuFromSheet,
  onApplyOfficialMenu,
  onOpenSheetModal,
}) => {
  const [filterCategory, setFilterCategory] = useState<string>('全部');
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isAddingNew, setIsAddingNew] = useState(false);

  // Form fields
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState('');
  const [formPrice, setFormPrice] = useState('');
  const [formColor, setFormColor] = useState<ProductColorKey>('blue');
  const [formActive, setFormActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  // Quick note input
  const [newQuickNote, setNewQuickNote] = useState('');

  const categories = useMemo(() => {
    const unique = Array.from(new Set(products.map((p) => p.category)));
    return unique;
  }, [products]);

  const filteredProducts = useMemo(() => {
    if (filterCategory === '全部') return products;
    return products.filter((p) => p.category === filterCategory);
  }, [products, filterCategory]);

  const canSyncMenu = Boolean(isAuthenticated && sheetConfig && sheetConfig.menuSheetName);

  const openAddModal = () => {
    setIsAddingNew(true);
    setEditingProduct(null);
    setFormName('');
    setFormCategory(categories[0] || '咖啡飲品');
    setFormPrice('');
    setFormColor('blue');
    setFormActive(true);
    setFormError(null);
  };

  const openEditModal = (product: Product) => {
    setIsAddingNew(false);
    setEditingProduct(product);
    setFormName(product.name);
    setFormCategory(product.category);
    setFormPrice(String(product.price));
    setFormColor(product.colorKey);
    setFormActive(product.active);
    setFormError(null);
  };

  const closeFormModal = () => {
    setIsAddingNew(false);
    setEditingProduct(null);
    setFormError(null);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = formName.trim();
    const trimmedCategory = formCategory.trim();
    const parsedPrice = Number(formPrice);

    if (!trimmedName) {
      setFormError('請輸入商品名稱。');
      return;
    }
    if (!trimmedCategory) {
      setFormError('請輸入或選擇商品分類。');
      return;
    }
    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      setFormError('請輸入正確的非負數價格。');
      return;
    }

    const nextProduct: Product = {
      id: editingProduct
        ? editingProduct.id
        : `PRD-${Date.now().toString().slice(-6)}`,
      name: trimmedName,
      category: trimmedCategory,
      price: Math.round(parsedPrice),
      colorKey: formColor,
      active: formActive,
    };

    onSaveProduct(nextProduct, isAddingNew);
    closeFormModal();
  };

  const handleAddQuickNote = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newQuickNote.trim();
    if (!trimmed) return;
    if (quickNotes.includes(trimmed)) {
      setNewQuickNote('');
      return;
    }
    onUpdateQuickNotes([...quickNotes, trimmed]);
    setNewQuickNote('');
  };

  const handleRemoveQuickNote = (tag: string) => {
    onUpdateQuickNotes(quickNotes.filter((item) => item !== tag));
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Page Header & Cloud Actions */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            商品菜單管理
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            管理收銀畫面顯示的商品分類與單價，亦可同步至 Google 試算表供多台平板共用。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onApplyOfficialMenu}
            disabled={isSyncing}
            className="min-h-[42px] px-3.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-sm font-semibold text-amber-900 inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            套用《熱愛105度的你》菜單
          </button>

          {canSyncMenu ? (
            <>
              <button
                type="button"
                onClick={onPullMenuFromSheet}
                disabled={isSyncing}
                className="min-h-[42px] px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 inline-flex items-center gap-2 disabled:opacity-50 whitespace-nowrap"
              >
                <CloudDownload className="w-4 h-4" />
                從試算表載入
              </button>
              <button
                type="button"
                onClick={onRequestPushMenuToSheet}
                disabled={isSyncing}
                className="min-h-[42px] px-4 rounded-lg border border-[#1D4ED8]/30 bg-blue-50 hover:bg-blue-100/80 text-sm font-semibold text-[#1D4ED8] inline-flex items-center gap-2 disabled:opacity-50 whitespace-nowrap"
              >
                <CloudUpload className="w-4 h-4" />
                寫入 Google 試算表
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onOpenSheetModal}
              className="min-h-[42px] px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 whitespace-nowrap"
            >
              連接試算表以寫入菜單
            </button>
          )}

          <button
            type="button"
            onClick={openAddModal}
            className="min-h-[42px] px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold inline-flex items-center gap-2 active:scale-[0.98] transition-transform whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            新增商品
          </button>
        </div>
      </div>

      {/* Category Filter Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {['全部', ...categories].map((cat) => {
          const active = filterCategory === cat;
          const count =
            cat === '全部'
              ? products.length
              : products.filter((p) => p.category === cat).length;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setFilterCategory(cat)}
              className={`min-h-[40px] px-3.5 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {cat}{' '}
              <span className="font-mono text-xs opacity-75 tabular-nums ml-1">
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Product Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-500">
                <th className="py-3.5 px-4">商品名稱</th>
                <th className="py-3.5 px-4">分類</th>
                <th className="py-3.5 px-4 text-right">單價 (NT$)</th>
                <th className="py-3.5 px-4">上架狀態</th>
                <th className="py-3.5 px-4 text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-500">
                    目前沒有商品項目，請點擊右上角「新增商品」開始建立菜單。
                  </td>
                </tr>
              ) : (
                filteredProducts.map((product) => {
                  const swatch = COLOR_SWATCHES[product.colorKey] || COLOR_SWATCHES.blue;
                  return (
                    <tr
                      key={product.id}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <span
                            aria-hidden="true"
                            className={`w-2.5 h-6 rounded-sm shrink-0 ${swatch.dotClass}`}
                          />
                          <div>
                            <div className="font-semibold text-slate-900">
                              {product.name}
                            </div>
                            <div className="text-xs font-mono text-slate-400">
                              {product.id}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">{product.category}</td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold tabular-nums text-slate-900">
                        ${product.price.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => onToggleProductActive(product)}
                          className={`min-h-[34px] px-3 rounded-md text-xs font-semibold border transition-colors ${
                            product.active
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              : 'border-slate-200 bg-slate-100 text-slate-500 hover:bg-slate-200'
                          }`}
                        >
                          {product.active ? '上架中' : '已停用'}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(product)}
                            aria-label={`編輯 ${product.name}`}
                            className="min-w-[38px] min-h-[38px] rounded-lg border border-slate-200 bg-white hover:bg-slate-50 inline-flex items-center justify-center text-slate-700"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteProduct(product)}
                            aria-label={`刪除 ${product.name}`}
                            className="min-w-[38px] min-h-[38px] rounded-lg border border-slate-200 bg-white hover:bg-red-50 hover:border-red-200 inline-flex items-center justify-center text-red-600"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quick Communication Note Tags Management */}
      <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              快捷備註訊息標籤
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              用於收銀備註欄一鍵快速輸入溝通訊息（如外帶、冰塊甜度、取餐方式等）。
            </p>
          </div>
          <button
            type="button"
            onClick={() => onUpdateQuickNotes(DEFAULT_QUICK_NOTES)}
            className="min-h-[38px] px-3 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 inline-flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            恢復預設標籤
          </button>
        </div>

        <form onSubmit={handleAddQuickNote} className="flex gap-2 max-w-md">
          <input
            type="text"
            value={newQuickNote}
            onChange={(e) => setNewQuickNote(e.target.value)}
            placeholder="新增常用備註文字（例如：熱飲、加袋子）"
            maxLength={24}
            className="flex-1 h-10 px-3.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
          />
          <button
            type="submit"
            disabled={!newQuickNote.trim()}
            className="h-10 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 text-white text-sm font-semibold whitespace-nowrap"
          >
            新增標籤
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {quickNotes.map((tag) => (
            <div
              key={tag}
              className="inline-flex items-center gap-1.5 h-9 pl-3 pr-1.5 rounded-lg border border-slate-200 bg-slate-50 text-sm font-medium text-slate-800"
            >
              <span>{tag}</span>
              <button
                type="button"
                onClick={() => handleRemoveQuickNote(tag)}
                aria-label={`移除備註標籤 ${tag}`}
                className="w-6 h-6 rounded flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Add / Edit Product Modal */}
      {(isAddingNew || editingProduct) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-form-title"
        >
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 id="product-form-title" className="text-lg font-bold text-slate-900">
                {isAddingNew ? '新增商品項目' : '編輯商品項目'}
              </h2>
              <button
                type="button"
                onClick={closeFormModal}
                aria-label="關閉視窗"
                className="min-w-[40px] min-h-[40px] -mr-2 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  商品名稱
                </label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="例如：燕麥奶拿鐵"
                  maxLength={40}
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                    商品分類
                  </label>
                  <input
                    type="text"
                    list="category-suggestions"
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    placeholder="輸入或選擇分類"
                    maxLength={20}
                    className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                  />
                  <datalist id="category-suggestions">
                    {categories.map((cat) => (
                      <option key={cat} value={cat} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                    單價 (NT$)
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={999999}
                    value={formPrice}
                    onChange={(e) => setFormPrice(e.target.value)}
                    placeholder="0"
                    className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              <div>
                <span className="block text-sm font-semibold text-slate-800 mb-2">
                  分類標示色條
                </span>
                <div className="grid grid-cols-6 gap-2">
                  {COLOR_KEYS.map((key) => {
                    const swatch = COLOR_SWATCHES[key];
                    const selected = formColor === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setFormColor(key)}
                        aria-label={swatch.label}
                        className={`h-10 rounded-lg border flex items-center justify-center transition-all ${
                          selected
                            ? 'border-slate-900 ring-2 ring-slate-900/20 bg-slate-50'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <span className={`w-5 h-5 rounded-full ${swatch.dotClass}`} />
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-center gap-2.5 pt-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={formActive}
                  onChange={(e) => setFormActive(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-[#1D4ED8] focus:ring-[#1D4ED8]"
                />
                <span className="text-sm font-medium text-slate-700">
                  立即上架顯示於收銀點單畫面
                </span>
              </label>

              {formError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700">
                  {formError}
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={closeFormModal}
                  className="min-h-[44px] px-4 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold"
                >
                  儲存商品
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
