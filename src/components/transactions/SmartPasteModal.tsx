'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { SmartMultiParser, ParsedItem } from '@/lib/parser/smartMultiParser';
import { categoryDisplayName } from '@/lib/utils/memberPresentation';
import { TransactionType, WalletType } from '@/types';
import { sourceWallets, transferPair } from '@/lib/parser/walletMatching';
import { RETIRED_WALLET_IDS } from '@/lib/sync/merger';
import { fallbackCategory, matchCategory } from '@/lib/utils/autoCategorize';
import { formatDisplayDate, formatVND } from '@/lib/utils/formatters';
import { vietnamDate } from '@/lib/utils/calendar';
import {
  X, Zap, Check, Trash2, ArrowRightLeft, TrendingDown, TrendingUp,
  Sparkles, Send, RotateCcw, Loader2, Bot, HelpCircle,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { playTapSound } from '@/lib/utils/soundAndHaptics';
import { defaultManualTriageThreshold, needsManualBankTriage } from '@/lib/utils/bankTriage';
import { maxManualTransactionVnd } from '@/lib/utils/vndInput';
import { NegativeBalanceConfirmation } from '@/components/ui/NegativeBalanceConfirmation';
import { AppModal } from '@/components/ui/AppModal';
import { balanceConfirmationKey, transactionWarnings } from '@/lib/utils/transactionWarnings';

interface SmartPasteModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type ParserMode = 'ai' | 'offline';

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  status?: 'ready' | 'needs_clarification' | 'no_transactions';
  corrections?: string[];
  quickReplies?: string[];
}

const SAMPLE_TEXTS = [
  {
    title: 'Gõ không dấu / sai chính tả',
    text: 'hom qua an pho 45k tm, do xag 70k mb, mua ao 250k the tin dung',
  },
  {
    title: '3 Giao dịch (Ăn uống, Áo, Thưởng)',
    text: 'uống nước 35k chuyển khoản MB\nmua áo 100k tín dụng MB\nthưởng 2/9 700k MB',
  },
  {
    title: 'Câu mơ hồ (AI tự hỏi lại)',
    text: 'chuyển 2tr sang tiết kiệm với ăn trưa 50',
  },
  {
    title: 'SMS biến động số dư MB',
    text: 'MB: TK 99998888 GD: +32,000,000VND ND: Cong ty tra luong',
  },
];
const sandbox = process.env.NEXT_PUBLIC_DATA_SANDBOX === 'true';

export const SmartPasteModal: React.FC<SmartPasteModalProps> = ({ isOpen, onClose }) => {
  const { wallets, categories, members, addTransaction } = useFinanceStore();
  const [mode, setMode] = useState<ParserMode>(sandbox ? 'offline' : 'ai');
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(sandbox ? false : null);
  const [rawText, setRawText] = useState<string>('');
  const [chatTurns, setChatTurns] = useState<ChatTurn[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [items, setItems] = useState<ParsedItem[]>([]);
  const [rejected, setRejected] = useState<string[]>([]);
  const [threshold, setThreshold] = useState<number | undefined>(sandbox ? defaultManualTriageThreshold : undefined);
  const [approvedDeficit, setApprovedDeficit] = useState('');
  const [approvedCredit, setApprovedCredit] = useState('');
  const [formError, setFormError] = useState('');

  const defaultMember = members.find((m) => m.isDefault)?.id || members[0]?.id || 'FAMILY';
  const prevIsOpenRef = useRef(false);
  const aiAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (isOpen && !prevIsOpenRef.current) {
      setRawText('');
      setChatTurns([]);
      setAiError('');
      setAiLoading(false);
      setItems([]);
      setRejected([]);
      setApprovedCredit('');
      setFormError('');
    }
    if (!isOpen) {
      aiAbortRef.current?.abort();
    }
    prevIsOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || sandbox) return;
    const gmailController = new AbortController();
    const aiController = new AbortController();
    let active = true;
    setThreshold(undefined);
    const gmailTimeout = window.setTimeout(() => gmailController.abort(), 4000);
    const aiTimeout = window.setTimeout(() => aiController.abort(), 8000);

    void fetch('/api/sync/gmail', { cache: 'no-store', signal: gmailController.signal }).then(async response => {
      if (!response.ok) return;
      const result = await response.json();
      if (active && Number.isSafeInteger(result.triageThreshold) && result.triageThreshold > 0) {
        setThreshold(result.triageThreshold);
      }
    }).catch(() => {}).finally(() => {
      window.clearTimeout(gmailTimeout);
      if (active) setThreshold(current => current ?? defaultManualTriageThreshold);
    });

    void fetch('/api/ai/agent', { cache: 'no-store', signal: aiController.signal }).then(async response => {
      if (!response.ok) return;
      const result = await response.json();
      if (!active) return;
      const ready = Boolean(result.configured);
      setAiConfigured(ready);
      if (!ready) setMode('offline');
    }).catch(() => {
      if (active) setAiConfigured(false);
    }).finally(() => {
      window.clearTimeout(aiTimeout);
    });

    return () => {
      active = false;
      window.clearTimeout(gmailTimeout);
      window.clearTimeout(aiTimeout);
      gmailController.abort();
      aiController.abort();
    };
  }, [isOpen]);

  // Reparse offline only after input changes so background sync cannot discard review edits.
  const parseTextOffline = (text: string) => {
    setRawText(text);
    setFormError('');
    setAiError('');
    const batch = SmartMultiParser.parseBatch(text, wallets, categories, defaultMember, undefined, members);
    setItems(batch.items);
    setRejected(batch.rejected);
  };

  const sendToAiAgent = async (textOverride?: string) => {
    const content = (textOverride ?? rawText).trim();
    if (!content || aiLoading) return;

    playTapSound('tick');
    setFormError('');
    setAiError('');
    setRejected([]);

    const previousTurns = chatTurns;
    const userTurn: ChatTurn = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: content,
    };
    const nextTurns = [...previousTurns, userTurn];
    setChatTurns(nextTurns);
    setRawText('');
    setAiLoading(true);

    aiAbortRef.current?.abort();
    const controller = new AbortController();
    aiAbortRef.current = controller;

    const activeWallets = wallets
      .filter((w) => !w.isArchived && !RETIRED_WALLET_IDS.includes(w.id))
      .map((w) => ({ id: w.id, name: w.name, type: w.type, owner: w.owner }));

    const minimalCategories = categories.map((c) => ({
      id: c.id,
      name: categoryDisplayName(c, members),
      type: c.type,
    }));

    const minimalMembers = members.map((m) => ({
      id: m.id,
      name: m.name,
    }));

    try {
      const response = await fetch('/api/ai/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        signal: controller.signal,
        body: JSON.stringify({
          messages: nextTurns.map((t) => ({ role: t.role, text: t.text })),
          wallets: activeWallets,
          categories: minimalCategories,
          members: minimalMembers,
          defaultMember,
          today: vietnamDate(new Date()),
        }),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.success) {
        const errMsg = data?.error || 'Không thể kết nối Trợ lý AI. Bạn có thể chuyển sang chế độ Nhanh (Offline).';
        if (data?.code === 'UNCONFIGURED') setAiConfigured(false);
        setAiError(errMsg);
        setChatTurns(previousTurns);
        setRawText(content);
        return;
      }

      const assistantTurn: ChatTurn = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: data.reply || 'Đã phân tích xong.',
        status: data.status,
        corrections: Array.isArray(data.corrections) ? data.corrections : [],
        quickReplies: Array.isArray(data.quickReplies) ? data.quickReplies : [],
      };
      setChatTurns((prev) => [...prev, assistantTurn]);
      if (Array.isArray(data.items) && data.items.length > 0) {
        setItems(data.items);
      } else if (data.status === 'no_transactions' && previousTurns.length === 0) {
        setItems([]);
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setAiError('Mất kết nối tới Trợ lý AI. Bạn có thể dùng chế độ Nhanh (Offline).');
      setChatTurns(previousTurns);
      setRawText(content);
    } finally {
      setAiLoading(false);
    }
  };

  const handleResetChat = () => {
    playTapSound('tick');
    aiAbortRef.current?.abort();
    setChatTurns([]);
    setRawText('');
    setItems([]);
    setRejected([]);
    setAiError('');
    setFormError('');
    setAiLoading(false);
  };

  const handleSwitchMode = (nextMode: ParserMode) => {
    if (nextMode === mode) return;
    playTapSound('tick');
    setMode(nextMode);
    setAiError('');
    setFormError('');
    if (nextMode === 'offline') {
      const combined = rawText.trim() || chatTurns.filter((t) => t.role === 'user').map((t) => t.text).join('\n');
      if (combined) {
        parseTextOffline(combined);
      }
    } else {
      setRejected([]);
    }
  };

  if (!isOpen) return null;
  const warnings = transactionWarnings(wallets, items);
  const deficitKey = balanceConfirmationKey(warnings.negative);
  const unconfirmedDeficit = Boolean(deficitKey && approvedDeficit !== deficitKey);
  const creditConfirmation = warnings.cardCredits.map(wallet => `${wallet.id}:${wallet.balance}`).join('|');
  const pendingCount = threshold === undefined ? 0 : items.filter(item => needsManualBankTriage(item, threshold)).length;
  const lastAssistantTurn = [...chatTurns].reverse().find((t) => t.role === 'assistant');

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
        isAutoCategorized: it.type !== TransactionType.TRANSFER &&
          (mode === 'ai' || matchCategory(it.rawText, it.type, categories, it.member)?.id === it.categoryId),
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
    setChatTurns([]);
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
    <AppModal
      onClose={() => {
        playTapSound('tick');
        onClose();
      }}
      placement="bottom"
      maxWidthClass="max-w-xl"
      ariaLabelledBy="smart-paste-title"
    >
      {/* Modal Header */}
        <div className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-2.5 sm:py-3 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 z-10">
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              mode === 'ai'
                ? 'bg-violet-500/15 text-violet-600 dark:text-violet-400'
                : 'bg-amber-500/10 text-amber-500'
            }`}>
              {mode === 'ai' ? <Sparkles className="w-5 h-5" /> : <Zap className="w-5 h-5 fill-amber-500/20" />}
            </div>
            <div className="min-w-0">
              <h3 id="smart-paste-title" className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white truncate">
                {mode === 'ai' ? 'Trợ Lý AI Nhập Giao Dịch' : 'Nhập Nhanh Đa Giao Dịch'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {mode === 'ai'
                  ? 'Tự sửa lỗi dấu/chính tả & hỏi lại khi còn mơ hồ'
                  : 'Gõ tự do nhiều dòng, bóc tách tức thì không cần mạng'}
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
          {/* Chuyển đổi chế độ AI Agent / Nhanh (Offline) */}
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200/80 dark:border-slate-700/80">
              <button
                type="button"
                onClick={() => handleSwitchMode('ai')}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer ${
                  mode === 'ai'
                    ? 'bg-white dark:bg-slate-900 text-violet-700 dark:text-violet-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>AI Agent</span>
              </button>
              <button
                type="button"
                onClick={() => handleSwitchMode('offline')}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer ${
                  mode === 'offline'
                    ? 'bg-white dark:bg-slate-900 text-amber-700 dark:text-amber-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Nhanh (Offline)</span>
              </button>
            </div>

            {mode === 'ai' && chatTurns.length > 0 && (
              <button
                type="button"
                onClick={handleResetChat}
                className="px-2.5 py-1.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Làm mới</span>
              </button>
            )}
          </div>

          {mode === 'ai' && aiConfigured === false && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
              <span>
                {sandbox
                  ? 'Chế độ xem thử đang tắt AI. Hãy dùng chế độ Nhanh (Offline).'
                  : 'Chưa cấu hình GEMINI_API_KEY trên server. Dùng tạm chế độ Nhanh (Offline).'}
              </span>
              <button
                type="button"
                onClick={() => handleSwitchMode('offline')}
                className="shrink-0 px-2.5 py-1 rounded-lg bg-amber-600 text-white font-bold cursor-pointer"
              >
                Chuyển Offline
              </button>
            </div>
          )}

          {/* Mẫu thử nghiệm nhanh */}
          {chatTurns.length === 0 && (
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
                    disabled={aiLoading}
                    onClick={() => {
                      playTapSound('tick');
                      if (mode === 'ai') {
                        void sendToAiAgent(s.text);
                      } else {
                        parseTextOffline(s.text);
                      }
                    }}
                    className="min-h-11 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-violet-500/10 hover:text-violet-700 dark:hover:text-violet-300 border border-slate-200/80 dark:border-slate-700/80 text-left transition-all truncate cursor-pointer active:scale-95 flex items-center disabled:opacity-50"
                  >
                    <span className="truncate">{mode === 'ai' ? '✨' : '⚡'} {s.title}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Lịch sử hội thoại AI Agent */}
          {mode === 'ai' && chatTurns.length > 0 && (
            <div className="space-y-2.5 rounded-2xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80 p-3">
              {chatTurns.map((turn) => (
                <div key={turn.id} className={`flex ${turn.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-sm space-y-1.5 ${
                      turn.role === 'user'
                        ? 'bg-violet-600 text-white rounded-br-md'
                        : turn.status === 'needs_clarification'
                          ? 'bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-100 rounded-bl-md'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-bl-md'
                    }`}
                  >
                    {turn.role === 'assistant' && (
                      <div className="flex items-center gap-1.5 text-[11px] font-extrabold opacity-80">
                        {turn.status === 'needs_clarification' ? (
                          <>
                            <HelpCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                            <span>Cần bạn xác nhận</span>
                          </>
                        ) : (
                          <>
                            <Bot className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                            <span>Trợ lý AI</span>
                          </>
                        )}
                      </div>
                    )}
                    <p className="whitespace-pre-wrap leading-relaxed font-medium">{turn.text}</p>
                    {turn.corrections && turn.corrections.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {turn.corrections.map((c, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                          >
                            ✓ {c}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {aiLoading && (
                <div className="flex justify-start">
                  <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-bold text-slate-600 dark:text-slate-300">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-600" />
                    <span>Trợ lý AI đang phân tích…</span>
                  </div>
                </div>
              )}

              {/* Gợi ý trả lời nhanh của lượt cuối cùng */}
              {!aiLoading && lastAssistantTurn?.quickReplies && lastAssistantTurn.quickReplies.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {lastAssistantTurn.quickReplies.map((replyText, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => void sendToAiAgent(replyText)}
                      className="min-h-9 px-3 py-1.5 rounded-full bg-violet-100 dark:bg-violet-950/70 hover:bg-violet-200 dark:hover:bg-violet-900 text-violet-800 dark:text-violet-200 border border-violet-300 dark:border-violet-700 text-xs font-extrabold cursor-pointer active:scale-95 transition-all"
                    >
                      {replyText}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Ô nhập liệu */}
          <div>
            <label htmlFor="smart-paste-input" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              {mode === 'ai'
                ? chatTurns.length > 0
                  ? 'Trả lời xác nhận hoặc thêm giao dịch khác:'
                  : 'Gõ tự nhiên (sai dấu, viết tắt, nhiều giao dịch cùng lúc đều hiểu):'
                : 'Nhập nội dung, cách nhau bằng dấu phẩy, dấu chấm phẩy hoặc xuống dòng'}
            </label>
            <div className="relative">
              <textarea
                id="smart-paste-input"
                rows={mode === 'ai' && chatTurns.length > 0 ? 2 : 3}
                value={rawText}
                onChange={(e) => {
                  if (mode === 'offline') {
                    parseTextOffline(e.target.value);
                  } else {
                    setRawText(e.target.value);
                    setFormError('');
                    setAiError('');
                  }
                }}
                onKeyDown={(e) => {
                  if (mode === 'ai' && e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendToAiAgent();
                  }
                }}
                placeholder={
                  mode === 'ai'
                    ? chatTurns.length > 0
                      ? 'VD: Ví MB nhé, ăn trưa 50k tiền mặt...'
                      : 'VD: hom qua vo di sieu thi 350k the tin dung, sang nay do xag 70k mb...'
                    : 'Ví dụ:\nuống nước 35k chuyển khoản MB\nmua áo 100k tín dụng MB\nthưởng 2/9 700k MB...'
                }
                className="w-full p-3 text-base sm:text-sm rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-violet-500/30 resize-none font-sans"
              />
            </div>

            {mode === 'ai' && (
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Nhấn Enter để gửi • Shift+Enter để xuống dòng
                </span>
                <button
                  type="button"
                  disabled={!rawText.trim() || aiLoading || aiConfigured === false}
                  onClick={() => void sendToAiAgent()}
                  className="min-h-10 px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all shadow-sm"
                >
                  {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  <span>{chatTurns.length > 0 ? 'Gửi trả lời' : 'Phân tích AI'}</span>
                </button>
              </div>
            )}
          </div>

          {aiError && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs sm:text-sm font-semibold text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300 flex flex-wrap items-center justify-between gap-2">
              <span>{aiError}</span>
              <button
                type="button"
                onClick={() => handleSwitchMode('offline')}
                className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
              >
                Dùng bộ lọc Nhanh (Offline)
              </button>
            </div>
          )}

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
        <div className="shrink-0 p-3 sm:p-4 bg-white/95 dark:bg-slate-900/95 border-t border-slate-200 dark:border-slate-800 z-30 app-modal-safe-footer w-full">
          <button
            type="button"
            disabled={threshold === undefined || unconfirmedDeficit || items.length === 0 || rejected.length > 0 || Boolean(creditConfirmation && approvedCredit !== creditConfirmation)}
            onClick={handleSaveAllTransactions}
            className={`w-full min-h-[48px] py-3 rounded-2xl font-extrabold text-sm sm:text-base flex items-center justify-center space-x-2 transition-all shadow-lg cursor-pointer active:scale-98 ${
              items.length > 0
                ? 'bg-gradient-to-r from-primary-500 via-rose-500 to-primary-600 text-white shadow-primary-500/25'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed shadow-none'
            }`}
          >
            <Check className="w-5 h-5 stroke-[3]" />
            <span>
              {items.length > 0 && threshold === undefined ? 'Đang tải ngưỡng xác nhận…' : items.length > 0
                ? `${mode === 'ai' ? '✨' : '⚡'} Ghi Nhận Tất Cả (${items.length} Giao Dịch • ${formatVND(totalAmount)})`
                : mode === 'ai' ? 'Nhập & Bấm Phân Tích AI Để Bắt Đầu' : 'Vui Lòng Nhập Nội Dung Giao Dịch'}
            </span>
          </button>
        </div>
    </AppModal>
  );
};
