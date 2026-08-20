'use client';

import React, { useState } from 'react';
import { format } from 'date-fns';
import { useFinanceStore } from '@/store/useFinanceStore';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { MemberProfile } from '@/types';
import {
  Download,
  Upload,
  RotateCcw,
  Key,
  Copy,
  Check,
  Terminal,
  Smartphone,
  Plus,
  Trash2,
  Edit3,
  X,
  Sparkles,
  ShieldAlert,
  Send,
  Zap,
  Users,
  RefreshCw,
  Share2,
  UserPlus,
  Mail,
  FileCode,
  Play,
  CheckCircle2,
  ExternalLink,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

export const SettingsView: React.FC = () => {
  const {
    webhookApiKey,
    setWebhookApiKey,
    familySyncCode,
    setFamilySyncCode,
    fetchFromCloud,
    pushToCloud,
    lastSyncedAt,
    isSyncing,
    exportDataJSON,
    importDataJSON,
    resetToSeedData,
    loadSampleDemoData,
    clearAllDataToZero,
    categories,
    addCategory,
    deleteCategory,
    members,
    addMember,
    updateMember,
    deleteMember,
  } = useFinanceStore();

  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);
  const [syncCodeInput, setSyncCodeInput] = useState(familySyncCode);

  const [testPayload, setTestPayload] = useState(
    `Thong bao: The MB *6868 vua thanh toan so tien 350,000 VND tai HIGHLANDS COFFEE luc ${format(new Date(), 'dd/MM/yyyy HH:mm')}`
  );
  const [webhookTestStatus, setWebhookTestStatus] = useState<string | null>(null);

  // Form thêm danh mục
  const [newCatName, setNewCatName] = useState('');
  const [newCatType, setNewCatType] = useState<'EXPENSE' | 'INCOME'>('EXPENSE');
  const [newCatIcon, setNewCatIcon] = useState('Sparkles');
  const [newCatColor, setNewCatColor] = useState('#ec4899');
  const [newCatKeywords, setNewCatKeywords] = useState('');

  // Form thêm thành viên mới
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberAvatar, setNewMemberAvatar] = useState('🧑');
  const [newMemberColor, setNewMemberColor] = useState('#3b82f6');

  // Form chỉnh sửa thành viên
  const [editingMember, setEditingMember] = useState<MemberProfile | null>(null);
  const [editMemberName, setEditMemberName] = useState('');
  const [editMemberAvatar, setEditMemberAvatar] = useState('');
  const [editMemberColor, setEditMemberColor] = useState('');

  const handleCopyCode = () => {
    navigator.clipboard.writeText(familySyncCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const wifeShareUrl = typeof window !== 'undefined' ? `${window.location.origin}` : 'http://192.168.1.30:3000';

  const handleCopyLink = () => {
    navigator.clipboard.writeText(wifeShareUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleSaveSyncCode = () => {
    if (syncCodeInput.trim()) {
      setFamilySyncCode(syncCodeInput);
      alert(`Đã cập nhật Mã Gia Đình: ${syncCodeInput.toUpperCase()}`);
    }
  };

  const [isAutomationExpanded, setIsAutomationExpanded] = useState(true);
  const [isDataManagementExpanded, setIsDataManagementExpanded] = useState(false);
  const [isMembersExpanded, setIsMembersExpanded] = useState(false);
  const [isCategoriesExpanded, setIsCategoriesExpanded] = useState(false);

  const [copiedGasScript, setCopiedGasScript] = useState(false);

  const googleAppsScriptCode = `/**
 * ============================================================================
 * NABO FINAL - TỰ ĐỘNG HÓA GMAIL BÓC TÁCH BIẾN ĐỘNG SỐ DƯ 24/7
 * ============================================================================
 * - Hỗ trợ tự động: MBBank, BIDV, VPBank, Shopee Paylater
 * - Chạy ngầm độc lập trên Cloud của Google, không cần mở app hay điện thoại
 */

const NABO_CONFIG = {
  WEBHOOK_URL: '${wifeShareUrl}/api/v1/webhook/ingest',
  API_KEY: '${webhookApiKey}',
  FAMILY_CODE: '${familySyncCode}',
  LABEL_NAME: 'Nabo/Da_Xu_Ly'
};

function autoSyncBankEmailsToNabo() {
  let label = GmailApp.getUserLabelByName(NABO_CONFIG.LABEL_NAME);
  if (!label) {
    label = GmailApp.createLabel(NABO_CONFIG.LABEL_NAME);
  }

  // Quét các email ngân hàng và Shopee mới chưa đọc
  const searchQuery = 'is:unread -label:' + NABO_CONFIG.LABEL_NAME + ' (' +
    'from:(mbbank OR bidv OR vpbank OR shopee) OR ' +
    'subject:(SPayLater OR "biến động số dư" OR "giao dịch" OR "sao kê" OR "thanh toán thành công" OR "phát sinh giao dịch")' +
  ')';

  const threads = GmailApp.search(searchQuery, 0, 10);
  Logger.log('Tìm thấy ' + threads.length + ' luồng email ngân hàng mới.');

  for (let i = 0; i < threads.length; i++) {
    const messages = threads[i].getMessages();
    for (let j = 0; j < messages.length; j++) {
      const msg = messages[j];
      if (msg.isUnread()) {
        const subject = msg.getSubject();
        const from = msg.getFrom();
        const plainBody = msg.getPlainBody();
        const date = msg.getDate().toISOString();

        const fullContent = 'TIÊU ĐỀ: ' + subject + '\\nNGƯỜI GỬI: ' + from + '\\nNGÀY: ' + date + '\\n\\n' + plainBody;

        try {
          const payload = JSON.stringify({
            rawMessage: fullContent,
            subject: subject,
            from: from,
            date: date,
            apiKey: NABO_CONFIG.API_KEY,
            familyCode: NABO_CONFIG.FAMILY_CODE
          });

          const options = {
            method: 'post',
            contentType: 'application/json',
            payload: payload,
            muteHttpExceptions: true
          };

          const response = UrlFetchApp.fetch(NABO_CONFIG.WEBHOOK_URL + '?familyCode=' + NABO_CONFIG.FAMILY_CODE, options);
          Logger.log('Đã gửi tới Nabo: ' + response.getContentText());

          msg.markRead();
          threads[i].addLabel(label);
        } catch (err) {
          Logger.log('Lỗi khi gửi webhook: ' + err.toString());
        }
      }
    }
  }
}
`;

  const handleCopyGasScript = () => {
    navigator.clipboard.writeText(googleAppsScriptCode);
    setCopiedGasScript(true);
    setTimeout(() => setCopiedGasScript(false), 2500);
  };

  const testPresets = [
    {
      title: '🏦 MBBank (Chồng)',
      desc: 'Cà phê Highlands',
      payload: `MBBank: TK 99998888 GD: -450,000VND ${format(new Date(), 'dd/MM/yyyy HH:mm')}. ND: Highlands Coffee Tran Duy Hung`,
    },
    {
      title: '🏦 BIDV Lương (Vợ)',
      desc: 'Nhận lương chuyển khoản',
      payload: `BIDV: TK 12345678 bien dong: +26,000,000 VND ngay ${format(new Date(), 'dd/MM/yyyy')}. ND: Tap doan Giao Duc chuyen luong Thang 8`,
    },
    {
      title: '💳 Thẻ TD VPBank (Vợ)',
      desc: 'Quẹt thẻ Uniqlo',
      payload: `VPBank: The tin dung *8989 thanh toan 1,450,000 VND tai UNIQLO VINCOM luc 15:40 ${format(new Date(), 'dd/MM/yyyy')}`,
    },
    {
      title: '🛍️ Shopee Paylater',
      desc: 'Nồi chiên không dầu',
      payload: `[Shopee] Đơn hàng #240820SPAY đã thanh toán thành công 480.000 đ bằng hình thức SPayLater. Sản phẩm: Nồi chiên không dầu Lock&Lock`,
    },
  ];

  const handleRunPresetTest = async (presetPayload: string) => {
    setTestPayload(presetPayload);
    setWebhookTestStatus('Đang gửi test tới Webhook...');
    try {
      const res = await fetch(`/api/v1/webhook/ingest?familyCode=${encodeURIComponent(familySyncCode)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': webhookApiKey,
        },
        body: JSON.stringify({ rawMessage: presetPayload, apiKey: webhookApiKey, familyCode: familySyncCode }),
      });

      const json = await res.json();
      if (res.ok && json.success) {
        setWebhookTestStatus(`✅ Đã bóc tách thành công! ${json.data?.transaction?.note || 'Giao dịch'} (${json.data?.transaction?.amount?.toLocaleString('vi-VN')} đ)`);
        await fetchFromCloud(true);
      } else {
        setWebhookTestStatus(`❌ Thất bại: ${json.error || 'Lỗi xử lý'}`);
      }
    } catch (e: any) {
      setWebhookTestStatus(`❌ Lỗi kết nối: ${e.message}`);
    }
  };

  const handleCopyKey = () => {
    navigator.clipboard.writeText(webhookApiKey);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
  };

  const curlCommand = `curl -X POST https://your-domain.com/api/v1/webhook/ingest \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: ${webhookApiKey}" \\
  -d '{"rawMessage": "Thong bao: The MB *6868 vua thanh toan so tien 500,000 VND tai WINMART"}'`;

  const handleCopyCurl = () => {
    navigator.clipboard.writeText(curlCommand);
    setCopiedCurl(true);
    setTimeout(() => setCopiedCurl(false), 2000);
  };

  const handleExport = () => {
    const jsonStr = exportDataJSON();
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `familyfin-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        const success = importDataJSON(content);
        if (success) {
          alert('Khôi phục dữ liệu thành công!');
        } else {
          alert('File JSON không hợp lệ hoặc sai định dạng!');
        }
      }
    };
    reader.readAsText(file);
  };

  const handleTestWebhook = async () => {
    setWebhookTestStatus('Đang gửi test webhook...');
    try {
      const res = await fetch(`/api/v1/webhook/ingest?familyCode=${encodeURIComponent(familySyncCode)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': webhookApiKey,
        },
        body: JSON.stringify({ rawMessage: testPayload, apiKey: webhookApiKey, familyCode: familySyncCode }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setWebhookTestStatus(`✅ Thành công! Đã bóc tách: ${data.data?.transaction?.note || 'Giao dịch'} (${data.data?.transaction?.amount?.toLocaleString('vi-VN')} đ)`);
        await fetchFromCloud(true);
      } else {
        setWebhookTestStatus(`❌ Thất bại: ${data.error || 'Lỗi xử lý'}`);
      }
    } catch (e: any) {
      setWebhookTestStatus(`❌ Lỗi kết nối: ${e.message}`);
    }
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;

    addCategory({
      name: newCatName.trim(),
      type: newCatType,
      icon: newCatIcon,
      color: newCatColor,
      isDefault: false,
      keywords: newCatKeywords.split(',').map((k) => k.trim().toLowerCase()).filter(Boolean),
    });

    setNewCatName('');
    setNewCatKeywords('');
  };

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberName.trim()) return;

    addMember({
      name: newMemberName.trim(),
      avatar: newMemberAvatar.trim() || '🧑',
      color: newMemberColor,
      isDefault: false,
    });

    setNewMemberName('');
    setNewMemberAvatar('🧑');
  };

  const handleOpenEditMember = (mem: MemberProfile) => {
    setEditingMember(mem);
    setEditMemberName(mem.name);
    setEditMemberAvatar(mem.avatar || '🧑');
    setEditMemberColor(mem.color || '#3b82f6');
  };

  const handleSaveEditMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember || !editMemberName.trim()) return;

    updateMember(editingMember.id, {
      name: editMemberName.trim(),
      avatar: editMemberAvatar.trim() || '🧑',
      color: editMemberColor,
    });

    setEditingMember(null);
  };

  return (
    <div className="space-y-5">
      {/* 1. Đồng Bộ Gia Đình 2 Vợ Chồng (Cloud Sync) */}
      <div className="glass-card rounded-3xl p-5 sm:p-6 border border-emerald-500/30 bg-emerald-500/5 dark:bg-emerald-950/20 shadow-sm">
        <div className="flex items-center justify-between mb-3.5">
          <div className="flex items-center space-x-2.5">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                Đồng Bộ Thời Gian Thực (Chồng & Vợ)
              </h3>
              <p className="text-xs text-slate-500">
                Dữ liệu tự động đồng bộ 2 chiều tức thì giữa điện thoại 2 vợ chồng
              </p>
            </div>
          </div>
        </div>

        {/* Family Sync Code Box */}
        <div className="space-y-3.5">
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-xs uppercase font-bold text-slate-400 block">
                Mã Kết Nối Gia Đình (Family Sync Code)
              </span>
              <div className="flex items-center space-x-2 mt-1.5 flex-wrap gap-y-2">
                <input
                  type="text"
                  value={syncCodeInput}
                  onChange={(e) => setSyncCodeInput(e.target.value.toUpperCase())}
                  className="min-h-[40px] text-sm font-mono font-extrabold bg-slate-100 dark:bg-slate-800 px-3.5 py-1.5 rounded-xl text-emerald-600 dark:text-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 w-48"
                />
                {syncCodeInput !== familySyncCode && (
                  <button
                    type="button"
                    onClick={handleSaveSyncCode}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm active:scale-95 transition-all cursor-pointer"
                  >
                    Lưu mã
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={handleCopyCode}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 text-xs sm:text-sm font-bold flex items-center space-x-1.5 transition-all active:scale-95 cursor-pointer"
                title="Sao chép mã"
              >
                {copiedCode ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                <span>{copiedCode ? 'Đã chép' : 'Sao chép'}</span>
              </button>

              <button
                type="button"
                onClick={() => fetchFromCloud(true)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs sm:text-sm font-extrabold flex items-center space-x-1.5 shadow-md shadow-emerald-500/20 transition-all cursor-pointer"
                title="Đồng bộ ngay"
              >
                <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>Đồng bộ</span>
              </button>
            </div>
          </div>

          {/* Share Link to Wife's iPhone */}
          <div className="p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-xs sm:text-sm font-bold text-indigo-900 dark:text-indigo-200 block">
                Link mở trên iPhone của Vợ:
              </span>
              <p className="text-xs text-slate-500 font-mono mt-0.5">{wifeShareUrl}</p>
            </div>
            <button
              type="button"
              onClick={handleCopyLink}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white text-xs sm:text-sm font-bold flex items-center justify-center space-x-1.5 shadow-md shadow-indigo-500/20 transition-all cursor-pointer shrink-0"
            >
              {copiedLink ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
              <span>{copiedLink ? 'Đã chép link' : 'Gửi link cho Vợ'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Tự Động Hóa Gmail & Webhook Ingestion 24/7 */}
      <div className="glass-card rounded-3xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
        <div
          role="button"
          onClick={() => setIsAutomationExpanded(!isAutomationExpanded)}
          className="flex items-center justify-between cursor-pointer select-none"
        >
          <div className="flex items-center space-x-2.5">
            <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center space-x-2">
                <span>Tự Động Hóa Gmail & Webhook 24/7</span>
                <span className="text-[10px] uppercase font-black px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  Khuyên dùng
                </span>
              </h3>
              <p className="text-xs text-slate-500">
                Tự động bóc tách email biến động số dư (MBBank, BIDV, VPBank, Shopee Paylater)
              </p>
            </div>
          </div>
          <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500">
            {isAutomationExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </div>
        </div>

        {isAutomationExpanded && (
          <div className="space-y-6 pt-2 animate-slide-up">
            {/* PHẦN 1: GOOGLE APPS SCRIPT (GMAIL AUTOMATION 24/7) */}
            <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-br from-indigo-50/80 via-white to-indigo-50/40 dark:from-slate-800/80 dark:via-slate-900 dark:to-slate-800/40 border border-indigo-200/80 dark:border-indigo-800/60 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-indigo-100 dark:border-indigo-900/50">
                <div className="flex items-center space-x-2.5">
                  <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-md shadow-indigo-600/30">
                    <Mail className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-extrabold text-indigo-950 dark:text-indigo-100">
                      Google Apps Script (Tự động đọc Gmail 100% trên Cloud)
                    </h4>
                    <p className="text-xs text-indigo-700/80 dark:text-indigo-300/80">
                      Chạy ngầm 24/7, không cần mở máy, không tốn pin điện thoại
                    </p>
                  </div>
                </div>

                <div className="flex items-center space-x-2">
                  <a
                    href="https://script.google.com/home/start"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center space-x-1.5 transition-all shadow-2xs"
                  >
                    <span>Mở Google Script</span>
                    <ExternalLink className="w-3.5 h-3.5 opacity-70" />
                  </a>

                  <button
                    type="button"
                    onClick={handleCopyGasScript}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white text-xs sm:text-sm font-extrabold flex items-center space-x-1.5 shadow-md shadow-indigo-600/25 transition-all cursor-pointer"
                  >
                    {copiedGasScript ? <Check className="w-4 h-4 text-emerald-300" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedGasScript ? 'Đã sao chép Script!' : 'Sao chép Toàn Bộ Mã Script'}</span>
                  </button>
                </div>
              </div>

              {/* 3 Bước thiết lập cực nhanh */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 my-4">
                <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 flex flex-col justify-between">
                  <div>
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 text-xs font-black mb-2">
                      1
                    </span>
                    <h5 className="text-xs font-extrabold text-slate-900 dark:text-white">Mở Google Script</h5>
                    <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                      Vào <strong>script.google.com</strong> bằng tài khoản Gmail của bạn (hoặc của Vợ) $\rightarrow$ Bấm <strong>"Dự án mới" (New Project)</strong>.
                    </p>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 flex flex-col justify-between">
                  <div>
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 text-xs font-black mb-2">
                      2
                    </span>
                    <h5 className="text-xs font-extrabold text-slate-900 dark:text-white">Dán Mã Kịch Bản</h5>
                    <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                      Bấm nút <strong>"Sao chép Toàn Bộ Mã Script"</strong> ở trên $\rightarrow$ Xóa sạch code mặc định và dán đoạn mã này vào.
                    </p>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 flex flex-col justify-between">
                  <div>
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 text-xs font-black mb-2">
                      3
                    </span>
                    <h5 className="text-xs font-extrabold text-slate-900 dark:text-white">Cấp Quyền & Kích Hoạt</h5>
                    <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                      Bấm <strong>Chạy (Run)</strong> để cấp quyền Gmail 1 lần $\rightarrow$ Vào mục <strong>Kích hoạt (Triggers ⏰)</strong> chọn chạy <strong>mỗi 1 phút / 5 phút</strong>.
                    </p>
                  </div>
                </div>
              </div>

              {/* Script Code Preview */}
              <div className="relative rounded-2xl bg-slate-900 text-slate-200 font-mono text-[11px] p-3.5 overflow-hidden">
                <div className="flex items-center justify-between pb-2 border-b border-slate-800 text-slate-400 text-xs">
                  <span className="flex items-center space-x-1.5">
                    <FileCode className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Nabo_Gmail_Automation.gs (Đã tự động gán API Key & Family Code)</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyGasScript}
                    className="hover:text-white flex items-center space-x-1 cursor-pointer"
                  >
                    {copiedGasScript ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedGasScript ? 'Đã sao chép' : 'Sao chép'}</span>
                  </button>
                </div>
                <pre className="mt-2.5 max-h-40 overflow-y-auto whitespace-pre-wrap text-indigo-300 text-[11px] leading-relaxed">
                  {googleAppsScriptCode}
                </pre>
              </div>
            </div>

            {/* PHẦN 2: THỬ NGHIỆM BÓC TÁCH EMAIL / WEBHOOK TRỰC TIẾP (1 CHẠM) */}
            <div className="p-4 sm:p-5 rounded-3xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/60">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center space-x-2">
                    <span>⚡ Thử Nghiệm Bóc Tách Email / Webhook (1 Chạm)</span>
                  </h4>
                  <p className="text-xs text-slate-500">
                    Bấm vào các nút dưới đây để mô phỏng nhận mail từ MBBank, BIDV, VPBank và Shopee Paylater
                  </p>
                </div>
              </div>

              {/* 4 Nút Preset Thử Nghiệm Nhanh */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5 mb-4">
                {testPresets.map((preset, index) => (
                  <button
                    key={index}
                    type="button"
                    onClick={() => handleRunPresetTest(preset.payload)}
                    className="min-h-[56px] p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 hover:border-indigo-500 dark:hover:border-indigo-500 hover:shadow-md transition-all text-left flex flex-col justify-between cursor-pointer active:scale-95 group"
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                        {preset.title}
                      </span>
                      <Play className="w-3 h-3 text-indigo-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                    </div>
                    <span className="text-[10px] text-slate-500 mt-1">{preset.desc}</span>
                  </button>
                ))}
              </div>

              {/* Custom Input & Test Result */}
              <div className="space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={testPayload}
                    onChange={(e) => setTestPayload(e.target.value)}
                    placeholder="Nhập nội dung tin nhắn hoặc email cần bóc tách..."
                    className="flex-1 min-h-[44px] px-4 py-2 text-xs sm:text-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={handleTestWebhook}
                    className="min-h-[44px] px-4 sm:px-5 py-2 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold shadow-md shadow-indigo-500/20 active:scale-95 transition-all flex items-center space-x-1.5 shrink-0 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>Gửi Test</span>
                  </button>
                </div>

                {webhookTestStatus && (
                  <div className="p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs sm:text-sm font-bold text-indigo-900 dark:text-indigo-200 flex items-center space-x-2 animate-fade-in">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>{webhookTestStatus}</span>
                  </div>
                )}
              </div>
            </div>

            {/* PHẦN 3: CÁC THÔNG SỐ KẾT NỐI (API KEY & CURL) */}
            <div className="space-y-3">
              {/* API Key Box */}
              <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between">
                <div className="flex items-center space-x-2.5 min-w-0">
                  <Key className="w-5 h-5 text-indigo-500 shrink-0" />
                  <div className="min-w-0">
                    <span className="text-xs uppercase font-bold text-slate-400 block">Webhook API Key</span>
                    <input
                      type="text"
                      value={webhookApiKey}
                      onChange={(e) => setWebhookApiKey(e.target.value)}
                      className="text-xs sm:text-sm font-mono font-bold bg-transparent text-slate-800 dark:text-slate-200 focus:outline-none w-full"
                    />
                  </div>
                </div>
                <button
                  onClick={handleCopyKey}
                  className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:text-indigo-600 shadow-sm transition-all flex items-center justify-center cursor-pointer active:scale-95"
                  title="Sao chép API Key"
                >
                  {copiedKey ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>

              {/* cURL & iOS Shortcuts */}
              <div className="p-3.5 rounded-2xl bg-slate-900 text-slate-200 font-mono text-xs relative overflow-hidden">
                <div className="flex items-center justify-between pb-2 border-b border-slate-800 text-slate-400 text-xs">
                  <span className="flex items-center space-x-1.5">
                    <Terminal className="w-4 h-4" />
                    <span>POST /api/v1/webhook/ingest</span>
                  </span>
                  <button onClick={handleCopyCurl} className="min-h-[32px] px-2 rounded-lg hover:text-white flex items-center space-x-1 cursor-pointer">
                    {copiedCurl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedCurl ? 'Đã sao chép' : 'Sao chép'}</span>
                  </button>
                </div>
                <pre className="mt-2.5 whitespace-pre-wrap overflow-x-auto text-[11px] text-indigo-300">
                  {curlCommand}
                </pre>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. Quản Lý Dữ Liệu & Sao Lưu (Mặc định thu gọn, ấn để mở rộng) */}
      <div className="glass-card rounded-3xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
        <div
          role="button"
          onClick={() => setIsDataManagementExpanded(!isDataManagementExpanded)}
          className="flex items-center justify-between cursor-pointer select-none"
        >
          <div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center space-x-2">
              <span>Quản Lý & Sao Lưu Dữ Liệu</span>
            </h3>
            <p className="text-xs text-slate-500">
              Nạp dữ liệu mẫu, làm sạch về 0đ hoặc xuất/nhập file sao lưu JSON
            </p>
          </div>
          <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500">
            {isDataManagementExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </div>
        </div>

        {isDataManagementExpanded && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 animate-slide-up">
            {/* Nạp Dữ Liệu Mẫu */}
            <button
              type="button"
              onClick={() => {
                loadSampleDemoData();
                alert('Đã nạp bộ dữ liệu mẫu thành công!');
              }}
              className="min-h-[80px] p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 flex flex-col items-center justify-center space-y-1.5 transition-all active:scale-95 cursor-pointer shadow-2xs"
            >
              <Sparkles className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              <span className="text-xs sm:text-sm font-bold text-indigo-900 dark:text-indigo-200 text-center">Nạp dữ liệu mẫu</span>
              <span className="text-[10px] text-indigo-500 text-center font-medium">Dùng thử biểu đồ</span>
            </button>

            {/* Xóa Sạch Về 0đ */}
            <button
              type="button"
              onClick={() => {
                if (confirm('Bạn có chắc chắn muốn xóa sạch toàn bộ giao dịch và đặt số dư ví về 0đ để bắt đầu ghi chép thực tế?')) {
                  clearAllDataToZero();
                  alert('Đã làm sạch toàn bộ dữ liệu về 0đ!');
                }
              }}
              className="min-h-[80px] p-4 rounded-2xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 hover:bg-rose-100 dark:hover:bg-rose-900/40 flex flex-col items-center justify-center space-y-1.5 transition-all active:scale-95 cursor-pointer shadow-2xs"
            >
              <RotateCcw className="w-5 h-5 text-rose-500" />
              <span className="text-xs sm:text-sm font-bold text-rose-900 dark:text-rose-200 text-center">Xóa sạch về 0đ</span>
              <span className="text-[10px] text-rose-500 text-center font-medium">Bắt đầu dùng thật</span>
            </button>

            {/* Export JSON */}
            <button
              type="button"
              onClick={handleExport}
              className="min-h-[80px] p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 hover:border-indigo-500 flex flex-col items-center justify-center space-y-1.5 transition-all active:scale-95 cursor-pointer shadow-2xs"
            >
              <Download className="w-5 h-5 text-slate-700 dark:text-slate-300" />
              <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 text-center">Xuất file JSON</span>
              <span className="text-[10px] text-slate-400 text-center font-medium">Tải bản sao lưu</span>
            </button>

            {/* Import JSON */}
            <label className="min-h-[80px] p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 hover:border-emerald-500 flex flex-col items-center justify-center space-y-1.5 transition-all active:scale-95 cursor-pointer shadow-2xs">
              <Upload className="w-5 h-5 text-emerald-500" />
              <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 text-center">Nhập file JSON</span>
              <span className="text-[10px] text-slate-400 text-center font-medium">Khôi phục dữ liệu</span>
              <input type="file" accept=".json" onChange={handleImport} className="hidden" />
            </label>
          </div>
        )}
      </div>

      {/* 4. Quản Lý Thành Viên & Vai Trò (Mặc định thu gọn, ấn để mở rộng) */}
      <div className="glass-card rounded-3xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
        <div
          role="button"
          onClick={() => setIsMembersExpanded(!isMembersExpanded)}
          className="flex items-center justify-between cursor-pointer select-none"
        >
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                Quản Lý Thành Viên & Vai Trò ({members.length})
              </h3>
              <p className="text-xs text-slate-500">
                Tùy chỉnh tên, emoji đại diện và màu sắc cho Gia đình hoặc Nhóm bạn
              </p>
            </div>
          </div>
          <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500">
            {isMembersExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </div>
        </div>

        {isMembersExpanded && (
          <div className="pt-2 space-y-4 animate-slide-up">
            {/* Member Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {members.map((mem) => (
                <div
                  key={mem.id}
                  className="p-3.5 rounded-2xl border flex items-center justify-between transition-all"
                  style={{
                    backgroundColor: mem.color ? `${mem.color}12` : '#6366f112',
                    borderColor: mem.color ? `${mem.color}30` : '#6366f130',
                  }}
                >
                  <div className="flex items-center space-x-3 min-w-0">
                    <div
                      className="w-10 h-10 rounded-2xl flex items-center justify-center text-lg shrink-0 shadow-xs"
                      style={{
                        backgroundColor: mem.color ? `${mem.color}25` : '#6366f125',
                      }}
                    >
                      {mem.avatar || '👤'}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center space-x-1.5">
                        <span className="font-extrabold text-sm text-slate-900 dark:text-white truncate">
                          {mem.name}
                        </span>
                        {mem.isDefault && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                            Chung
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-500 font-medium block">
                        Mã: {mem.id}
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center space-x-1 shrink-0 ml-2">
                    <button
                      type="button"
                      onClick={() => handleOpenEditMember(mem)}
                      className="w-9 h-9 min-w-[36px] min-h-[36px] rounded-xl text-slate-500 hover:text-indigo-600 hover:bg-indigo-500/15 active:scale-95 transition-all flex items-center justify-center cursor-pointer"
                      title="Chỉnh sửa thành viên"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    {members.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`Bạn có chắc chắn muốn xóa thành viên "${mem.name}"? Dữ liệu ví và giao dịch cũ sẽ được giữ an toàn.`)) {
                            deleteMember(mem.id);
                          }
                        }}
                        className="w-9 h-9 min-w-[36px] min-h-[36px] rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-500/15 active:scale-95 transition-all flex items-center justify-center cursor-pointer"
                        title="Xóa thành viên"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Add New Member Form */}
            <form onSubmit={handleAddMember} className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 block">
                Thêm thành viên / bạn bè mới:
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs sm:text-sm">
                <input
                  type="text"
                  required
                  placeholder="Tên thành viên (VD: Tuấn, Linh...)"
                  value={newMemberName}
                  onChange={(e) => setNewMemberName(e.target.value)}
                  className="sm:col-span-2 min-h-[42px] px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold"
                />
                <div className="flex items-center space-x-1.5 overflow-x-auto py-1">
                  {['🧑', '👨', '👩', '👨‍👩‍👧', '💼', '🚗', '🐱', '⭐'].map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => setNewMemberAvatar(emoji)}
                      className={`w-9 h-9 min-w-[36px] min-h-[36px] rounded-xl text-base flex items-center justify-center transition-all cursor-pointer ${
                        newMemberAvatar === emoji
                          ? 'bg-indigo-600 text-white ring-2 ring-indigo-500/40 scale-105'
                          : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200'
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
                <div className="flex items-center space-x-1.5 overflow-x-auto py-1">
                  {['#3b82f6', '#ec4899', '#10b981', '#f59e0b', '#8b5cf6', '#06b6d4', '#ef4444'].map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setNewMemberColor(color)}
                      className={`w-8 h-8 min-w-[32px] min-h-[32px] rounded-full transition-transform cursor-pointer ${
                        newMemberColor === color ? 'scale-120 ring-2 ring-indigo-500 ring-offset-2' : 'hover:scale-110'
                      }`}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
              </div>
              <button
                type="submit"
                className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white text-xs sm:text-sm font-bold shadow-md shadow-indigo-500/20 transition-all flex items-center space-x-1.5 cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>Thêm Thành Viên</span>
              </button>
            </form>
          </div>
        )}
      </div>

      {/* 5. Danh Mục Chi Tiêu & Thu Nhập (Mặc định thu gọn, ấn để mở rộng) */}
      <div className="glass-card rounded-3xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
        <div
          role="button"
          onClick={() => setIsCategoriesExpanded(!isCategoriesExpanded)}
          className="flex items-center justify-between cursor-pointer select-none"
        >
          <div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white mb-0.5">
              Quản Lý Danh Mục ({categories.length})
            </h3>
            <p className="text-xs text-slate-500">
              Tùy chỉnh danh mục chi tiêu & thu nhập kèm từ khóa nhận diện tự động
            </p>
          </div>
          <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500">
            {isCategoriesExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </div>
        </div>

        {isCategoriesExpanded && (
          <div className="pt-2 space-y-4 animate-slide-up">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto pr-1">
              {categories.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 text-xs sm:text-sm"
                >
                  <div className="flex items-center space-x-2.5 min-w-0">
                    <div
                      className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${c.color}20`, color: c.color }}
                    >
                      <CategoryIcon name={c.icon} className="w-4 h-4" />
                    </div>
                    <span className="font-bold text-slate-800 dark:text-slate-200 truncate">
                      {c.name}
                    </span>
                  </div>
                  {!c.isDefault && (
                    <button
                      type="button"
                      onClick={() => deleteCategory(c.id)}
                      className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-500 flex items-center justify-center cursor-pointer active:scale-95"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <form onSubmit={handleAddCategory} className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 block">
                Thêm danh mục mới:
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs sm:text-sm">
                <input
                  type="text"
                  required
                  placeholder="Tên danh mục (VD: Thú cưng)"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  className="min-h-[42px] px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                />
                <select
                  value={newCatType}
                  onChange={(e) => setNewCatType(e.target.value as any)}
                  className="min-h-[42px] px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                >
                  <option value="EXPENSE">Chi tiêu</option>
                  <option value="INCOME">Thu nhập</option>
                </select>
                <input
                  type="text"
                  placeholder="Từ khóa (VD: meo, cho, pet)"
                  value={newCatKeywords}
                  onChange={(e) => setNewCatKeywords(e.target.value)}
                  className="min-h-[42px] px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                />
              </div>
              <button
                type="submit"
                className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white text-xs sm:text-sm font-bold shadow-md shadow-indigo-500/20 transition-all cursor-pointer"
              >
                Thêm Danh Mục
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Edit Member Modal */}
      {editingMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 shadow-2xl border border-slate-200 dark:border-slate-800 animate-slide-up">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                Chỉnh Sửa Thành Viên
              </h3>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer active:scale-95"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditMember} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Tên thành viên *
                </label>
                <input
                  type="text"
                  required
                  value={editMemberName}
                  onChange={(e) => setEditMemberName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-bold"
                />
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Emoji đại diện
                </label>
                <div className="flex items-center space-x-2 overflow-x-auto py-1">
                  {['🧑', '👨', '👩', '👨‍👩‍👧', '💼', '🚗', '🐱', '⭐', '🚀', '👑'].map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => setEditMemberAvatar(emoji)}
                      className={`w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl text-lg flex items-center justify-center transition-all cursor-pointer ${
                        editMemberAvatar === emoji
                          ? 'bg-indigo-600 text-white ring-2 ring-indigo-500/40 scale-105'
                          : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200'
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Màu sắc đại diện
                </label>
                <div className="flex items-center space-x-2 overflow-x-auto py-1">
                  {['#3b82f6', '#ec4899', '#10b981', '#f59e0b', '#8b5cf6', '#06b6d4', '#ef4444', '#14b8a6'].map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setEditMemberColor(color)}
                      className={`w-8 h-8 min-w-[32px] min-h-[32px] rounded-full transition-transform cursor-pointer ${
                        editMemberColor === color ? 'scale-120 ring-2 ring-indigo-500 ring-offset-2' : 'hover:scale-110'
                      }`}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex space-x-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingMember(null)}
                  className="flex-1 min-h-[44px] py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs sm:text-sm font-bold hover:bg-slate-200 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-extrabold shadow-md shadow-indigo-500/20 active:scale-95 transition-all cursor-pointer"
                >
                  Lưu Thay Đổi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* App Version Info */}
      <div className="text-center text-xs text-slate-400 py-4">
        <p className="font-bold text-amber-500/90">Nabo Final v1.3.0 • Dynamic Members & Real-Time Sync 🐷</p>
        <p className="mt-0.5">Quản lý Tài chính Linh hoạt cho Gia đình & Nhóm bạn bè</p>
      </div>
    </div>
  );
};
