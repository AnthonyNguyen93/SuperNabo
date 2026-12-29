'use client';

import { useFinanceStore } from '@/store/useFinanceStore';

export function FlowScopeToggle() {
  const includeResale = useFinanceStore(s => s.includeResale);
  const setIncludeResale = useFinanceStore(s => s.setIncludeResale);
  // Keep the original report scopes available for ledgers with historical non-family flows.
  const hasSeparateFlows = useFinanceStore(s => s.transactions.some(tx => tx.flowType === 'RESALE' || tx.phoneTradeRole === 'profit'));
  if (!hasSeparateFlows && !includeResale) return null;
  return <div role="group" aria-label="Phạm vi dòng tiền" className="grid w-full grid-cols-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-800 sm:w-auto">
    {([false, true] as const).map(include => <button key={String(include)} type="button" aria-pressed={includeResale === include}
      onClick={() => setIncludeResale(include)} className={`min-h-11 rounded-lg px-3 text-[13px] font-semibold ${includeResale === include ? 'bg-white text-primary-700 shadow-sm dark:bg-slate-700 dark:text-primary-200' : 'text-slate-600 dark:text-slate-300'}`}>
      {include ? 'Gồm khoản ngoài gia đình' : 'Chỉ gia đình'}
    </button>)}
  </div>;
}
