'use client';

import React from 'react';
import { LayoutDashboard, WalletCards, Plus, PieChart, Settings } from 'lucide-react';
import { playTapSound } from '@/lib/utils/soundAndHaptics';

export type NavTab = 'dashboard' | 'wallets' | 'reports' | 'settings';

interface BottomNavProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  onOpenAddModal: () => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onTabChange, onOpenAddModal }) => {
  const handleTabClick = (tab: NavTab) => {
    playTapSound('pop');
    onTabChange(tab);
  };

  const handleAddClick = () => {
    playTapSound('pop');
    onOpenAddModal();
  };

  return (
    <nav className="app-bottom-nav fixed bottom-0 left-0 right-0 w-full z-40 bg-white/92 dark:bg-slate-950/92 backdrop-blur-2xl border-t border-slate-200/80 dark:border-slate-800/80 shadow-[0_-4px_24px_rgba(0,0,0,0.06)] dark:shadow-[0_-4px_24px_rgba(0,0,0,0.3)] pb-[max(env(safe-area-inset-bottom,0px),8px)] select-none">
      <div className="max-w-lg mx-auto px-3">
        <div className="flex items-center justify-around h-16 relative">
          {/* Tab 1: Tổng quan */}
          <button
            type="button"
            onClick={() => handleTabClick('dashboard')}
            className={`min-h-[48px] flex flex-col items-center justify-center flex-1 py-1 cursor-pointer select-none active:scale-95 transition-transform ${
              activeTab === 'dashboard'
                ? 'text-primary-600 dark:text-primary-400 font-extrabold'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 font-medium'
            }`}
          >
            <LayoutDashboard className={`w-5 h-5 ${activeTab === 'dashboard' ? 'stroke-[2.5]' : ''}`} />
            <span className="text-[11px] mt-1">Tổng quan</span>
          </button>

          {/* Tab 2: Ví & Thẻ */}
          <button
            type="button"
            onClick={() => handleTabClick('wallets')}
            className={`min-h-[48px] flex flex-col items-center justify-center flex-1 py-1 cursor-pointer select-none active:scale-95 transition-transform ${
              activeTab === 'wallets'
                ? 'text-primary-600 dark:text-primary-400 font-extrabold'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 font-medium'
            }`}
          >
            <WalletCards className={`w-5 h-5 ${activeTab === 'wallets' ? 'stroke-[2.5]' : ''}`} />
            <span className="text-[11px] mt-1">Ví & Thẻ</span>
          </button>

          {/* Solid 3D Emerald Plus (+) */}
          <div className="flex items-center justify-center flex-1 -mt-5">
            <button
              type="button"
              onClick={handleAddClick}
              className="w-13 h-13 sm:w-14 sm:h-14 min-w-[52px] min-h-[52px] rounded-full btn-3d-primary flex items-center justify-center text-white ring-4 ring-white dark:ring-slate-950 cursor-pointer shadow-lg active:scale-95 transition-transform"
              title="Thêm giao dịch mới"
            >
              <Plus className="w-7 h-7 stroke-[2.8]" />
            </button>
          </div>

          {/* Tab 4: Báo cáo */}
          <button
            type="button"
            onClick={() => handleTabClick('reports')}
            className={`min-h-[48px] flex flex-col items-center justify-center flex-1 py-1 cursor-pointer select-none active:scale-95 transition-transform ${
              activeTab === 'reports'
                ? 'text-primary-600 dark:text-primary-400 font-extrabold'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 font-medium'
            }`}
          >
            <PieChart className={`w-5 h-5 ${activeTab === 'reports' ? 'stroke-[2.5]' : ''}`} />
            <span className="text-[11px] mt-1">Báo cáo</span>
          </button>

          {/* Tab 5: Cài đặt */}
          <button
            type="button"
            onClick={() => handleTabClick('settings')}
            className={`min-h-[48px] flex flex-col items-center justify-center flex-1 py-1 cursor-pointer select-none active:scale-95 transition-transform ${
              activeTab === 'settings'
                ? 'text-primary-600 dark:text-primary-400 font-extrabold'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 font-medium'
            }`}
          >
            <Settings className={`w-5 h-5 ${activeTab === 'settings' ? 'stroke-[2.5]' : ''}`} />
            <span className="text-[11px] mt-1">Cài đặt</span>
          </button>
        </div>
      </div>
    </nav>
  );
};
