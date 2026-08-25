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
    <nav className="fixed bottom-2 left-3 right-3 sm:max-w-2xl sm:mx-auto z-40 floating-3d-dock transition-all">
      <div className="max-w-4xl mx-auto px-4 pb-safe-bottom">
        <div className="flex items-center justify-around h-16 relative">
          {/* Tab 1: Tổng quan */}
          <button
            type="button"
            onClick={() => handleTabClick('dashboard')}
            className={`min-h-[48px] flex flex-col items-center justify-center flex-1 py-1 transition-all cursor-pointer ${
              activeTab === 'dashboard'
                ? 'text-emerald-600 dark:text-emerald-400 font-extrabold scale-105'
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
            className={`min-h-[48px] flex flex-col items-center justify-center flex-1 py-1 transition-all cursor-pointer ${
              activeTab === 'wallets'
                ? 'text-emerald-600 dark:text-emerald-400 font-extrabold scale-105'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 font-medium'
            }`}
          >
            <WalletCards className={`w-5 h-5 ${activeTab === 'wallets' ? 'stroke-[2.5]' : ''}`} />
            <span className="text-[11px] mt-1">Ví & Thẻ</span>
          </button>

          {/* Floating 3D Action Button: Solid 3D Emerald Plus (+) */}
          <div className="flex items-center justify-center flex-1 -mt-5">
            <button
              type="button"
              onClick={handleAddClick}
              className="w-13 h-13 sm:w-14 sm:h-14 min-w-[52px] min-h-[52px] rounded-full btn-3d-emerald flex items-center justify-center text-white ring-4 ring-slate-100 dark:ring-slate-900 cursor-pointer shadow-lg active:scale-95 transition-all"
              title="Thêm giao dịch mới"
            >
              <Plus className="w-7 h-7 stroke-[2.8]" />
            </button>
          </div>

          {/* Tab 4: Báo cáo */}
          <button
            type="button"
            onClick={() => handleTabClick('reports')}
            className={`min-h-[48px] flex flex-col items-center justify-center flex-1 py-1 transition-all cursor-pointer ${
              activeTab === 'reports'
                ? 'text-emerald-600 dark:text-emerald-400 font-extrabold scale-105'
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
            className={`min-h-[48px] flex flex-col items-center justify-center flex-1 py-1 transition-all cursor-pointer ${
              activeTab === 'settings'
                ? 'text-emerald-600 dark:text-emerald-400 font-extrabold scale-105'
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
