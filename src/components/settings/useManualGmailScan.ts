'use client';

import { useState } from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { manualGmailSummary, requestManualGmailSync } from '@/lib/utils/gmailClient';
import { MANUAL_SCAN_MAX_ROUNDS } from '@/lib/utils/manualGmailReconcile';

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
  mailboxes: { slot: number; state: 'ready' | 'empty' | 'invalid'; lastConnectedAt?: string;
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
    options?.onStart?.();
    setScanning(true);
    setMessage('');
    setResult(null);
    setProgress('Đang quét Gmail 1 và Gmail 2 trong 15 ngày qua…');
    let added = 0;
    let addedConfirmed = 0;
    let matched = 0;
    let needsReview = 0;
    let checked = 0;
    const errors: string[] = [];
    let blocked = false;
    try {
      for (let round = 1; round <= MANUAL_SCAN_MAX_ROUNDS; round++) {
        if (round > 1) setProgress(`Đã xử lý lượt ${round - 1}, còn thư cần quét — đang xử lý tiếp (lượt ${round})…`);
        const scanResult = await requestManualGmailSync();
        if (scanResult.httpStatus === 403) {
          setMessage(GMAIL_SANDBOX_DISABLED ? 'Gmail đang tắt trong bản xem thử nên chưa quét được. Trên bản chính, nút này sẽ quét 2 Gmail trong 15 ngày qua.' : 'Chưa có quyền quét Gmail. Thử tải lại trang rồi bấm lại.');
          blocked = true;
          break;
        }
        if (scanResult.status === 'error') {
          setMessage('Chưa quét được Gmail. Có thể xem lại thời gian quét hoặc thử lại.');
          blocked = true;
          break;
        }
        if (scanResult.status === 'cooldown') {
          setMessage('Gmail đang quét hoặc vừa quét xong. Đợi ít phút rồi bấm lại.');
          blocked = true;
          break;
        }
        if (scanResult.status === 'unconfigured') {
          setMessage('Chưa cấu hình tài khoản Gmail nào.');
          blocked = true;
          break;
        }
        if (scanResult.error === 'invalid_import_from') {
          setMessage('Mốc GMAIL_IMPORT_FROM chưa hợp lệ. Hãy kiểm tra cấu hình Vercel.');
          blocked = true;
          break;
        }
        added += scanResult.added;
        addedConfirmed += scanResult.addedConfirmed;
        matched += scanResult.matched;
        needsReview += scanResult.needsReview;
        checked += scanResult.checked;
        for (const mailbox of (scanResult.mailboxes ?? []).filter(mailbox => mailbox.status === 'error')) {
          errors.push(`Gmail ${mailbox.slot} chưa quét được${mailbox.errorStage ? ` (lỗi khi ${scanStages[mailbox.errorStage]})` : ''}. Kết quả của Gmail còn lại vẫn giữ nguyên.`);
        }
        if (!scanResult.partial) break;
        if (round === MANUAL_SCAN_MAX_ROUNDS) {
          errors.push('Vẫn còn thư chưa quét hết sau nhiều lượt, bấm lại để quét tiếp.');
        }
      }
      if (!blocked) {
        setResult({ summary: manualGmailSummary({ success: true, status: 'complete', added,
          addedConfirmed, matched, needsReview, checked, partial: false, mailboxes: [] }),
          errors, needsReview });
        if (typeof window !== 'undefined') window.dispatchEvent(new Event('supernabo:gmail-reconcile-updated'));
      }
      if (added || matched || needsReview) await fetchFromCloud(true);
      await options?.onFinished?.();
    } catch {
      setMessage('Chưa nhận được kết quả quét tay. Có thể xem lại thời gian quét hoặc thử lại.');
    } finally {
      setProgress('');
      setScanning(false);
    }
  }

  return { scanning, message, progress, result, runManual, clearMessage: () => setMessage('') };
}
