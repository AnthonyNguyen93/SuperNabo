'use client';

import { useState } from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { manualGmailSummary, requestManualGmailSync } from '@/lib/utils/gmailClient';
import { MANUAL_SCAN_MAX_ROUNDS, type ManualMailboxResult } from '@/lib/utils/manualGmailReconcile';

export const GMAIL_SANDBOX_DISABLED = process.env.NEXT_PUBLIC_DATA_SANDBOX === 'true';

export interface GmailSettingsData {
  configured: boolean;
  importFrom?: string;
  invalidImportFrom?: boolean;
  lastAttemptAt?: string;
  manualLastAt?: string;
  manualChecked?: number;
  manualAdded?: number;
  manualMatched?: number;
  manualNeedsReview?: number;
  manualPartial?: boolean;
  reconcileQueueCount?: number;
  mailboxes: { slot: number; manual?: Partial<ManualMailboxResult> & { attemptedAt?: string }; state: 'ready' | 'empty' | 'invalid'; lastConnectedAt?: string;
    lastSyncedAt?: string; lastScanStatus?: 'complete' | 'partial' | 'error'; scanErrorStage?: 'connect' | 'search' | 'read' | 'save'; checked?: number; added?: number }[];
  triageThreshold: number;
  logs: { at: string; status: string; bankCode?: string; reportedBalance?: number; balanceAfter?: number; reason?: string; scanErrors?: { slot: number; stage: 'connect' | 'search' | 'read' | 'save' }[] }[];
}

export async function loadGmailSettings(): Promise<GmailSettingsData> {
  const response = await fetch('/api/sync/gmail', { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw Error('Chưa tải được cài đặt Gmail.');
  return response.json();
}

export interface ManualScanResult {
  mailboxes: ManualMailboxResult[];
  summary: string;
  errors: string[];
  needsReview: number;
}

const scanStages = { connect: 'kết nối IMAP', search: 'tìm thư ngân hàng', read: 'đọc thư', save: 'lưu kết quả' };

// Quét tay ("Cập nhật giao dịch") dùng chung cho Cài đặt và thẻ nút trên
// Tổng quan: quét cả hai Gmail trong 15 ngày gần nhất theo thời điểm thư
// đến. Server trả về theo từng lượt; còn thư chưa quét hết thì gọi tiếp
// lượt sau (dùng chỗ dừng đã lưu trên server). Một Gmail lỗi vẫn giữ kết
// quả của Gmail còn lại.
export function useManualGmailScan(options?: {
  onStart?: () => void;
  onFinished?: () => Promise<void> | void;
}) {
  const [scanning, setScanning] = useState(false);
  const [message, setMessage] = useState('');
  const [progress, setProgress] = useState('');
  const [result, setResult] = useState<ManualScanResult | null>(null);
  const fetchFromCloud = useFinanceStore(state => state.fetchFromCloud);

  async function runManual() {
    if (scanning) return;
    if (GMAIL_SANDBOX_DISABLED) {
      setMessage('Gmail đang tắt trong bản xem thử. Không có thư nào được đọc.');
      return;
    }
    options?.onStart?.();
    setScanning(true);
    setMessage('');
    setResult(null);
    setProgress('Đang quét thư ngân hàng trong 15 ngày qua…');
    let added = 0;
    let addedConfirmed = 0;
    let matched = 0;
    let needsReview = 0;
    let checked = 0;
    const errors: string[] = [];
    const bySlot = new Map<number, ManualMailboxResult>();
    let rounds = 0;
    let complete = false;
    try {
      for (let round = 1; round <= MANUAL_SCAN_MAX_ROUNDS; round++) {
        if (round > 1) setProgress(`Đã xử lý lượt ${round - 1}, còn thư cần quét — đang xử lý tiếp (lượt ${round})…`);
        const scanResult = await requestManualGmailSync(round > 1);
        if (scanResult.error === 'invalid_import_from') {
          setMessage('Mốc GMAIL_IMPORT_FROM chưa hợp lệ. Hãy kiểm tra cấu hình Vercel.');
          break;
        }
        if (scanResult.httpStatus === 403 || scanResult.httpStatus === 401) {
          setMessage('Chưa có quyền quét Gmail. Thử tải lại trang rồi bấm lại.');
          break;
        }
        if (scanResult.status === 'cooldown') {
          setMessage('Gmail đang quét hoặc vừa quét xong. Đợi ít phút rồi bấm lại.');
          break;
        }
        if (scanResult.status === 'unconfigured') {
          setMessage('Chưa cấu hình tài khoản Gmail nào.');
          break;
        }
        // HTTP 502 can include valid changes from another mailbox. Keep them,
        // but never report an empty inbox on an incomplete or invalid response.
        if (!['complete', 'partial', 'error'].includes(scanResult.status) ||
            ![scanResult.added, scanResult.addedConfirmed, scanResult.matched, scanResult.needsReview, scanResult.checked]
              .every(count => Number.isSafeInteger(count) && count >= 0)) {
          throw Error('Invalid scan response');
        }
        rounds++;
        added += scanResult.added;
        addedConfirmed += scanResult.addedConfirmed;
        matched += scanResult.matched;
        needsReview += scanResult.needsReview;
        checked += scanResult.checked;
        for (const mailbox of scanResult.mailboxes ?? []) {
          const previous = bySlot.get(mailbox.slot);
          const total = { ...mailbox };
          for (const field of ['checked', 'added', 'matched', 'needsReview', 'alreadyProcessed'] as const) {
            total[field] = (previous?.[field] ?? 0) + (mailbox[field] ?? 0);
          }
          bySlot.set(mailbox.slot, total);
          if (mailbox.status === 'error') {
            errors.push(`Gmail ${mailbox.slot} chưa quét được${mailbox.errorStage ? ` (lỗi khi ${scanStages[mailbox.errorStage]})` : ''}. Kết quả của Gmail còn lại vẫn giữ nguyên.`);
          }
        }
        for (const slot of scanResult.failedMailboxes ?? []) {
          if (!bySlot.has(slot)) errors.push(`Gmail ${slot} chưa quét được. Kiểm tra cấu hình địa chỉ và mật khẩu ứng dụng.`);
        }
        if (scanResult.status === 'error' || !scanResult.success) {
          if (!errors.length) errors.push('Quét Gmail chưa hoàn tất. Hãy kiểm tra rồi thử lại.');
          break;
        }
        if (!scanResult.partial) { complete = true; break; }
        if (round === MANUAL_SCAN_MAX_ROUNDS) {
          errors.push('Vẫn còn thư chưa quét hết sau nhiều lượt, bấm lại để quét tiếp.');
        }
      }
    } catch {
      setMessage('Chưa nhận được kết quả quét tay. Kiểm tra kết nối rồi thử lại.');
    }
    try {
      if (rounds > 0) {
        const changed = added || matched || needsReview;
        if (!await fetchFromCloud(true)) {
          errors.push('Chưa tải được thay đổi về thiết bị. Bấm Đồng bộ trước khi nhập thêm.');
        }
        const summary = !changed && !complete ? 'Chưa kiểm tra được toàn bộ thư.' :
          manualGmailSummary({ success: true, status: 'complete', added, addedConfirmed, matched,
            needsReview, checked, partial: false, mailboxes: [] });
        setResult({ summary, errors, needsReview, mailboxes: Array.from(bySlot.values()) });
        window.dispatchEvent(new Event('supernabo:gmail-reconcile-updated'));
      }
      await options?.onFinished?.();
    } catch {
      setMessage('Chưa tải được trạng thái Gmail mới nhất.');
    } finally {
      setProgress('');
      setScanning(false);
    }
  }

  return { scanning, message, progress, result, runManual, clearMessage: () => setMessage('') };
}
