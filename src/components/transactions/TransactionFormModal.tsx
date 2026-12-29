'use client';

import { statementReviewNotice } from '@/lib/utils/cardManagement';

import { categoryDisplayName } from '@/lib/utils/memberPresentation';

import { FormEvent, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { CashbackTag, Transaction, TransactionType, WalletType } from '@/types';
import { commonSavingsFund } from '@/lib/utils/financeFlows';
import { fallbackCategory, internalPurpose, matchCategory, suggestsInternal } from '@/lib/utils/autoCategorize';
import { vietnamDate } from '@/lib/utils/calendar';
import { defaultWallet, keepPurposeTarget, sourceWallets, transferPair } from '@/lib/parser/walletMatching';
import { RETIRED_WALLET_IDS } from '@/lib/sync/merger';
import { formatDisplayDate, formatVND, getBestCreditCardForToday } from '@/lib/utils/formatters';
import { cashbackTagLabel } from '@/lib/utils/creditInsights';
import { playTapSound } from '@/lib/utils/soundAndHaptics';
import { evaluateExpression } from '@/lib/utils/calculator';
import { maxManualTransactionVnd, validVndExpression } from '@/lib/utils/vndInput';
import { NegativeBalanceConfirmation } from '@/components/ui/NegativeBalanceConfirmation';
import { AppModal } from '@/components/ui/AppModal';
import { balanceConfirmationKey, transactionWarnings } from '@/lib/utils/transactionWarnings';
import { Calculator, Check, X } from 'lucide-react';

interface TransactionFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialType?: TransactionType;
  initialSourceWalletId?: string;
  initialTargetWalletId?: string;
  initialAmount?: number;
  initialDate?: string;
  initialNote?: string;
  editingTransaction?: Transaction | null;
  onDeleteTransaction?: (id: string) => void;
  onTransactionSaved?: (tx: Transaction) => void;
}

interface CalculatorKeypadProps {
  onKey: (key: string) => void;
  onClose: () => void;
}

const CalculatorKeypad: React.FC<CalculatorKeypadProps> = ({ onKey, onClose }) => {
  return (
    <div className="p-2 sm:p-3 bg-slate-100/95 dark:bg-slate-900/95 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-lg animate-fade-in w-full max-w-full overflow-hidden">
      {/* Preset Row: Nạp nhanh tiền chẵn */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-2 border-b border-slate-200 dark:border-slate-800 no-scrollbar w-full max-w-full touch-pan-x">
        {['+10k', '+50k', '+100k', '+500k', '+1tr'].map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => onKey(preset)}
            className="min-h-10 px-3 py-1.5 text-xs font-black rounded-full bg-primary-100 dark:bg-primary-950/70 text-primary-800 dark:text-primary-300 border border-primary-300 dark:border-primary-700 shadow-2xs active:scale-95 transition-all shrink-0 cursor-pointer"
          >
            {preset}
          </button>
        ))}
      </div>

      {/* 4-column Calculator Grid Chuẩn Công Thái Học */}
      <div className="grid grid-cols-4 gap-1.5 sm:gap-2 text-base font-bold select-none w-full">
        {/* Row 1: C, ÷, ×, ⌫ */}
        <button type="button" onClick={() => onKey('C')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800 active:scale-95 font-black">C</button>
        <button type="button" onClick={() => onKey('÷')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-primary-100 dark:bg-primary-950/70 text-primary-700 dark:text-primary-300 border border-primary-300 dark:border-primary-800 active:scale-95 text-xl font-black">÷</button>
        <button type="button" onClick={() => onKey('×')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-primary-100 dark:bg-primary-950/70 text-primary-700 dark:text-primary-300 border border-primary-300 dark:border-primary-800 active:scale-95 text-xl font-black">×</button>
        <button type="button" onClick={() => onKey('⌫')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800 active:scale-95 text-lg font-black">⌫</button>

        {/* Row 2: 7, 8, 9, - */}
        <button type="button" onClick={() => onKey('7')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 active:scale-95 text-xl shadow-2xs font-extrabold">7</button>
        <button type="button" onClick={() => onKey('8')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 active:scale-95 text-xl shadow-2xs font-extrabold">8</button>
        <button type="button" onClick={() => onKey('9')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 active:scale-95 text-xl shadow-2xs font-extrabold">9</button>
        <button type="button" onClick={() => onKey('-')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-primary-100 dark:bg-primary-950/70 text-primary-700 dark:text-primary-300 border border-primary-300 dark:border-primary-800 active:scale-95 text-2xl font-black">-</button>

        {/* Row 3: 4, 5, 6, + */}
        <button type="button" onClick={() => onKey('4')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 active:scale-95 text-xl shadow-2xs font-extrabold">4</button>
        <button type="button" onClick={() => onKey('5')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 active:scale-95 text-xl shadow-2xs font-extrabold">5</button>
        <button type="button" onClick={() => onKey('6')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 active:scale-95 text-xl shadow-2xs font-extrabold">6</button>
        <button type="button" onClick={() => onKey('+')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-primary-100 dark:bg-primary-950/70 text-primary-700 dark:text-primary-300 border border-primary-300 dark:border-primary-800 active:scale-95 text-2xl font-black">+</button>

        {/* Row 4: 1, 2, 3, = */}
        <button type="button" onClick={() => onKey('1')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 active:scale-95 text-xl shadow-2xs font-extrabold">1</button>
        <button type="button" onClick={() => onKey('2')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 active:scale-95 text-xl shadow-2xs font-extrabold">2</button>
        <button type="button" onClick={() => onKey('3')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 active:scale-95 text-xl shadow-2xs font-extrabold">3</button>
        <button type="button" onClick={() => onKey('=')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-gradient-to-r from-primary-600 to-primary-600 text-white shadow-md active:scale-95 text-2xl font-black">=</button>

        {/* Row 5: 0, 000, Xong (span 2) */}
        <button type="button" onClick={() => onKey('0')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 active:scale-95 text-xl shadow-2xs font-extrabold">0</button>
        <button type="button" onClick={() => onKey('000')} className="min-w-0 h-11 sm:h-12 rounded-xl bg-slate-200/80 dark:bg-slate-700/80 text-slate-800 dark:text-slate-200 active:scale-95 text-xs sm:text-sm font-black">000</button>
        <button type="button" onClick={onClose} className="col-span-2 min-w-0 h-11 sm:h-12 rounded-xl bg-primary-600 hover:bg-primary-700 text-white shadow-md active:scale-95 text-xs sm:text-sm font-black flex items-center justify-center space-x-1 cursor-pointer">
          <span>Xong ✓</span>
        </button>
      </div>
    </div>
  );
};

const field = 'block w-full min-w-0 min-h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2';
const chip = 'min-h-11 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm font-semibold cursor-pointer';

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block min-w-0 space-y-1"><span className="text-sm font-semibold">{label}</span>{children}</label>;
}

export function TransactionFormModal(props: TransactionFormModalProps) {
  if (!props.isOpen) return null;
  const formKey = props.editingTransaction?.id ||
    `new:${props.initialType ?? ''}:${props.initialTargetWalletId ?? ''}:${props.initialAmount ?? ''}:${props.initialDate ?? ''}`;
  return <OpenTransactionForm key={formKey} {...props} />;
}

function OpenTransactionForm({
  onClose, initialType = TransactionType.EXPENSE,
  initialSourceWalletId, initialTargetWalletId, initialAmount, initialDate, initialNote, editingTransaction, onDeleteTransaction, onTransactionSaved,
}: TransactionFormModalProps) {
  const { wallets, transactions, categories, members, commonFundInitial, addTransaction, updateTransaction } = useFinanceStore();
  const isFundOnly = Boolean(editingTransaction?.fundOnly);
  const statementNotice = editingTransaction && statementReviewNotice(wallets, editingTransaction);
  const startingType = editingTransaction?.type ?? initialType;
  const startingSources = sourceWallets(wallets, startingType);
  const defaultMember = members.find(member => member.isDefault)?.id || members[0]?.id || 'FAMILY';
  const specifiedWallet = startingSources.find(wallet => wallet.id === (editingTransaction?.walletId || initialSourceWalletId));
  const startingWallet = specifiedWallet || (editingTransaction ? undefined :
    defaultWallet(startingSources.filter(wallet => wallet.id !== initialTargetWalletId), defaultMember));
  const [type, setType] = useState(startingType);
  const [fundDirection, setFundDirection] = useState<'IN' | 'OUT'>(editingTransaction?.fundFlow === 'OUT' ? 'OUT' : 'IN');
  const [amountExpr, setAmountExpr] = useState(
    editingTransaction ? String(editingTransaction.amount) : (initialAmount ? String(initialAmount) : '')
  );
  const [showCalculator, setShowCalculator] = useState(false);
  const [walletId, setWalletId] = useState(startingWallet?.id || '');
  const [toWalletId, setToWalletId] = useState(
    editingTransaction?.toWalletId || initialTargetWalletId ||
    (startingType === TransactionType.TRANSFER ? wallets.find(wallet => !wallet.isArchived && !RETIRED_WALLET_IDS.includes(wallet.id) && wallet.id !== startingWallet?.id)?.id : '') || '',
  );
  const [manualCategory, setManualCategory] = useState<string | null>(editingTransaction?.categoryId ?? null);
  const [memberId, setMemberId] = useState(editingTransaction?.member || startingWallet?.owner || defaultMember);
  const [flow, setFlow] = useState<'FAMILY' | 'RESALE' | 'INTERNAL'>(editingTransaction?.flowType || 'FAMILY');
  const [tag, setTag] = useState<CashbackTag | ''>(editingTransaction?.cashbackTags?.[0] || '');
  const [note, setNote] = useState(editingTransaction?.note || initialNote || '');
  const [date, setDate] = useState(editingTransaction?.date?.slice(0, 10) || initialDate?.slice(0, 10) || vietnamDate());
  const [error, setError] = useState('');
  // Gắn quỹ tiết kiệm chung: thu nhập "Cho vào Quỹ" thì quỹ tăng theo; chi
  // tiêu "Rút từ Quỹ" thì quỹ giảm theo. Chuyển khoản không đổi quỹ (tiền chỉ
  // chuyển giữa các ví, vẫn nằm trong tài khoản).
  const [fundTag, setFundTag] = useState(
    editingTransaction?.fundFlow === 'IN' && editingTransaction?.type === TransactionType.INCOME ||
    editingTransaction?.fundFlow === 'OUT' && editingTransaction?.type === TransactionType.EXPENSE,
  );
  const commonFund = commonSavingsFund(transactions, commonFundInitial);
  const [approvedDeficit, setApprovedDeficit] = useState('');
  const [approvedCredit, setApprovedCredit] = useState('');
  const calc = useRef<HTMLDivElement>(null);
  const sources = sourceWallets(wallets, type);
  const nonCredit = sources.filter(wallet => wallet.type !== WalletType.CREDIT);
  const credit = sources.filter(wallet => wallet.type === WalletType.CREDIT);
  const isTransfer = type === TransactionType.TRANSFER;
  const categoryType = type === TransactionType.INCOME ? 'INCOME' : 'EXPENSE';
  const matchedCategory = isTransfer ? undefined : matchCategory(note, categoryType, categories, memberId);
  const categoryId = manualCategory ?? matchedCategory?.id ?? fallbackCategory(categoryType, categories)?.id ?? '';
  const bestCard = !isFundOnly && type === TransactionType.EXPENSE ? getBestCreditCardForToday(wallets, undefined, transactions) : null;
  const target = !isFundOnly && isTransfer ? wallets.find(wallet => wallet.id === toWalletId) : undefined;
  const debt = target?.type === WalletType.CREDIT ? Math.max(0, -target.balance) : 0;
  const validAmount = validVndExpression(amountExpr);
  const calculated = validAmount ? evaluateExpression(amountExpr) : 0;
  const warnings = isFundOnly
    ? { negative: [], cardCredits: [] }
    : transactionWarnings(wallets, [{ type, amount: Math.round(calculated), walletId,
      toWalletId: isTransfer ? toWalletId : undefined }], editingTransaction || undefined);
  const deficitKey = balanceConfirmationKey(warnings.negative);
  const creditConfirmation = warnings.cardCredits.length ? `${walletId}:${toWalletId}:${calculated}:${warnings.cardCredits[0].balance}` : '';

  function chooseWallet(id: string) {
    setWalletId(id);
    setMemberId(wallets.find(wallet => wallet.id === id)?.owner || defaultMember);
    if (id === toWalletId) setToWalletId('');
  }

  function changeType(next: TransactionType) {
    if (next === type) return;
    setType(next);
    setManualCategory(null);
    // Đổi loại thì gắn quỹ phải chọn lại (thu nhập gắn "Cho vào Quỹ", chi tiêu
    // gắn "Rút từ Quỹ", chuyển khoản không gắn quỹ).
    setFundTag(false);
    setError('');
    const options = sourceWallets(wallets, next);
    const nextSource = options.find(wallet => wallet.id === walletId) || defaultWallet(options, memberId) || options[0];
    if (nextSource?.id !== walletId) chooseWallet(nextSource?.id || '');
    if (next === TransactionType.TRANSFER) {
      setToWalletId(wallets.find(wallet => !wallet.isArchived && !RETIRED_WALLET_IDS.includes(wallet.id) && wallet.id === toWalletId && wallet.id !== nextSource?.id)?.id ||
        wallets.find(wallet => !wallet.isArchived && !RETIRED_WALLET_IDS.includes(wallet.id) && wallet.id !== nextSource?.id)?.id || '');
    }
  }

  function choosePurpose(purpose: Parameters<typeof transferPair>[1]) {
    const pair = transferPair(wallets, purpose, walletId, note);
    setType(TransactionType.TRANSFER);
    setManualCategory(null);
    chooseWallet(pair.walletId);
    // Giữ ví đích đã chọn sẵn (vd mở từ nút "Trả nợ" của một thẻ cụ thể) khi
    // nó đã đúng loại của mục đích; chỉ chọn lại khi ví đích hiện tại không hợp.
    // Trước đây bấm chip "Trả nợ thẻ" luôn đổi đích về thẻ tín dụng đầu tiên
    // trong danh sách nên dễ trả nhầm thẻ.
    setToWalletId(keepPurposeTarget(purpose, toWalletId, wallets) ? toWalletId : pair.toWalletId);
    setError('');
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    // Lỗi số tiền đã hiện ngay dưới ô Số tiền nên submit chỉ dừng lại, không báo lại ở cuối form.
    if (!validAmount) return;
    const amount = calculated;
    if (!Number.isSafeInteger(amount) || amount <= 0) return setError('Nhập số tiền lớn hơn 0.');
    if (amount > maxManualTransactionVnd && amount !== editingTransaction?.amount) return setError(`Tối đa ${formatVND(maxManualTransactionVnd)} cho mỗi giao dịch nhập tay.`);
    if (!date) return setError('Chọn ngày giao dịch.');

    // Giao dịch Quỹ tiết kiệm chung thuần túy (fundOnly): giữ nguyên fundOnly và
    // fundFlow, không đụng số dư ví nguồn/đích.
    if (isFundOnly && editingTransaction) {
      updateTransaction(editingTransaction.id, {
        type: TransactionType.TRANSFER,
        amount,
        flowType: 'INTERNAL',
        fundOnly: true,
        fundFlow: fundDirection,
        walletId: undefined,
        toWalletId: undefined,
        categoryId: undefined,
        member: memberId,
        date,
        note: note.trim() || (fundDirection === 'IN' ? 'Nạp vào Quỹ tiết kiệm chung' : 'Rút từ Quỹ tiết kiệm chung'),
      });
      playTapSound('success');
      onClose();
      return;
    }

    if (!sources.some(wallet => wallet.id === walletId)) return setError('Chọn ví nguồn hợp lệ.');
    if (isTransfer && (walletId === toWalletId || !wallets.some(wallet => wallet.id === toWalletId && !wallet.isArchived && !RETIRED_WALLET_IDS.includes(wallet.id)))) {
      return setError('Chọn ví đích khác ví nguồn.');
    }
    if (deficitKey && approvedDeficit !== deficitKey) return setError('Xác nhận số dư âm trước khi lưu.');
    if (creditConfirmation && approvedCredit !== creditConfirmation) return setError('Hãy xác nhận số tiền ghi có vào thẻ.');
    const transaction = {
      type, amount, walletId,
      flowType: isTransfer ? 'INTERNAL' as const : flow,
      cashbackTags: tag && type === TransactionType.EXPENSE ? [tag] : undefined, toWalletId: isTransfer ? toWalletId : undefined,
      categoryId: isTransfer ? undefined : categoryId || undefined, member: memberId, date,
      note: note.trim() || undefined,
      isAutoCategorized: !isTransfer && manualCategory === null && Boolean(matchedCategory),
      // Thu nhập gắn quỹ thì quỹ tăng, chi tiêu gắn quỹ thì quỹ giảm (xem
      // commonSavingsFund). Chuyển khoản và khoản không gắn thì quỹ không đổi.
      fundFlow: !isTransfer && fundTag ? (type === TransactionType.INCOME ? 'IN' as const : 'OUT' as const) : undefined,
    };
    if (editingTransaction) updateTransaction(editingTransaction.id, transaction);
    else {
      const saved = addTransaction({ ...transaction, source: 'MANUAL' });
      onTransactionSaved?.(saved);
    }
    playTapSound('success');
    onClose();
  }

  const handleKeypadAction = (key: string) => {
    if (key === 'C') {
      playTapSound('delete');
      setAmountExpr('');
      return;
    }
    if (key === '⌫') {
      playTapSound('delete');
      setAmountExpr((prev) => (prev.length > 0 ? prev.slice(0, -1) : ''));
      return;
    }
    if (['+10k', '+50k', '+100k', '+500k', '+1tr'].includes(key)) {
      playTapSound('keypad');
      const addMap: Record<string, number> = {
        '+10k': 10000,
        '+50k': 50000,
        '+100k': 100000,
        '+500k': 500000,
        '+1tr': 1000000,
      };
      if (!validAmount) return;
      const currentVal = calculated;
      const nextVal = currentVal + (addMap[key] || 0);
      setAmountExpr(String(nextVal));
      return;
    }
    if (['+', '-', '×', '÷'].includes(key)) {
      playTapSound('operator');
      if (!amountExpr) {
        setAmountExpr('0' + key);
        return;
      }
      const lastChar = amountExpr[amountExpr.length - 1];
      if (['+', '-', '×', '÷', '*', '/'].includes(lastChar)) {
        setAmountExpr((prev) => prev.slice(0, -1) + key);
      } else {
        setAmountExpr((prev) => prev + key);
      }
      return;
    }
    if (key === '=') {
      playTapSound('success');
      const res = validAmount ? evaluateExpression(amountExpr) : 0;
      setAmountExpr(res > 0 ? String(res) : '');
      return;
    }
    // Phím số
    playTapSound('keypad');
    if (key === '000') {
      if (amountExpr && !['+', '-', '×', '÷', '*', '/'].includes(amountExpr.slice(-1))) {
        setAmountExpr((prev) => prev + '000');
      }
      return;
    }
    setAmountExpr((prev) => (prev === '0' ? key : prev + key));
  };


  return <AppModal onClose={onClose} placement="bottom" maxWidthClass="max-w-lg" ariaLabelledBy="transaction-title">
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <header className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-700">
        <h2 id="transaction-title" className="font-extrabold">
          {isFundOnly ? 'Chỉnh sửa giao dịch Quỹ tiết kiệm chung' : editingTransaction ? 'Chỉnh sửa giao dịch' : 'Thêm giao dịch mới'}
        </h2>
        <button type="button" aria-label="Đóng" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"><X size={20}/></button>
      </header>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
        {isFundOnly ? (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <button type="button" aria-pressed={fundDirection === 'IN'}
                className={`${chip} ${fundDirection === 'IN' ? 'bg-emerald-600 text-white border-emerald-600' : ''}`}
                onClick={() => setFundDirection('IN')}>Nạp vào quỹ</button>
              <button type="button" aria-pressed={fundDirection === 'OUT'}
                className={`${chip} ${fundDirection === 'OUT' ? 'bg-amber-600 text-white border-amber-600' : ''}`}
                onClick={() => setFundDirection('OUT')}>Rút từ quỹ</button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Giao dịch quỹ chỉ thay đổi số Quỹ tiết kiệm chung, không chạm số dư ví.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-100 p-1 dark:bg-slate-800">
            {([
              [TransactionType.EXPENSE, 'Chi tiêu'], [TransactionType.INCOME, 'Thu nhập'],
              [TransactionType.TRANSFER, 'Chuyển / Trả'],
            ] as const).map(([value, label]) => <button type="button" key={value} aria-pressed={type === value}
              className={`min-h-11 rounded-xl text-sm font-semibold ${type === value ? 'bg-primary-600 text-white' : ''}`} onClick={() => changeType(value)}>{label}</button>)}
          </div>
        )}

        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1"><Field label="Số tiền (VNĐ)">
            <input className={`${field} min-h-14 text-xl font-bold tracking-tight text-primary-800 dark:text-primary-200`} inputMode="numeric" value={amountExpr} placeholder="0"
              // Không tự lược dấu phẩy/chấm: gõ "1,5" phải giữ nguyên "1,5"
              // để dòng lỗi "Nhập số nguyên VND" hiện ngay dưới ô Số tiền
              // (validVndExpression đã coi "1,5" và "1.5" là không hợp lệ),
              // thay vì lặng lẽ biến thành 15 rồi lưu sai.
              onChange={event => { setAmountExpr(event.target.value); setError(''); }}/>
          </Field></div>
          {!showCalculator && <button type="button" className={`${chip} min-h-11 flex items-center gap-1.5`}
            onClick={() => { setShowCalculator(true); requestAnimationFrame(() => calc.current?.scrollIntoView({ block: 'nearest' })); }}>
            <Calculator size={16}/> Máy tính
          </button>}
        </div>

        {amountExpr && !validAmount && <p role="alert" className="text-sm text-rose-600">Nhập số nguyên VND. Ví dụ 1.500.000.</p>}
        {calculated > 0 && <output className="block text-sm font-semibold text-emerald-700 dark:text-emerald-300">= {formatVND(calculated)}</output>}
        {debt > 0 && <button type="button" className={chip} onClick={() => setAmountExpr(String(debt))}>
          Dùng số dư nợ {formatVND(debt)}
        </button>}

        {showCalculator && <div ref={calc}>
          <CalculatorKeypad onKey={handleKeypadAction} onClose={() => {
            if (!validAmount) return;
            const amount = calculated;
            if (amount > 0) setAmountExpr(String(amount));
            setShowCalculator(false);
          }}/>
        </div>}

        {!isFundOnly && isTransfer && <div className="flex flex-wrap gap-2">
          {([['card', '💳 Trả nợ thẻ'], ['internal', '🔄 Chuyển nội bộ']] as const)
            .map(([purpose, label]) => <button key={purpose} type="button" className={chip} onClick={() => choosePurpose(purpose)}>{label}</button>)}
        </div>}
        {!isFundOnly && <Field label={isTransfer ? 'Từ Ví (Nguồn chuyển)' : 'Nguồn tiền (Ví / TK / Thẻ)'}>
          <select className={field} value={walletId} onChange={event => chooseWallet(event.target.value)}>
            <option value="">Chọn ví nguồn</option>
            {nonCredit.length > 0 && <optgroup label="Tài khoản & Tiền mặt">
              {nonCredit.filter(wallet => wallet.type !== WalletType.SAVINGS).map(wallet => <option key={wallet.id} value={wallet.id}>{wallet.name}</option>)}
            </optgroup>}
            {nonCredit.filter(wallet => wallet.type === WalletType.SAVINGS).map(wallet => <option key={wallet.id} value={wallet.id}>{wallet.name}</option>)}
            {credit.length > 0 && <optgroup label="Thẻ tín dụng">
              {credit.map(wallet => <option key={wallet.id} value={wallet.id}>{wallet.name}</option>)}
            </optgroup>}
          </select>
        </Field>}
        {bestCard && <button type="button" className="text-left text-sm font-semibold text-primary-600 dark:text-primary-300"
          title={bestCard.reason} onClick={() => chooseWallet(bestCard.bestCard.id)}>{bestCard.bestCard.name} · Miễn lãi tới {bestCard.daysFree} ngày</button>}
        {!isFundOnly && isTransfer && <Field label="Sang Ví (Đích / Trả thẻ)">
          <select className={field} value={toWalletId} onChange={event => setToWalletId(event.target.value)}>
            <option value="">Chọn ví đích</option>
            {wallets.filter(wallet => !wallet.isArchived && wallet.id !== walletId && !RETIRED_WALLET_IDS.includes(wallet.id)).map(wallet =>
              <option key={wallet.id} value={wallet.id}>{wallet.name}</option>)}
          </select>
        </Field>}
        <Field label="Người thực hiện">
          <select className={field} value={memberId} onChange={event => setMemberId(event.target.value)}>
            {!members.some(member => member.id === 'FAMILY') && <option value="FAMILY">Cả nhà (Chung)</option>}
            {members.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}
          </select>
        </Field>
        {!isFundOnly && !isTransfer && <Field label={matchedCategory && manualCategory === null ? 'Danh mục · Auto' : 'Danh mục'}>
          <select className={field} value={categoryId} onChange={event => setManualCategory(event.target.value)}>
            <option value="">Chọn danh mục</option>
            {categories.filter(category => category.type === categoryType).map(category =>
              <option key={category.id} value={category.id}>{categoryDisplayName(category, members)}</option>)}
          </select>
        </Field>}
        {!isFundOnly && !isTransfer && <Field label="Dòng tiền">
          <select className={field} value={flow} onChange={event => setFlow(event.target.value as typeof flow)}>
            <option value="FAMILY">Gia đình</option>
            {editingTransaction?.flowType === 'RESALE' && <option value="RESALE">Ngoài gia đình</option>}
            <option value="INTERNAL">Nội bộ</option>
          </select>
        </Field>}
        {!isFundOnly && !isTransfer && <label className="flex min-h-11 items-start gap-2 rounded-xl border border-primary-200 bg-primary-50 p-3 text-sm font-semibold text-primary-900 dark:border-primary-800 dark:bg-primary-950 dark:text-primary-100">
          <input type="checkbox" checked={fundTag} onChange={event => setFundTag(event.target.checked)} className="mt-0.5 h-5 w-5 shrink-0" />
          <span>
            {type === TransactionType.INCOME
              ? `Cho vào Quỹ tiết kiệm chung (quỹ hiện ${formatVND(commonFund)} — ghi xong quỹ tăng thêm ${formatVND(calculated)})`
              : `Rút từ Quỹ tiết kiệm chung (quỹ hiện ${formatVND(commonFund)} — ghi xong quỹ giảm ${formatVND(calculated)})`}
            <span className="mt-0.5 block text-xs font-normal">Tiền quỹ nằm trong VIB / Siêu lãi MB. Gắn quỹ thì Tiền được phép tiêu đổi theo, số dư ví vẫn đổi như bình thường.</span>
          </span>
        </label>}
        {!isFundOnly && !isTransfer && type === TransactionType.EXPENSE && fundTag && calculated > commonFund && (
          <p role="alert" className="text-sm text-amber-600 dark:text-amber-400">
            Số tiền vượt quá quỹ hiện tại ({formatVND(commonFund)}). Phần vượt sẽ làm quỹ bị âm.
          </p>
        )}
        {!isFundOnly && type === TransactionType.EXPENSE && credit.some(wallet => wallet.id === walletId) &&
          <Field label="Nhóm chi tiêu cashback"><select className={field} value={tag}
            onChange={event => setTag(event.target.value as typeof tag)}>
            <option value="">Nhận diện từ ghi chú</option>
            {(['shopee','tiktok','dining','supermarket','online','all'] as const).map(value => (
              <option key={value} value={value}>{cashbackTagLabel(value)}</option>
            ))}
          </select></Field>}
        <Field label="Ghi chú chi tiết"><input className={field} value={note} onChange={event => setNote(event.target.value)}/></Field>
        {!isFundOnly && type === TransactionType.EXPENSE && suggestsInternal(note) &&
          <button type="button" className="rounded-xl bg-amber-100 p-3 text-left text-sm font-semibold text-amber-900"
            onClick={() => choosePurpose(internalPurpose(note) || 'internal')}>
            Khoản này giống giao dịch nội bộ. Chuyển sang Chuyển / Trả để giữ báo cáo chi tiêu chính xác.
          </button>}
        <Field label={`Ngày giao dịch${date ? ` (${formatDisplayDate(date)})` : ''}`}><input required type="date" className={field} value={date} onChange={event => setDate(event.target.value)}/></Field>
        {statementNotice && <p className="text-sm text-amber-800 dark:text-amber-200">{statementNotice}</p>}
        <NegativeBalanceConfirmation wallets={warnings.negative} checked={approvedDeficit === deficitKey}
          onChange={checked => setApprovedDeficit(checked ? deficitKey : '')}/>
        {creditConfirmation && <label className="flex items-start gap-2 rounded-xl bg-amber-100 dark:bg-amber-950/60 p-3 text-sm font-semibold text-amber-950 dark:text-amber-200">
          <input type="checkbox" checked={approvedCredit === creditConfirmation} onChange={event => setApprovedCredit(event.target.checked ? creditConfirmation : '')}/>
          <span>{debt > 0 ? 'Khoản trả vượt dư nợ.' : 'Thẻ này đang không có dư nợ.'} Tôi xác nhận số dư có sau khi chuyển là {formatVND(warnings.cardCredits[0].balance)}.</span>
        </label>}
        {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
      </div>
      <footer className="shrink-0 space-y-2 border-t border-slate-200 p-3 app-modal-safe-footer dark:border-slate-700">
        {editingTransaction && !editingTransaction.phoneTradeRole && onDeleteTransaction &&
          <button type="button" className="min-h-11 px-2 text-sm font-semibold text-rose-700 dark:text-rose-300 cursor-pointer"
            onClick={() => onDeleteTransaction(editingTransaction.id)}>Xóa giao dịch này</button>}
        <button type="submit" className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary-600 px-4 font-bold text-white cursor-pointer">
          <Check size={18}/> {editingTransaction ? 'Lưu thay đổi' : 'Ghi nhận giao dịch'}
        </button>
      </footer>
    </form>
  </AppModal>;
}
