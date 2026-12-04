'use client';

import { dueCountdownLabel } from '@/lib/utils/calendar';

import React, { useState } from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { totalCreditCapacity, creditCapacity } from '@/lib/utils/creditInsights';
import { CreditProgressView } from './CreditProgressView';
import { Member, Wallet, WalletType } from '@/types';
import { getBestCreditCardForToday, calculateCreditCardCycle, formatCompactVND, formatVND, getMemberLabel, formatNumberInputWithDots, parseNumberInput } from '@/lib/utils/formatters';
import { sortWallets } from '@/lib/sync/merger';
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
  X,
} from 'lucide-react';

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
  const [filterType, setFilterType] = useState<string>('ALL');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingWallet, setEditingWallet] = useState<Wallet | null>(null);

  // Form state thêm ví mới
  const [name, setName] = useState('');
  const [type, setType] = useState<WalletType>(WalletType.CHECKING);
  const [owner, setOwner] = useState<string>(members[0]?.id || 'HUSBAND');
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
  const [editOwner, setEditOwner] = useState<string>(members[0]?.id || 'HUSBAND');
  const [editBalance, setEditBalance] = useState('');
  const [editReserve, setEditReserve] = useState('');
  const [editCreditLimit, setEditCreditLimit] = useState('');
  const [editStatementDay, setEditStatementDay] = useState('');
  const [editDueDay, setEditDueDay] = useState('');
  const [editColor, setEditColor] = useState('#2563eb');
  const [editBankId, setEditBankId] = useState<BankId>('OTHER');
  const [editAccountNumber, setEditAccountNumber] = useState('');
  const [editCardHolder, setEditCardHolder] = useState('');

  const sortedWallets = sortWallets(wallets);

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

    const balanceNum = parseNumberInput(initialBalance);
    const finalBal = type === WalletType.CREDIT ? -Math.abs(balanceNum) : balanceNum;
    const limitNum = type === WalletType.CREDIT ? parseNumberInput(creditLimit) || 50000000 : undefined;
    const stmtDayNum = type === WalletType.CREDIT ? parseInt(statementDay, 10) || 10 : undefined;
    const dueDayNum = type === WalletType.CREDIT ? parseInt(dueDay, 10) || 25 : undefined;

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
          ? bankId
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

    setName('');
    setInitialBalance('');
    setAccountNumber('');
    setCardHolder('');
    setIsAddModalOpen(false);
  };

  const handleOpenEditModal = (wallet: Wallet) => {
    setEditingWallet(wallet);
    setEditName(wallet.name);
    setEditOwner(wallet.owner ? String(wallet.owner) : members[0]?.id || 'HUSBAND');
    setEditReserve(wallet.cardPaymentReserve ? String(wallet.cardPaymentReserve) : '');
    setEditBalance(
      formatNumberInputWithDots(
        wallet.type === WalletType.CREDIT ? Math.abs(wallet.balance) : wallet.balance
      )
    );
    setEditCreditLimit(formatNumberInputWithDots(wallet.creditLimit ? wallet.creditLimit : 50000000));
    setEditStatementDay(wallet.statementDay ? wallet.statementDay.toString() : '10');
    setEditDueDay(wallet.dueDay ? wallet.dueDay.toString() : '25');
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
    const finalBal = editingWallet.type === WalletType.CREDIT ? -Math.abs(balanceNum) : balanceNum;
    const limitNum =
      editingWallet.type === WalletType.CREDIT ? parseNumberInput(editCreditLimit) || 50000000 : undefined;
    const stmtDayNum =
      editingWallet.type === WalletType.CREDIT ? parseInt(editStatementDay, 10) || 10 : undefined;
    const dueDayNum =
      editingWallet.type === WalletType.CREDIT ? parseInt(editDueDay, 10) || 25 : undefined;

    updateWallet(editingWallet.id, {
      name: editName.trim(),
      owner: editOwner,
      cardPaymentReserve: [WalletType.CASH, WalletType.CHECKING].includes(editingWallet.type)
        ? parseNumberInput(editReserve) : undefined,
      initialBalance: finalBal,
      balance: finalBal,
      creditLimit: limitNum,
      statementDay: stmtDayNum,
      dueDay: dueDayNum,
      color: editColor,
      bankId:
        editingWallet.type === WalletType.CHECKING || editingWallet.type === WalletType.CREDIT
          ? editBankId
          : undefined,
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

  const handleDeleteWallet = (wallet: Wallet) => {
    if (
      confirm(
        `Bạn có chắc chắn muốn xóa ví "${wallet.name}" không? Thao tác này sẽ xóa ví và dữ liệu liên quan.`
      )
    ) {
      deleteWallet(wallet.id);
    }
  };

  const totalAssets = wallets
    .filter((w) => w.type !== WalletType.CREDIT && !w.isArchived)
    .reduce((sum, w) => sum + w.balance, 0);

  const totalCreditDebt = wallets
    .filter((w) => w.type === WalletType.CREDIT && !w.isArchived && w.balance < 0)
    .reduce((sum, w) => sum + Math.abs(w.balance), 0);

  const netWorth = totalAssets - totalCreditDebt;

  const limits = totalCreditCapacity(wallets);
  const recommended = getBestCreditCardForToday(wallets, undefined, transactions);
  return (
    <div className="space-y-4">
      {/* 1. Header Tổng Tài Sản Ròng (Solid Flat) */}
      <div className="flat-card rounded-2xl p-5 sm:p-6 border border-white/10 dark:border-white/10 bg-white dark:bg-slate-900 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span className="text-xs sm:text-sm font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            Tài Sản Ròng Gia Đình
          </span>
          <div className="flex items-center space-x-2">
            {onOpenWithdrawCashModal && (
              <button
                onClick={onOpenWithdrawCashModal}
                className="min-h-[42px] flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs sm:text-sm font-extrabold transition-all active:scale-95 cursor-pointer shadow-xs"
              >
                <Banknote className="w-4 h-4 shrink-0" />
                <span>Rút Tiền Mặt</span>
              </button>
            )}
            <button
              onClick={() => onOpenTransferModal()}
              className="min-h-[42px] flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs sm:text-sm font-bold border border-white/10 dark:border-white/10 transition-all active:scale-95 cursor-pointer"
            >
              <ArrowRightLeft className="w-4 h-4 shrink-0" />
              <span>Chuyển Tiền</span>
            </button>
            <button
              onClick={() => {
                setType(WalletType.CHECKING);
                setName('');
                setInitialBalance('');
                setAccountNumber('');
                setCardHolder('');
                setBankId('OTHER');
                setIsAddModalOpen(true);
              }}
              className="min-h-[42px] flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-extrabold transition-all active:scale-95 cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Thêm Thẻ / Ví</span>
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-col sm:flex-row sm:items-baseline sm:space-x-4">
          <div className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
            {formatVND(netWorth)}
          </div>
          <div className="flex items-center space-x-3 text-xs sm:text-sm font-medium mt-2 sm:mt-0 text-slate-600 dark:text-slate-400">
            <span>
              Tổng tài sản: <strong className="text-emerald-600 dark:text-emerald-400 font-semibold">{formatVND(totalAssets)}</strong>
            </span>
            <span>•</span>
            <span>
              Tổng nợ thẻ: <strong className="text-rose-600 dark:text-rose-400 font-semibold">{formatVND(totalCreditDebt)}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* 2. Filter Tabs (Flat Solid) */}
      <div className="flex items-center space-x-2 overflow-x-auto pb-1 no-scrollbar">
        <button
          onClick={() => setFilterType('ALL')}
          className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer active:scale-95 border ${
            filterType === 'ALL'
              ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-white/10 dark:border-white/10 hover:bg-slate-100'
          }`}
        >
          Tất cả ({wallets.length + additionalCreditCount})
        </button>
        <button
          onClick={() => setFilterType('CHECKING')}
          className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer active:scale-95 border ${
            filterType === 'CHECKING'
              ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-white/10 dark:border-white/10 hover:bg-slate-100'
          }`}
        >
          🏦 Thẻ / TK Ngân Hàng
        </button>
        <button
          onClick={() => setFilterType('CREDIT')}
          className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer active:scale-95 border ${
            filterType === 'CREDIT'
              ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-white/10 dark:border-white/10 hover:bg-slate-100'
          }`}
        >
          💳 Thẻ Tín Dụng
        </button>
        <button
          onClick={() => setFilterType('CASH_SAVINGS')}
          className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer active:scale-95 border ${
            filterType === 'CASH_SAVINGS'
              ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-white/10 dark:border-white/10 hover:bg-slate-100'
          }`}
        >
          💵 Tiền Mặt & Tiết Kiệm
        </button>
      </div>

      {limits.limit > 0 && <p className="text-sm text-slate-600 dark:text-slate-300">Tổng hạn mức thẻ: {formatCompactVND(limits.limit)} · Khả dụng: {formatCompactVND(limits.available)}</p>}
      {recommended && (filterType === 'ALL' || filterType === WalletType.CREDIT) &&
        <button type="button" onClick={() => onSelectWalletForDetail?.(recommended.bestCard)}
          className="w-full rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-left text-sm dark:border-indigo-800 dark:bg-indigo-950">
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
          const cycle = isCredit ? calculateCreditCardCycle(wallet, undefined, wallets) : null;
          const capacity = isCredit ? creditCapacity(wallet, wallets) : null;
          const memberInfo = getMemberLabel(wallet.owner, members);
          const bankBrand = getWalletBranding(wallet);
          const isLightBankCard = Boolean(bankBrand);

          // Luminous Glassmorphic Palettes for each card type
          let glassBg = 'linear-gradient(135deg, rgba(5, 150, 105, 0.82) 0%, rgba(13, 148, 136, 0.68) 50%, rgba(15, 118, 110, 0.82) 100%)';
          let borderGlass = 'rgba(110, 231, 183, 0.35)';
          let shadowGlass = '0 20px 40px -10px rgba(5, 150, 105, 0.35)';

          if (isCredit) {
            glassBg = 'linear-gradient(135deg, rgba(79, 70, 229, 0.84) 0%, rgba(99, 102, 241, 0.68) 50%, rgba(49, 46, 129, 0.84) 100%)';
            borderGlass = 'rgba(199, 210, 254, 0.35)';
            shadowGlass = '0 20px 40px -10px rgba(79, 70, 229, 0.38)';
          } else if (isCash) {
            glassBg = 'linear-gradient(135deg, rgba(217, 119, 6, 0.84) 0%, rgba(245, 158, 11, 0.68) 50%, rgba(146, 64, 14, 0.84) 100%)';
            borderGlass = 'rgba(253, 230, 138, 0.35)';
            shadowGlass = '0 20px 40px -10px rgba(217, 119, 6, 0.35)';
          } else if (isSavings) {
            glassBg = 'linear-gradient(135deg, rgba(2, 132, 199, 0.84) 0%, rgba(14, 165, 233, 0.68) 50%, rgba(7, 89, 133, 0.84) 100%)';
            borderGlass = 'rgba(186, 230, 253, 0.35)';
            shadowGlass = '0 20px 40px -10px rgba(2, 132, 199, 0.35)';
          }

          if (isLightBankCard) {
            glassBg = '#ffffff';
            borderGlass = '#e2e8f0';
            shadowGlass = '0 16px 30px -18px rgba(15, 23, 42, 0.3)';
          }

          return (
            <div
              key={wallet.id}
              role="button"
              tabIndex={0}
              onClick={() => onSelectWalletForDetail && onSelectWalletForDetail(wallet)}
              className={`rounded-3xl p-5 sm:p-6 ${isLightBankCard ? 'text-slate-900' : 'text-white'} transition-all duration-300 hover:-translate-y-1 cursor-pointer active:scale-[0.99] min-h-[200px] flex flex-col justify-between relative overflow-hidden backdrop-blur-2xl`}
              style={{
                background: glassBg,
                border: '1px solid ' + borderGlass,
                boxShadow: shadowGlass + ', inset 0 1px 1.5px rgba(255, 255, 255, 0.4)',
              }}
            >
              <div>
                {/* Card Top: Owner, Badge & Actions */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <span className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${isLightBankCard ? 'bg-slate-100 text-slate-600' : 'bg-white/20'}`}>
                      {memberInfo.name}
                    </span>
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
                          <span>Quỹ Tiết Kiệm</span>
                        </>
                      )}
                    </span>
                  </div>

                  <div className="flex items-center space-x-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenEditModal(wallet);
                      }}
                      className={`w-9 h-9 min-w-[36px] min-h-[36px] rounded-lg transition-all flex items-center justify-center cursor-pointer active:scale-95 ${isLightBankCard ? 'bg-slate-100 hover:bg-slate-200 text-slate-700' : 'bg-white/20 hover:bg-white/30 text-white'}`}
                      title="Chỉnh sửa ví"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteWallet(wallet);
                      }}
                      className="w-9 h-9 min-w-[36px] min-h-[36px] rounded-lg bg-rose-600/60 hover:bg-rose-600 text-white transition-all flex items-center justify-center cursor-pointer active:scale-95"
                      title="Xóa ví"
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
                  <div className="flex items-center justify-between">
                    <h4 className="text-xl font-semibold tracking-tight">{wallet.name}</h4>
                    {wallet.cardHolder && (
                      <span className={`text-xs font-mono uppercase font-medium px-2 py-0.5 rounded tracking-wider ${isLightBankCard ? 'bg-slate-100 text-slate-600' : 'bg-white/20'}`}>
                        {wallet.cardHolder}
                      </span>
                    )}
                  </div>

                  {/* Account / Card Number (Ẩn ở Ví tiền mặt & Tiết kiệm) */}
                  {isCredit && (
                    <p className="text-sm font-mono tracking-widest opacity-95 font-medium">
                      {wallet.accountNumber
                        ? `Thẻ: •••• •••• •••• ${wallet.accountNumber}`
                        : 'Chưa cài 4 số cuối thẻ'}
                    </p>
                  )}
                  {isChecking && (
                    <p className="text-sm font-mono tracking-widest opacity-95 font-medium">
                      {wallet.accountNumber
                        ? `STK: •••• ${wallet.accountNumber}`
                        : 'Chưa cài số tài khoản'}
                    </p>
                  )}
                  {isCash && (
                    <p className="text-xs opacity-85 font-semibold">Tiền mặt chi tiêu hàng ngày</p>
                  )}
                  {isSavings && (
                    <p className="text-xs opacity-85 font-semibold">Tích lũy tài sản gia đình</p>
                  )}
                </div>
              </div>

              {/* Balance & Actions Section */}
              <div>
                <div className={`mt-3 pt-3 border-t flex items-end justify-between ${isLightBankCard ? 'border-slate-200' : 'border-white/20'}`}>
                  <div>
                    <span className="text-xs opacity-85 uppercase font-semibold block">
                      {isCredit
                        ? 'Dư nợ hiện tại:'
                        : isCash
                        ? 'Tiền mặt hiện có:'
                        : isSavings
                        ? 'Tổng tiền tích lũy:'
                        : 'Số dư khả dụng:'}
                    </span>
                    <div className="text-2xl sm:text-3xl font-semibold tracking-tight mt-0.5">
                      {isCredit ? formatVND(cycle?.currentDebt || 0) : formatVND(wallet.balance)}
                    </div>
                  </div>

                  {isCredit ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenTransferModal(undefined, wallet.id);
                      }}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-white text-slate-900 hover:bg-slate-100 text-sm font-semibold transition-all active:scale-95 flex items-center space-x-1.5 cursor-pointer shadow-xs"
                    >
                      <ArrowRightLeft className="w-4 h-4 text-slate-900" />
                      <span>Trả nợ thẻ</span>
                    </button>
                  ) : null}
                </div>

                {isCredit && <div className="mt-3"><CreditProgressView wallet={wallet}/></div>}
                {/* Credit Card Statement Info Footer */}
                {isCredit && cycle && (
                  <div
                    className={`mt-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between p-2.5 rounded-xl font-medium gap-1 ${
                      isLightBankCard
                        ? 'border border-slate-300 bg-transparent text-slate-700'
                        : 'bg-black/35'
                    }`}
                  >
                    <span>
                      {capacity?.group ? 'Hạn mức chung' : 'Hạn mức'}: <strong>{formatCompactVND(cycle.creditLimit)}</strong> (Còn:{' '}
                      <strong className={isLightBankCard ? 'text-emerald-600' : 'text-emerald-300'}>
                        {formatCompactVND(cycle.availableLimit)}
                      </strong>
                      )
                    </span>
                    <span className={`font-semibold ${isLightBankCard ? 'text-amber-600' : 'text-amber-300'}`}>
                      Hạn trả: Ngày {cycle.dueDay} ({dueCountdownLabel(cycle.daysUntilDue)})
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {(filterType === 'ALL' || filterType === WalletType.CREDIT) && additionalCards}
      </div>
      {profileControls}

      {/* 4. Modal Thêm Ví / Thẻ Mới (Flat White) */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-xl border border-white/10 dark:border-white/10 animate-slide-up max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-white/10 dark:border-white/10">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                Thêm Ví / Thẻ Ngân Hàng Mới
              </h3>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="w-9 h-9 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateWallet} className="mt-4 space-y-4">
              {/* Loại ví & Chủ sở hữu */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Loại ví / thẻ *
                  </label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as WalletType)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-white/10 dark:border-white/10 font-bold"
                  >
                    <option value={WalletType.CHECKING}>🏦 TK / Thẻ Ngân hàng</option>
                    <option value={WalletType.CREDIT}>💳 Thẻ Tín Dụng</option>
                    <option value={WalletType.CASH}>💵 Ví Tiền Mặt</option>
                    <option value={WalletType.SAVINGS}>🐷 Quỹ Tiết Kiệm</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Chủ sở hữu *
                  </label>
                  <select
                    value={owner}
                    onChange={(e) => setOwner(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-white/10 dark:border-white/10 font-bold"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.avatar || '👤'} {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {(type === WalletType.CHECKING || type === WalletType.CREDIT) && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Ngân hàng *
                  </label>
                  <select
                    value={bankId}
                    onChange={(e) => setBankId(e.target.value as BankId)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-white/10 dark:border-white/10 font-bold"
                  >
                    {BANK_OPTIONS.map((bank) => (
                      <option key={bank.id} value={bank.id}>
                        {bank.name}
                      </option>
                    ))}
                  </select>
                  {bankId !== 'OTHER' && (
                    <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                      Thẻ sẽ tự dùng màu và dấu nhận diện của {getBankBranding(bankId).name}.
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
                      : 'VD: Quỹ Tiết Kiệm Chung'
                  }
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-white/10 dark:border-white/10 font-bold"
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
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-white/10 dark:border-white/10 font-mono font-bold"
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
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-white/10 dark:border-white/10 font-bold uppercase"
                    />
                  </div>
                </div>
              )}

              {/* Cấu hình Thẻ Tín Dụng */}
              {type === WalletType.CREDIT ? (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 border border-white/10 dark:border-white/10 space-y-3">
                  <span className="text-xs font-black text-indigo-700 dark:text-indigo-300 uppercase tracking-wide">
                    💳 Cấu hình Thẻ Tín Dụng
                  </span>
                  <div className="grid grid-cols-2 gap-3">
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
                        className="w-full min-h-[42px] px-3 py-2 text-sm rounded-lg border border-white/10 dark:border-white/10 font-bold"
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
                        className="w-full min-h-[42px] px-3 py-2 text-sm rounded-lg border border-white/10 dark:border-white/10 font-bold"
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
                        className="w-full min-h-[40px] px-3 py-1.5 text-sm rounded-lg border border-white/10 dark:border-white/10 font-bold"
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
                        className="w-full min-h-[40px] px-3 py-1.5 text-sm rounded-lg border border-white/10 dark:border-white/10 font-bold"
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
                      ? 'Số tiền tiết kiệm ban đầu (VND)'
                      : 'Số dư khả dụng ban đầu (VND)'}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="VD: 10.000.000"
                    value={initialBalance}
                    onChange={(e) => setInitialBalance(formatNumberInputWithDots(e.target.value))}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-white/10 dark:border-white/10 font-bold"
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
                        onClick={() => setColor(c)}
                        className={`w-9 h-9 rounded-lg transition-transform cursor-pointer flex items-center justify-center ${
                          color === c ? 'scale-115 ring-2 ring-indigo-500 ring-offset-2' : 'hover:scale-105'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    )
                  )}
                </div>
              </div>}

              {/* Submit Buttons */}
              <div className="flex space-x-3 pt-3">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="flex-1 min-h-[46px] py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm font-bold hover:bg-slate-300 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[46px] py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-extrabold shadow-xs active:scale-95 transition-all cursor-pointer"
                >
                  Tạo Ví Ngay
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5. Modal Sửa Ví / Thẻ (Flat White) */}
      {isEditModalOpen && editingWallet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-xl border border-white/10 dark:border-white/10 animate-slide-up max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-white/10 dark:border-white/10">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                Chỉnh Sửa Thông Tin Ví / Thẻ
              </h3>
              <button
                onClick={() => setIsEditModalOpen(false)}
                className="w-9 h-9 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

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
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-white/10 dark:border-white/10 font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Chủ sở hữu
                </label>
                <select
                  value={editOwner}
                  onChange={(e) => setEditOwner(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-white/10 dark:border-white/10 font-bold"
                >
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
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-white/10 dark:border-white/10 font-bold"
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
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-white/10 dark:border-white/10 font-mono font-bold"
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
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-white/10 dark:border-white/10 font-bold uppercase"
                    />
                  </div>
                </div>
              )}

              {editingWallet.type === WalletType.CREDIT ? (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 border border-white/10 dark:border-white/10 space-y-3">
                  <span className="text-xs font-black text-indigo-700 dark:text-indigo-300 uppercase tracking-wide">
                    💳 Cấu hình Thẻ Tín Dụng
                  </span>
                  <div className="grid grid-cols-2 gap-3">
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
                        className="w-full min-h-[42px] px-3 py-2 text-sm rounded-lg border border-white/10 dark:border-white/10 font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Dư nợ hiện tại (VND)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="0"
                        value={editBalance}
                        onChange={(e) => setEditBalance(formatNumberInputWithDots(e.target.value))}
                        className="w-full min-h-[42px] px-3 py-2 text-sm rounded-lg border border-white/10 dark:border-white/10 font-bold"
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
                        className="w-full min-h-[40px] px-3 py-1.5 text-sm rounded-lg border border-white/10 dark:border-white/10 font-bold"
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
                        className="w-full min-h-[40px] px-3 py-1.5 text-sm rounded-lg border border-white/10 dark:border-white/10 font-bold"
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
                      ? 'Tổng tiền tiết kiệm hiện tại (VND)'
                      : 'Số dư khả dụng hiện tại (VND)'}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="0"
                    value={editBalance}
                    onChange={(e) => setEditBalance(formatNumberInputWithDots(e.target.value))}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-white/10 dark:border-white/10 font-bold"
                  />
                </div>
              )}

              {[WalletType.CASH, WalletType.CHECKING].includes(editingWallet.type) &&
                <label className="block space-y-1 text-xs font-semibold">
                  Tiền cầm hộ trả thẻ (VNĐ)
                  <input type="number" min="0" step="1" value={editReserve} onChange={event => setEditReserve(event.target.value)}
                    className="block min-h-11 w-full rounded-xl border p-2 dark:bg-slate-800"/>
                </label>}
              {/* Submit Buttons */}
              <div className="flex space-x-3 pt-3">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="flex-1 min-h-[46px] py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm font-bold hover:bg-slate-300 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[46px] py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-extrabold shadow-xs active:scale-95 transition-all cursor-pointer"
                >
                  Lưu Thay Đổi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

