'use client';

import { House, WalletCards, Plus, ChartPie, Settings } from 'lucide-react';
import { playTapSound } from '@/lib/utils/soundAndHaptics';

export type NavTab = 'dashboard' | 'wallets' | 'reports' | 'settings';

interface BottomNavProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  onOpenAddModal: () => void;
}

const tabs = [
  { id: 'dashboard', label: 'Tổng quan', Icon: House },
  { id: 'wallets', label: 'Ví & Thẻ', Icon: WalletCards },
  { id: 'reports', label: 'Báo cáo', Icon: ChartPie },
  { id: 'settings', label: 'Cài đặt', Icon: Settings },
] as const;

export function BottomNav({ activeTab, onTabChange, onOpenAddModal }: BottomNavProps) {
  return (
    <nav aria-label="Điều hướng chính" className="app-bottom-nav fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 bg-white pb-[max(env(safe-area-inset-bottom,0px),6px)] dark:border-slate-800 dark:bg-slate-950 lg:static lg:border-0 lg:bg-transparent lg:pb-0 lg:dark:bg-transparent">
      <div className="mx-auto flex h-16 max-w-lg items-center justify-around px-1 lg:h-auto lg:max-w-none lg:gap-1 lg:px-0">
        {tabs.map(({ id, label, Icon }, index) => (
          <button key={id} type="button" aria-current={activeTab === id ? 'page' : undefined}
            onClick={() => { playTapSound('pop'); onTabChange(id); }}
            className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-semibold transition-colors active:scale-95 lg:min-h-11 lg:flex-none lg:flex-row lg:gap-2 lg:px-3 lg:text-sm ${index > 1 ? 'order-2 lg:order-none' : ''} ${activeTab === id
              ? 'text-primary-700 dark:text-primary-300 lg:bg-primary-50 dark:lg:bg-primary-950'
              : 'text-slate-500 hover:text-primary-700 dark:text-slate-400 dark:hover:text-primary-300'}`}>
            <Icon aria-hidden className="h-[21px] w-[21px] lg:h-[18px] lg:w-[18px]" strokeWidth={activeTab === id ? 2.5 : 1.8} />
            {label}
          </button>
        ))}
        <button type="button" className="btn-3d-primary order-1 -mt-4 grid h-14 w-14 place-items-center rounded-full ring-4 ring-white dark:ring-slate-950 lg:ml-3 lg:mt-0 lg:h-11 lg:w-auto lg:flex lg:gap-1 lg:rounded-xl lg:px-4 lg:text-sm lg:ring-0"
          onClick={() => { playTapSound('pop'); onOpenAddModal(); }}
          title="Thêm giao dịch mới" aria-label="Thêm giao dịch mới">
          <Plus aria-hidden className="h-7 w-7 lg:h-5 lg:w-5" />
          <span className="hidden lg:inline">Ghi chép</span>
        </button>
      </div>
    </nav>
  );
}
