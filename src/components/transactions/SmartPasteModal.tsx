'use client';

import React, { useState, useEffect } from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { BankParserEngine } from '@/lib/parser/bankParser';
import { Member, ParsedBankResult, TransactionType, WalletType } from '@/types';
import { formatVND } from '@/lib/utils/formatters';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { X, Sparkles, Zap, Check, ArrowRight, CornerDownLeft, ShieldCheck } from 'lucide-react';
import confetti from 'canvas-confetti';

import { format } from 'date-fns';

interface SmartPasteModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const getSampleMessages = () => {
  const todayStr = format(new Date(), 'dd/MM/yyyy');
  return [
    {
      title: 'MB Quẹt thẻ WinMart',
      text: `Thong bao: The MB *6868 vua thanh toan so tien 850,000 VND tai WINMART TIMES CITY luc ${todayStr} 19:30`,
    },
    {
      title: 'MB Nhận lương',
      text: `MB: TK 99998888 GD: +32,000,000VND ${todayStr} 09:15 SD: 50,500,000VND ND: Cong ty Tech Solutions tra luong`,
    },
    {
      title: 'BIDV Mua sắm Uniqlo',
      text: `BIDV: The tin dung *8989 thanh toan 1,450,000 VND tai UNIQLO VINCOM luc ${todayStr} 15:40`,
    },
    {
      title: 'BIDV Lương Vợ',
      text: `TK 12345678 +26,000,000VND luc ${todayStr} 14:00. ND: Tap doan Giao Duc chuyen luong`,
    },
  ];
};

export const SmartPasteModal: React.FC<SmartPasteModalProps> = ({ isOpen, onClose }) => {
  const { wallets, categories, addTransaction } = useFinanceStore();
  const [rawText, setRawText] = useState<string>('');
  const [parsed, setParsed] = useState<ParsedBankResult | null>(null);

  // Editable fields after parsing
  const [editableAmount, setEditableAmount] = useState<string>('');
  const [editableWalletId, setEditableWalletId] = useState<string>('');
  const [editableCategoryId, setEditableCategoryId] = useState<string>('');
  const [editableMember, setEditableMember] = useState<Member>(Member.HUSBAND);
  const [editableNote, setEditableNote] = useState<string>('');

  const prevIsOpenRef = React.useRef(false);

  useEffect(() => {
    if (isOpen && !prevIsOpenRef.current) {
      setRawText('');
      setParsed(null);
      setEditableAmount('');
      setEditableNote('');
    }
    prevIsOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    if (rawText.trim()) {
      const res = BankParserEngine.parse(rawText, wallets, categories);
      setParsed(res);
      setEditableAmount(res.amount.toString());
      setEditableWalletId(res.walletId || (wallets[0]?.id || ''));
      setEditableCategoryId(res.categoryId || (categories[0]?.id || ''));
      setEditableMember(res.member || Member.FAMILY);
      setEditableNote(res.note || '');
    } else {
      setParsed(null);
    }
  }, [rawText]);

  if (!isOpen) return null;

  const handleApplySample = (sampleText: string) => {
    setRawText(sampleText);
  };

  const handleSaveTransaction = () => {
    if (!parsed) return;
    const amount = parseFloat(editableAmount);
    if (isNaN(amount) || amount <= 0) {
      alert('Vui lòng nhập số tiền hợp lệ');
      return;
    }

    addTransaction({
      type: parsed.type,
      amount,
      walletId: editableWalletId,
      categoryId: parsed.type !== TransactionType.TRANSFER ? editableCategoryId : undefined,
      member: editableMember,
      date: parsed.date || new Date().toISOString(),
      note: editableNote,
      source: 'PARSER_SMS',
      rawMessage: rawText,
      isAutoCategorized: true,
    });

    try {
      confetti({
        particleCount: 50,
        spread: 70,
        origin: { y: 0.7 },
      });
    } catch (e) {}

    setRawText('');
    setParsed(null);
    onClose();
  };

  const matchedCat = categories.find((c) => c.id === editableCategoryId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 shadow-2xl border border-slate-200 dark:border-slate-800 animate-slide-up max-h-[92vh] overflow-y-auto">
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
              <Zap className="w-4 h-4 fill-amber-500/20" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Smart Paste Box
              </h3>
              <p className="text-[11px] text-slate-500">Tự động bóc tách SMS/Email biến động số dư</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mẫu SMS Test Nhanh */}
        <div className="mt-4">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block mb-1.5">
            Dán nội dung hoặc chọn tin nhắn mẫu để thử nghiệm:
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {getSampleMessages().map((s, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleApplySample(s.text)}
                className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-indigo-500/10 hover:text-indigo-600 dark:hover:text-indigo-400 border border-slate-200/60 dark:border-slate-700/60 text-left transition-all truncate"
              >
                ⚡ {s.title}
              </button>
            ))}
          </div>
        </div>

        {/* Textarea Paste */}
        <div className="mt-3">
          <textarea
            rows={3}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Dán tin nhắn SMS hoặc email từ MBBank, BIDV vào đây..."
            className="w-full p-3 text-xs rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30 resize-none font-mono"
          />
        </div>

        {/* Kết quả Phân tích Trực quan */}
        {parsed && (
          <div className="mt-4 p-4 rounded-2xl bg-gradient-to-br from-indigo-50/70 to-purple-50/70 dark:from-indigo-950/40 dark:to-purple-950/40 border border-indigo-200 dark:border-indigo-800/60 space-y-3 animate-fade-in">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Phân tích thành công: {parsed.bank !== 'UNKNOWN' ? parsed.bank + ' Bank' : 'Ngân hàng'}
                </span>
              </div>
              <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                {(parsed.confidence * 100).toFixed(0)}% khớp
              </span>
            </div>

            {/* Editable Fields */}
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              {/* Số tiền */}
              <div>
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  Số tiền (VND)
                </label>
                <input
                  type="number"
                  value={editableAmount}
                  onChange={(e) => setEditableAmount(e.target.value)}
                  className="w-full px-2.5 py-1.5 font-bold rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>

              {/* Loại giao dịch */}
              <div>
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  Loại GD
                </label>
                <div
                  className={`px-2.5 py-1.5 rounded-xl font-bold text-center ${
                    parsed.type === TransactionType.EXPENSE
                      ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                      : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {parsed.type === TransactionType.EXPENSE ? 'Chi tiêu' : 'Thu nhập'}
                </div>
              </div>

              {/* Ví gán */}
              <div>
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  Gán vào Ví
                </label>
                <select
                  value={editableWalletId}
                  onChange={(e) => setEditableWalletId(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                >
                  {wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Danh mục */}
              <div>
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  Danh mục gợi ý
                </label>
                <select
                  value={editableCategoryId}
                  onChange={(e) => setEditableCategoryId(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Ghi chú */}
            <div>
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                Ghi chú / Nơi quẹt
              </label>
              <input
                type="text"
                value={editableNote}
                onChange={(e) => setEditableNote(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs"
              />
            </div>

            {/* Nút Lưu Giao Dịch */}
            <button
              type="button"
              onClick={handleSaveTransaction}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 active:scale-98 text-white text-xs font-bold shadow-md shadow-emerald-500/20 transition-all flex items-center justify-center space-x-1.5"
            >
              <Check className="w-4 h-4 stroke-[3]" />
              <span>Xác Nhận & Lưu Giao Dịch Ngay</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
