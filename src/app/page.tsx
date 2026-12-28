'use client';

import { useNotebookCloud } from '@/components/settings/useNotebookCloud';
import { CreditCardWidget } from '@/components/dashboard/CreditCardWidget';
import { planPhoneDeletion } from '@/lib/utils/phoneLedger';
import type { Notebook } from '@/lib/utils/phoneNotebook';

import React, { useState, useEffect } from 'react';
import { PasscodeGate } from '@/components/navigation/PasscodeGate';
import { WalletDialog } from '@/components/wallets/WalletDialog';
import { formatVND } from '@/lib/utils/formatters';
import { monthlyCategorySpending } from '@/lib/utils/reportMetrics';
import { categoryDisplayName } from '@/lib/utils/memberPresentation';
import { Header } from '@/components/navigation/Header';
import { BottomNav, NavTab } from '@/components/navigation/BottomNav';
import { SummaryCards } from '@/components/dashboard/SummaryCards';
import { DashboardScanCard } from '@/components/dashboard/DashboardScanCard';
import { RecentTransactions } from '@/components/dashboard/RecentTransactions';
import { WalletList } from '@/components/wallets/WalletList';
import { CardDraftPreview } from '@/components/wallets/CardDraftPreview';
import { BankTriageInbox } from '@/components/dashboard/BankTriageInbox';
import { WalletDetailModal } from '@/components/wallets/WalletDetailModal';
import { MonthlyReportView } from '@/components/reports/MonthlyReportView';
import { SettingsView } from '@/components/settings/SettingsView';
import { TransactionFormModal } from '@/components/transactions/TransactionFormModal';
import { TransactionDetailModal } from '@/components/transactions/TransactionDetailModal';
import { SmartPasteModal } from '@/components/transactions/SmartPasteModal';
import { WithdrawCashModal } from '@/components/transactions/WithdrawCashModal';
import { Transaction, TransactionType, Wallet, WalletType } from '@/types';
import { RETIRED_WALLET_IDS } from '@/lib/sync/merger';
import { useFinanceStore } from '@/store/useFinanceStore';
import { setupGlobalTapSounds, unlockAudioEngine } from '@/lib/utils/soundAndHaptics';
import { registerPushServiceWorker, autoSyncSubscriptionIfNeeded } from '@/lib/utils/pushClient';

export default function Home() {
  return <PasscodeGate>{openAccess => <FinanceHome openAccess={openAccess} />}</PasscodeGate>;
}

function FinanceHome({ openAccess }: { openAccess: boolean }) {
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [notebook, setNotebook] = useState<{ tradeId?: string; transaction?: Transaction } | null>(null);
  function openNotebook(tradeId?: string, transaction?: Transaction) {
    setNotebook({ tradeId, transaction });
    setActiveTab('settings');
    setIsWalletDetailOpen(false);
    window.scrollTo(0, 0);
  }
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isSmartPasteOpen, setIsSmartPasteOpen] = useState(false);
  const [isWithdrawModalOpen, setIsWithdrawModalOpen] = useState(false);

  // Edit transaction state
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [deletingId, setDeletingId] = useState<string>();
  const [deleteError, setDeleteError] = useState('');
  const notebookSync = useNotebookCloud('notebook');
  function openDelete(id?: string) { setDeleteError(''); setDeletingId(id); }

  // Wallet detail popup state
  const [selectedWalletForDetail, setSelectedWalletForDetail] = useState<Wallet | null>(null);
  const [selectedTxForDetail, setSelectedTxForDetail] = useState<Transaction | null>(null);
  const [isWalletDetailOpen, setIsWalletDetailOpen] = useState(false);

  // Form modal initial values
  const [addModalType, setAddModalType] = useState<TransactionType>(TransactionType.EXPENSE);
  const [addModalSourceWalletId, setAddModalSourceWalletId] = useState<string | undefined>();
  const [addModalTargetWalletId, setAddModalTargetWalletId] = useState<string | undefined>();
  const [addModalAmount, setAddModalAmount] = useState<number | undefined>();
  const [addModalDate, setAddModalDate] = useState<string | undefined>();
  const [addModalNote, setAddModalNote] = useState<string | undefined>();
  const [pendingReconcileExternalId, setPendingReconcileExternalId] = useState<string | undefined>();

  const { wallets, transactions, categories, members, selectedMonth, selectedYear, includeResale, deleteTransaction, deletePhoneEntries, fetchFromCloud } = useFinanceStore();
  const deleting = transactions.find(transaction => transaction.id === deletingId);
  const budgets = categories.filter(category => category.type === TransactionType.EXPENSE && (category.monthlyBudget || 0) > 0);
  // Chi tiêu tháng đã chọn theo từng danh mục có hạn mức (cùng cách tính với
  // trang Báo cáo) để Tổng quan hiện cảnh báo vượt ngân sách, không chỉ đếm
  // số danh mục đã đặt hạn mức.
  const budgetSpentByCategory = monthlyCategorySpending(transactions, selectedYear, selectedMonth, includeResale);
  const negativeWallets = wallets.filter(wallet => !wallet.isArchived && !RETIRED_WALLET_IDS.includes(wallet.id) && wallet.type !== WalletType.CREDIT && wallet.balance < 0);

  useEffect(() => {
    setMounted(true);
    setupGlobalTapSounds();
    unlockAudioEngine();
    registerPushServiceWorker();

    // Đồng bộ theme sáng/tối chuẩn xác theo state
    const isDark = useFinanceStore.getState().isDarkMode;
    if (typeof document !== 'undefined') {
      if (isDark) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    }

    // Kéo dữ liệu mới nhất ngay khi mở app
    let active = true;
    void fetchFromCloud(true).then(() => {
      if (!active) return;
      const { members } = useFinanceStore.getState();
      void autoSyncSubscriptionIfNeeded(members);
    });

    // Chu kỳ đồng bộ nền khi ứng dụng đang mở (60 giây/lần, chỉ khi đang
    // hiện trên màn hình; server trả gọn vài byte nếu revision không đổi).
    // Quay lại app/chạm vào màn hình vẫn kéo ngay qua các handler dưới.
    const syncInterval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        fetchFromCloud(false);
      }
    }, 60000);

    // Tự động kéo dữ liệu tức thì khi người dùng quay lại Safari hoặc PWA icon
    let lastUserSyncTime = Date.now();
    const handleReactivate = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        fetchFromCloud(true);
        lastUserSyncTime = Date.now();
      }
    };

    // Khi người dùng tương tác sau một khoảng thời gian nghỉ (> 6s)
    const handleUserInteraction = () => {
      const now = Date.now();
      if (now - lastUserSyncTime > 6000) {
        lastUserSyncTime = now;
        fetchFromCloud(false);
      }
    };

    document.addEventListener('visibilitychange', handleReactivate);
    window.addEventListener('focus', handleReactivate);
    window.addEventListener('pageshow', handleReactivate);
    window.addEventListener('online', handleReactivate);
    window.addEventListener('pointerdown', handleUserInteraction, { passive: true });

    return () => {
      active = false;
      clearInterval(syncInterval);
      document.removeEventListener('visibilitychange', handleReactivate);
      window.removeEventListener('focus', handleReactivate);
      window.removeEventListener('pageshow', handleReactivate);
      window.removeEventListener('online', handleReactivate);
      window.removeEventListener('pointerdown', handleUserInteraction);
    };
  }, [fetchFromCloud]);

  const handleOpenAddModal = (
    type: TransactionType = TransactionType.EXPENSE,
    sourceId?: string,
    targetId?: string,
    prefill?: { amount?: number; date?: string; note?: string },
  ) => {
    setEditingTransaction(null);
    setAddModalType(type);
    setAddModalSourceWalletId(sourceId);
    setAddModalTargetWalletId(targetId);
    setAddModalAmount(prefill?.amount);
    setAddModalDate(prefill?.date);
    setAddModalNote(prefill?.note);
    setIsAddModalOpen(true);
  };

  const handleOpenEditModal = (tx: Transaction) => {
    if (tx.phoneTradeId) { openNotebook(tx.phoneTradeId); return; }
    setEditingTransaction(tx);
    setIsAddModalOpen(true);
  };

  const handlePayCreditCard = (creditCardId: string, amount?: number, date?: string, note?: string, externalId?: string) => {
    const creditCard = wallets.find((w) => w.id === creditCardId);
    const defaultSourceChecking = wallets.find(
      (w) => w.type === 'CHECKING' && !w.isArchived && (creditCard ? w.owner === creditCard.owner : true)
    ) || wallets.find((w) => w.type === 'CHECKING' && !w.isArchived);

    setPendingReconcileExternalId(externalId);
    handleOpenAddModal(
      TransactionType.TRANSFER,
      defaultSourceChecking?.id || (wallets[0] ? wallets[0].id : undefined),
      creditCardId,
      { amount, date, note },
    );
  };

  const handleSelectWalletForDetail = (wallet: Wallet) => {
    setSelectedWalletForDetail(wallet);
    setIsWalletDetailOpen(true);
  };

  const handleOpenDetailModal = (tx: Transaction) => {
    setSelectedTxForDetail(tx);
  };

  if (!mounted) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="flex flex-col items-center space-y-4">
          <div className="w-20 h-20 rounded-3xl overflow-hidden shadow-2xl shadow-blue-600/40 ring-4 ring-blue-400/50 animate-pulse bg-blue-500/10 flex items-center justify-center">
            <img src="/logo.svg?v=neon2" alt="SuperNaBo glass neon piggy bank logo" className="w-full h-full object-cover" />
          </div>
          <span className="text-sm font-bold text-slate-300 tracking-wide">Đang khởi tạo SuperNaBo...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#090d16] text-slate-900 dark:text-slate-100 flex flex-col transition-colors duration-200">
      {/* Top Header */}
      <Header onOpenSmartPaste={() => setIsSmartPasteOpen(true)} />

      {/* Main Content Area (Responsive max-w-4xl centered) */}
      <main className={`flex-1 w-full mx-auto px-4 pt-4 pb-safe-nav ${activeTab === 'dashboard' ? 'max-w-7xl' : 'max-w-4xl'}`}>
        {process.env.NEXT_PUBLIC_DATA_SANDBOX === 'true' && <p role="status" className="p-3 mb-4 rounded-xl border border-amber-400 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200">BẢN PREVIEW — Dữ liệu thử riêng, mở trực tiếp để kiểm tra.</p>}
        {negativeWallets.length > 0 && <div role="status" className="mb-4 break-words rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
          <span className="font-semibold">Ví đang âm</span> · {negativeWallets.map(wallet => `${wallet.name} ${formatVND(wallet.balance)}`).join(', ')}
        </div>}
        {activeTab === 'dashboard' && (
          <div className="grid min-w-0 gap-5 animate-fade-in lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
            <div className="min-w-0 space-y-5">
              <SummaryCards onNavigateTab={setActiveTab} />
              <DashboardScanCard />
              <RecentTransactions onOpenAddModal={() => handleOpenAddModal(TransactionType.EXPENSE)}
                onEditTransaction={handleOpenEditModal} onViewTransaction={handleOpenDetailModal} onDeleteTransaction={openDelete} />
            </div>
            <aside className="space-y-4 lg:col-start-2 lg:row-start-1" aria-label="Hộp chờ, nhắc hạn và ngân sách">
              <div id="hop-cho" className="scroll-mt-20" tabIndex={-1}>
                <BankTriageInbox
                  onNotebook={tx => openNotebook(undefined, tx)}
                  onOpenCardPayment={(cardId, amount, date, note, externalId) => handlePayCreditCard(cardId, amount, date, note, externalId)}
                />
              </div>
              <details open className="rounded-2xl border p-3 lg:p-4">
                <summary className="cursor-pointer font-bold">Nhắc hạn thẻ</summary>
                <div className="mt-3"><CreditCardWidget onPayCard={handlePayCreditCard}
                  onSelectCardForDetail={handleSelectWalletForDetail} /></div>
                <button type="button" className="mt-2 text-sm underline" onClick={() => setActiveTab('wallets')}>Mở Ví &amp; Thẻ</button>
              </details>
              <section className="rounded-2xl border p-3 lg:p-4">
                <h2 className="font-bold">Ngân sách tháng</h2>
                {budgets.length === 0 ? (
                  <p className="text-sm">Chưa đặt hạn mức cho danh mục nào.</p>
                ) : (
                  <ul className="mt-2 space-y-1 text-sm">
                    {budgets.map(category => {
                      const spent = budgetSpentByCategory.get(category.id) || 0;
                      const limit = category.monthlyBudget || 0;
                      const overspent = spent > limit;
                      return (
                        <li key={category.id} className={overspent ? 'font-semibold text-rose-600 dark:text-rose-400' : ''}>
                          {categoryDisplayName(category, members)}: {formatVND(spent)} / {formatVND(limit)}
                          {overspent ? ` · Vượt ${formatVND(spent - limit)}` : ''}
                        </li>
                      );
                    })}
                  </ul>
                )}
                <button type="button" className="mt-2 text-sm underline" onClick={() => setActiveTab('reports')}>Mở Báo cáo và Hạn mức ngân sách</button>
              </section>
            </aside>
          </div>
        )}

        {activeTab === 'wallets' && (
          <div className="animate-fade-in">
            <button type="button" className="mb-3 rounded-xl bg-primary-600 px-4 py-2 text-sm font-bold text-white"
              onClick={() => openNotebook()}>Mở Máy mua bán</button>
            <CardDraftPreview>{(cards, count, controls) => <WalletList
              additionalCards={cards}
              additionalCreditCount={count}
              profileControls={controls}
              onOpenTransferModal={(sourceId, targetId) =>
                handleOpenAddModal(TransactionType.TRANSFER, sourceId, targetId)
              }
              onOpenWithdrawCashModal={() => setIsWithdrawModalOpen(true)}
              onSelectWalletForDetail={handleSelectWalletForDetail}
            />}</CardDraftPreview>
          </div>
        )}

        {activeTab === 'reports' && (
          <div className="animate-fade-in">
            <MonthlyReportView onEditTransaction={handleOpenEditModal} onViewTransaction={handleOpenDetailModal} onDeleteTransaction={openDelete} />
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="animate-fade-in">
            <SettingsView notebookSync={notebookSync} openAccess={openAccess} openNotebook={Boolean(notebook)} focusTrade={notebook?.tradeId} bankTransaction={notebook?.transaction} onOpenTriage={() => {
              setActiveTab('dashboard');
              window.setTimeout(() => document.getElementById('hop-cho')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
            }} />
          </div>
        )}
      </main>

      {/* Fixed Mobile-first Bottom Navigation Bar */}
      <BottomNav
        activeTab={activeTab}
        onTabChange={tab => { setNotebook(null); setActiveTab(tab); }}
        onOpenAddModal={() => handleOpenAddModal(TransactionType.EXPENSE)}
      />

      {/* Modals */}
      <TransactionFormModal
        isOpen={isAddModalOpen}
        onClose={() => {
          setIsAddModalOpen(false);
          setEditingTransaction(null);
          setAddModalAmount(undefined);
          setAddModalDate(undefined);
          setAddModalNote(undefined);
          setPendingReconcileExternalId(undefined);
        }}
        initialType={addModalType}
        initialSourceWalletId={addModalSourceWalletId}
        initialTargetWalletId={addModalTargetWalletId}
        initialAmount={addModalAmount}
        initialDate={addModalDate}
        initialNote={addModalNote}
        editingTransaction={editingTransaction}
        onDeleteTransaction={openDelete}
        onTransactionSaved={(savedTx) => {
          if (pendingReconcileExternalId && savedTx.type === TransactionType.TRANSFER) {
            const externalId = pendingReconcileExternalId;
            setPendingReconcileExternalId(undefined);
            void fetch('/api/sync/gmail/reconcile', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ externalId, action: 'complete_card_payment', txId: savedTx.id }),
              signal: AbortSignal.timeout(15_000),
            }).then(() => {
              if (typeof window !== 'undefined') window.dispatchEvent(new Event('supernabo:gmail-reconcile-updated'));
            }).catch(() => {});
          }
        }}
      />

      <SmartPasteModal
        isOpen={isSmartPasteOpen}
        onClose={() => setIsSmartPasteOpen(false)}
      />

      <WithdrawCashModal
        isOpen={isWithdrawModalOpen}
        onClose={() => setIsWithdrawModalOpen(false)}
      />

      {/* Wallet Detail & Transaction History Modal */}
      <WalletDetailModal
        isOpen={isWalletDetailOpen}
        onClose={() => {
          setIsWalletDetailOpen(false);
          setSelectedWalletForDetail(null);
        }}
        wallet={selectedWalletForDetail}
        onOpenAddModalForWallet={(walletId, type) => {
          handleOpenAddModal(type, walletId);
        }}
        onPayCreditCard={handlePayCreditCard}
        onEditTransaction={handleOpenEditModal}
        onViewTransaction={handleOpenDetailModal}
        onDeleteTransaction={openDelete}
      />

      {/* Transaction Detail Modal */}
      <TransactionDetailModal
        isOpen={!!selectedTxForDetail}
        onClose={() => setSelectedTxForDetail(null)}
        tx={selectedTxForDetail}
        onEditTransaction={handleOpenEditModal}
        onDeleteTransaction={openDelete}
      />
      {deleting && <WalletDialog title="Xóa giao dịch" onClose={() => setDeletingId(undefined)} placement="center" maxWidthClass="max-w-sm">
        <div className="mt-4 space-y-4">
          <p className="break-words">{deleting.note || 'Giao dịch'} · {formatVND(deleting.amount)}</p>
          <p className="text-sm">Số dư và báo cáo sẽ được cập nhật sau khi xóa.</p>
          {deleting.phoneTradeRole && <p className="text-sm">Máy vẫn còn trong sổ. {deleting.phoneTradeRole === 'sale' ? 'Liên kết tiền bán và phần lãi đã chốt sẽ bị xóa.' : 'Liên kết giao dịch này sẽ bị xóa.'}</p>}
          {deleteError && <p role="alert" className="text-sm text-rose-600">{deleteError}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className="min-h-11 rounded-xl border px-4" onClick={() => setDeletingId(undefined)}>Hủy</button>
            <button type="button" className="min-h-11 rounded-xl bg-rose-700 px-4 font-semibold text-white" onClick={() => {
              try {
                const book = notebookSync.data as Notebook;
                const phone = book.trades.find(row => row.id === deleting.phoneTradeId ||
                  [row.linkedTransactionId, row.saleTransactionId, row.profitTransactionId].includes(deleting.id));
                if (phone) {
                  const plan = planPhoneDeletion(phone, transactions, deleting);
                  deletePhoneEntries(plan.ids, () => notebookSync.stageRestore({
                    ...book, trades: book.trades.map(row => row.id === phone.id ? plan.phone! : row),
                  }, 'Đã gỡ liên kết trên thiết bị, đang chờ đồng bộ.'));
                } else if (deleting.phoneTradeId) {
                  if (!notebookSync.ready || notebookSync.status !== 'synced') throw Error('Đợi sổ máy đồng bộ rồi thử lại.');
                  const ids = new Set([deleting.id]);
                  if (deleting.phoneTradeRole === 'sale') {
                    transactions.filter(tx => tx.phoneTradeId === deleting.phoneTradeId && tx.phoneTradeRole === 'profit')
                      .forEach(tx => ids.add(tx.id));
                  }
                  deletePhoneEntries(ids);
                } else {
                  deleteTransaction(deleting.id);
                }
              } catch (error) {
                setDeleteError(error instanceof Error ? error.message : 'Chưa xóa được giao dịch.');
                return;
              }
              setDeletingId(undefined);
              if (editingTransaction?.id === deleting.id) {
                setEditingTransaction(null);
                setIsAddModalOpen(false);
              }
            }}>Xóa giao dịch này</button>
          </div>
        </div>
      </WalletDialog>}
    </div>
  );
}

