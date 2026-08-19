'use client';

import React, { useState, useEffect } from 'react';
import { Header } from '@/components/navigation/Header';
import { BottomNav, NavTab } from '@/components/navigation/BottomNav';
import { SummaryCards } from '@/components/dashboard/SummaryCards';
import { CreditCardWidget } from '@/components/dashboard/CreditCardWidget';
import { RecentTransactions } from '@/components/dashboard/RecentTransactions';
import { WalletList } from '@/components/wallets/WalletList';
import { WalletDetailModal } from '@/components/wallets/WalletDetailModal';
import { MonthlyReportView } from '@/components/reports/MonthlyReportView';
import { SettingsView } from '@/components/settings/SettingsView';
import { TransactionFormModal } from '@/components/transactions/TransactionFormModal';
import { SmartPasteModal } from '@/components/transactions/SmartPasteModal';
import { TransactionType, Wallet } from '@/types';
import { useFinanceStore } from '@/store/useFinanceStore';

export default function Home() {
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isSmartPasteOpen, setIsSmartPasteOpen] = useState(false);

  // Wallet detail popup state
  const [selectedWalletForDetail, setSelectedWalletForDetail] = useState<Wallet | null>(null);
  const [isWalletDetailOpen, setIsWalletDetailOpen] = useState(false);

  // Form modal initial values
  const [addModalType, setAddModalType] = useState<TransactionType>(TransactionType.EXPENSE);
  const [addModalSourceWalletId, setAddModalSourceWalletId] = useState<string | undefined>();
  const [addModalTargetWalletId, setAddModalTargetWalletId] = useState<string | undefined>();

  const { wallets, fetchFromCloud } = useFinanceStore();

  useEffect(() => {
    setMounted(true);

    // Kéo dữ liệu mới nhất ngay khi mở app
    fetchFromCloud(true);

    // Chu kỳ đồng bộ siêu tốc khi ứng dụng đang mở (3 giây/lần)
    const syncInterval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        fetchFromCloud(false);
      }
    }, 3000);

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
    targetId?: string
  ) => {
    setAddModalType(type);
    setAddModalSourceWalletId(sourceId);
    setAddModalTargetWalletId(targetId);
    setIsAddModalOpen(true);
  };

  const handlePayCreditCard = (creditCardId: string) => {
    const creditCard = wallets.find((w) => w.id === creditCardId);
    const defaultSourceChecking = wallets.find(
      (w) => w.type === 'CHECKING' && (creditCard ? w.owner === creditCard.owner : true)
    );

    handleOpenAddModal(
      TransactionType.TRANSFER,
      defaultSourceChecking?.id || (wallets[0] ? wallets[0].id : undefined),
      creditCardId
    );
  };

  const handleSelectWalletForDetail = (wallet: Wallet) => {
    setSelectedWalletForDetail(wallet);
    setIsWalletDetailOpen(true);
  };

  if (!mounted) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="flex flex-col items-center space-y-3">
          <div className="w-16 h-16 rounded-3xl overflow-hidden shadow-xl shadow-amber-500/20 ring-2 ring-amber-400/40 animate-pulse bg-amber-400/10 flex items-center justify-center">
            <img src="/logo.png" alt="Thóc Cốm Logo" className="w-full h-full object-cover" />
          </div>
          <span className="text-xs font-semibold text-slate-400">Đang khởi tạo Thóc Cốm...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#090d16] text-slate-900 dark:text-slate-100 flex flex-col transition-colors duration-200">
      {/* Top Header */}
      <Header onOpenSmartPaste={() => setIsSmartPasteOpen(true)} />

      {/* Main Content Area (Responsive max-w-4xl centered) */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-4 pb-safe-nav">
        {activeTab === 'dashboard' && (
          <div className="space-y-5 animate-fade-in">
            {/* Thẻ chỉ số tổng quan (Bấm vào nhảy sang tab Báo cáo) */}
            <SummaryCards onNavigateTab={(tab) => setActiveTab(tab)} />

            {/* Widget theo dõi thẻ tín dụng (Bấm vào thẻ để xem lịch sử chi tiết thẻ đó) */}
            <CreditCardWidget
              onPayCard={handlePayCreditCard}
              onSelectCardForDetail={handleSelectWalletForDetail}
            />

            {/* Lịch sử giao dịch gần đây */}
            <RecentTransactions onOpenAddModal={() => handleOpenAddModal(TransactionType.EXPENSE)} />
          </div>
        )}

        {activeTab === 'wallets' && (
          <div className="animate-fade-in">
            <WalletList
              onOpenTransferModal={(sourceId, targetId) =>
                handleOpenAddModal(TransactionType.TRANSFER, sourceId, targetId)
              }
              onSelectWalletForDetail={handleSelectWalletForDetail}
            />
          </div>
        )}

        {activeTab === 'reports' && (
          <div className="animate-fade-in">
            <MonthlyReportView />
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="animate-fade-in">
            <SettingsView />
          </div>
        )}
      </main>

      {/* Fixed Mobile-first Bottom Navigation Bar */}
      <BottomNav
        activeTab={activeTab}
        onTabChange={(tab) => setActiveTab(tab)}
        onOpenAddModal={() => handleOpenAddModal(TransactionType.EXPENSE)}
      />

      {/* Modals */}
      <TransactionFormModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        initialType={addModalType}
        initialSourceWalletId={addModalSourceWalletId}
        initialTargetWalletId={addModalTargetWalletId}
      />

      <SmartPasteModal
        isOpen={isSmartPasteOpen}
        onClose={() => setIsSmartPasteOpen(false)}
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
      />
    </div>
  );
}
