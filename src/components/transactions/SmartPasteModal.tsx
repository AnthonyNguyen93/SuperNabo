'use client';

import React, { useState, useEffect } from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { SmartMultiParser, ParsedItem } from '@/lib/parser/smartMultiParser';
import { TransactionType, WalletType } from '@/types';
import { formatVND } from '@/lib/utils/formatters';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { X, Zap, Check, Trash2, ArrowRightLeft, TrendingDown, TrendingUp, Sparkles, Plus, CornerDownLeft } from 'lucide-react';
import confetti from 'canvas-confetti';
import { playTapSound } from '@/lib/utils/soundAndHaptics';

interface SmartPasteModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SAMPLE_TEXTS = [
  {
    title: '3 Giao dịch (Ăn uống, Áo, Thưởng)',
    text: 'uống nước 35k chuyển khoản MB\nmua áo 100k tín dụng MB\nthưởng 2/9 700k MB',
  },
  {
    title: 'Sinh hoạt hằng ngày',
    text: 'ăn phở 45k tiền mặt\nđổ xăng 70k chuyển khoản MB\nmua thuốc 120k',
  },
  {
    title: 'Lương & Hóa đơn gia đình',
    text: 'lương tháng 9 35tr MB\ntiền điện 850k chuyển khoản MB\ntiền mạng 250k',
  },
  {
    title: 'SMS biến động số dư MB',
    text: 'MB: TK 99998888 GD: +32,000,000VND ND: Cong ty tra luong',
  },
];

export const SmartPasteModal: React.FC<SmartPasteModalProps> = ({ isOpen, onClose }) => {
  const { wallets, categories, members, addTransaction } = useFinanceStore();
  const [rawText, setRawText] = useState<string>('');
  const [items, setItems] = useState<ParsedItem[]>([]);

  const defaultMember = members.find((m) => m.isDefault)?.id || members[0]?.id || 'FAMILY';
  const prevIsOpenRef = React.useRef(false);

  useEffect(() => {
    if (isOpen && !prevIsOpenRef.current) {
      setRawText('');
      setItems([]);
    }
    prevIsOpenRef.current = isOpen;
  }, [isOpen]);

  // Tự động phân tích tức thì khi người dùng gõ hoặc dán văn bản
  useEffect(() => {
    if (rawText.trim()) {
      const parsedList = SmartMultiParser.parseAll(rawText, wallets, categories, defaultMember);
      setItems(parsedList);
    } else {
      setItems([]);
    }
  }, [rawText, wallets, categories, defaultMember]);

  if (!isOpen) return null;

  const handleUpdateItem = (id: string, updates: Partial<ParsedItem>) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...updates } : item)));
  };

  const handleRemoveItem = (id: string) => {
    playTapSound('delete');
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSaveAllTransactions = () => {
    if (items.length === 0) {
      alert('Chưa có giao dịch nào được nhận diện');
      return;
    }

    playTapSound('success');

    // Thêm từng giao dịch vào hệ thống
    for (const it of items) {
      if (it.amount <= 0) continue;
      addTransaction({
        type: it.type,
        amount: it.amount,
        walletId: it.walletId || undefined,
        toWalletId: it.type === TransactionType.TRANSFER ? it.toWalletId : undefined,
        categoryId: it.type !== TransactionType.TRANSFER ? it.categoryId : undefined,
        member: it.member || defaultMember,
        date: (it.date || new Date().toLocaleDateString('en-CA')).slice(0, 10),
        note: it.note.trim() || undefined,
        source: 'PARSER_MULTI',
        rawMessage: it.rawText,
        isAutoCategorized: true,
      });
    }

    try {
      confetti({
        particleCount: 60,
        spread: 80,
        origin: { y: 0.7 },
      });
    } catch (e) {}

    setRawText('');
    setItems([]);
    onClose();
  };

  const totalAmount = items.reduce((acc, it) => acc + (it.amount || 0), 0);
  const expenseCount = items.filter((it) => it.type === TransactionType.EXPENSE).length;
  const incomeCount = items.filter((it) => it.type === TransactionType.INCOME).length;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-end sm:justify-center sm:items-center bg-black/65 backdrop-blur-xs overscroll-none animate-fade-in touch-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          playTapSound('tick');
          onClose();
        }
      }}
    >
      <div
        className="w-full max-w-full sm:max-w-xl bg-white dark:bg-slate-900 h-[92dvh] max-h-[calc(100dvh-max(env(safe-area-inset-top,0px),20px)-8px)] sm:h-[88vh] sm:max-h-[850px] rounded-t-[28px] sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl border-t sm:border border-slate-200/80 dark:border-slate-800 animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Pull Indicator cho Mobile */}
        <div className="pt-2 pb-1 flex justify-center shrink-0 sm:hidden bg-white dark:bg-slate-900">
          <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Modal Header */}
        <div className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-2.5 sm:py-3 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 z-10">
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
              <Zap className="w-5 h-5 fill-amber-500/20" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white truncate">
                Nhập Nhanh Đa Giao Dịch
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Gõ tự do nhiều dòng, hệ thống tự bóc tách thông minh
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              playTapSound('tick');
              onClose();
            }}
            aria-label="Đóng"
            className="w-9 h-9 min-w-[36px] min-h-[36px] rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer active:scale-95 transition-all"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-4 sm:px-6 py-3.5 space-y-4 w-full max-w-full">
          {/* Mẫu thử nghiệm nhanh */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-400">
                Mẫu thử nghiệm nhanh (Bấm để thử):
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {SAMPLE_TEXTS.map((s, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    playTapSound('tick');
                    setRawText(s.text);
                  }}
                  className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-[11px] font-bold text-slate-700 dark:text-slate-300 hover:bg-amber-500/10 hover:text-amber-700 dark:hover:text-amber-300 border border-slate-200/80 dark:border-slate-700/80 text-left transition-all truncate cursor-pointer active:scale-95 flex items-center"
                >
                  <span className="truncate">⚡ {s.title}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Ô nhập liệu đa dòng */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Nhập nội dung (Mỗi giao dịch 1 dòng hoặc cách nhau bởi dấu chấm phẩy):
            </label>
            <textarea
              rows={3}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Ví dụ:&#10;uống nước 35k chuyển khoản MB&#10;mua áo 100k tín dụng MB&#10;thưởng 2/9 700k MB..."
              className="w-full p-3 text-base sm:text-sm rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30 resize-none font-sans"
            />
          </div>

          {/* Danh sách các Thẻ Giao Dịch Đã Bóc Tách (Preview Cards) */}
          {items.length > 0 && (
            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-1.5">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                    Đã nhận diện {items.length} giao dịch
                  </span>
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                    {expenseCount > 0 ? `${expenseCount} Chi` : ''}
                    {expenseCount > 0 && incomeCount > 0 ? ' • ' : ''}
                    {incomeCount > 0 ? `${incomeCount} Thu` : ''}
                  </span>
                </div>
                <span className="text-xs font-extrabold text-slate-500 dark:text-slate-400">
                  {formatVND(totalAmount)}
                </span>
              </div>

              {/* Danh sách thẻ */}
              <div className="space-y-2.5">
                {items.map((it, idx) => {
                  const cat = categories.find((c) => c.id === it.categoryId);
                  return (
                    <div
                      key={it.id}
                      className="p-3 sm:p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2.5 shadow-2xs relative"
                    >
                      {/* Hàng 1: Badge Loại GD, Số tiền, Nút xóa */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center space-x-1.5">
                          {/* Nút chuyển đổi loại GD nhanh */}
                          <button
                            type="button"
                            onClick={() => {
                              playTapSound('tick');
                              const nextType =
                                it.type === TransactionType.EXPENSE
                                  ? TransactionType.INCOME
                                  : it.type === TransactionType.INCOME
                                  ? TransactionType.TRANSFER
                                  : TransactionType.EXPENSE;
                              handleUpdateItem(it.id, { type: nextType });
                            }}
                            className={`px-2 py-1 rounded-lg text-xs font-black flex items-center space-x-1 cursor-pointer active:scale-95 transition-all ${
                              it.type === TransactionType.EXPENSE
                                ? 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800'
                                : it.type === TransactionType.INCOME
                                ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                                : 'bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-300 dark:border-blue-800'
                            }`}
                          >
                            {it.type === TransactionType.EXPENSE ? (
                              <TrendingDown className="w-3 h-3" />
                            ) : it.type === TransactionType.INCOME ? (
                              <TrendingUp className="w-3 h-3" />
                            ) : (
                              <ArrowRightLeft className="w-3 h-3" />
                            )}
                            <span>
                              {it.type === TransactionType.EXPENSE
                                ? 'Chi'
                                : it.type === TransactionType.INCOME
                                ? 'Thu'
                                : 'Chuyển'}
                            </span>
                          </button>

                          <span className="text-sm font-black text-slate-900 dark:text-white">
                            {it.type === TransactionType.EXPENSE ? '-' : '+'}
                            {formatVND(it.amount)}
                          </span>
                        </div>

                        {/* Nút Xóa thẻ này */}
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(it.id)}
                          className="w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 flex items-center justify-center cursor-pointer active:scale-95 transition-all"
                          title="Xóa giao dịch này"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Hàng 2: Ghi chú & Danh mục */}
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] font-bold text-slate-500 block mb-0.5">
                            Ghi chú
                          </label>
                          <input
                            type="text"
                            value={it.note}
                            onChange={(e) => handleUpdateItem(it.id, { note: e.target.value })}
                            className="w-full min-h-[36px] px-2.5 py-1 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-medium"
                          />
                        </div>

                        <div>
                          <label className="text-[10px] font-bold text-slate-500 block mb-0.5">
                            Danh mục
                          </label>
                          <select
                            value={it.categoryId}
                            onChange={(e) => handleUpdateItem(it.id, { categoryId: e.target.value })}
                            className="w-full min-h-[36px] px-2 py-1 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold"
                          >
                            {categories
                              .filter((c) => c.type === (it.type === TransactionType.INCOME ? 'INCOME' : 'EXPENSE'))
                              .map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                          </select>
                        </div>
                      </div>

                      {/* Hàng 3: Ví thanh toán & Thành viên */}
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] font-bold text-slate-500 block mb-0.5">
                            Ví / Thẻ ghi nhận
                          </label>
                          <select
                            value={it.walletId}
                            onChange={(e) => handleUpdateItem(it.id, { walletId: e.target.value })}
                            className="w-full min-h-[36px] px-2 py-1 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold"
                          >
                            {wallets.map((w) => (
                              <option key={w.id} value={w.id}>
                                {w.name} {w.type === WalletType.CREDIT ? '(Tín dụng)' : ''}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="text-[10px] font-bold text-slate-500 block mb-0.5">
                            Người thực hiện
                          </label>
                          <select
                            value={it.member}
                            onChange={(e) => handleUpdateItem(it.id, { member: e.target.value })}
                            className="w-full min-h-[36px] px-2 py-1 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold"
                          >
                            {members.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.avatar || '👤'} {m.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Bottom Action Bar */}
        <div className="shrink-0 p-3 sm:p-4 bg-white/95 dark:bg-slate-900/95 border-t border-slate-200 dark:border-slate-800 z-30 pb-[max(14px,env(safe-area-inset-bottom))] w-full">
          <button
            type="button"
            disabled={items.length === 0}
            onClick={handleSaveAllTransactions}
            className={`w-full min-h-[48px] py-3 rounded-2xl font-extrabold text-sm sm:text-base flex items-center justify-center space-x-2 transition-all shadow-lg cursor-pointer active:scale-98 ${
              items.length > 0
                ? 'bg-gradient-to-r from-amber-500 via-orange-500 to-emerald-600 text-white shadow-amber-500/25'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed shadow-none'
            }`}
          >
            <Check className="w-5 h-5 stroke-[3]" />
            <span>
              {items.length > 0
                ? `⚡ Ghi Nhận Tất Cả (${items.length} Giao Dịch • ${formatVND(totalAmount)})`
                : 'Vui Lòng Nhập Nội Dung Giao Dịch'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
