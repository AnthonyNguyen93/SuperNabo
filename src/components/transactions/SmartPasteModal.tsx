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
      title: 'VPBank Mua sắm Uniqlo',
      text: `VPBank: The tin dung *8989 thanh toan 1,450,000 VND tai UNIQLO VINCOM luc ${todayStr} 15:40`,
    },
    {
      title: 'BIDV Lương Vợ',
      text: `TK 12345678 +26,000,000VND luc ${todayStr} 14:00. ND: Tap doan Giao Duc chuyen luong`,
    },
  ];
};

export const SmartPasteModal: React.FC<SmartPasteModalProps> = ({ isOpen, onClose }) => {
  const { wallets, categories, members, addTransaction } = useFinanceStore();
  const [rawText, setRawText] = useState<string>('');
  const [parsed, setParsed] = useState<ParsedBankResult | null>(null);

  // Editable fields after parsing
  const [editableAmount, setEditableAmount] = useState<string>('');
  const [editableWalletId, setEditableWalletId] = useState<string>('');
  const [editableCategoryId, setEditableCategoryId] = useState<string>('');
  const [editableMember, setEditableMember] = useState<string>(members[0]?.id || 'FAMILY');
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
      setEditableMember(res.member || members.find((m) => m.isDefault)?.id || members[0]?.id || 'FAMILY');
      setEditableNote(res.note || '');
    } else {
      setParsed(null);
    }
  }, [rawText, wallets, categories, members]);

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
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
              <Zap className="w-5 h-5 fill-amber-500/20" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                Smart Paste Box
              </h3>
              <p className="text-xs text-slate-500">Tự động bóc tách SMS/Email biến động số dư</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer active:scale-95"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mẫu SMS Test Nhanh */}
        <div className="mt-4">
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-2">
            Dán nội dung hoặc chọn tin nhắn mẫu để thử nghiệm:
          </span>
          <div className="grid grid-cols-2 gap-2">
            {getSampleMessages().map((s, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleApplySample(s.text)}
                className="min-h-[40px] px-3 py-2 rounded-2xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-indigo-500/10 hover:text-indigo-600 dark:hover:text-indigo-400 border border-slate-200/80 dark:border-slate-700/80 text-left transition-all truncate cursor-pointer active:scale-95 flex items-center"
              >
                <span className="truncate">⚡ {s.title}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Textarea Paste */}
        <div className="mt-3.5">
          <textarea
            rows={3}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Dán tin nhắn SMS hoặc email từ MBBank, BIDV vào đây..."
            className="w-full p-3.5 text-sm rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30 resize-none font-mono"
          />
        </div>

        {/* Kết quả Phân tích Trực quan */}
        {parsed && (
          <div className="mt-4 p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-indigo-50/80 to-purple-50/80 dark:from-indigo-950/40 dark:to-purple-950/40 border border-indigo-200 dark:border-indigo-800/60 space-y-3.5 animate-fade-in">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <ShieldCheck className="w-5 h-5 text-emerald-500" />
                <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
                  Phân tích thành công: {parsed.bank !== 'UNKNOWN' ? parsed.bank + ' Bank' : 'Ngân hàng'}
                </span>
              </div>
              <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                {(parsed.confidence * 100).toFixed(0)}% khớp
              </span>
            </div>

            {/* Editable Fields */}
            <div className="grid grid-cols-2 gap-3 text-xs sm:text-sm">
              {/* Số tiền */}
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1">
                  Số tiền (VND)
                </label>
                <input
                  type="number"
                  value={editableAmount}
                  onChange={(e) => setEditableAmount(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 font-black text-sm rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>

              {/* Loại giao dịch */}
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1">
                  Loại GD
                </label>
                <div
                  className={`min-h-[42px] px-3 py-2 rounded-xl font-black text-sm flex items-center justify-center ${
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
                <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1">
                  Gán vào Ví
                </label>
                <select
                  value={editableWalletId}
                  onChange={(e) => setEditableWalletId(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold"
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
                <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1">
                  Danh mục gợi ý
                </label>
                <select
                  value={editableCategoryId}
                  onChange={(e) => setEditableCategoryId(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Người thực hiện */}
              <div className="col-span-2">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1">
                  Người thực hiện / Vai trò
                </label>
                <div className="flex items-center space-x-2 overflow-x-auto py-0.5">
                  {members.map((mem) => {
                    const isSelected = editableMember === mem.id;
                    return (
                      <button
                        key={mem.id}
                        type="button"
                        onClick={() => setEditableMember(mem.id)}
                        className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer active:scale-95 ${
                          isSelected
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                        }`}
                      >
                        <span>{mem.avatar || '👤'}</span>
                        <span>{mem.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Ghi chú */}
            <div>
              <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1">
                Ghi chú / Nơi quẹt
              </label>
              <input
                type="text"
                value={editableNote}
                onChange={(e) => setEditableNote(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-sm font-medium"
              />
            </div>

            {/* Nút Lưu Giao Dịch */}
            <button
              type="button"
              onClick={handleSaveTransaction}
              className="w-full min-h-[48px] py-3 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 active:scale-98 text-white text-sm font-extrabold shadow-md shadow-emerald-500/20 transition-all flex items-center justify-center space-x-2 cursor-pointer"
            >
              <Check className="w-5 h-5 stroke-[3]" />
              <span>Xác Nhận & Lưu Giao Dịch Ngay</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
