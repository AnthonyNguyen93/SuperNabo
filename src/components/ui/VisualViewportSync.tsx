'use client';

import { useEffect } from 'react';

const KEYBOARD_THRESHOLD_PX = 80;

function isEditableElement(target: EventTarget | null): target is HTMLElement {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = (target as HTMLInputElement).type;
    return !['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'color', 'range'].includes(type);
  }
  return false;
}

/**
 * Đồng bộ kích thước khung nhìn thật (window.visualViewport) với biến CSS toàn cục:
 * - --vvh: chiều cao hiển thị thật phía trên bàn phím ảo iOS Safari / PWA.
 * - --vvt: độ trượt dọc của visualViewport khi bàn phím đẩy trang.
 * - --kb: chiều cao bàn phím đang mở (px), gắn data-keyboard-open="true" trên <html>.
 * Đồng thời tự cuộn ô input đang focus vào giữa vùng nhìn thấy để không bao giờ bị che.
 */
export function VisualViewportSync() {
  useEffect(() => {
    const root = document.documentElement;
    let rafId = 0;
    let focusTimer = 0;

    const syncViewport = () => {
      rafId = 0;
      const vv = window.visualViewport;
      if (!vv) {
        root.style.setProperty('--vvh', `${window.innerHeight}px`);
        root.style.setProperty('--vvt', '0px');
        root.style.setProperty('--kb', '0px');
        root.dataset.keyboardOpen = 'false';
        return;
      }

      const height = Math.max(240, Math.round(vv.height));
      const offsetTop = Math.max(0, Math.round(vv.offsetTop));
      const rawKeyboard = Math.round(window.innerHeight - vv.height - vv.offsetTop);
      const keyboardHeight = rawKeyboard >= KEYBOARD_THRESHOLD_PX ? rawKeyboard : 0;

      root.style.setProperty('--vvh', `${height}px`);
      root.style.setProperty('--vvt', `${offsetTop}px`);
      root.style.setProperty('--kb', `${keyboardHeight}px`);
      root.dataset.keyboardOpen = keyboardHeight > 0 ? 'true' : 'false';
    };

    const scheduleSync = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(syncViewport);
    };

    const handleFocusIn = (event: FocusEvent) => {
      if (!isEditableElement(event.target)) return;
      const el = event.target;
      scheduleSync();
      window.clearTimeout(focusTimer);
      focusTimer = window.setTimeout(() => {
        syncViewport();
        if (document.activeElement === el) {
          try {
            el.scrollIntoView({ block: 'center', behavior: 'smooth' });
          } catch {
            el.scrollIntoView();
          }
        }
      }, 220);
    };

    const handleFocusOut = () => {
      window.clearTimeout(focusTimer);
      focusTimer = window.setTimeout(syncViewport, 120);
    };

    syncViewport();

    const vv = window.visualViewport;
    vv?.addEventListener('resize', scheduleSync);
    vv?.addEventListener('scroll', scheduleSync);
    window.addEventListener('resize', scheduleSync);
    window.addEventListener('orientationchange', scheduleSync);
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.clearTimeout(focusTimer);
      vv?.removeEventListener('resize', scheduleSync);
      vv?.removeEventListener('scroll', scheduleSync);
      window.removeEventListener('resize', scheduleSync);
      window.removeEventListener('orientationchange', scheduleSync);
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
    };
  }, []);

  return null;
}
