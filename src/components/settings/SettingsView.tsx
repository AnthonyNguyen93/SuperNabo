'use client';

import type { Category, Transaction } from '@/types';
import { GmailSettings } from './GmailSettings';
import { WalletDialog } from '@/components/wallets/WalletDialog';
import { matchesStoredFamily } from '@/lib/utils/familyStorage';

import React, { useState, useEffect, useRef } from 'react';
import { format } from 'date-fns';
import { DataSnapshot, useFinanceStore } from '@/store/useFinanceStore';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { ProductPrices } from './ProductPrices';
import type { useNotebookCloud } from './useNotebookCloud';
import type { Notebook } from '@/lib/utils/phoneNotebook';
import { categoryDisplayName, DEVICE_MEMBER_KEY, resolveDeviceMember } from '@/lib/utils/memberPresentation';
import { MemberProfile } from '@/types';
import {
  autoSyncSubscriptionIfNeeded,
  isPushSupported,
  isIosDevice,
  isStandaloneMode,
  getExistingSubscription,
  subscribeUserToPush,
  unsubscribeUserFromPush,
  sendTestNotification,
} from '@/lib/utils/pushClient';
import {
  Download,
  Upload,
  RotateCcw,
  Check,
  Trash2,
  Edit3,
  X,
  Sparkles,
  Users,
  RefreshCw,
  Share2,
  UserPlus,
  ChevronDown,
  ChevronUp,
  History,
  Clock,
  Bookmark,
  Bell,
  BellRing,
  BellOff,
  Smartphone,
  ShieldCheck,
  AlertCircle,
  Send,
} from 'lucide-react';

export const SettingsView: React.FC<{ openAccess: boolean; notebookSync: ReturnType<typeof useNotebookCloud>; openNotebook?: boolean; focusTrade?: string; bankTransaction?: Transaction; onOpenTriage?: () => void }> = ({ openAccess, notebookSync, openNotebook, focusTrade, bankTransaction, onOpenTriage }) => {
  const {
    familySyncCode,
    fetchFromCloud,
    pushToCloud,
    lastSyncedAt,
    isSyncing,
    exportDataJSON,
    importDataJSON,
    loadSampleDemoData,
    clearAllDataToZero,
    snapshots,
    createSnapshot,
    restoreSnapshot,
    deleteSnapshot,
    categories,
    addCategory,
    updateCategory,
    deleteCategory,
    transactions,
    members,
    addMember,
    updateMember,
    deleteMember,
  } = useFinanceStore();
  const stageNotebook = useRef(notebookSync.stageRestore);
  stageNotebook.current = notebookSync.stageRestore;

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

  const [confirmation, setConfirmation] = useState<{ action: string; warnings?: string[]; run: (code: string) => boolean } | null>(null);
  const [notice, setNotice] = useState('');
  function confirmReplacement(action: string, run: (code: string) => boolean, warnings?: string[]) {
    setNotice('');
    setConfirmation({ action, warnings, run });
  }
  async function lockApp() {
    try {
      const response = await fetch('/api/auth/session', { method: 'DELETE' });
      if (!response.ok) throw Error();
      window.dispatchEvent(new Event('supernabo:session-locked'));
    } catch { setNotice('Chưa khóa được phiên. Hãy thử lại khi kết nối ổn định.'); }
  }

  const [isCloudSyncExpanded, setIsCloudSyncExpanded] = useState(false);
  const [isDataManagementExpanded, setIsDataManagementExpanded] = useState(false);
  const [isMembersExpanded, setIsMembersExpanded] = useState(false);
  const [isCategoriesExpanded, setIsCategoriesExpanded] = useState(false);
  const [categoryToDelete, setCategoryToDelete] = useState<Category | null>(null);
  const [memberToDelete, setMemberToDelete] = useState<MemberProfile | null>(null);
  const [snapshotToDelete, setSnapshotToDelete] = useState<DataSnapshot | null>(null);

  // Web Push Notifications state
  const [pushStatus, setPushStatus] = useState<'granted' | 'denied' | 'default' | 'unsupported'>('default');
  const [isPushSubscribed, setIsPushSubscribed] = useState(false);
  const [devices, setDevices] = useState<{memberName?: string; deviceName?: string; updatedAt: string}[]>();
  const [deviceListError, setDeviceListError] = useState(false);
  const [pushLoading, setPushLoading] = useState(false);
  const [deviceMemberId, setDeviceMemberId] = useState<string|null>(null);
  const deviceMember = resolveDeviceMember(members, deviceMemberId);
  const [pushMessage, setPushMessage] = useState<string | null>(null);
  const [isIosStandalone, setIsIosStandalone] = useState(false);
  const [isIos, setIsIos] = useState(false);

  useEffect(() => {
    setIsIos(isIosDevice());
    setIsIosStandalone(isStandaloneMode());
    setDeviceMemberId(localStorage.getItem(DEVICE_MEMBER_KEY));

    async function checkSub() {
      if (!isPushSupported()) {
        setPushStatus('unsupported');
        return;
      }
      if (typeof Notification !== 'undefined') {
        setPushStatus(Notification.permission as any);
      }
      const sub = await getExistingSubscription();
      setIsPushSubscribed(Notification.permission === 'granted' && !!sub);
    }
    checkSub();
  }, []);

  async function loadDevices() {
    if (process.env.NEXT_PUBLIC_DATA_SANDBOX === 'true') return;
    setDeviceListError(false);
    try {
      const response = await fetch('/api/v1/push?view=devices', {cache: 'no-store', signal: AbortSignal.timeout(10_000)});
      if (!response.ok) throw Error();
      const body = await response.json();
      setDevices(body.devices);
    } catch { setDeviceListError(true); }
  }

  useEffect(() => { void loadDevices(); }, []);

  const handleTogglePush = async () => {
    setPushLoading(true);
    setPushMessage(null);
    try {
      if (isPushSubscribed) {
        const res = await unsubscribeUserFromPush();
        if (res.success) setIsPushSubscribed(false);
        setPushMessage(res.message);
      } else {
        const res = await subscribeUserToPush(deviceMember?.name || 'Thành viên');
        setPushMessage(res.message);
        if (res.success) {
          setIsPushSubscribed(true);
          setPushStatus('granted');
        }
      }
    } catch (err: any) {
      setPushMessage(err?.message || 'Lỗi khi xử lý thông báo');
    } finally {
      setPushLoading(false);
      void loadDevices();
    }
  };

  const handleSendTest = async () => {
    setPushLoading(true);
    setPushMessage('Đang gửi thông báo thử nghiệm...');
    try {
      const res = await sendTestNotification();
      setPushMessage(res.message);
    } catch (err: any) {
      setPushMessage(err?.message || 'Không thể gửi thử nghiệm');
    } finally {
      setPushLoading(false);
    }
  };

  const handleExport = () => {
    if (!notebookSync.loaded || notebookSync.status === 'loading') {
      setNotice('Chưa đọc được Máy mua bán. Hãy tải lại trước khi xuất bản sao lưu đầy đủ.');
      return;
    }
    const jsonStr = exportDataJSON(notebookSync.data as Notebook);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `supernabo-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const content = event.target?.result;
        if (typeof content !== 'string' || !content) throw Error();
        const data = JSON.parse(content);
        const legacy = data?.familySyncCode;
        if (legacy && (typeof legacy !== 'string' || !await matchesStoredFamily(legacy, familySyncCode))) throw Error();
        if (legacy) {
          data.familyId ??= familySyncCode;
          delete data.familySyncCode;
        }
        confirmReplacement('Nhập bản sao lưu', code => importDataJSON(JSON.stringify(data), code, book => stageNotebook.current(book)));
      } catch {
        setNotice('Bản sao lưu không hợp lệ hoặc thuộc phạm vi dữ liệu khác.');
      }
    };
    reader.onerror = () => setNotice('Không đọc được tệp sao lưu.');
    reader.readAsText(file);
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
    <div className="space-y-4">
      <ProductPrices openNotebook={openNotebook} focusTrade={focusTrade} bankTransaction={bankTransaction} sync={notebookSync}/>
      <GmailSettings onOpenTriage={onOpenTriage} />
      {!openAccess && <button type="button" onClick={lockApp}
        className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold dark:border-slate-700">Khóa ứng dụng</button>}
      {notice && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
          {notice}
        </p>
      )}
      {confirmation && <ReplacementDialog action={confirmation.action} warnings={confirmation.warnings} onCancel={() => setConfirmation(null)}
        onConfirm={code => {
          try {
            if (!confirmation.run(code)) return 'Dữ liệu không hợp lệ hoặc không lưu được điểm khôi phục.';
            setConfirmation(null); setNotice('Đã hoàn tất. Điểm khôi phục đã lưu trên thiết bị.');
          } catch { return 'Chưa hoàn tất thao tác. Hãy kiểm tra dung lượng lưu trữ và thử lại.'; }
        }}/>}
      {categoryToDelete && (() => {
        const usedBy = transactions.filter(tx => tx.categoryId === categoryToDelete.id).length;
        const fallback = categories.find(c => c.type === categoryToDelete.type &&
          c.id === (categoryToDelete.type === 'INCOME' ? 'cat-other-inc' : 'cat-other-exp'));
        const note = usedBy > 0
          ? `Danh mục đang có ${usedBy} giao dịch — các giao dịch này sẽ chuyển sang "${categoryDisplayName(fallback, members) || 'danh mục mặc định'}".`
          : 'Danh mục chưa có giao dịch nào.';
        return <ConfirmDialog
          title={`Xóa danh mục "${categoryDisplayName(categoryToDelete, members) || categoryToDelete.name}"?`}
          message={note}
          confirmLabel="Xóa danh mục"
          onCancel={() => setCategoryToDelete(null)}
          onConfirm={() => { deleteCategory(categoryToDelete.id); setCategoryToDelete(null); }}/>;
      })()}
      {memberToDelete && (() => {
        const usedBy = transactions.filter(tx => tx.member === memberToDelete.id).length;
        const note = usedBy > 0
          ? `Thành viên đang có ${usedBy} giao dịch — các giao dịch này vẫn giữ nguyên số tiền, chỉ không còn tên thành viên.`
          : 'Thành viên chưa có giao dịch nào.';
        return <ConfirmDialog
          title={`Xóa thành viên "${memberToDelete.name}"?`}
          message={note}
          confirmLabel="Xóa thành viên"
          onCancel={() => setMemberToDelete(null)}
          onConfirm={() => { deleteMember(memberToDelete.id); setMemberToDelete(null); }}/>;
      })()}
      {snapshotToDelete && (
        <ConfirmDialog
          title={`Xóa điểm khôi phục "${snapshotToDelete.title}"?`}
          message={`Bản sao lưu lúc ${new Date(snapshotToDelete.timestamp).toLocaleString('vi-VN')} (${snapshotToDelete.txCount} giao dịch) sẽ bị xóa vĩnh viễn khỏi thiết bị này.`}
          confirmLabel="Xóa mốc này"
          onCancel={() => setSnapshotToDelete(null)}
          onConfirm={() => {
            deleteSnapshot(snapshotToDelete.id);
            setSnapshotToDelete(null);
            setNotice('Đã xóa điểm khôi phục.');
          }}
        />
      )}

      {/* 1. Chuông & Thông Báo Tức Thì Trên iPhone (Web Push) */}
      <div className="flat-card rounded-2xl p-4 sm:p-5 border border-indigo-200/50 dark:border-indigo-800/40 bg-gradient-to-br from-indigo-50/50 via-white to-white dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/20 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-md shadow-indigo-500/20">
              <BellRing className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Thông Báo Tức Thì Trên iPhone
                </h3>
                <span className="text-[10px] uppercase font-extrabold px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                  Web Push
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                Nhận tin khi thành viên trong gia đình thêm giao dịch hoặc sửa số tiền
              </p>
            </div>
          </div>
        </div>

        {/* Trạng thái hiện tại */}
        <div className="p-3.5 rounded-xl bg-white/80 dark:bg-slate-800/60 border border-slate-200/80 dark:border-white/10 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              Trạng thái trên máy này:
            </span>
            {isPushSubscribed ? (
              <span className="inline-flex items-center space-x-1.5 text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300/50 dark:border-emerald-700/50">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                <span>Đã đăng ký trên thiết bị</span>
              </span>
            ) : pushStatus === 'denied' ? (
              <span className="inline-flex items-center space-x-1.5 text-xs font-bold px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-300/50">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>Đã chặn trong Safari/iOS</span>
              </span>
            ) : (
              <span className="inline-flex items-center space-x-1.5 text-xs font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 dark:bg-slate-700/60 dark:text-slate-300">
                <BellOff className="w-3.5 h-3.5 text-slate-400" />
                <span>Chưa kích hoạt</span>
              </span>
            )}
          </div>

          {/* Chọn thành viên sở hữu thiết bị này */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Thiết bị này do ai sử dụng?
            </label>
            <div className="grid grid-cols-2 gap-2">
              {members.map((m) => {
                const isSelected = deviceMember?.id === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setDeviceMemberId(m.id);
                      localStorage.setItem(DEVICE_MEMBER_KEY, m.id);
                      if (isPushSubscribed) void autoSyncSubscriptionIfNeeded(members, m.id).then(loadDevices);
                    }}
                    aria-pressed={isSelected}
                    className={`min-h-[44px] min-w-0 px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm shadow-indigo-500/30 ring-2 ring-indigo-500/20'
                        : 'bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span>{m.avatar || '👤'}</span>
                    <span className="min-w-0 break-words text-left">{m.name}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              Giao dịch được gửi đến các thiết bị trong gia đình đã bật thông báo.
            </p>
          </div>

          {/* Hướng dẫn trên iOS nếu chưa Add to Home Screen */}
          {isIos && !isIosStandalone && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-xs text-amber-900 dark:text-amber-200 space-y-1">
              <div className="flex items-center space-x-1.5 font-bold">
                <Smartphone className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Yêu cầu đối với iPhone (iOS):</span>
              </div>
              <p className="text-[11.5px] leading-relaxed text-amber-800 dark:text-amber-300">
                Để nhận chuông & thông báo trên màn hình khóa iPhone, bạn chỉ cần bấm nút <strong>Chia sẻ (biểu tượng mũi tên ⎋)</strong> ở cuối Safari &gt; Chọn <strong>&quot;Thêm vào MH chính&quot; (Add to Home Screen)</strong>, sau đó mở app từ icon màn hình chính để bấm nút Bật bên dưới.
              </p>
            </div>
          )}

          {/* Nút bật/tắt & Nút test */}
          <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <button
              type="button"
              disabled={pushLoading}
              onClick={handleTogglePush}
              className={`flex-1 min-h-[44px] px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center space-x-2 transition-all cursor-pointer active:scale-95 shadow-xs ${
                isPushSubscribed
                  ? 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/10'
                  : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-500/25 ring-2 ring-indigo-500/30'
              }`}
            >
              {isPushSubscribed ? (
                <>
                  <BellOff className="w-4 h-4" />
                  <span>Tắt thông báo trên máy này</span>
                </>
              ) : (
                <>
                  <Bell className="w-4 h-4" />
                  <span>{pushLoading ? 'Đang kết nối...' : 'Bật thông báo trên iPhone này'}</span>
                </>
              )}
            </button>

            {(isPushSubscribed || (pushStatus !== 'unsupported' && pushStatus !== 'denied')) && (
              <button
                type="button"
                disabled={pushLoading}
                onClick={handleSendTest}
                className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 font-bold text-xs flex items-center justify-center space-x-1.5 transition-all cursor-pointer active:scale-95"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Thử chuông ngay</span>
              </button>
            )}
          </div>

          {process.env.NEXT_PUBLIC_DATA_SANDBOX !== 'true' && <details className="border-t pt-2 text-sm">
            <summary className="cursor-pointer font-semibold">Thiết bị đã đăng ký{devices ? ` (${devices.length})` : ''}</summary>
            {deviceListError ? <button type="button" className="underline" onClick={() => void loadDevices()}>Tải lại danh sách</button> :
              devices?.length ? <ul className="mt-2 space-y-1">{devices.map((device, index) => <li key={index} className="break-words">
                {device.deviceName || 'Thiết bị'} · {device.memberName || 'Thành viên'}
              </li>)}</ul> : <p className="mt-2">{devices ? 'Chưa có thiết bị nào.' : 'Đang tải danh sách…'}</p>}
          </details>}
          {pushMessage && (
            <div className="text-xs font-semibold text-center text-indigo-600 dark:text-indigo-400 animate-fade-in">
              {pushMessage}
            </div>
          )}
        </div>
      </div>

      {/* 2. Quản Lý Dữ Liệu & Sao Lưu (Mặc định thu gọn) */}
      <div className="flat-card rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xs space-y-4">
        <button
          type="button"
          aria-expanded={isDataManagementExpanded}
          onClick={() => setIsDataManagementExpanded(!isDataManagementExpanded)}
          className="w-full min-h-11 flex items-center justify-between gap-2 text-left cursor-pointer select-none"
        >
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center space-x-2">
              <span>Quản Lý & Sao Lưu Dữ Liệu</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              Nạp dữ liệu mẫu, làm sạch về 0đ hoặc xuất/nhập file sao lưu JSON • Chạm để {isDataManagementExpanded ? 'thu gọn' : 'mở rộng'}
            </p>
          </div>
          <div className="w-8 h-8 shrink-0 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
            {isDataManagementExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </div>
        </button>

        {isDataManagementExpanded && (
          <div className="space-y-4 pt-2 animate-slide-up">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {/* Nạp Dữ Liệu Mẫu */}
              <button
                type="button"
                onClick={() => confirmReplacement('Nạp dữ liệu mẫu', loadSampleDemoData)}
                className="min-h-[76px] p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 flex flex-col items-center justify-center space-y-1 transition-all active:scale-95 cursor-pointer shadow-xs"
              >
                <Sparkles className="w-4.5 h-4.5 text-indigo-600 dark:text-indigo-400" />
                <span className="text-xs sm:text-sm font-semibold text-indigo-900 dark:text-indigo-200 text-center">Nạp dữ liệu mẫu</span>
                <span className="text-[10px] text-indigo-500 text-center font-medium">Dùng thử biểu đồ</span>
              </button>

              {/* Xóa Sạch Về 0đ */}
              <button
                type="button"
                onClick={() => confirmReplacement('Làm sạch về 0đ', clearAllDataToZero, [
                  'Thao tác này đồng bộ ngay lên Cloud và xóa sạch dữ liệu trên MỌI thiết bị khác trong gia đình (kể cả máy của thành viên khác).',
                  'Điểm khôi phục tự động chỉ lưu cục bộ trên trình duyệt/thiết bị này (không lưu trên Cloud). Nếu xóa dữ liệu trình duyệt, bản khôi phục sẽ mất.',
                  'KHÔNG reset trạng thái quét Gmail: các thư ngân hàng đã quét trước đó vẫn bị đánh dấu đã xử lý nên bấm "Cập nhật giao dịch" sẽ không nhập lại được dữ liệu đã xóa.',
                ])}
                className="min-h-[76px] p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 hover:bg-rose-100 dark:hover:bg-rose-900/40 flex flex-col items-center justify-center space-y-1 transition-all active:scale-95 cursor-pointer shadow-xs"
              >
                <RotateCcw className="w-4.5 h-4.5 text-rose-500" />
                <span className="text-xs sm:text-sm font-semibold text-rose-900 dark:text-rose-200 text-center">Xóa sạch về 0đ</span>
                <span className="text-[10px] text-rose-600 dark:text-rose-400 text-center font-semibold">Nguy hiểm — Xóa toàn bộ giao dịch trên Cloud</span>
              </button>

              {/* Export JSON */}
              <button
                type="button"
                onClick={handleExport}
                className="min-h-[76px] p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 hover:border-indigo-500 flex flex-col items-center justify-center space-y-1 transition-all active:scale-95 cursor-pointer shadow-xs"
              >
                <Download className="w-4.5 h-4.5 text-slate-700 dark:text-slate-300" />
                <span className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 text-center">Xuất file JSON</span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 text-center font-medium">Tải bản sao lưu</span>
              </button>

              {/* Import JSON */}
              <label className="min-h-[76px] p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 hover:border-emerald-500 flex flex-col items-center justify-center space-y-1 transition-all active:scale-95 cursor-pointer shadow-xs">
                <Upload className="w-4.5 h-4.5 text-emerald-500" />
                <span className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 text-center">Nhập file JSON</span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 text-center font-medium">Khôi phục dữ liệu</span>
                <input type="file" accept=".json" onChange={handleImport} className="hidden" />
              </label>
            </div>

            {/* Điểm Khôi Phục Tự Động (Time Machine Snapshots) */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center space-x-2">
                  <History className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                    Điểm Khôi Phục Gần Nhất ({snapshots?.length || 0}/10)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    createSnapshot();
                    setNotice('Đã tạo điểm khôi phục an toàn thành công!');
                  }}
                  className="min-h-11 px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 text-xs font-bold flex items-center space-x-1.5 active:scale-95 transition-all cursor-pointer"
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  <span>Tạo mốc lưu ngay</span>
                </button>
              </div>

              {snapshots && snapshots.length > 0 ? (
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {snapshots.map((snap) => (
                    <div
                      key={snap.id}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center space-x-1.5">
                          <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="font-bold text-slate-800 dark:text-slate-200 truncate">
                            {snap.title}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium block mt-0.5">
                          {new Date(snap.timestamp).toLocaleString('vi-VN')} • {snap.txCount} giao dịch
                        </span>
                      </div>

                      <div className="flex items-center space-x-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => confirmReplacement('Khôi phục dữ liệu', code => restoreSnapshot(snap.id, code))}
                          className="min-h-11 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white font-bold text-xs flex items-center space-x-1 transition-all cursor-pointer shadow-xs"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Quay về mốc này</span>
                        </button>

                        <button
                          type="button"
                          aria-label={`Xóa mốc ${snap.title}`}
                          onClick={() => setSnapshotToDelete(snap)}
                          className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:text-slate-400 dark:hover:bg-rose-950/40 active:scale-95 flex items-center justify-center transition-all cursor-pointer"
                          title="Xóa mốc này"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 text-center text-xs text-slate-500 dark:text-slate-400">
                  Chưa có điểm khôi phục nào. Hệ thống sẽ tự động lưu trước khi xóa dữ liệu, hoặc bạn có thể bấm <strong>&quot;Tạo mốc lưu ngay&quot;</strong> bất kỳ lúc nào để tạo bản sao lưu dự phòng!
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 4. Quản Lý Thành Viên & Vai Trò (Mặc định thu gọn) */}
      <div className="flat-card rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xs space-y-4">
        <button
          type="button"
          aria-expanded={isMembersExpanded}
          onClick={() => setIsMembersExpanded(!isMembersExpanded)}
          className="w-full min-h-11 flex items-center justify-between gap-2 text-left cursor-pointer select-none"
        >
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="w-8 h-8 shrink-0 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center">
              <Users className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Quản Lý Thành Viên & Vai Trò ({members.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                Tùy chỉnh tên, emoji đại diện và màu sắc cho Gia đình • Chạm để {isMembersExpanded ? 'thu gọn' : 'mở rộng'}
              </p>
            </div>
          </div>
          <div className="w-8 h-8 shrink-0 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
            {isMembersExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </div>
        </button>

        {isMembersExpanded && (
          <div className="pt-2 space-y-4 animate-slide-up">
            {/* Member Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {members.map((mem) => (
                <div
                  key={mem.id}
                  className="min-w-0 p-3 rounded-xl border flex items-center justify-between gap-2 transition-all"
                  style={{
                    backgroundColor: mem.color ? `${mem.color}12` : '#6366f112',
                    borderColor: mem.color ? `${mem.color}30` : '#6366f130',
                  }}
                >
                  <div className="flex items-center space-x-2.5 min-w-0">
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-base shrink-0 shadow-xs"
                      style={{
                        backgroundColor: mem.color ? `${mem.color}25` : '#6366f125',
                      }}
                    >
                      {mem.avatar || '👤'}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="min-w-0 break-words font-bold text-sm text-slate-900 dark:text-white">
                          {mem.name}
                        </span>
                        {mem.isDefault && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                            Chung
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center space-x-1 shrink-0 ml-1">
                    <button
                      type="button"
                      aria-label={`Chỉnh sửa thành viên ${mem.name}`}
                      onClick={() => handleOpenEditMember(mem)}
                      className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-all flex items-center justify-center cursor-pointer"
                      title="Chỉnh sửa thành viên"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    {!mem.isDefault && (
                      <button
                        type="button"
                        aria-label={`Xóa thành viên ${mem.name}`}
                        onClick={() => setMemberToDelete(mem)}
                        className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 active:scale-95 transition-all flex items-center justify-center cursor-pointer"
                        title="Xóa thành viên"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Form Thêm Thành Viên Mới */}
            <form onSubmit={handleAddMember} className="pt-3 border-t border-slate-200 dark:border-slate-700 space-y-3">
              <span className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 block">
                Thêm thành viên mới:
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-sm">
                <input
                  type="text"
                  required
                  placeholder="Tên thành viên (VD: Con gái, Mẹ...)"
                  value={newMemberName}
                  onChange={(e) => setNewMemberName(e.target.value)}
                  className="min-h-11 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                />
                <input
                  type="text"
                  placeholder="Emoji đại diện (VD: 👧, 🐶...)"
                  value={newMemberAvatar}
                  onChange={(e) => setNewMemberAvatar(e.target.value)}
                  className="min-h-11 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                />
                <div className="flex items-center space-x-2">
                  <input
                    type="color"
                    aria-label="Chọn màu đại diện"
                    value={newMemberColor}
                    onChange={(e) => setNewMemberColor(e.target.value)}
                    className="w-11 h-11 rounded-xl cursor-pointer bg-transparent border-0 p-0 shrink-0"
                    title="Chọn màu đại diện"
                  />
                  <button
                    type="submit"
                    className="flex-1 min-h-11 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white text-sm font-semibold shadow-xs transition-all cursor-pointer flex items-center justify-center space-x-1.5"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Thêm</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}
      </div>

      {/* 5. Quản Lý Danh Mục (Mặc định thu gọn) */}
      <div className="flat-card rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xs space-y-4">
        <button
          type="button"
          aria-expanded={isCategoriesExpanded}
          onClick={() => setIsCategoriesExpanded(!isCategoriesExpanded)}
          className="w-full min-h-11 flex items-center justify-between gap-2 text-left cursor-pointer select-none"
        >
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-0.5">
              Quản Lý Danh Mục ({categories.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              Tùy chỉnh danh mục chi tiêu & thu nhập kèm từ khóa nhận diện tự động • Chạm để {isCategoriesExpanded ? 'thu gọn' : 'mở rộng'}
            </p>
          </div>
          <div className="w-8 h-8 shrink-0 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
            {isCategoriesExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </div>
        </button>

        {isCategoriesExpanded && (
          <div className="pt-2 space-y-4 animate-slide-up">
            <div className="grid gap-2 sm:grid-cols-2">
              {categories.map(category => (
                <details key={category.id} className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800">
                  <summary className="cursor-pointer text-sm font-semibold">{categoryDisplayName(category, members)}</summary>
                  {!category.isDefault && <CategoryNameEditor name={category.name}
                    onSave={name => updateCategory(category.id, { name })} />}
                  <KeywordEditor key={JSON.stringify(category.keywords)} name={categoryDisplayName(category, members) || category.name} keywords={category.keywords || []}
                    onSave={keywords => updateCategory(category.id, { keywords })}/>
                  {!category.isDefault && <button type="button" className="mt-2 min-h-11 px-2 text-xs font-semibold text-rose-600 dark:text-rose-400 cursor-pointer"
                    onClick={() => setCategoryToDelete(category)}>Xóa danh mục</button>}
                </details>
              ))}
            </div>

            <form onSubmit={handleAddCategory} className="pt-4 border-t border-slate-200 dark:border-slate-700 space-y-3">
              <span className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 block">
                Thêm danh mục mới:
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-sm">
                <input
                  type="text"
                  required
                  placeholder="Tên danh mục (VD: Thú cưng)"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  className="min-h-11 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                />
                <select
                  value={newCatType}
                  onChange={(e) => setNewCatType(e.target.value as any)}
                  className="min-h-11 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                >
                  <option value="EXPENSE">Chi tiêu</option>
                  <option value="INCOME">Thu nhập</option>
                </select>
                <input
                  type="text"
                  placeholder="Từ khóa (VD: meo, cho, pet)"
                  value={newCatKeywords}
                  onChange={(e) => setNewCatKeywords(e.target.value)}
                  className="min-h-11 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100"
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
        <WalletDialog title="Chỉnh Sửa Thành Viên" onClose={() => setEditingMember(null)}>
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
                className="w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-bold"
              />
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Emoji đại diện
              </label>
              <div className="flex items-center space-x-2 overflow-x-auto py-1 no-scrollbar">
                {['🧑', '👨', '👩', '👨‍👩‍👧', '💼', '🚗', '🐱', '⭐', '🚀', '👑'].map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    aria-label={`Chọn emoji ${emoji}`}
                    onClick={() => setEditMemberAvatar(emoji)}
                    className={`w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl text-lg flex items-center justify-center transition-all cursor-pointer ${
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
              <div className="flex items-center space-x-2 overflow-x-auto py-1 no-scrollbar">
                {['#3b82f6', '#ec4899', '#10b981', '#f59e0b', '#8b5cf6', '#06b6d4', '#ef4444', '#14b8a6'].map((color) => (
                  <button
                    key={color}
                    type="button"
                    aria-label={`Chọn màu ${color}`}
                    onClick={() => setEditMemberColor(color)}
                    className={`w-10 h-10 min-w-[40px] min-h-[40px] rounded-full transition-transform cursor-pointer ${
                      editMemberColor === color ? 'scale-110 ring-2 ring-indigo-500 ring-offset-2' : 'hover:scale-105'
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
        </WalletDialog>
      )}

      {/* App Version Info */}
      <div className="text-center text-xs text-slate-400 py-4">
        <p className="font-bold text-amber-500/90">SuperNaBo v2.0</p>
        <p className="mt-0.5">Quản lý Tài chính Linh hoạt cho Gia đình & Nhóm bạn bè</p>
      </div>
    </div>
  );
};

function CategoryNameEditor({ name, onSave }: { name: string; onSave: (name: string) => void }) {
  const [value, setValue] = useState(name);
  return <form className="mt-2 space-y-2" onSubmit={event => {
    event.preventDefault();
    const trimmed = value.trim();
    if (trimmed) onSave(trimmed);
  }}>
    <label className="block text-xs font-semibold">
      Tên danh mục
      <input className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white p-2 dark:border-slate-600 dark:bg-slate-900"
        value={value} onChange={event => setValue(event.target.value)} />
    </label>
    <button type="submit" className="min-h-11 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white cursor-pointer">Lưu tên</button>
  </form>;
}

function KeywordEditor({ name, keywords, onSave }: { name: string; keywords: string[]; onSave: (keywords: string[]) => void }) {
  const [value, setValue] = useState(keywords.join(', '));
  return <form className="mt-2 space-y-2" onSubmit={event => {
    event.preventDefault();
    onSave(Array.from(new Set(value.split(',').map(word => word.trim()).filter(Boolean))));
  }}>
    <label className="block text-xs font-semibold">
      Từ khóa của {name} (cách nhau bằng dấu phẩy)
      <textarea className="mt-1 block w-full rounded-xl border border-slate-300 bg-white p-2 dark:border-slate-600 dark:bg-slate-900"
        value={value} onChange={event => setValue(event.target.value)}/>
    </label>
    <button type="submit" className="min-h-11 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white cursor-pointer">Lưu từ khóa</button>
  </form>;
}

function ReplacementDialog({ action, warnings, onCancel, onConfirm }: { action: string; warnings?: string[]; onCancel: () => void; onConfirm: (code: string) => string | void }) {
  const modal = useRef<HTMLDialogElement>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { modal.current?.showModal(); }, []);
  return <dialog ref={modal} aria-labelledby="replacement-confirmation-title" onCancel={onCancel}
    onClick={event => { if (event.target === modal.current) onCancel(); }}
    className="m-auto max-h-[calc(100svh-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-2xl bg-white p-5 text-slate-900 shadow-xl backdrop:bg-black/60 dark:bg-slate-900 dark:text-white">
    <form className="space-y-4" onSubmit={event => {
      event.preventDefault();
      if (code === 'XAC NHAN') setError(onConfirm(code) || '');
    }}>
      <h2 id="replacement-confirmation-title" className="font-bold">{action}</h2>
      <p className="text-sm">Thao tác sẽ thay dữ liệu tài chính hiện tại. Điểm khôi phục sẽ được lưu trước trên thiết bị này.</p>
      {warnings && warnings.length > 0 && (
        <ul className="list-disc space-y-1.5 rounded-xl border border-rose-200 bg-rose-50 p-3 pl-7 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
          {warnings.map((warning, index) => <li key={index}>{warning}</li>)}
        </ul>
      )}
      <label className="block text-sm font-semibold">Gõ XAC NHAN
        <input className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 dark:bg-slate-800" value={code} onChange={event => setCode(event.target.value)}
          autoComplete="off" autoCapitalize="characters" spellCheck={false}/>
      </label>
      {error && <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="min-h-11 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 cursor-pointer" onClick={onCancel}>Hủy</button>
        <button disabled={code !== 'XAC NHAN'} className="min-h-11 rounded-xl bg-rose-700 px-4 py-2 font-bold text-white disabled:opacity-50 cursor-pointer">Xác nhận</button>
      </div>
    </form>
  </dialog>;
}

// Hộp xác nhận trong app (không dùng window.confirm để trình duyệt nhúng
// và PWA nào cũng hiện được, và để test tự động bấm được).
function ConfirmDialog({ title, message, confirmLabel, onCancel, onConfirm }: {
  title: string; message: string; confirmLabel: string; onCancel: () => void; onConfirm: () => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  useEffect(() => { modal.current?.showModal(); }, []);
  return <dialog ref={modal} aria-label={title} onCancel={onCancel}
    onClick={event => { if (event.target === modal.current) onCancel(); }}
    className="m-auto max-h-[calc(100svh-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-2xl bg-white p-5 text-slate-900 shadow-xl backdrop:bg-black/60 dark:bg-slate-900 dark:text-white">
    <div className="space-y-4">
      <h2 className="font-bold">{title}</h2>
      <p className="text-sm">{message}</p>
      <div className="flex justify-end gap-2">
        <button type="button" className="min-h-11 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 cursor-pointer" onClick={onCancel}>Hủy</button>
        <button type="button" className="min-h-11 rounded-xl bg-rose-700 px-4 py-2 font-bold text-white cursor-pointer" onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </div>
  </dialog>;
}
