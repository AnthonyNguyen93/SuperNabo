import React from 'react';
export const fieldClass = 'w-full min-w-0 max-w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white px-3 py-2.5 text-sm';
export const actionClass = 'rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-2.5 text-sm font-semibold disabled:opacity-40';
export function NotebookField({name,label,type='text',value='',required=false}: {name:string;label:string;type?:string;value?:string|number;required?:boolean}) {
  return <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 space-y-1.5">
    <span>{label}</span><input className={fieldClass} name={name} type={type} defaultValue={value} required={required}
      maxLength={type === 'text' ? 2000 : undefined} min={type === 'number' ? 0 : undefined} max={type === 'number' ? 1e12 : undefined} step={type === 'number' ? 1 : undefined}/>
  </label>;
}
export const formText = (data:FormData,name:string) => String(data.get(name) ?? '').trim();
export const formMoney = (data:FormData,name:string) => Number(data.get(name) || 0);
