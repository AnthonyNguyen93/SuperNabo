'use client';

import { useFinanceStore } from '@/store/useFinanceStore';

export function FlowScopeToggle() {
  const includeResale = useFinanceStore(s => s.includeResale);
  const setIncludeResale = useFinanceStore(s => s.setIncludeResale);
  return <div role="group" aria-label="Phạm vi dòng tiền" className="flex flex-wrap gap-2">
    {([false, true] as const).map(include => <button key={String(include)} type="button" aria-pressed={includeResale === include}
      onClick={() => setIncludeResale(include)} className={`rounded-xl border px-3 py-2 text-sm font-semibold ${includeResale === include ? 'bg-primary-600 text-white border-primary-600' : 'border-slate-300 dark:border-slate-600'}`}>
      {include ? 'Kèm Sổ Máy' : 'Chỉ Gia Đình'}
    </button>)}
  </div>;
}
