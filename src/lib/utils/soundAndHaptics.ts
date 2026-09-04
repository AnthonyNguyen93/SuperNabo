'use client';

// Web Audio API singleton for zero-latency tactile click sounds on mobile & desktop
let audioCtx: AudioContext | null = null;
let lastSoundTime = 0;
let isAudioUnlocked = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/**
 * Tự động unlock AudioContext trên thiết bị di động (iOS Safari & Android)
 * iOS Safari chặn audio cho đến khi có một tương tác chạm (touch/click) đầu tiên.
 */
export function unlockAudioEngine() {
  if (typeof window === 'undefined' || isAudioUnlocked) return;
  const ctx = getAudioContext();
  if (ctx) {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    try {
      // Phát 1 buffer im lặng để mở khóa hardware audio output của điện thoại
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
      isAudioUnlocked = true;
    } catch {
      // Bỏ qua lỗi nếu trình duyệt chưa sẵn sàng
    }
  }
}

// Lắng nghe tương tác đầu tiên để kích hoạt âm thanh trên điện thoại
if (typeof window !== 'undefined') {
  const unlockEvents = ['touchstart', 'touchend', 'pointerdown', 'click'];
  const handleFirstInteraction = () => {
    unlockAudioEngine();
    unlockEvents.forEach((ev) => window.removeEventListener(ev, handleFirstInteraction));
  };
  unlockEvents.forEach((ev) => window.addEventListener(ev, handleFirstInteraction, { passive: true }));
}

/**
 * Kích hoạt rung phản hồi trên điện thoại (Haptic feedback)
 */
export function triggerHaptic(duration: number | number[] = 14) {
  if (typeof window !== 'undefined' && 'navigator' in window && navigator.vibrate) {
    try {
      navigator.vibrate(duration as VibratePattern);
    } catch {
      // Bỏ qua lỗi rung
    }
  }
}

export type SoundTone = 'tick' | 'pop' | 'success' | 'keypad' | 'operator' | 'delete';

import { useFinanceStore } from '@/store/useFinanceStore';

/**
 * Phát âm thanh phản hồi xúc giác đanh, rõ trên loa điện thoại
 */
export function playTapSound(tone: SoundTone = 'tick') {
  const nowMs = Date.now();
  // Tránh phát đè âm thanh nếu bấm liên tiếp trong < 25ms
  if (nowMs - lastSoundTime < 25) return;
  lastSoundTime = nowMs;

  try {
    triggerHaptic(tone === 'success' ? [15, 30, 20] : 14);

    // Nếu người dùng bật chế độ Chỉ Rung (Vibrate Only) hoặc tắt tiếng
    const isVibrateOnly = useFinanceStore.getState?.()?.isVibrateOnly;
    if (isVibrateOnly) {
      return;
    }

    const ctx = getAudioContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.connect(gain);
    gain.connect(ctx.destination);

    if (tone === 'keypad') {
      // Âm thanh phím số máy tính: Đanh, giòn như phím cơ
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1200, now);
      osc.frequency.exponentialRampToValueAtTime(500, now + 0.035);

      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);

      osc.start(now);
      osc.stop(now + 0.036);
    } else if (tone === 'operator') {
      // Âm thanh toán tử (+ - * / =): Tần số cao hơn, thanh thoát
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1400, now);
      osc.frequency.exponentialRampToValueAtTime(750, now + 0.04);

      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);

      osc.start(now);
      osc.stop(now + 0.042);
    } else if (tone === 'delete') {
      // Âm thanh xóa (C, ⌫): Trầm ấm
      osc.type = 'sine';
      osc.frequency.setValueAtTime(480, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.04);

      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);

      osc.start(now);
      osc.stop(now + 0.042);
    } else if (tone === 'tick') {
      // Âm thanh nút bấm thông thường trong app: Ngắn, sắc nét
      osc.type = 'sine';
      osc.frequency.setValueAtTime(950, now);
      osc.frequency.exponentialRampToValueAtTime(360, now + 0.035);

      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);

      osc.start(now);
      osc.stop(now + 0.036);
    } else if (tone === 'pop') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(560, now);
      osc.frequency.exponentialRampToValueAtTime(950, now + 0.05);

      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

      osc.start(now);
      osc.stop(now + 0.052);
    } else if (tone === 'success') {
      // Âm thanh hoàn thành / lưu thành công
      osc.type = 'sine';
      osc.frequency.setValueAtTime(659.25, now); // Mi (E5)
      osc.frequency.setValueAtTime(987.77, now + 0.06); // Si (B5)

      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

      osc.start(now);
      osc.stop(now + 0.25);
    }
  } catch {
    // Non-critical audio fallback
  }
}

/**
 * Tự động gắn âm thanh phản hồi cho TẤT CẢ các nút bấm, tabs, liên kết trong app
 */
export function setupGlobalTapSounds() {
  if (typeof window === 'undefined' || (window as unknown as { __tapSoundsInit?: boolean }).__tapSoundsInit) return;
  (window as unknown as { __tapSoundsInit?: boolean }).__tapSoundsInit = true;

  document.addEventListener(
    'click',
    (e) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      // Tìm thẻ interactive gần nhất (button, role="button", a, switch)
      const btn = target.closest('button, [role="button"], [role="tab"], input[type="submit"], input[type="button"]');
      if (btn) {
        // Nếu phần tử có data-no-sound thì bỏ qua
        if (btn.getAttribute('data-no-sound') === 'true') return;
        playTapSound('tick');
      }
    },
    { capture: true, passive: true }
  );
}
