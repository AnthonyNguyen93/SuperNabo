'use client';

import { memberDisplayName, resolveDeviceMember, walletHolderName } from '@/lib/utils/memberPresentation';
import { BalanceReconciliationDialog } from './BalanceReconciliationDialog';
import { CommonSavingsFundCard } from './CommonSavingsFundCard';
import { WalletDialog } from './WalletDialog';
import { creditWalletSignedBalance, walletAssetValue } from '@/lib/utils/financeFlows';
import { dueCountdownLabel } from '@/lib/utils/calendar';

import React, { useState } from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { totalCreditCapacity, creditCapacity } from '@/lib/utils/creditInsights';
import { CreditProgressView } from './CreditProgressView';
import { Member, Wallet, WalletType } from '@/types';
import { getBestCreditCardForToday, calculateCreditCardCycle, formatCompactVND, formatVND, formatNumberInputWithDots, parseNumberInput } from '@/lib/utils/formatters';
import { dropRetiredWallets, sortWallets } from '@/lib/sync/merger';
import { BANK_OPTIONS, BankId, getBankBranding, getWalletBranding } from '@/lib/constants/bankBranding';
import { BankLogo } from './BankLogo';
import {
  CreditCard,
  Landmark,
  Banknote,
  PiggyBank,
  Plus,
  ArrowRightLeft,
  Trash2,
  Edit2,
} from 'lucide-react';

function balanceInput(value: number | string) {
  const digits = formatNumberInputWithDots(value);
  return String(value).trim().startsWith('-') ? '-' + digits : digits;
}

interface WalletListProps {
  additionalCards?: React.ReactNode;
  additionalCreditCount?: number;
  profileControls?: React.ReactNode;
  onOpenTransferModal: (sourceWalletId?: string, targetWalletId?: string) => void;
  onOpenWithdrawCashModal?: () => void;
  onSelectWalletForDetail?: (wallet: Wallet) => void;
}

export const WalletList: React.FC<WalletListProps> = ({
  additionalCards,
  additionalCreditCount = 0,
  profileControls,
  onOpenTransferModal,
  onOpenWithdrawCashModal,
  onSelectWalletForDetail,
}) => {
  const { wallets, transactions, members, addWallet, updateWallet, deleteWallet } = useFinanceStore();
  const defaultOwner = resolveDeviceMember(members)?.id || Member.FAMILY;
  const [reconcileWallet, setReconcileWallet] = useState<string>();
  const [filterType, setFilterType] = useState<string>('ALL');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [deletingWallet, setDeletingWallet] = useState<Wallet>();
  const [deleteError, setDeleteError] = useState('');
  const [createError, setCreateError] = useState('');
  const [editingWallet, setEditingWallet] = useState<Wallet | null>(null);

  // Form state thêm ví mới
  const [name, setName] = useState('');
  const [type, setType] = useState<WalletType>(WalletType.CHECKING);
  const [owner, setOwner] = useState<string>(defaultOwner);
  const [initialBalance, setInitialBalance] = useState('');
  const [creditLimit, setCreditLimit] = useState('50000000');
  const [statementDay, setStatementDay] = useState('10');
  const [dueDay, setDueDay] = useState('25');
  const [color, setColor] = useState('#2563eb');
  const [bankId, setBankId] = useState<BankId>('OTHER');
  const [accountNumber, setAccountNumber] = useState('');
  const [cardHolder, setCardHolder] = useState('');

  // Form state chỉnh sửa ví
  const [editName, setEditName] = useState('');
  const [editOwner, setEditOwner] = useState<string>(defaultOwner);
  const [editBalance, setEditBalance] = useState('');
  const [editCreditBalanceMode, setEditCreditBalanceMode] = useState<'debt' | 'credit'>('debt');
  const [editCreditLimit, setEditCreditLimit] = useState('');
  const [editStatementDay, setEditStatementDay] = useState('');
  const [editDueDay, setEditDueDay] = useState('');
  const [editColor, setEditColor] = useState('#2563eb');
  const [editBankId, setEditBankId] = useState<BankId>('OTHER');
  const [editAccountNumber, setEditAccountNumber] = useState('');
  const [editCardHolder, setEditCardHolder] = useState('');

  // Ví đã nghỉ hưu "Quỹ Tiết Kiệm Chung" (w-saving) không bao giờ hiện ở
  // đây dù dữ liệu cũ còn chứa nó (store đã loại khi nạp lại, nhưng lọc thêm
  // một lớp ở nơi hiển thị để danh sách không bao giờ lòi ví quỹ ra).
  const visibleWallets = dropRetiredWallets(wallets);

  const sortedWallets = sortWallets(visibleWallets);

  const filteredWallets = sortedWallets.filter((w) => {
    if (w.isArchived) return false;
    if (filterType === 'ALL') return true;
    if (filterType === 'CHECKING') return w.type === WalletType.CHECKING;
    if (filterType === 'CREDIT') return w.type === WalletType.CREDIT;
    if (filterType === 'CASH_SAVINGS') return w.type === WalletType.CASH || w.type === WalletType.SAVINGS;
    return true;
  });

  const handleCreateWallet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCreateError('');

    const balanceNum = parseNumberInput(initialBalance);
    const finalBal = type === WalletType.CREDIT ? -Math.abs(balanceNum) : balanceNum;
    const limitNum = type === WalletType.CREDIT ? parseNumberInput(creditLimit) || 50000000 : undefined;
    const stmtDayNum = type === WalletType.CREDIT ? parseInt(statementDay, 10) || 10 : undefined;
    const dueDayNum = type === WalletType.CREDIT ? parseInt(dueDay, 10) || 25 : undefined;

    try {
      addWallet({
        name: name.trim(),
        type,
        owner,
        initialBalance: finalBal,
        balance: finalBal,
        currency: 'VND',
        color,
        bankId:
          type === WalletType.CHECKING || type === WalletType.CREDIT
            // Chưa chọn ngân hàng mà tên có nhắc ngân hàng (vd "MB •4433") thì
            // lấy theo tên, để thư Gmail còn tự khớp được với ví/thẻ này.
            ? getBankBranding(bankId, name.trim()).id
            : undefined,
        icon:
          type === WalletType.CREDIT
            ? 'CreditCard'
            : type === WalletType.SAVINGS
            ? 'PiggyBank'
            : type === WalletType.CASH
            ? 'Banknote'
            : 'Landmark',
        creditLimit: limitNum,
        statementDay: stmtDayNum,
        dueDay: dueDayNum,
        gracePeriodDays: 45,
        accountNumber:
          type === WalletType.CASH || type === WalletType.SAVINGS
            ? undefined
            : accountNumber.trim() || undefined,
        cardHolder:
          type === WalletType.CASH || type === WalletType.SAVINGS
            ? undefined
            : cardHolder.trim() || undefined,
        isArchived: false,
      });
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Không thể tạo ví này.');
      return;
    }

    setName('');
    setInitialBalance('');
    setAccountNumber('');
    setCardHolder('');
    setCreateError('');
    setIsAddModalOpen(false);
  };

  const handleOpenEditModal = (wallet: Wallet) => {
    setEditingWallet(wallet);
    setEditName(wallet.name);
    setEditOwner(wallet.owner || defaultOwner);
    setEditCreditBalanceMode(wallet.balance > 0 ? 'credit' : 'debt');
    setEditBalance(balanceInput(wallet.type === WalletType.CREDIT ? Math.abs(wallet.balance) : wallet.balance));
    setEditCreditLimit(formatNumberInputWithDots(wallet.creditLimit));
    setEditStatementDay(wallet.statementDay?.toString() || '');
    setEditDueDay(wallet.dueDay?.toString() || '');
    setEditColor(wallet.color || '#2563eb');
    setEditBankId(getWalletBranding(wallet)?.id || 'OTHER');
    setEditAccountNumber(wallet.accountNumber || '');
    setEditCardHolder(wallet.cardHolder || '');
    setIsEditModalOpen(true);
  };

  const handleSaveEditWallet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWallet || !editName.trim()) return;

    const balanceNum = parseNumberInput(editBalance);
    const finalBal =
      editingWallet.type === WalletType.CREDIT
        ? creditWalletSignedBalance(balanceNum, editCreditBalanceMode)
        : editBalance.trim().startsWith('-')
        ? -balanceNum
        : balanceNum;
    const displayedBalance = editingWallet.type === WalletType.CREDIT ? Math.abs(editingWallet.balance) : editingWallet.balance;
    const originalCreditMode = editingWallet.balance > 0 ? 'credit' : 'debt';
    const modeChanged = editingWallet.type === WalletType.CREDIT && editCreditBalanceMode !== originalCreditMode;
    const balanceChanged = (editBalance !== balanceInput(displayedBalance) || modeChanged) && finalBal !== editingWallet.balance;
    const effectiveEditBankId = getBankBranding(editBankId, editName.trim()).id;
    const bankChanged = effectiveEditBankId !== (getWalletBranding(editingWallet)?.id || 'OTHER');
    const limitNum =
      editingWallet.type === WalletType.CREDIT && editCreditLimit !== '' ? parseNumberInput(editCreditLimit) : undefined;
    const stmtDayNum =
      editingWallet.type === WalletType.CREDIT && editStatementDay ? Number(editStatementDay) : undefined;
    const dueDayNum =
      editingWallet.type === WalletType.CREDIT && editDueDay ? Number(editDueDay) : undefined;

    updateWallet(editingWallet.id, {
      name: editName.trim(),
      owner: editOwner,
      ...(balanceChanged ? { balance: finalBal } : {}),
      creditLimit: limitNum,
      statementDay: stmtDayNum,
      dueDay: dueDayNum,
      color: editColor,
      ...(bankChanged ? { bankId: effectiveEditBankId } : {}),
      accountNumber:
        editingWallet.type === WalletType.CASH || editingWallet.type === WalletType.SAVINGS
          ? undefined
          : editAccountNumber.trim() || undefined,
      cardHolder:
        editingWallet.type === WalletType.CASH || editingWallet.type === WalletType.SAVINGS
          ? undefined
          : editCardHolder.trim() || undefined,
    });

    setIsEditModalOpen(false);
    setEditingWallet(null);
  };

  function handleDeleteWallet(wallet: Wallet) {
    setDeleteError('');
    setDeletingWallet(wallet);
  }

  const totalAssets = visibleWallets.reduce((sum, wallet) => sum + walletAssetValue(wallet), 0);

  const totalCreditDebt = visibleWallets
    .filter((w) => w.type === WalletType.CREDIT && !w.isArchived && w.balance < 0)
    .reduce((sum, w) => sum + Math.abs(w.balance), 0);

  const netWorth = totalAssets - totalCreditDebt;

  const limits = totalCreditCapacity(visibleWallets);
  const recommended = getBestCreditCardForToday(visibleWallets, undefined, transactions);
  return (
    <div className="space-y-4">
      {/* 1. Header Tổng Tài Sản Ròng (Solid Flat) */}
      <div className="flat-card rounded-2xl p-5 sm:p-6 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span className="text-xs sm:text-sm font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            Tài Sản Ròng Gia Đình
          </span>
          <div className={`grid w-full gap-1.5 sm:w-auto sm:gap-2 ${onOpenWithdrawCashModal ? 'grid-cols-3' : 'grid-cols-2'}`}>
            {onOpenWithdrawCashModal && (
              <button
                type="button"
                onClick={onOpenWithdrawCashModal}
                className="min-h-12 min-w-0 flex items-center justify-center gap-1 px-2 py-2 rounded-xl leading-tight sm:gap-2 sm:px-3 bg-amber-500 hover:bg-amber-600 text-white text-xs sm:text-sm font-extrabold transition-all active:scale-95 cursor-pointer shadow-xs whitespace-nowrap"
              >
                <Banknote className="w-4 h-4 shrink-0" />
                <span className="sm:hidden">Rút tiền</span>
                <span className="hidden sm:inline">Rút Tiền Mặt</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenTransferModal()}
              className="min-h-12 min-w-0 flex items-center justify-center gap-1 px-2 py-2 rounded-xl leading-tight sm:gap-2 sm:px-3 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs sm:text-sm font-bold border border-slate-300 dark:border-slate-700 transition-all active:scale-95 cursor-pointer whitespace-nowrap"
            >
              <ArrowRightLeft className="w-4 h-4 shrink-0" />
              <span className="sm:hidden">Chuyển</span>
              <span className="hidden sm:inline">Chuyển Tiền</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setType(WalletType.CHECKING);
                setOwner(defaultOwner);
                setName('');
                setInitialBalance('');
                setAccountNumber('');
                setCardHolder('');
                setBankId('OTHER');
                setIsAddModalOpen(true);
              }}
              className="min-h-12 min-w-0 flex items-center justify-center gap-1 px-2 py-2 rounded-xl leading-tight sm:gap-2 sm:px-3 bg-primary-600 hover:bg-primary-700 text-white text-xs sm:text-sm font-extrabold transition-all active:scale-95 cursor-pointer shadow-xs whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span className="sm:hidden">Thêm ví</span>
              <span className="hidden sm:inline">Thêm Thẻ / Ví</span>
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-col sm:flex-row sm:items-baseline sm:space-x-4">
          <div className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
            {formatVND(netWorth)}
          </div>
          <div className="flex items-center space-x-3 text-xs sm:text-sm font-medium mt-2 sm:mt-0 text-slate-600 dark:text-slate-400">
            <span>
              Tổng tài sản: <strong className="text-primary-600 dark:text-primary-400 font-semibold">{formatVND(totalAssets)}</strong>
            </span>
            <span>•</span>
            <span>
              Tổng nợ thẻ: <strong className="text-rose-600 dark:text-rose-400 font-semibold">{formatVND(totalCreditDebt)}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Quỹ tiết kiệm chung: số tiền khái niệm, chỉ đổi bằng giao dịch nạp/rút (xem thẻ). */}
      <CommonSavingsFundCard />

      {/* 2. Filter Tabs (Flat Solid) */}
      <div className="flex min-w-0 max-w-full items-center gap-2 overflow-x-auto overscroll-x-contain pb-1 no-scrollbar">
        <button
          type="button"
          onClick={() => setFilterType('ALL')}
          aria-pressed={filterType === 'ALL'}
          className={`shrink-0 min-h-11 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer active:scale-95 border ${
            filterType === 'ALL'
              ? 'bg-primary-600 text-white border-primary-600 shadow-xs'
              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
          }`}
        >
          Tất cả ({visibleWallets.length + additionalCreditCount})
        </button>
        <button
          type="button"
          onClick={() => setFilterType('CHECKING')}
          aria-pressed={filterType === 'CHECKING'}
          className={`shrink-0 min-h-11 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer active:scale-95 border ${
            filterType === 'CHECKING'
              ? 'bg-primary-600 text-white border-primary-600 shadow-xs'
              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
          }`}
        >
          🏦 TK Ngân Hàng
        </button>
        <button
          type="button"
          onClick={() => setFilterType('CREDIT')}
          aria-pressed={filterType === 'CREDIT'}
          className={`shrink-0 min-h-11 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer active:scale-95 border ${
            filterType === 'CREDIT'
              ? 'bg-primary-600 text-white border-primary-600 shadow-xs'
              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
          }`}
        >
          💳 Thẻ Tín Dụng
        </button>
        <button
          type="button"
          onClick={() => setFilterType('CASH_SAVINGS')}
          aria-pressed={filterType === 'CASH_SAVINGS'}
          className={`shrink-0 min-h-11 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer active:scale-95 border ${
            filterType === 'CASH_SAVINGS'
              ? 'bg-primary-600 text-white border-primary-600 shadow-xs'
              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
          }`}
        >
          💵 Tiền Mặt & Tiết Kiệm
        </button>
      </div>

      {limits.limit > 0 && <p className="text-sm text-slate-600 dark:text-slate-300">Tổng hạn mức thẻ: <span title={formatVND(limits.limit)}>{formatCompactVND(limits.limit)}</span> · Khả dụng: <span title={formatVND(limits.available)}>{formatCompactVND(limits.available)}</span></p>}
      {recommended && (filterType === 'ALL' || filterType === WalletType.CREDIT) &&
        <button type="button" onClick={() => onSelectWalletForDetail?.(recommended.bestCard)}
          className="w-full rounded-xl border border-primary-200 bg-primary-50 p-3 text-left text-sm dark:border-primary-800 dark:bg-primary-950">
          <strong>{recommended.bestCard.name}</strong> · Miễn lãi tới {recommended.daysFree} ngày
          <span className="mt-1 block text-xs">{recommended.reason}</span>
        </button>}
      {/* 3. Wallets Card Grid (Solid Monochrome Cards) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredWallets.map((wallet) => {
          const isCredit = wallet.type === WalletType.CREDIT;
          const isChecking = wallet.type === WalletType.CHECKING;
          const isCash = wallet.type === WalletType.CASH;
          const isSavings = wallet.type === WalletType.SAVINGS;
          const cycle = isCredit ? calculateCreditCardCycle(wallet, undefined, visibleWallets) : null;
          const capacity = isCredit ? creditCapacity(wallet, visibleWallets) : null;
          // Thẻ chưa cấu hình ngày chốt/trả (cycle null) vẫn hiện hạn mức từ capacity.
          const limit = cycle?.creditLimit ?? capacity?.limit ?? 0;
          const available = cycle?.availableLimit ?? capacity?.available ?? 0;
          const holderName = walletHolderName(wallet.cardHolder, wallet.owner, members);
          const bankBrand = getWalletBranding(wallet);
          const isLightBankCard = Boolean(bankBrand);

          // Luminous Glassmorphic Palettes for each card type
          let glassBg = 'linear-gradient(135deg, rgba(37, 99, 235, 0.82) 0%, rgba(59, 130, 246, 0.68) 50%, rgba(29, 78, 216, 0.82) 100%)';
          let borderGlass = 'rgba(147, 197, 253, 0.35)';
          let shadowGlass = '0 20px 40px -10px rgba(37, 99, 235, 0.35)';

          if (isCredit) {
            glassBg = 'linear-gradient(135deg, rgba(124, 58, 237, 0.86) 0%, rgba(147, 51, 234, 0.7) 50%, rgba(76, 29, 149, 0.88) 100%)';
            borderGlass = 'rgba(221, 214, 254, 0.4)';
            shadowGlass = '0 20px 40px -10px rgba(124, 58, 237, 0.4)';
          } else if (isCash) {
            glassBg = 'linear-gradient(135deg, rgba(217, 119, 6, 0.84) 0%, rgba(245, 158, 11, 0.68) 50%, rgba(146, 64, 14, 0.84) 100%)';
            borderGlass = 'rgba(253, 230, 138, 0.35)';
            shadowGlass = '0 20px 40px -10px rgba(217, 119, 6, 0.35)';
          } else if (isSavings) {
            glassBg = 'linear-gradient(135deg, rgba(15, 118, 110, 0.86) 0%, rgba(20, 184, 166, 0.68) 50%, rgba(19, 78, 74, 0.88) 100%)';
            borderGlass = 'rgba(153, 246, 228, 0.38)';
            shadowGlass = '0 20px 40px -10px rgba(15, 118, 110, 0.38)';
          }

          if (isLightBankCard) {
            glassBg = '#ffffff';
            borderGlass = '#e2e8f0';
            shadowGlass = '0 16px 30px -18px rgba(15, 23, 42, 0.3)';
          }

          return (
            <article
              key={wallet.id}
              aria-label={wallet.name}
              className={`relative isolate flex min-w-0 min-h-[200px] flex-col justify-between overflow-hidden rounded-3xl p-4 transition-transform hover:-translate-y-0.5 sm:p-6 ${isLightBankCard ? 'text-slate-900' : 'text-white'}`}
              style={{
                background: glassBg,
                border: '1px solid ' + borderGlass,
                boxShadow: shadowGlass + ', inset 0 1px 1.5px rgba(255, 255, 255, 0.4)',
              }}
            >
              {onSelectWalletForDetail && (
                <button type="button" aria-label={`Xem chi tiết ${wallet.name}`}
                  onClick={() => onSelectWalletForDetail(wallet)}
                  className="absolute inset-0 z-10 rounded-3xl focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-primary-500" />
              )}
              <div>
                {/* Card Top: Badge & Actions */}
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-lg uppercase tracking-wide flex items-center space-x-1 ${isLightBankCard ? 'bg-slate-100 text-slate-600' : 'bg-black/25'}`}>
                      {isChecking && (
                        <>
                          <Landmark className="w-3.5 h-3.5" />
                          <span>TK Ngân Hàng</span>
                        </>
                      )}
                      {isCredit && (
                        <>
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>Thẻ Tín Dụng</span>
                        </>
                      )}
                      {isCash && (
                        <>
                          <Banknote className="w-3.5 h-3.5" />
                          <span>Ví Tiền Mặt</span>
                        </>
                      )}
                      {isSavings && (
                        <>
                          <PiggyBank className="w-3.5 h-3.5" />
                          <span>TK Tiết Kiệm / Siêu Lãi</span>
                        </>
                      )}
                    </span>
                  </div>

                  <div className="relative z-20 flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenEditModal(wallet)}
                      className={`w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl transition-all flex items-center justify-center cursor-pointer active:scale-95 ${isLightBankCard ? 'bg-slate-100 hover:bg-slate-200 text-slate-700' : 'bg-white/20 hover:bg-white/30 text-white'}`}
                      title="Chỉnh sửa ví"
                      aria-label={`Chỉnh sửa ${wallet.name}`}
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteWallet(wallet)}
                      className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl bg-rose-600/75 hover:bg-rose-600 text-white transition-all flex items-center justify-center cursor-pointer active:scale-95"
                      title="Xóa ví"
                      aria-label={`Xóa ${wallet.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Dấu nhận diện ngân hàng và chip thẻ */}
                <div className="my-3 flex min-h-8 items-center justify-between gap-3">
                  {isCredit ? (
                    <div className="w-10 h-7 rounded-md bg-amber-300 border border-amber-500/60 flex items-center justify-center shadow-xs">
                      <div className="w-6 h-4 border border-amber-700/40 rounded-xs" />
                    </div>
                  ) : (
                    <span />
                  )}
                  {bankBrand && <BankLogo brand={bankBrand} />}
                </div>

                {/* Card Name, Cardholder & Account Number */}
                <div className="space-y-1">
                  <h4 className="break-words text-xl font-semibold tracking-tight">{wallet.name}</h4>
                  <p className={`break-words text-xs font-medium ${isLightBankCard ? 'text-slate-600' : 'text-white/90'}`}>{holderName}</p>

                  {/* Account / Card Number (Ẩn ở Ví tiền mặt & Tiết kiệm) */}
                  {isCredit && (
                    <p className="text-sm font-mono tracking-widest opacity-95 font-medium">
                      {wallet.accountNumber
                        ? `Thẻ: •••• •••• •••• ${wallet.accountNumber.slice(-4)}`
                        : 'Chưa cài 4 số cuối thẻ'}
                    </p>
                  )}
                  {isChecking && (
                    <p className="text-sm font-mono tracking-widest opacity-95 font-medium">
                      {wallet.accountNumber
                        ? `STK: •••• ${wallet.accountNumber.slice(-4)}`
                        : 'Chưa cài số tài khoản'}
                    </p>
                  )}
                  {isCash && (
                    <p className="text-xs opacity-85 font-semibold">Tiền mặt chi tiêu hàng ngày</p>
                  )}
                  {isSavings && (
                    <p className="text-xs opacity-85 font-semibold">Tài khoản tiết kiệm / lãi ngày</p>
                  )}
                </div>
              </div>

              {/* Balance & Actions Section */}
              <div>
                <div className={`mt-3 pt-3 border-t flex flex-wrap items-end justify-between gap-2 ${isLightBankCard ? 'border-slate-200' : 'border-white/20'}`}>
                  <div>
                    <span className="text-xs opacity-85 uppercase font-semibold block">
                      {isCredit
                        ? 'Dư nợ hiện tại:'
                        : isCash
                        ? 'Tiền mặt hiện có:'
                        : isSavings
                        ? 'Số dư tài khoản:'
                        : 'Số dư khả dụng:'}
                    </span>
                    <div className="text-2xl sm:text-3xl font-semibold tracking-tight mt-0.5">
                      {isCredit ? formatVND(Math.max(0, -wallet.balance)) : formatVND(wallet.balance)}
                    </div>
                    {isCredit && wallet.balance > 0 && <p className="mt-1 text-sm font-semibold">Số dư có {formatVND(wallet.balance)}</p>}
                  </div>

                  {isCredit ? (
                    <button
                      type="button"
                      onClick={() => onOpenTransferModal(undefined, wallet.id)}
                      className="relative z-20 min-h-11 px-4 py-2 rounded-xl bg-white text-slate-900 hover:bg-slate-100 text-sm font-semibold transition-all active:scale-95 flex items-center space-x-1.5 cursor-pointer shadow-xs"
                    >
                      <ArrowRightLeft className="w-4 h-4 text-slate-900" />
                      <span>Trả nợ thẻ</span>
                    </button>
                  ) : null}
                </div>

                {(isChecking || isCash) && (
                  <button type="button" onClick={() => setReconcileWallet(wallet.id)}
                    className="relative z-20 mt-3 min-h-11 rounded-xl border border-current px-3 py-2 text-sm font-semibold">
                    ⚡ Khớp số dư
                  </button>
                )}
                {isCredit && <div className="mt-3"><CreditProgressView wallet={wallet} compact /></div>}
                {/* Credit Card Statement Info Footer */}
                {isCredit && (
                  <div
                    className={`mt-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between p-2.5 rounded-xl font-medium gap-1 ${
                      isLightBankCard
                        ? 'border border-slate-300 bg-transparent text-slate-700'
                        : 'bg-black/35'
                    }`}
                  >
                    <span>
                      {capacity?.group ? 'Hạn mức chung' : 'Hạn mức'}: {limit > 0 ? <><strong title={formatVND(limit)}>{formatCompactVND(limit)}</strong> (Còn:{' '}
                      <strong title={formatVND(available)} className={isLightBankCard ? 'text-emerald-600' : 'text-emerald-300'}>
                        {formatCompactVND(available)}
                      </strong>
                      )</> : 'Chưa nhập hạn mức'}
                    </span>
                    <span className={`font-semibold ${isLightBankCard ? 'text-amber-600' : 'text-amber-300'}`}>
                      {!cycle ? 'Chưa cấu hình ngày chốt/trả' : cycle.hasAmountOwed ? `Hạn trả ngày ${cycle.dueDay} (${dueCountdownLabel(cycle.daysUntilDue)})` : 'Không có khoản phải trả'}
                    </span>
                  </div>
                )}
              </div>
            </article>
          );
        })}
        {(filterType === 'ALL' || filterType === WalletType.CREDIT) && additionalCards}
      </div>
      {profileControls}
      {reconcileWallet && <BalanceReconciliationDialog walletId={reconcileWallet} onClose={() => setReconcileWallet(undefined)} />}

      {/* 4. Modal Thêm Ví / Thẻ Mới (Flat White) */}
      {isAddModalOpen && (
        <WalletDialog title="Thêm Ví / Thẻ Ngân Hàng Mới" onClose={() => { setIsAddModalOpen(false); setCreateError(''); }}>
            <form onSubmit={handleCreateWallet} className="mt-4 space-y-4">
              {/* Loại ví & Chủ sở hữu */}
              <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                <div className="min-w-0">
                  <label htmlFor="new-wallet-type" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Loại ví / thẻ *
                  </label>
                  <select
                    id="new-wallet-type"
                    value={type}
                    onChange={(e) => { setType(e.target.value as WalletType); setCreateError(''); }}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                  >
                    <option value={WalletType.CHECKING}>🏦 TK / Thẻ Ngân hàng</option>
                    <option value={WalletType.CREDIT}>💳 Thẻ Tín Dụng</option>
                    <option value={WalletType.CASH}>💵 Ví Tiền Mặt</option>
                    <option value={WalletType.SAVINGS}>🏦 Tài khoản tiết kiệm / Siêu lãi</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="new-wallet-owner" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Chủ sở hữu *
                  </label>
                  <select
                    id="new-wallet-owner"
                    title={members.find(member => member.id === owner)?.name}
                    value={owner}
                    onChange={(e) => setOwner(e.target.value)}
                    className="w-full min-w-0 max-w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                  >
                     {!members.some(member => member.id === owner) && <option value={owner}>{memberDisplayName(members, owner)}</option>}
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.avatar || '👤'} {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {type === WalletType.SAVINGS && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                  Chỉ dùng cho tài khoản ngân hàng có số dư riêng (như TK Siêu lãi ngày MB). <strong>Không tạo ví cho Quỹ tiết kiệm chung</strong> — tiền quỹ nằm lẫn trong tài khoản nên hãy dùng nút Nạp/Rút ở thẻ Quỹ tiết kiệm chung để tránh tính trùng tài sản.
                </p>
              )}

              {(type === WalletType.CHECKING || type === WalletType.CREDIT) && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Ngân hàng *
                  </label>
                  <select
                    value={bankId}
                    onChange={(e) => setBankId(e.target.value as BankId)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                  >
                    {BANK_OPTIONS.map((bank) => (
                      <option key={bank.id} value={bank.id}>
                        {bank.name}
                      </option>
                    ))}
                  </select>
                  {bankId !== 'OTHER' ? (
                    <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                      Thẻ sẽ tự dùng màu và dấu nhận diện của {getBankBranding(bankId).name}.
                    </p>
                  ) : (
                    <p className="mt-1.5 text-xs text-amber-600 dark:text-amber-400">
                      Chưa chọn ngân hàng — thư ngân hàng sẽ không tự khớp được với thẻ này. Chọn ngân hàng hoặc ghi tên ngân hàng vào tên thẻ.
                    </p>
                  )}
                </div>
              )}

              {/* Tên ví */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Tên ví / Tên thẻ *
                </label>
                <input
                  type="text"
                  required
                  placeholder={
                    type === WalletType.CREDIT
                      ? 'VD: Thẻ Tín Dụng MB (Nam)'
                      : type === WalletType.CHECKING
                      ? 'VD: Tài khoản MB (Nam)'
                      : type === WalletType.CASH
                      ? 'VD: Ví Tiền Mặt'
                      : 'VD: TK Siêu lãi ngày MB'
                  }
                  value={name}
                  onChange={(e) => { setName(e.target.value); setCreateError(''); }}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                />
              </div>

              {/* Thông tin số tài khoản / thẻ */}
              {type !== WalletType.CASH && type !== WalletType.SAVINGS && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      {type === WalletType.CREDIT
                        ? '4 số cuối in trên mặt thẻ *'
                        : 'Số tài khoản (STK) *'}
                    </label>
                    <input
                      type="text"
                      placeholder={type === WalletType.CREDIT ? 'VD: 2831' : 'VD: 2668'}
                      value={accountNumber}
                      onChange={(e) => setAccountNumber(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono font-bold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      {type === WalletType.CREDIT ? 'Họ tên in trên thẻ' : 'Tên chủ tài khoản'}
                    </label>
                    <input
                      type="text"
                      placeholder="VD: NGUYỄN THÀNH NAM"
                      value={cardHolder}
                      onChange={(e) => setCardHolder(e.target.value.toUpperCase())}
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold uppercase"
                    />
                  </div>
                </div>
              )}

              {/* Cấu hình Thẻ Tín Dụng */}
              {type === WalletType.CREDIT ? (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-3">
                  <span className="text-xs font-black text-primary-700 dark:text-primary-300 uppercase tracking-wide">
                    💳 Cấu hình Thẻ Tín Dụng
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Hạn mức thẻ (VND) *
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="VD: 50.000.000"
                        value={creditLimit}
                        onChange={(e) => setCreditLimit(formatNumberInputWithDots(e.target.value))}
                        className="w-full min-h-[44px] px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Dư nợ hiện tại (VND)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="0 nếu chưa nợ"
                        value={initialBalance}
                        onChange={(e) => setInitialBalance(formatNumberInputWithDots(e.target.value))}
                        className="w-full min-h-[44px] px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Ngày chốt sao kê (1-31)
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="31"
                        value={statementDay}
                        onChange={(e) => setStatementDay(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-1.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Ngày đến hạn trả (1-31)
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="31"
                        value={dueDay}
                        onChange={(e) => setDueDay(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-1.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {type === WalletType.CASH
                      ? 'Số dư tiền mặt ban đầu (VND)'
                      : type === WalletType.SAVINGS
                      ? 'Số dư tài khoản ban đầu (VND)'
                      : 'Số dư khả dụng ban đầu (VND)'}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="VD: 10.000.000"
                    value={initialBalance}
                    onChange={(e) => setInitialBalance(formatNumberInputWithDots(e.target.value))}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                  />
                </div>
              )}

              {/* Màu sắc chỉ áp dụng cho ví không thuộc ngân hàng */}
              {(type === WalletType.CASH || type === WalletType.SAVINGS) && <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                  Màu sắc thẻ (Đơn sắc)
                </label>
                <div className="flex items-center space-x-2.5 overflow-x-auto py-1">
                  {['#1e3a8a', '#2563eb', '#059669', '#0e7490', '#d97706', '#dc2626', '#7c3aed', '#1e293b'].map(
                    (c) => (
                      <button
                        key={c}
                        type="button"
                        aria-label={`Chọn màu ${c}`}
                        onClick={() => setColor(c)}
                        className={`w-10 h-10 shrink-0 rounded-lg transition-transform cursor-pointer flex items-center justify-center ${
                          color === c ? 'scale-110 ring-2 ring-primary-500 ring-offset-2' : 'hover:scale-105'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    )
                  )}
                </div>
              </div>}

              {createError && <p role="alert" className="text-sm font-semibold text-rose-600 dark:text-rose-400">{createError}</p>}

              {/* Submit Buttons */}
              <div className="flex space-x-3 pt-3">
                <button
                  type="button"
                  onClick={() => { setIsAddModalOpen(false); setCreateError(''); }}
                  className="flex-1 min-h-[46px] py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm font-bold hover:bg-slate-300 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[46px] py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-sm font-extrabold shadow-xs active:scale-95 transition-all cursor-pointer"
                >
                  Tạo Ví Ngay
                </button>
              </div>
            </form>
        </WalletDialog>
      )}

      {/* 5. Modal Sửa Ví / Thẻ (Flat White) */}
      {isEditModalOpen && editingWallet && (
        <WalletDialog title="Chỉnh Sửa Thông Tin Ví / Thẻ" onClose={() => setIsEditModalOpen(false)}>
            <form onSubmit={handleSaveEditWallet} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Tên ví / Tên thẻ *
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                />
              </div>

              <div>
                <label htmlFor="edit-wallet-owner" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Chủ sở hữu
                </label>
                <select
                  id="edit-wallet-owner"
                    title={members.find(member => member.id === editOwner)?.name}
                    value={editOwner}
                  onChange={(e) => setEditOwner(e.target.value)}
                  className="w-full min-w-0 max-w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                >
                   {!members.some(member => member.id === editOwner) && <option value={editOwner}>{memberDisplayName(members, editOwner)}</option>}
                    {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.avatar || '👤'} {m.name}
                    </option>
                  ))}
                </select>
              </div>

              {(editingWallet.type === WalletType.CHECKING || editingWallet.type === WalletType.CREDIT) && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Ngân hàng
                  </label>
                  <select
                    value={editBankId}
                    onChange={(e) => setEditBankId(e.target.value as BankId)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                  >
                    {BANK_OPTIONS.map((bank) => (
                      <option key={bank.id} value={bank.id}>
                        {bank.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {editingWallet.type !== WalletType.CASH && editingWallet.type !== WalletType.SAVINGS && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      {editingWallet.type === WalletType.CREDIT
                        ? '4 số cuối in trên mặt thẻ'
                        : 'Số tài khoản (STK)'}
                    </label>
                    <input
                      type="text"
                      placeholder={editingWallet.type === WalletType.CREDIT ? 'VD: 2831' : 'VD: 2668'}
                      value={editAccountNumber}
                      onChange={(e) => setEditAccountNumber(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono font-bold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      {editingWallet.type === WalletType.CREDIT
                        ? 'Họ tên in trên thẻ'
                        : 'Tên chủ tài khoản'}
                    </label>
                    <input
                      type="text"
                      placeholder="VD: NGUYỄN THÀNH NAM"
                      value={editCardHolder}
                      onChange={(e) => setEditCardHolder(e.target.value.toUpperCase())}
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold uppercase"
                    />
                  </div>
                </div>
              )}

              {editingWallet.type === WalletType.CREDIT ? (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-3">
                  <span className="text-xs font-black text-primary-700 dark:text-primary-300 uppercase tracking-wide">
                    💳 Cấu hình Thẻ Tín Dụng
                  </span>
                  <div className="space-y-1.5">
                    <span className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                      Trạng thái số dư thẻ
                    </span>
                    <div role="group" aria-label="Trạng thái số dư thẻ" className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        aria-pressed={editCreditBalanceMode === 'debt'}
                        onClick={() => setEditCreditBalanceMode('debt')}
                        className={`min-h-11 rounded-xl px-3 py-2 text-xs font-bold border transition-all cursor-pointer ${
                          editCreditBalanceMode === 'debt'
                            ? 'border-rose-500 bg-rose-50 text-rose-700 dark:border-rose-400 dark:bg-rose-950/60 dark:text-rose-200'
                            : 'border-slate-300 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        Đang nợ thẻ
                      </button>
                      <button
                        type="button"
                        aria-pressed={editCreditBalanceMode === 'credit'}
                        onClick={() => setEditCreditBalanceMode('credit')}
                        className={`min-h-11 rounded-xl px-3 py-2 text-xs font-bold border transition-all cursor-pointer ${
                          editCreditBalanceMode === 'credit'
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-700 dark:border-emerald-400 dark:bg-emerald-950/60 dark:text-emerald-200'
                            : 'border-slate-300 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        Số dư có (trả thừa)
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Hạn mức thẻ (VND)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="VD: 50.000.000"
                        value={editCreditLimit}
                        onChange={(e) => setEditCreditLimit(formatNumberInputWithDots(e.target.value))}
                        className="w-full min-h-[44px] px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        {editCreditBalanceMode === 'credit' ? 'Số dư có / trả thừa (VND)' : 'Dư nợ hiện tại (VND)'}
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="0"
                        value={editBalance}
                        onChange={(e) => setEditBalance(formatNumberInputWithDots(e.target.value))}
                        className="w-full min-h-[44px] px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Ngày chốt sao kê (1-31)
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="31"
                        value={editStatementDay}
                        onChange={(e) => setEditStatementDay(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-1.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Ngày đến hạn trả (1-31)
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="31"
                        value={editDueDay}
                        onChange={(e) => setEditDueDay(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-1.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {editingWallet.type === WalletType.CASH
                      ? 'Số dư tiền mặt hiện tại (VND)'
                      : editingWallet.type === WalletType.SAVINGS
                      ? 'Số dư tài khoản hiện tại (VND)'
                      : 'Số dư khả dụng hiện tại (VND)'}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="0"
                    value={editBalance}
                    onChange={(e) => setEditBalance(balanceInput(e.target.value))}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                  />
                </div>
              )}

              {/* Submit Buttons */}
              <div className="flex flex-wrap gap-2 pt-3">
                <button type="button" onClick={() => handleDeleteWallet(editingWallet)}
                  className="min-h-11 rounded-xl border border-slate-300 dark:border-slate-700 px-3 text-sm font-semibold text-rose-700 dark:text-rose-300 cursor-pointer">Xóa ví</button>
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="flex-1 min-h-[46px] py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm font-bold hover:bg-slate-300 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[46px] py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-sm font-extrabold shadow-xs active:scale-95 transition-all cursor-pointer"
                >
                  Lưu Thay Đổi
                </button>
              </div>
            </form>
        </WalletDialog>
      )}
      {deletingWallet && (() => {
        const usedBy = transactions.filter(tx => tx.walletId === deletingWallet.id || tx.toWalletId === deletingWallet.id).length;
        return (
          <WalletDialog title="Xóa ví" onClose={() => setDeletingWallet(undefined)} placement="center" maxWidthClass="max-w-sm">
            <div className="mt-4 space-y-4">
              <p className="break-words font-semibold">{deletingWallet.name}</p>
              <p className="text-sm">
                {usedBy > 0
                  ? `Ví đang có ${usedBy} giao dịch — các giao dịch này sẽ bị xóa cùng ví. Số dư các ví đối ứng sẽ được tính lại.`
                  : 'Ví chưa có giao dịch nào.'}
              </p>
              {deleteError && <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">{deleteError}</p>}
              <div className="flex justify-end gap-2">
                <button type="button" className="min-h-11 rounded-xl border border-slate-300 dark:border-slate-700 px-4 cursor-pointer" onClick={() => setDeletingWallet(undefined)}>Hủy</button>
                <button type="button" className="min-h-11 rounded-xl bg-rose-700 px-4 font-semibold text-white cursor-pointer" onClick={() => {
                  try {
                    deleteWallet(deletingWallet.id);
                    setDeletingWallet(undefined);
                    setIsEditModalOpen(false);
                  } catch (error) { setDeleteError(error instanceof Error ? error.message : 'Chưa xóa được ví.'); }
                }}>{usedBy > 0 ? 'Xóa ví và giao dịch' : 'Xóa ví'}</button>
              </div>
            </div>
          </WalletDialog>
        );
      })()}
    </div>
  );
};

