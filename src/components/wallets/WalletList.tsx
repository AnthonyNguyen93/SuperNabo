'use client';

import React, { useState } from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { Member, Wallet, WalletType } from '@/types';
import { calculateCreditCardCycle, formatCompactVND, formatVND, getMemberLabel } from '@/lib/utils/formatters';
import { sortWallets } from '@/lib/sync/merger';
import {
  CreditCard,
  Landmark,
  Banknote,
  PiggyBank,
  Plus,
  ArrowRightLeft,
  Trash2,
  Edit2,
  CheckCircle2,
  X,
  Wifi,
  Sparkles,
  ShoppingBag,
  Wallet as WalletIcon,
  ShieldCheck,
} from 'lucide-react';

interface WalletListProps {
  onOpenTransferModal: (sourceWalletId?: string, targetWalletId?: string) => void;
  onOpenWithdrawCashModal?: () => void;
  onSelectWalletForDetail?: (wallet: Wallet) => void;
}

export const WalletList: React.FC<WalletListProps> = ({
  onOpenTransferModal,
  onOpenWithdrawCashModal,
  onSelectWalletForDetail,
}) => {
  const { wallets, members, addWallet, updateWallet, deleteWallet } = useFinanceStore();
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
  const [statementDay, setStatementDay] = useState('20');
  const [dueDay, setDueDay] = useState('5');
  const [color, setColor] = useState('#3b82f6');
  const [accountNumber, setAccountNumber] = useState('');
  const [cardHolder, setCardHolder] = useState('');

  // Form state chỉnh sửa ví
  const [editName, setEditName] = useState('');
  const [editOwner, setEditOwner] = useState<string>(members[0]?.id || 'HUSBAND');
  const [editBalance, setEditBalance] = useState('');
  const [editCreditLimit, setEditCreditLimit] = useState('');
  const [editStatementDay, setEditStatementDay] = useState('');
  const [editDueDay, setEditDueDay] = useState('');
  const [editColor, setEditColor] = useState('#3b82f6');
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

    const balanceNum = parseFloat(initialBalance) || 0;
    const limitNum = type === WalletType.CREDIT ? parseFloat(creditLimit) || 0 : undefined;
    const stmtDayNum = type === WalletType.CREDIT ? parseInt(statementDay, 10) || 20 : undefined;
    const dueDayNum = type === WalletType.CREDIT ? parseInt(dueDay, 10) || 5 : undefined;

    addWallet({
      name: name.trim(),
      type,
      owner,
      balance: type === WalletType.CREDIT ? -Math.abs(balanceNum) : balanceNum,
      currency: 'VND',
      color,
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

    // Reset & Close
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
    setEditBalance(
      wallet.type === WalletType.CREDIT
        ? Math.abs(wallet.balance).toString()
        : wallet.balance.toString()
    );
    setEditCreditLimit(wallet.creditLimit ? wallet.creditLimit.toString() : '50000000');
    setEditStatementDay(wallet.statementDay ? wallet.statementDay.toString() : '20');
    setEditDueDay(wallet.dueDay ? wallet.dueDay.toString() : '5');
    setEditColor(wallet.color || '#3b82f6');
    setEditAccountNumber(wallet.accountNumber || '');
    setEditCardHolder(wallet.cardHolder || '');
    setIsEditModalOpen(true);
  };

  const handleSaveEditWallet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWallet || !editName.trim()) return;

    const balanceNum = parseFloat(editBalance) || 0;
    const limitNum =
      editingWallet.type === WalletType.CREDIT ? parseFloat(editCreditLimit) || 0 : undefined;
    const stmtDayNum =
      editingWallet.type === WalletType.CREDIT ? parseInt(editStatementDay, 10) || 20 : undefined;
    const dueDayNum =
      editingWallet.type === WalletType.CREDIT ? parseInt(editDueDay, 10) || 5 : undefined;

    updateWallet(editingWallet.id, {
      name: editName.trim(),
      owner: editOwner,
      balance: editingWallet.type === WalletType.CREDIT ? -Math.abs(balanceNum) : balanceNum,
      creditLimit: limitNum,
      statementDay: stmtDayNum,
      dueDay: dueDayNum,
      color: editColor,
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

  return (
    <div className="space-y-4">
      {/* 1. Tổng Tài Sản & Dư Nợ Thẻ Header */}
      <div className="glass-card rounded-3xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 shadow-sm relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <span className="text-xs sm:text-sm font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            Tài Sản Ròng Gia Đình
          </span>
          <div className="flex items-center space-x-2">
            {onOpenWithdrawCashModal && (
              <button
                onClick={onOpenWithdrawCashModal}
                className="min-h-[40px] flex items-center space-x-1.5 px-3.5 py-2 rounded-2xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-xs sm:text-sm font-extrabold transition-all active:scale-95 cursor-pointer shadow-2xs"
              >
                <Banknote className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>Rút Tiền Mặt</span>
              </button>
            )}
            <button
              onClick={() => onOpenTransferModal()}
              className="min-h-[40px] flex items-center space-x-1.5 px-3.5 py-2 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs sm:text-sm font-bold transition-all active:scale-95 cursor-pointer"
            >
              <ArrowRightLeft className="w-4 h-4" />
              <span>Chuyển Tiền</span>
            </button>
            <button
              onClick={() => {
                setType(WalletType.CHECKING);
                setName('');
                setInitialBalance('');
                setAccountNumber('');
                setCardHolder('');
                setIsAddModalOpen(true);
              }}
              className="min-h-[40px] flex items-center space-x-1.5 px-3.5 py-2 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold shadow-md shadow-indigo-500/20 transition-all active:scale-95 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm Thẻ / Ví</span>
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-col sm:flex-row sm:items-baseline sm:space-x-4">
          <div className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight">
            {formatVND(netWorth)}
          </div>
          <div className="flex items-center space-x-3 text-xs sm:text-sm font-bold mt-2 sm:mt-0 text-slate-500 dark:text-slate-400">
            <span>
              Tổng tài sản: <strong className="text-emerald-500">{formatVND(totalAssets)}</strong>
            </span>
            <span>•</span>
            <span>
              Tổng nợ thẻ: <strong className="text-rose-500">{formatVND(totalCreditDebt)}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* 2. Filter Tabs */}
      <div className="flex items-center space-x-2 overflow-x-auto pb-1 no-scrollbar">
        <button
          onClick={() => setFilterType('ALL')}
          className={`min-h-[40px] px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer active:scale-95 ${
            filterType === 'ALL'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          Tất cả ({wallets.length})
        </button>
        <button
          onClick={() => setFilterType('CHECKING')}
          className={`min-h-[40px] px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer active:scale-95 ${
            filterType === 'CHECKING'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          🏦 Thẻ / TK Ngân Hàng
        </button>
        <button
          onClick={() => setFilterType('CREDIT')}
          className={`min-h-[40px] px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer active:scale-95 ${
            filterType === 'CREDIT'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          💳 Thẻ Tín Dụng
        </button>
        <button
          onClick={() => setFilterType('CASH_SAVINGS')}
          className={`min-h-[40px] px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer active:scale-95 ${
            filterType === 'CASH_SAVINGS'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          💵 Tiền Mặt & Tiết Kiệm
        </button>
      </div>

      {/* 3. Wallets Card Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredWallets.map((wallet) => {
          const isCredit = wallet.type === WalletType.CREDIT;
          const isChecking = wallet.type === WalletType.CHECKING;
          const isCash = wallet.type === WalletType.CASH;
          const isSavings = wallet.type === WalletType.SAVINGS;
          const cycle = isCredit ? calculateCreditCardCycle(wallet) : null;
          const memberInfo = getMemberLabel(wallet.owner, members);

          return (
            <div
              key={wallet.id}
              role="button"
              tabIndex={0}
              onClick={() => onSelectWalletForDetail && onSelectWalletForDetail(wallet)}
              className="relative overflow-hidden rounded-3xl p-5 sm:p-6 text-white shadow-lg transition-all duration-300 group hover:shadow-xl cursor-pointer active:scale-[0.99] min-h-[210px] flex flex-col justify-between"
              style={{
                background: `linear-gradient(135deg, ${wallet.color || '#3b82f6'}, #0f172a 120%)`,
              }}
            >
              {/* Metallic Shine Overlay */}
              <div className="absolute inset-0 bg-gradient-to-r from-white/10 via-transparent to-black/20 pointer-events-none" />

              {/* Watermark Icon on top right */}
              <div className="absolute top-3 right-16 opacity-10 pointer-events-none">
                {isCredit && <CreditCard className="w-24 h-24" />}
                {isChecking && <Landmark className="w-24 h-24" />}
                {isCash && <Banknote className="w-24 h-24" />}
                {isSavings && <PiggyBank className="w-24 h-24" />}
              </div>

              <div className="relative z-10">
                {/* Card Top: Owner, Badge & Actions */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-white/20 backdrop-blur-md">
                      {memberInfo.name}
                    </span>
                    <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-black/30 backdrop-blur-md uppercase tracking-wider flex items-center space-x-1">
                      {isChecking && (
                        <>
                          <Landmark className="w-3.5 h-3.5 text-blue-300" />
                          <span>TK Ngân Hàng</span>
                        </>
                      )}
                      {isCredit && (
                        <>
                          <CreditCard className="w-3.5 h-3.5 text-indigo-300" />
                          <span>Thẻ Tín Dụng</span>
                        </>
                      )}
                      {isCash && (
                        <>
                          <Banknote className="w-3.5 h-3.5 text-amber-300" />
                          <span>Ví Tiền Mặt</span>
                        </>
                      )}
                      {isSavings && (
                        <>
                          <PiggyBank className="w-3.5 h-3.5 text-teal-300" />
                          <span>Quỹ Tiết Kiệm</span>
                        </>
                      )}
                    </span>
                  </div>

                  <div className="flex items-center space-x-2">
                    {/* Nút Chỉnh Sửa Ví */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenEditModal(wallet);
                      }}
                      className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl bg-white/20 hover:bg-white/30 backdrop-blur-md text-white transition-all flex items-center justify-center cursor-pointer active:scale-95"
                      title="Chỉnh sửa ví"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>

                    {/* Nút Xóa Ví */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteWallet(wallet);
                      }}
                      className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl bg-rose-500/30 hover:bg-rose-500/60 backdrop-blur-md text-white transition-all flex items-center justify-center cursor-pointer active:scale-95"
                      title="Xóa ví"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* EMV Chip Simulation (Chỉ hiện cho Thẻ Tín Dụng) */}
                {isCredit ? (
                  <div className="my-3 w-10 h-7 rounded-md bg-gradient-to-tr from-amber-300 via-amber-200 to-amber-400 shadow-inner flex items-center justify-center opacity-90">
                    <div className="w-6 h-4 border border-amber-600/40 rounded-sm" />
                  </div>
                ) : (
                  <div className="my-2.5" />
                )}

                {/* Card Name, Cardholder & Account/Card Number */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <h4 className="text-lg font-black tracking-tight">{wallet.name}</h4>
                    {wallet.cardHolder && (
                      <span className="text-[11px] font-mono uppercase font-black px-2.5 py-0.5 rounded-lg bg-white/20 backdrop-blur-md tracking-wider border border-white/20 shadow-2xs">
                        {wallet.cardHolder}
                      </span>
                    )}
                  </div>

                  {/* Account / Card Number (ẨN HOÀN TOÀN Ở VÍ TIỀN MẶT & TIẾT KIỆM) */}
                  {isCredit && (
                    <p className="text-xs sm:text-sm font-mono tracking-widest opacity-90 font-bold">
                      {wallet.accountNumber
                        ? `Thẻ: •••• •••• •••• ${wallet.accountNumber}`
                        : 'Chưa cài 4 số cuối thẻ'}
                    </p>
                  )}
                  {isChecking && (
                    <p className="text-xs sm:text-sm font-mono tracking-widest opacity-90 font-bold">
                      {wallet.accountNumber
                        ? `STK: •••• ${wallet.accountNumber}`
                        : 'Chưa cài số tài khoản'}
                    </p>
                  )}
                  {isCash && (
                    <p className="text-xs opacity-75 font-medium">Tiền mặt chi tiêu hàng ngày</p>
                  )}
                  {isSavings && (
                    <p className="text-xs opacity-75 font-medium">Tích lũy tài sản gia đình</p>
                  )}
                </div>
              </div>

              {/* Balance & Actions Section */}
              <div className="relative z-10">
                <div className="mt-3.5 pt-3 border-t border-white/15 flex items-end justify-between">
                  <div>
                    <span className="text-[11px] opacity-80 uppercase font-semibold block">
                      {isCredit
                        ? 'Dư nợ hiện tại:'
                        : isCash
                        ? 'Tiền mặt hiện có:'
                        : isSavings
                        ? 'Tổng tiền tích lũy:'
                        : 'Số dư khả dụng:'}
                    </span>
                    <div className="text-2xl font-black tracking-tight mt-0.5">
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
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/20 hover:bg-white/30 backdrop-blur-md text-xs sm:text-sm font-bold transition-all active:scale-95 flex items-center space-x-1.5 cursor-pointer"
                    >
                      <ArrowRightLeft className="w-4 h-4" />
                      <span>Trả nợ thẻ</span>
                    </button>
                  ) : null}
                </div>

                {/* Credit Card Statement Info Footer */}
                {isCredit && cycle && (
                  <div className="mt-2.5 text-xs opacity-90 flex flex-col sm:flex-row sm:items-center justify-between bg-black/30 p-2.5 rounded-xl backdrop-blur-sm font-medium gap-1">
                    <span className="text-white/80">
                      Hạn mức: <strong>{formatCompactVND(wallet.creditLimit || 0)}</strong> (Còn lại:{' '}
                      <strong className="text-emerald-300">
                        {formatCompactVND(cycle.availableLimit)}
                      </strong>
                      )
                    </span>
                    <span className="font-bold text-amber-300">
                      Hạn trả: Ngày {cycle.dueDay} (còn {cycle.daysUntilDue} ngày)
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* 4. Modal Thêm Ví / Thẻ Mới */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800 animate-slide-up max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Thêm Ví / Thẻ Ngân Hàng Mới
              </h3>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer active:scale-95"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateWallet} className="mt-4 space-y-4">
              {/* Loại ví & Chủ sở hữu */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Loại ví / thẻ *
                  </label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as WalletType)}
                    className="w-full min-h-[42px] px-3.5 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-bold"
                  >
                    <option value={WalletType.CHECKING}>🏦 TK / Thẻ Ngân hàng</option>
                    <option value={WalletType.CREDIT}>💳 Thẻ Tín Dụng</option>
                    <option value={WalletType.CASH}>💵 Ví Tiền Mặt</option>
                    <option value={WalletType.SAVINGS}>🐷 Quỹ Tiết Kiệm</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Chủ sở hữu *
                  </label>
                  <select
                    value={owner}
                    onChange={(e) => setOwner(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-bold"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.avatar || '👤'} {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Tên ví */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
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
                  className="w-full min-h-[42px] px-3.5 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 text-slate-800 dark:text-slate-100"
                />
              </div>

              {/* Thông tin số tài khoản / thẻ (Chỉ hiển thị với CHECKING và CREDIT) */}
              {type !== WalletType.CASH && type !== WalletType.SAVINGS && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {type === WalletType.CREDIT
                        ? '4 số cuối in trên mặt thẻ *'
                        : 'Số tài khoản (STK) *'}
                    </label>
                    <input
                      type="text"
                      placeholder={type === WalletType.CREDIT ? 'VD: 2831' : 'VD: 2668'}
                      value={accountNumber}
                      onChange={(e) => setAccountNumber(e.target.value)}
                      className="w-full min-h-[42px] px-3.5 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-mono font-bold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {type === WalletType.CREDIT ? 'Họ tên in trên thẻ' : 'Tên chủ tài khoản'}
                    </label>
                    <input
                      type="text"
                      placeholder="VD: NGUYỄN THÀNH NAM"
                      value={cardHolder}
                      onChange={(e) => setCardHolder(e.target.value.toUpperCase())}
                      className="w-full min-h-[42px] px-3.5 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-bold uppercase"
                    />
                  </div>
                </div>
              )}

              {/* Cấu hình số dư / Hạn mức thẻ */}
              {type === WalletType.CREDIT ? (
                <div className="p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/50 space-y-3">
                  <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 uppercase tracking-wide">
                    💳 Cấu hình Thẻ Tín Dụng (Quẹt trước trả sau)
                  </span>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Tổng hạn mức thẻ (VND) *
                      </label>
                      <input
                        type="number"
                        placeholder="VD: 50000000"
                        value={creditLimit}
                        onChange={(e) => setCreditLimit(e.target.value)}
                        className="w-full min-h-[40px] px-3 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Dư nợ hiện tại (VND)
                      </label>
                      <input
                        type="number"
                        placeholder="0 nếu chưa nợ"
                        value={initialBalance}
                        onChange={(e) => setInitialBalance(e.target.value)}
                        className="w-full min-h-[40px] px-3 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-bold"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                        Ngày chốt sao kê (1-31)
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="31"
                        value={statementDay}
                        onChange={(e) => setStatementDay(e.target.value)}
                        className="w-full min-h-[38px] px-3 py-1 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                        Ngày đến hạn trả (1-31)
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="31"
                        value={dueDay}
                        onChange={(e) => setDueDay(e.target.value)}
                        className="w-full min-h-[38px] px-3 py-1 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-bold"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {type === WalletType.CASH
                      ? 'Số dư tiền mặt ban đầu (VND)'
                      : type === WalletType.SAVINGS
                      ? 'Số tiền tiết kiệm ban đầu (VND)'
                      : 'Số dư khả dụng ban đầu (VND)'}
                  </label>
                  <input
                    type="number"
                    placeholder="VD: 10000000"
                    value={initialBalance}
                    onChange={(e) => setInitialBalance(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-bold"
                  />
                </div>
              )}

              {/* Màu sắc thẻ */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                  Màu sắc ví / thẻ
                </label>
                <div className="flex items-center space-x-2.5 overflow-x-auto py-1">
                  {['#3b82f6', '#10b981', '#6366f1', '#a855f7', '#ee4d2d', '#f59e0b', '#06b6d4', '#0f172a'].map(
                    (c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setColor(c)}
                        className={`w-10 h-10 min-w-[40px] min-h-[40px] rounded-full transition-transform cursor-pointer flex items-center justify-center ${
                          color === c ? 'scale-115 ring-3 ring-indigo-500 ring-offset-2' : 'hover:scale-105'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    )
                  )}
                </div>
              </div>

              {/* Submit Buttons */}
              <div className="flex space-x-2.5 pt-3">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="flex-1 min-h-[44px] py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs sm:text-sm font-bold hover:bg-slate-200 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-extrabold shadow-md shadow-indigo-500/20 active:scale-95 transition-all cursor-pointer"
                >
                  Tạo Ví Ngay
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5. Modal Chỉnh Sửa Ví / Thẻ */}
      {isEditModalOpen && editingWallet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 shadow-2xl border border-slate-200 dark:border-slate-800 animate-slide-up max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                Chỉnh Sửa Thông Tin Ví / Thẻ
              </h3>
              <button
                onClick={() => setIsEditModalOpen(false)}
                className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer active:scale-95"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditWallet} className="mt-4 space-y-4">
              {/* Tên ví */}
              <div>
                <label className="block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Tên ví / Tên thẻ *
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 py-2.5 text-sm rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 text-slate-800 dark:text-slate-100"
                />
              </div>

              {/* Chủ sở hữu */}
              <div>
                <label className="block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Chủ sở hữu
                </label>
                <select
                  value={editOwner}
                  onChange={(e) => setEditOwner(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 py-2.5 text-sm rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-bold"
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.avatar || '👤'} {m.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Thông tin số tài khoản / thẻ (Ẩn ở ví tiền mặt và quỹ tiết kiệm) */}
              {editingWallet.type !== WalletType.CASH && editingWallet.type !== WalletType.SAVINGS && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {editingWallet.type === WalletType.CREDIT
                        ? '4 số cuối in trên mặt thẻ'
                        : 'Số tài khoản (STK)'}
                    </label>
                    <input
                      type="text"
                      placeholder={editingWallet.type === WalletType.CREDIT ? 'VD: 2831' : 'VD: 2668'}
                      value={editAccountNumber}
                      onChange={(e) => setEditAccountNumber(e.target.value)}
                      className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-mono font-bold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {editingWallet.type === WalletType.CREDIT
                        ? 'Họ tên in trên thẻ'
                        : 'Tên chủ tài khoản'}
                    </label>
                    <input
                      type="text"
                      placeholder="VD: NGUYỄN THÀNH NAM"
                      value={editCardHolder}
                      onChange={(e) => setEditCardHolder(e.target.value.toUpperCase())}
                      className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-bold uppercase"
                    />
                  </div>
                </div>
              )}

              {/* Thuộc tính riêng cho thẻ tín dụng */}
              {editingWallet.type === WalletType.CREDIT ? (
                <div className="p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/50 space-y-3">
                  <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300 uppercase tracking-wide">
                    💳 Cấu hình Thẻ Tín Dụng
                  </span>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Tổng hạn mức thẻ (VND)
                      </label>
                      <input
                        type="number"
                        value={editCreditLimit}
                        onChange={(e) => setEditCreditLimit(e.target.value)}
                        className="w-full min-h-[40px] px-3 py-2 text-sm rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Dư nợ hiện tại (VND)
                      </label>
                      <input
                        type="number"
                        value={editBalance}
                        onChange={(e) => setEditBalance(e.target.value)}
                        className="w-full min-h-[40px] px-3 py-2 text-sm rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-bold"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                        Ngày chốt sao kê (1-31)
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="31"
                        value={editStatementDay}
                        onChange={(e) => setEditStatementDay(e.target.value)}
                        className="w-full min-h-[40px] px-3 py-2 text-sm rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                        Ngày đến hạn trả (1-31)
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="31"
                        value={editDueDay}
                        onChange={(e) => setEditDueDay(e.target.value)}
                        className="w-full min-h-[40px] px-3 py-2 text-sm rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-bold"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {editingWallet.type === WalletType.CASH
                      ? 'Số dư tiền mặt hiện tại (VND)'
                      : editingWallet.type === WalletType.SAVINGS
                      ? 'Tổng tiền tiết kiệm hiện tại (VND)'
                      : 'Số dư khả dụng hiện tại (VND)'}
                  </label>
                  <input
                    type="number"
                    value={editBalance}
                    onChange={(e) => setEditBalance(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2.5 text-sm rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-bold"
                  />
                </div>
              )}

              {/* Màu sắc thẻ */}
              <div>
                <label className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">
                  Màu sắc thẻ
                </label>
                <div className="flex items-center space-x-2.5 overflow-x-auto py-1">
                  {['#3b82f6', '#10b981', '#6366f1', '#a855f7', '#ee4d2d', '#f59e0b', '#06b6d4', '#0f172a'].map(
                    (c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setEditColor(c)}
                        className={`w-10 h-10 min-w-[40px] min-h-[40px] rounded-full transition-transform cursor-pointer flex items-center justify-center ${
                          editColor === c ? 'scale-115 ring-3 ring-indigo-500 ring-offset-2' : 'hover:scale-105'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    )
                  )}
                </div>
              </div>

              {/* Submit Buttons */}
              <div className="flex space-x-2.5 pt-3">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="flex-1 min-h-[44px] py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs sm:text-sm font-bold hover:bg-slate-200 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-extrabold shadow-md shadow-indigo-500/20 active:scale-95 transition-all cursor-pointer"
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
