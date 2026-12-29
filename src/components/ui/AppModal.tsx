'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export type AppModalPlacement = 'bottom' | 'center';

interface AppModalProps {
  onClose: () => void;
  children: React.ReactNode;
  placement?: AppModalPlacement;
  maxWidthClass?: string;
  panelClassName?: string;
  backdropClassName?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  hideHandle?: boolean;
}

// Quản lý ngăn xếp modal đang mở để:
// - Chỉ modal trên cùng bắt phím Escape khi có modal lồng nhau (vd Sửa ví -> Xóa ví).
// - Khóa cuộn body theo số lượng modal đang mở, không mở khóa sớm khi đóng modal con.
const modalStack: string[] = [];
let savedBodyOverflow: string | null = null;

function pushModal(id: string) {
  if (modalStack.length === 0) {
    savedBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  modalStack.push(id);
}

function popModal(id: string) {
  const index = modalStack.lastIndexOf(id);
  if (index !== -1) modalStack.splice(index, 1);
  if (modalStack.length === 0 && savedBodyOverflow !== null) {
    document.body.style.overflow = savedBodyOverflow;
    savedBodyOverflow = null;
  }
}

/**
 * Khung popup / bottom-sheet dùng chung duy nhất cho toàn app:
 * - Render qua Portal vào document.body để không bị kẹt stacking context hay transform cha.
 * - Neo cứng vào visualViewport thật (top: var(--vvt), height: var(--vvh)) thay vì fixed inset-0,
 *   tự co lại khi bàn phím iOS mở và luôn chừa khoảng an toàn phía trên (né Dynamic Island / Notch).
 * - Mobile mặc định placement="bottom" (sát mép dưới, bo góc trên) hoặc "center" (giữa màn hình).
 */
export function AppModal({
  onClose,
  children,
  placement = 'bottom',
  maxWidthClass = 'max-w-lg',
  panelClassName = '',
  backdropClassName = '',
  ariaLabel,
  ariaLabelledBy,
  hideHandle = false,
}: AppModalProps) {
  const modalId = useId();
  const [mounted, setMounted] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    setMounted(true);
    const trigger = document.activeElement;
    pushModal(modalId);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && modalStack[modalStack.length - 1] === modalId) {
        event.preventDefault();
        onCloseRef.current();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      popModal(modalId);
      if (trigger instanceof HTMLElement && trigger.isConnected) {
        trigger.focus({ preventScroll: true });
      }
    };
  }, [modalId]);

  useEffect(() => {
    if (!mounted || !panel.current) return;
    const dialog = panel.current;
    dialog.focus({ preventScroll: true });
    // Keep keyboard navigation inside the topmost sheet, even with a nested confirmation.
    const trap = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || modalStack.at(-1) !== modalId) return;
      const controls = Array.from(dialog.querySelectorAll<HTMLElement>(
        'button, a[href], input, select, textarea, summary, [tabindex]'
      )).filter(el => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length);
      const first = controls[0] ?? dialog;
      const last = controls.at(-1) ?? dialog;
      if (document.activeElement === dialog || !dialog.contains(document.activeElement) ||
          document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    };
    window.addEventListener('keydown', trap);
    return () => window.removeEventListener('keydown', trap);
  }, [mounted, modalId]);

  const placementClass = placement === 'center' ? 'app-modal-center' : 'app-modal-bottom';
  const radiusClass = placement === 'center' ? 'rounded-2xl sm:rounded-3xl' : 'rounded-t-[28px] sm:rounded-3xl';

  const content = (
    <div
      className={`app-modal-backdrop ${placementClass} bg-slate-950/65 backdrop-blur-xs animate-fade-in ${backdropClassName}`}
      onClick={(event) => {
        if (event.target === event.currentTarget) onCloseRef.current();
      }}
    >
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        onClick={(event) => event.stopPropagation()}
        className={`relative flex max-h-full w-full ${maxWidthClass} flex-col overflow-hidden bg-white text-slate-900 shadow-2xl border border-slate-200/90 dark:border-slate-700/90 dark:bg-slate-900 dark:text-slate-100 ${radiusClass} animate-slide-up ${panelClassName}`}
      >
        {placement === 'bottom' && !hideHandle && (
          <div className="flex shrink-0 justify-center pt-2 pb-1 sm:hidden" aria-hidden="true">
            <div className="h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
          </div>
        )}
        {children}
      </div>
    </div>
  );

  if (!mounted || typeof document === 'undefined') return null;
  return createPortal(content, document.body);
}
