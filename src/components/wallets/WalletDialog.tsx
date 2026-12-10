'use client';

import { useId } from 'react';
import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { AppModal, type AppModalPlacement } from '@/components/ui/AppModal';

export function WalletDialog({
  title,
  onClose,
  children,
  placement = 'bottom',
  maxWidthClass = 'max-w-md',
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  placement?: AppModalPlacement;
  maxWidthClass?: string;
}) {
  const titleId = useId();

  return (
    <AppModal
      onClose={onClose}
      placement={placement}
      maxWidthClass={maxWidthClass}
      ariaLabelledBy={titleId}
    >
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-700 sm:px-6 sm:py-4">
        <h2 id={titleId} className="min-w-0 truncate text-base font-bold sm:text-lg">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <X size={20} />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 sm:px-6 sm:pb-6 app-modal-safe-footer">
        {children}
      </div>
    </AppModal>
  );
}
