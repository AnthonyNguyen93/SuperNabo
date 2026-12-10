'use client';

import React, { useState, useEffect } from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { SmartMultiParser, ParsedItem } from '@/lib/parser/smartMultiParser';
import { categoryDisplayName } from '@/lib/utils/memberPresentation';
import { TransactionType, WalletType } from '@/types';
import { sourceWallets, transferPair } from '@/lib/parser/walletMatching';
import { RETIRED_WALLET_IDS } from '@/lib/sync/merger';
import { fallbackCategory, matchCategory } from '@/lib/utils/autoCategorize';
import { formatDisplayDate, formatVND } from '@/lib/utils/formatters';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { X, Zap, Check, Trash2, ArrowRightLeft, TrendingDown, TrendingUp, Sparkles, Plus, CornerDownLeft } from 'lucide-react';
import confetti from 'canvas-confetti';
import { playTapSound } from '@/lib/utils/soundAndHaptics';
import { defaultManualTriageThreshold, needsManualBankTriage } from '@/lib/utils/bankTriage';
import { maxManualTransactionVnd } from '@/lib/utils/vndInput';
import { NegativeBalanceConfirmation } from '@/components/ui/NegativeBalanceConfirmation';
import { balanceConfirmationKey, transactionWarnings } from '@/lib/utils/transactionWarnings';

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
const sandbox = process.env.NEXT_PUBLIC_DATA_SANDBOX === 'true';

export const SmartPasteModal: React.FC<SmartPasteModalProps> = ({ isOpen, onClose }) => {
  const { wallets, categories, members, addTransaction } = useFinanceStore();
  const [rawText, setRawText] = useState<string>('');
  const [items, setItems] = useState<ParsedItem[]>([]);
  const [rejected, setRejected] = useState<string[]>([]);
  const [threshold, setThreshold] = useState<number | undefined>(sandbox ? defaultManualTriageThreshold : undefined);
  const [approvedDeficit, setApprovedDeficit] = useState('');
  const [approvedCredit, setApprovedCredit] = useState('');
  const [formError, setFormError] = useState('');

  const defaultMember = members.find((m) => m.isDefault)?.id || members[0]?.id || 'FAMILY';
  const prevIsOpenRef = React.useRef(false);

  useEffect(() => {
    if (isOpen && !prevIsOpenRef.current) {
      setRawText('');
      setItems([]);
      setRejected([]);
      setApprovedCredit('');
      setFormError('');
    }
    prevIsOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || sandbox) return;
    const controller = new AbortController();
    let active = true;
    setThreshold(undefined);
    const timeout = window.setTimeout(() => controller.abort(), 4000);
    void fetch('/api/sync/gmail', { cache: 'no-store', signal: controller.signal }).then(async response => {
      if (!response.ok) return;
      const result = await response.json();
      if (active && Number.isSafeInteger(result.triageThreshold) && result.triageThreshold > 0) {
        setThreshold(result.triageThreshold);
      }
    }).catch(() => {}).finally(() => {
      window.clearTimeout(timeout);
      if (active) setThreshold(current => current ?? defaultManualTriageThreshold);
    });
    return () => { active = false; window.clearTimeout(timeout); controller.abort(); };
  }, [isOpen]);

  // Reparse only after input changes so background sync cannot discard review edits.
  const parseText = (text: string) => {
    setRawText(text);
    setFormError('');
    const batch = SmartMultiParser.parseBatch(text, wallets, categories, defaultMember, undefined, members);
    setItems(batch.items);
    setRejected(batch.rejected);
  };

  if (!isOpen) return null;
  const warnings = transactionWarnings(wallets, items);
  const deficitKey = balanceConfirmationKey(warnings.negative);
  const unconfirmedDeficit = Boolean(deficitKey && approvedDeficit !== deficitKey);
  const creditConfirmation = warnings.cardCredits.map(wallet => `${wallet.id}:${wallet.balance}`).join('|');
  const pendingCount = threshold === undefined ? 0 : items.filter(item => needsManualBankTriage(item, threshold)).length;

  const handleUpdateItem = (id: string, updates: Partial<ParsedItem>) => {
    setFormError('');
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...updates } : item)));
  };

  const handleRemoveItem = (id: string) => {
    playTapSound('delete');
    setFormError('');
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSaveAllTransactions = () => {
    if (threshold === undefined || unconfirmedDeficit || rejected.length || (creditConfirmation && approvedCredit !== creditConfirmation)) return;
    if (items.length === 0) {
      setFormError('Chưa có giao dịch nào được nhận diện.');
      return;
    }

    if (items.some(item => item.amount > maxManualTransactionVnd)) {
      setFormError(`Tối đa ${formatVND(maxManualTransactionVnd)} cho mỗi giao dịch nhập tay.`);
      return;
    }
    const invalid = items.some(item => !Number.isSafeInteger(item.amount) || item.amount <= 0 ||
      !item.date || !sourceWallets(wallets, item.type).some(wallet => wallet.id === item.walletId) ||
      (item.type === TransactionType.TRANSFER && (item.walletId === item.toWalletId ||
        !wallets.some(wallet => !wallet.isArchived && wallet.id === item.toWalletId))));
    if (invalid) {
      setFormError('Kiểm tra ngày, ví nguồn và ví đích của tất cả giao dịch trước khi lưu.');
      return;
    }

    setFormError('');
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
        date: it.date,
        note: it.note.trim() || undefined,
        ...(needsManualBankTriage(it, threshold) ? { triageStatus: 'PENDING_TRIAGE' as const } : {}),
        source: 'PARSER_MULTI',
        rawMessage: it.rawText,
        isAutoCategorized: it.type !== TransactionType.TRANSFER && matchCategory(it.rawText, it.type, categories, it.member)?.id === it.categoryId,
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
  const transferCount = items.filter((it) => it.type === TransactionType.TRANSFER).length;
  const countParts = [
    expenseCount > 0 ? `${expenseCount} Chi` : '',
    incomeCount > 0 ? `${incomeCount} Thu` : '',
    transferCount > 0 ? `${transferCount} Chuyển` : '',
  ].filter(Boolean);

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
        role="dialog"
        aria-modal="true"
        aria-labelledby="smart-paste-title"
        className="w-full max-w-full sm:max-w-xl bg-white dark:bg-slate-900 max-h-[calc(100svh-1.5rem)] sm:max-h-[min(850px,calc(100svh-2rem))] rounded-t-[28px] sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl border-t sm:border border-slate-200/80 dark:border-slate-800 animate-slide-up"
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
              <h3 id="smart-paste-title" className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white truncate">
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
            className="w-11 h-11 min-w-[44px] min-h-[44px] shrink-0 rounded-full text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer active:scale-95 transition-all"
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {SAMPLE_TEXTS.map((s, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    playTapSound('tick');
                    parseText(s.text);
                  }}
                  className="min-h-11 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-amber-500/10 hover:text-amber-700 dark:hover:text-amber-300 border border-slate-200/80 dark:border-slate-700/80 text-left transition-all truncate cursor-pointer active:scale-95 flex items-center"
                >
                  <span className="truncate">⚡ {s.title}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Ô nhập liệu đa dòng */}
          <div>
            <label htmlFor="smart-paste-input" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Nhập nội dung, cách nhau bằng dấu phẩy, dấu chấm phẩy hoặc xuống dòng
            </label>
            <textarea
              id="smart-paste-input"
              rows={3}
              value={rawText}
              onChange={(e) => parseText(e.target.value)}
              placeholder="Ví dụ:&#10;uống nước 35k chuyển khoản MB&#10;mua áo 100k tín dụng MB&#10;thưởng 2/9 700k MB..."
              className="w-full p-3 text-base sm:text-sm rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30 resize-none font-sans"
            />
          </div>
          {formError && (
            <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
              {formError}
            </p>
          )}
          {rejected.length > 0 && <div role="alert" className="break-words text-sm text-rose-700 dark:text-rose-300">
            Sửa các đoạn chưa nhận diện trước khi ghi nhận.
            <ul className="list-inside list-disc">{rejected.map((text, index) => <li key={index}>{text}</li>)}</ul>
          </div>}
          {pendingCount > 0 && <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">{pendingCount} giao dịch sẽ vào Hộp Chờ Xác Nhận.</p>}
          <NegativeBalanceConfirmation wallets={warnings.negative} checked={approvedDeficit === deficitKey}
            onChange={checked => setApprovedDeficit(checked ? deficitKey : '')}/>
          {creditConfirmation && <label className="flex gap-2 rounded-xl bg-amber-100 dark:bg-amber-950/60 p-3 text-sm text-amber-950 dark:text-amber-200">
            <input type="checkbox" checked={approvedCredit === creditConfirmation} onChange={event => setApprovedCredit(event.target.checked ? creditConfirmation : '')}/>
            Tôi xác nhận số dư có sau khi chuyển · {warnings.cardCredits.map(wallet => `${wallet.name} ${formatVND(wallet.balance)}`).join(', ')}
          </label>}

          {/* Danh sách các Thẻ Giao Dịch Đã Bóc Tách (Preview Cards) */}
          {items.length > 0 && (
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                  <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                    Đã nhận diện {items.length} giao dịch
                  </span>
                  {countParts.length > 0 && (
                    <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                      {countParts.join(' • ')}
                    </span>
                  )}
                </div>
                <span className="text-xs font-extrabold text-slate-500 dark:text-slate-400">
                  {formatVND(totalAmount)}
                </span>
              </div>

              {/* Danh sách thẻ */}
              <div className="space-y-2.5">
                {items.map((it) => {
                  return (
                    <div
                      key={it.id}
                      className="p-3 sm:p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2.5 shadow-2xs relative"
                    >
                      {/* Hàng 1: Badge Loại GD, Số tiền, Nút xóa */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center space-x-2 min-w-0">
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
                              const pair = nextType === TransactionType.TRANSFER ? transferPair(wallets, 'internal', it.walletId) :
                                { walletId: sourceWallets(wallets, nextType).some(wallet => wallet.id === it.walletId) ? it.walletId : '', toWalletId: undefined };
                              const nextCategory = nextType !== TransactionType.TRANSFER ?
                                matchCategory(it.note, nextType, categories, it.member) || fallbackCategory(nextType, categories) : undefined;
                              handleUpdateItem(it.id, { type: nextType, ...pair, categoryId: nextCategory?.id || '',
                                member: wallets.find(wallet => wallet.id === pair.walletId)?.owner || it.member });
                            }}
                            className={`min-h-10 px-2.5 py-1 rounded-lg text-xs font-black flex items-center space-x-1 cursor-pointer active:scale-95 transition-all ${
                              it.type === TransactionType.EXPENSE
                                ? 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800'
                                : it.type === TransactionType.INCOME
                                ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                                : 'bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-300 dark:border-blue-800'
                            }`}
                          >
                            {it.type === TransactionType.EXPENSE ? (
                              <TrendingDown className="w-3.5 h-3.5" />
                            ) : it.type === TransactionType.INCOME ? (
                              <TrendingUp className="w-3.5 h-3.5" />
                            ) : (
                              <ArrowRightLeft className="w-3.5 h-3.5" />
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
                            {it.type === TransactionType.TRANSFER
                              ? formatVND(it.amount)
                              : `${it.type === TransactionType.EXPENSE ? '−' : '+'}${formatVND(it.amount)}`}
                          </span>
                        </div>

                        {/* Nút Xóa thẻ này */}
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(it.id)}
                          aria-label="Xóa giao dịch này"
                          className="w-11 h-11 min-w-[44px] min-h-[44px] shrink-0 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:text-slate-400 dark:hover:bg-rose-950/50 flex items-center justify-center cursor-pointer active:scale-95 transition-all"
                          title="Xóa giao dịch này"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Hàng 2: Ghi chú & Danh mục */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-0.5">
                            Ghi chú
                          </label>
                          <input
                            type="text"
                            value={it.note}
                            onChange={(e) => handleUpdateItem(it.id, { note: e.target.value })}
                            className="w-full min-h-11 px-3 py-2 text-sm rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-medium"
                          />
                        </div>

                        <div>
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-0.5">
                            {it.type === TransactionType.TRANSFER ? 'Ví đích' : 'Danh mục'}
                          </label>
                          <select
                            value={it.type === TransactionType.TRANSFER ? it.toWalletId || '' : it.categoryId}
                            onChange={event => handleUpdateItem(it.id, it.type === TransactionType.TRANSFER ?
                              { toWalletId: event.target.value } : { categoryId: event.target.value })}
                            className="w-full min-h-11 px-3 py-2 text-sm rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-semibold"
                          >
                            <option value="">Chọn…</option>
                            {it.type === TransactionType.TRANSFER ?
                              wallets.filter(wallet => !wallet.isArchived && !RETIRED_WALLET_IDS.includes(wallet.id) && wallet.id !== it.walletId).map(wallet =>
                                <option key={wallet.id} value={wallet.id}>{wallet.name}</option>) :
                              categories.filter(category => category.type === it.type).map(category =>
                                <option key={category.id} value={category.id}>{categoryDisplayName(category, members)}</option>)}
                          </select>
                        </div>
                      </div>

                      {/* Hàng 3: Ví thanh toán & Thành viên */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-0.5">
                            Ví / Thẻ ghi nhận
                          </label>
                          <select
                            value={it.walletId}
                            onChange={event => {
                              const walletId = event.target.value;
                              handleUpdateItem(it.id, { walletId, member: wallets.find(wallet => wallet.id === walletId)?.owner || defaultMember,
                                toWalletId: it.toWalletId === walletId ? undefined : it.toWalletId });
                            }}
                            className="w-full min-h-11 px-3 py-2 text-sm rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-semibold"
                          >
                            <option value="">Chọn ví nguồn</option>
                            {sourceWallets(wallets, it.type).map((w) => (
                              <option key={w.id} value={w.id}>
                                {w.name} {w.type === WalletType.CREDIT ? '(Tín dụng)' : ''}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-0.5">
                            Người thực hiện
                          </label>
                          <select
                            value={it.member}
                            onChange={(e) => handleUpdateItem(it.id, { member: e.target.value })}
                            className="w-full min-h-11 px-3 py-2 text-sm rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-semibold"
                          >
                            {members.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.avatar || '👤'} {m.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                        Ngày giao dịch{it.date ? ` (${formatDisplayDate(it.date)})` : ''}
                        <input type="date" value={it.date} onChange={event => handleUpdateItem(it.id, { date: event.target.value })}
                          className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"/>
                      </label>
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
            disabled={threshold === undefined || unconfirmedDeficit || items.length === 0 || rejected.length > 0 || Boolean(creditConfirmation && approvedCredit !== creditConfirmation)}
            onClick={handleSaveAllTransactions}
            className={`w-full min-h-[48px] py-3 rounded-2xl font-extrabold text-sm sm:text-base flex items-center justify-center space-x-2 transition-all shadow-lg cursor-pointer active:scale-98 ${
              items.length > 0
                ? 'bg-gradient-to-r from-amber-500 via-orange-500 to-emerald-600 text-white shadow-amber-500/25'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed shadow-none'
            }`}
          >
            <Check className="w-5 h-5 stroke-[3]" />
            <span>
              {items.length > 0 && threshold === undefined ? 'Đang tải ngưỡng xác nhận…' : items.length > 0
                ? `⚡ Ghi Nhận Tất Cả (${items.length} Giao Dịch • ${formatVND(totalAmount)})`
                : 'Vui Lòng Nhập Nội Dung Giao Dịch'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
