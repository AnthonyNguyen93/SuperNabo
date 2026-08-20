'use client';

import React from 'react';
import { LayoutDashboard, WalletCards, Plus, PieChart, Settings } from 'lucide-react';

export type NavTab = 'dashboard' | 'wallets' | 'reports' | 'settings';

interface BottomNavProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  onOpenAddModal: () => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onTabChange, onOpenAddModal }) => {
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 glass-nav border-t border-slate-200/80 dark:border-slate-800/80 transition-all duration-200">
      <div className="max-w-4xl mx-auto px-4 pb-safe-bottom">
        <div className="flex items-center justify-around h-16 relative">
          {/* Tab 1: Tổng quan */}
          <button
            type="button"
            onClick={() => onTabChange('dashboard')}
            className={`min-h-[48px] flex flex-col items-center justify-center flex-1 py-1.5 transition-all duration-200 cursor-pointer ${
              activeTab === 'dashboard'
                ? 'text-indigo-600 dark:text-indigo-400 font-bold'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 font-medium'
            }`}
          >
            <div className="relative">
              <LayoutDashboard className={`w-5 h-5 transition-transform ${activeTab === 'dashboard' ? 'scale-110 stroke-[2.5]' : ''}`} />
              {activeTab === 'dashboard' && (
                <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 bg-indigo-600 dark:bg-indigo-400 rounded-full" />
              )}
            </div>
            <span className="text-xs mt-1 tracking-tight">Tổng quan</span>
          </button>

          {/* Tab 2: Ví & Thẻ */}
          <button
            type="button"
            onClick={() => onTabChange('wallets')}
            className={`min-h-[48px] flex flex-col items-center justify-center flex-1 py-1.5 transition-all duration-200 cursor-pointer ${
              activeTab === 'wallets'
                ? 'text-indigo-600 dark:text-indigo-400 font-bold'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 font-medium'
            }`}
          >
            <div className="relative">
              <WalletCards className={`w-5 h-5 transition-transform ${activeTab === 'wallets' ? 'scale-110 stroke-[2.5]' : ''}`} />
              {activeTab === 'wallets' && (
                <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 bg-indigo-600 dark:bg-indigo-400 rounded-full" />
              )}
            </div>
            <span className="text-xs mt-1 tracking-tight">Ví & Thẻ</span>
          </button>

          {/* Floating Action Button: Thêm Nhanh (+) */}
          <div className="flex items-center justify-center flex-1 -mt-5">
            <button
              type="button"
              onClick={onOpenAddModal}
              className="w-13 h-13 sm:w-14 sm:h-14 min-w-[50px] min-h-[50px] rounded-full bg-gradient-to-tr from-indigo-600 via-primary-500 to-purple-600 flex items-center justify-center text-white shadow-xl shadow-indigo-500/35 hover:shadow-indigo-500/50 hover:scale-105 active:scale-95 transition-all duration-200 ring-4 ring-white dark:ring-slate-900 cursor-pointer"
              title="Thêm giao dịch mới"
            >
              <Plus className="w-7 h-7 stroke-[2.5]" />
            </button>
          </div>

          {/* Tab 4: Báo cáo */}
          <button
            type="button"
            onClick={() => onTabChange('reports')}
            className={`min-h-[48px] flex flex-col items-center justify-center flex-1 py-1.5 transition-all duration-200 cursor-pointer ${
              activeTab === 'reports'
                ? 'text-indigo-600 dark:text-indigo-400 font-bold'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 font-medium'
            }`}
          >
            <div className="relative">
              <PieChart className={`w-5 h-5 transition-transform ${activeTab === 'reports' ? 'scale-110 stroke-[2.5]' : ''}`} />
              {activeTab === 'reports' && (
                <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 bg-indigo-600 dark:bg-indigo-400 rounded-full" />
              )}
            </div>
            <span className="text-xs mt-1 tracking-tight">Báo cáo</span>
          </button>

          {/* Tab 5: Cài đặt */}
          <button
            type="button"
            onClick={() => onTabChange('settings')}
            className={`min-h-[48px] flex flex-col items-center justify-center flex-1 py-1.5 transition-all duration-200 cursor-pointer ${
              activeTab === 'settings'
                ? 'text-indigo-600 dark:text-indigo-400 font-bold'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 font-medium'
            }`}
          >
            <div className="relative">
              <Settings className={`w-5 h-5 transition-transform ${activeTab === 'settings' ? 'scale-110 stroke-[2.5]' : ''}`} />
              {activeTab === 'settings' && (
                <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 bg-indigo-600 dark:bg-indigo-400 rounded-full" />
              )}
            </div>
            <span className="text-xs mt-1 tracking-tight">Cài đặt</span>
          </button>
        </div>
      </div>
    </nav>
  );
};
