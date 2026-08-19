'use client';

import React, { useState } from 'react';
import { format } from 'date-fns';
import { useFinanceStore } from '@/store/useFinanceStore';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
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
  Sparkles,
  ShieldAlert,
  Send,
  Zap,
  Users,
  RefreshCw,
  Share2,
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
      const res = await fetch('/api/v1/webhook/ingest', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': webhookApiKey,
        },
        body: JSON.stringify({ rawMessage: testPayload }),
      });
      const data = await res.json();
      if (res.ok) {
        setWebhookTestStatus(`✅ Thành công! Đã bóc tách số tiền: ${data.data?.transaction?.amount?.toLocaleString('vi-VN')}đ - Danh mục: ${data.data?.parsedResult?.categoryName || 'Tự động'}`);
        // Kéo dữ liệu mới nhất về ngay lập tức
        await fetchFromCloud(true);
      } else {
        setWebhookTestStatus(`❌ Thất bại: ${data.error || 'Unknown error'}`);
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

  return (
    <div className="space-y-5">
      {/* 1. Đồng Bộ Gia Đình 2 Vợ Chồng (Cloud Sync) */}
      <div className="glass-card rounded-3xl p-5 border border-emerald-500/30 bg-emerald-500/5 dark:bg-emerald-950/20 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center space-x-2">
            <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Đồng Bộ Thời Gian Thực (Chồng & Vợ)
              </h3>
              <p className="text-[11px] text-slate-500">
                Dữ liệu tự động đồng bộ 2 chiều tức thì giữa điện thoại 2 vợ chồng
              </p>
            </div>
          </div>
        </div>

        {/* Family Sync Code Box */}
        <div className="space-y-3">
          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="min-w-0">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">
                Mã Kết Nối Gia Đình (Family Sync Code)
              </span>
              <div className="flex items-center space-x-2 mt-1">
                <input
                  type="text"
                  value={syncCodeInput}
                  onChange={(e) => setSyncCodeInput(e.target.value.toUpperCase())}
                  className="text-sm font-mono font-extrabold bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-xl text-emerald-600 dark:text-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 w-48"
                />
                {syncCodeInput !== familySyncCode && (
                  <button
                    type="button"
                    onClick={handleSaveSyncCode}
                    className="px-3 py-1 rounded-xl bg-emerald-600 text-white text-xs font-bold shadow-sm"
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
                className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center space-x-1 transition-all"
                title="Sao chép mã"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCode ? 'Đã sao chép' : 'Sao chép mã'}</span>
              </button>

              <button
                type="button"
                onClick={() => fetchFromCloud(true)}
                className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-bold flex items-center space-x-1.5 shadow-sm transition-all"
                title="Đồng bộ ngay"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>Đồng bộ ngay</span>
              </button>
            </div>
          </div>

          {/* Share Link to Wife's iPhone */}
          <div className="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/40 flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-indigo-900 dark:text-indigo-200 block">
                Link mở trên iPhone của Vợ:
              </span>
              <p className="text-[11px] text-slate-500 font-mono mt-0.5">{wifeShareUrl}</p>
            </div>
            <button
              type="button"
              onClick={handleCopyLink}
              className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center space-x-1 shadow-sm transition-all"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'Đã chép link' : 'Gửi link cho Vợ'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Tự Động Hóa & Webhook Ingestion */}
      <div className="glass-card rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center space-x-2">
            <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <Zap className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Tự Động Hóa Webhook (Automation Ingestion)
              </h3>
              <p className="text-[11px] text-slate-500">
                Tích hợp ngầm với iOS Shortcuts, Telegram Bot hoặc Email Forwarder
              </p>
            </div>
          </div>
        </div>

        {/* API Key Box */}
        <div className="mt-3 p-3 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between">
          <div className="flex items-center space-x-2 min-w-0">
            <Key className="w-4 h-4 text-indigo-500 shrink-0" />
            <div className="min-w-0">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Webhook API Key</span>
              <input
                type="text"
                value={webhookApiKey}
                onChange={(e) => setWebhookApiKey(e.target.value)}
                className="text-xs font-mono font-bold bg-transparent text-slate-800 dark:text-slate-200 focus:outline-none w-full"
              />
            </div>
          </div>
          <button
            onClick={handleCopyKey}
            className="p-2 rounded-xl bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:text-indigo-600 shadow-sm transition-all cursor-pointer"
            title="Sao chép API Key"
          >
            {copiedKey ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
          </button>
        </div>

        {/* Endpoint & iOS Shortcuts Guide */}
        <div className="mt-3 space-y-2 text-xs">
          <div className="p-3 rounded-2xl bg-slate-900 text-slate-200 font-mono text-[11px] relative overflow-hidden">
            <div className="flex items-center justify-between pb-1.5 border-b border-slate-800 text-slate-400 text-[10px]">
              <span className="flex items-center space-x-1">
                <Terminal className="w-3 h-3" />
                <span>POST /api/v1/webhook/ingest</span>
              </span>
              <button onClick={handleCopyCurl} className="hover:text-white flex items-center space-x-1 cursor-pointer">
                {copiedCurl ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>{copiedCurl ? 'Đã sao chép' : 'Sao chép'}</span>
              </button>
            </div>
            <pre className="mt-2 whitespace-pre-wrap overflow-x-auto text-[10px] text-indigo-300">
              {curlCommand}
            </pre>
          </div>

          {/* Test Live Webhook */}
          <div className="mt-3 pt-2">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block mb-1">
              Thử nghiệm API Webhook trực tiếp:
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={testPayload}
                onChange={(e) => setTestPayload(e.target.value)}
                className="flex-1 px-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={handleTestWebhook}
                className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm active:scale-95 transition-all flex items-center space-x-1 shrink-0 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Gửi Test</span>
              </button>
            </div>
            {webhookTestStatus && (
              <p className="mt-2 text-xs font-medium text-indigo-600 dark:text-indigo-400 animate-fade-in">
                {webhookTestStatus}
              </p>
            )}
          </div>

          {/* Hướng Dẫn Tự Động Hóa 100% bằng Phím Tắt iPhone (iOS Shortcuts) */}
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
            <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center space-x-1.5 mb-2">
              <Smartphone className="w-4 h-4 text-indigo-500" />
              <span>Cách cài Tự Động Hóa 100% trên iPhone (Không cần mở app):</span>
            </h4>
            <div className="space-y-2 text-[11px] text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
              <p><strong className="text-slate-800 dark:text-slate-200">Bước 1:</strong> Mở app <strong>Phím tắt (Shortcuts)</strong> trên iPhone $\rightarrow$ Chọn tab <strong>Tự động hóa (Automation)</strong> ở đáy.</p>
              <p><strong className="text-slate-800 dark:text-slate-200">Bước 2:</strong> Bấm <strong>(+)</strong> $\rightarrow$ Chọn <strong>Tin nhắn (Message)</strong> $\rightarrow$ Người gửi: Chọn <code>MBBank</code> hoặc <code>BIDV</code> $\rightarrow$ Chọn <strong>"Chạy ngay lập tức" (Run Immediately)</strong>.</p>
              <p><strong className="text-slate-800 dark:text-slate-200">Bước 3:</strong> Thêm tác vụ: <strong>"Lấy nội dung của URL" (Get Contents of URL)</strong>:</p>
              <ul className="list-disc pl-4 space-y-0.5 text-[10px] text-indigo-600 dark:text-indigo-400 font-mono">
                <li>URL: <code>{wifeShareUrl}/api/v1/webhook/ingest</code></li>
                <li>Phương thức: <code>POST</code></li>
                <li>Tiêu đề (Headers): <code>x-api-key: {webhookApiKey}</code> và <code>Content-Type: application/json</code></li>
                <li>Nội dung yêu cầu (Body): JSON $\rightarrow$ <code>rawMessage: [Đầu vào của phím tắt / Nội dung tin nhắn]</code></li>
              </ul>
              <p><strong className="text-slate-800 dark:text-slate-200">Kết quả:</strong> Mỗi khi quẹt thẻ ở ngoài, tin nhắn ngân hàng gửi về là iPhone tự động bắn vào app FamilyFin và máy Vợ tự cập nhật số dư ngay lập tức!</p>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Quản Lý Dữ Liệu & Sao Lưu */}
      <div className="glass-card rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
          Quản Lý & Sao Lưu Dữ Liệu
        </h3>
        <p className="text-[11px] text-slate-500 mb-4">
          Dữ liệu được lưu an toàn trên máy và Cloud. Bạn có thể nạp mẫu để thử nghiệm hoặc xóa sạch về 0đ để bắt đầu sử dụng.
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {/* Nạp Dữ Liệu Mẫu */}
          <button
            type="button"
            onClick={() => {
              loadSampleDemoData();
              alert('Đã nạp bộ dữ liệu mẫu thành công!');
            }}
            className="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 flex flex-col items-center justify-center space-y-1.5 transition-all active:scale-95 cursor-pointer"
          >
            <Sparkles className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <span className="text-xs font-bold text-indigo-900 dark:text-indigo-200 text-center">Nạp dữ liệu mẫu</span>
            <span className="text-[10px] text-indigo-500 text-center">Dùng thử biểu đồ</span>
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
            className="p-3.5 rounded-2xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 hover:bg-rose-100 dark:hover:bg-rose-900/40 flex flex-col items-center justify-center space-y-1.5 transition-all active:scale-95 cursor-pointer"
          >
            <RotateCcw className="w-5 h-5 text-rose-500" />
            <span className="text-xs font-bold text-rose-900 dark:text-rose-200 text-center">Xóa sạch về 0đ</span>
            <span className="text-[10px] text-rose-500 text-center">Bắt đầu dùng thật</span>
          </button>

          {/* Export JSON */}
          <button
            type="button"
            onClick={handleExport}
            className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 hover:border-indigo-500 flex flex-col items-center justify-center space-y-1.5 transition-all active:scale-95 cursor-pointer"
          >
            <Download className="w-5 h-5 text-slate-700 dark:text-slate-300" />
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 text-center">Xuất file JSON</span>
            <span className="text-[10px] text-slate-400 text-center">Tải bản sao lưu</span>
          </button>

          {/* Import JSON */}
          <label className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 hover:border-emerald-500 flex flex-col items-center justify-center space-y-1.5 transition-all active:scale-95 cursor-pointer">
            <Upload className="w-5 h-5 text-emerald-500" />
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 text-center">Nhập file JSON</span>
            <span className="text-[10px] text-slate-400 text-center">Khôi phục dữ liệu</span>
            <input type="file" accept=".json" onChange={handleImport} className="hidden" />
          </label>
        </div>
      </div>

      {/* 4. Danh Mục Chi Tiêu & Thu Nhập */}
      <div className="glass-card rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
          Quản Lý Danh Mục ({categories.length})
        </h3>
        <p className="text-[11px] text-slate-500 mb-3">
          Tùy chỉnh danh mục chi tiêu & thu nhập kèm từ khóa nhận diện tự động
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
          {categories.map((c) => (
            <div
              key={c.id}
              className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 text-xs"
            >
              <div className="flex items-center space-x-2 min-w-0">
                <div
                  className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
                  style={{ backgroundColor: `${c.color}20`, color: c.color }}
                >
                  <CategoryIcon name={c.icon} className="w-3.5 h-3.5" />
                </div>
                <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                  {c.name}
                </span>
              </div>
              {!c.isDefault && (
                <button
                  type="button"
                  onClick={() => deleteCategory(c.id)}
                  className="text-slate-400 hover:text-rose-500 p-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
        </div>

        <form onSubmit={handleAddCategory} className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
            Thêm danh mục mới:
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <input
              type="text"
              required
              placeholder="Tên danh mục (VD: Thú cưng)"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
            />
            <select
              value={newCatType}
              onChange={(e) => setNewCatType(e.target.value as any)}
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
            >
              <option value="EXPENSE">Chi tiêu</option>
              <option value="INCOME">Thu nhập</option>
            </select>
            <input
              type="text"
              placeholder="Từ khóa (VD: meo, cho, pet)"
              value={newCatKeywords}
              onChange={(e) => setNewCatKeywords(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
          >
            Thêm Danh Mục
          </button>
        </form>
      </div>

      {/* App Version Info */}
      <div className="text-center text-[11px] text-slate-400 py-4">
        <p className="font-semibold text-amber-500/90">Thóc Cốm PWA v1.2.0 • Real-Time Cloud Sync 🐷</p>
        <p>Hệ thống Quản lý Tài chính Gia đình & Thẻ Tín Dụng cho 2 vợ chồng</p>
      </div>
    </div>
  );
};
