'use client';

import { WalletDialog } from '@/components/wallets/WalletDialog';

export interface MoneyInfoLine {
  label: string;
  value: string;
  strong?: boolean;
}

interface MoneyInfoModalProps {
  title: string;
  formula: string;
  lines: MoneyInfoLine[];
  note?: string;
  onClose: () => void;
}

// Popup giải thích cách tính một dòng tiền trên Tổng quan: bấm dấu ⓘ cạnh số
// tiền thì hiện công thức và từng thành phần, để thấy ngay số từ đâu ra và
// chỗ nào sai nếu số lệch.
export function MoneyInfoModal({ title, formula, lines, note, onClose }: MoneyInfoModalProps) {
  return (
    <WalletDialog title={title} onClose={onClose} placement="center">
      <div className="mt-4 space-y-3">
        <p className="rounded-xl bg-primary-50 px-3 py-2 text-sm font-bold text-primary-900 dark:bg-primary-950 dark:text-primary-200">
          {formula}
        </p>
        <dl className="space-y-1.5 text-sm">
          {lines.map((line) => (
            <div key={line.label} className="flex flex-wrap items-baseline justify-between gap-2">
              <dt className={line.strong ? 'font-bold' : 'text-slate-600 dark:text-slate-400'}>{line.label}</dt>
              <dd className={line.strong ? 'font-black' : 'font-semibold'}>{line.value}</dd>
            </div>
          ))}
        </dl>
        {note && <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">{note}</p>}
        <button
          type="button"
          onClick={onClose}
          className="min-h-11 w-full rounded-xl bg-primary-600 px-4 font-bold text-white active:scale-95"
        >
          Đã hiểu
        </button>
      </div>
    </WalletDialog>
  );
}
