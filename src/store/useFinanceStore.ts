import { planBankTriage, type TriageChoice } from '@/lib/utils/bankTriage';
import { activateCardProfile } from '@/lib/utils/cardActivation';
import type { CardDraft } from '@/lib/utils/cardIntake';
import { planPhoneLedger } from '@/lib/utils/phoneLedger';
import type { Notebook, PhoneTrade } from '@/lib/utils/phoneNotebook';
import { validateResource } from '@/lib/utils/notebookSync';
import { COMMON_SAVINGS_FUND_INITIAL, freeCash, inFinancialReport, isCommonSavingsFundWalletName, savingsContribution } from '@/lib/utils/financeFlows';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { Category, Member, MemberProfile, MonthlyFinancialSummary, Transaction, TransactionType, Wallet, WalletType } from '@/types';
import { DEFAULT_CATEGORIES, DEFAULT_CLEAN_WALLETS, DEFAULT_MEMBERS, DEMO_SAMPLE_TRANSACTIONS } from '@/lib/constants/seedData';
import { migrateCategories, keywordVersion } from '@/lib/utils/categoryDefaults';
import { fallbackCategory, reassignCategoryTransactions } from '@/lib/utils/autoCategorize';
import { parseISO, getYear, getMonth } from 'date-fns';
import { mergeFullState, mergeTombstones, migrateWalletBalances, recalculateWalletBalances, RETIRED_WALLET_IDS, sortWallets, type SyncPayload } from '@/lib/sync/merger';
import { vietnamDate } from '@/lib/utils/calendar';
import { applyCardPaymentToStatement, revertCardPaymentFromStatement } from '@/lib/utils/cardManagement';

// BroadcastChannel cho giao tiếp tức thời giữa các tab / PWA trên cùng thiết bị (< 5ms)
let localSyncChannel: BroadcastChannel | null = null;
const dataSandbox = process.env.NEXT_PUBLIC_DATA_SANDBOX === 'true';
if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
  try {
    localSyncChannel = new BroadcastChannel(dataSandbox ? 'familyfin_preview_channel' : 'familyfin_sync_channel');
  } catch (e) {}
}

let isPushingLock = false;
let pendingPush = false;
// Revision dữ liệu server mà máy này đang giữ (kèm mã gia đình để không lẫn
// khi đổi mã): poll gửi kèm, server không đổi thì trả gọn vài byte thay vì
// cả cục dữ liệu. Không lưu bền: tải lại trang thì lần kéo đầu lấy đủ dữ liệu.
let lastServerRev: { family: string; rev: string } | null = null;
function rememberServerRev(family: string, rev: unknown) {
  if (typeof rev === 'string' && rev) lastServerRev = { family, rev };
  else if (typeof rev === 'number' && Number.isSafeInteger(rev)) lastServerRev = { family, rev: String(rev) };
}
function deletionTime(updatedAt?: string) {
  return new Date(Math.max(Date.now(), Date.parse(updatedAt || '') || 0)).toISOString();
}

type StagedNotebookRestore = { rollback: () => void; commit: () => void };

export interface DataSnapshot {
  id: string;
  timestamp: string;
  title: string;
  txCount: number;
  data: {
    wallets: Wallet[];
    transactions: Transaction[];
    categories: Category[];
    members: MemberProfile[];
    deletedTxIds: Record<string, string>;
    deletedWalletIds?: Record<string, string>;
    deletedCategoryIds?: Record<string, string>;
    deletedMemberIds?: Record<string, string>;
    commonFundInitial?: number;
  };
}

interface FinanceState {
  wallets: Wallet[];
  transactions: Transaction[];
  categories: Category[];
  members: MemberProfile[];
  snapshots: DataSnapshot[];
  deletedTxIds: Record<string, string>; // txId -> deletedAt ISO string
  deletedWalletIds: Record<string, string>;
  deletedCategoryIds: Record<string, string>;
  deletedMemberIds: Record<string, string>;
  commonFundInitial: number;
  commonFundInitialUpdatedAt?: string;
  familySyncCode: string;
  pendingCloudWrite: boolean;
  selectedYear: number;
  selectedMonth: number; // 1 - 12
  isDarkMode: boolean;
  includeResale: boolean;
  setIncludeResale: (enabled: boolean) => void;

  // Trạng thái đồng bộ đám mây
  isSyncing: boolean;
  syncStatus: 'synced' | 'syncing' | 'offline' | 'error';
  lastSyncedAt: string | null;
  lastServerUpdate: string | null;

  // Actions - Giao dịch
  savePhoneLedger: (phone: PhoneTrade, persist: (phone: PhoneTrade) => boolean) => boolean;
  activateProfile: (profile: CardDraft, initialDebt?: number) => void;
  addTransaction: (tx: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>) => Transaction;
  updateTransaction: (id: string, updates: Partial<Transaction>) => void;
  confirmBankTransaction: (id: string, choice: TriageChoice) => Transaction;
  deleteTransaction: (id: string) => void;
  deletePhoneEntries: (ids: ReadonlySet<string>, stage?: () => StagedNotebookRestore) => void;

  // Actions - Ví
  addWallet: (wallet: Omit<Wallet, 'id' | 'createdAt' | 'updatedAt'>) => Wallet;
  updateWallet: (id: string, updates: Partial<Wallet>) => void;
  updateCreditDetails: (id: string, details: NonNullable<Wallet['creditDetails']>) => void;
  deleteWallet: (id: string) => void;

  // Actions - Danh mục
  addCategory: (category: Omit<Category, 'id'>) => Category;
  updateCategory: (id: string, updates: Partial<Category>) => void;
  deleteCategory: (id: string) => void;

  // Actions - Thành viên & Vai trò (Dynamic Members)
  addMember: (member: Omit<MemberProfile, 'id' | 'createdAt' | 'updatedAt'>) => MemberProfile;
  updateMember: (id: string, updates: Partial<MemberProfile>) => void;
  deleteMember: (id: string) => void;

  // State controls
  setSelectedMonth: (month: number, year?: number) => void;
  toggleDarkMode: () => void;

  // Cloud Sync Actions
  fetchFromCloud: (force?: boolean) => Promise<boolean>;
  pushToCloud: () => Promise<boolean>;

  // Dữ liệu, Snapshots & Backup
  createSnapshot: (title?: string) => void;
  restoreSnapshot: (snapshotId: string, confirmation: string) => boolean;
  deleteSnapshot: (snapshotId: string) => void;
  clearAllDataToZero: (confirmation: string) => boolean;
  loadSampleDemoData: (confirmation: string) => boolean;
  importDataJSON: (jsonString: string, confirmation: string, stageNotebook?: (notebook: Notebook) => StagedNotebookRestore) => boolean;
  exportDataJSON: (notebook?: Notebook) => string;

  // Selectors / Getters
  getMonthlySummary: (year?: number, month?: number) => MonthlyFinancialSummary;
  getWalletById: (id: string) => Wallet | undefined;
  getCategoryById: (id: string) => Category | undefined;
}

export const useFinanceStore = create<FinanceState>()(
  persist(
    (set, get) => {
      // Lắng nghe tin nhắn từ BroadcastChannel (đa tab / cùng máy)
      if (typeof window !== 'undefined' && localSyncChannel) {
        localSyncChannel.onmessage = (event) => {
          if (event.data?.type === 'SYNC_STATE' && event.data?.payload) {
            const incoming = event.data.payload;
            const current = get();
            if (!current.familySyncCode || incoming.familySyncCode !== current.familySyncCode) return;
            const merged = mergeFullState(current, incoming);
            set({
              wallets: merged.wallets,
              transactions: merged.transactions,
              categories: merged.categories,
              members: merged.members || current.members,
              deletedTxIds: merged.deletedTxIds || current.deletedTxIds,
              deletedWalletIds: merged.deletedWalletIds || current.deletedWalletIds,
              deletedMemberIds: merged.deletedMemberIds || current.deletedMemberIds,
              deletedCategoryIds: merged.deletedCategoryIds || current.deletedCategoryIds,
              commonFundInitial: merged.commonFundInitial ?? current.commonFundInitial,
              commonFundInitialUpdatedAt: merged.commonFundInitialUpdatedAt ?? current.commonFundInitialUpdatedAt,
              lastSyncedAt: new Date().toISOString(),
              syncStatus: 'synced',
            });
          }
        };
      }

      const broadcastChange = () => {
        try {
          if (localSyncChannel) {
            const current = get();
            localSyncChannel.postMessage({
              type: 'SYNC_STATE',
              payload: {
                wallets: current.wallets,
                transactions: current.transactions,
                categories: current.categories,
                members: current.members,
                deletedTxIds: current.deletedTxIds,
                deletedWalletIds: current.deletedWalletIds,
                deletedMemberIds: current.deletedMemberIds,
                deletedCategoryIds: current.deletedCategoryIds,
                commonFundInitial: current.commonFundInitial,
                commonFundInitialUpdatedAt: current.commonFundInitialUpdatedAt,
                familySyncCode: current.familySyncCode,
                lastUpdated: new Date().toISOString(),
              },
            });
          }
        } catch (e) {}
      };

      function applyServerData(remote: SyncPayload) {
        const current = get();
        const merged = mergeFullState(current, remote);
        const lastServerUpdate = [current.lastServerUpdate, remote.lastUpdated].filter(Boolean).sort().at(-1) || null;
        set({
          wallets: merged.wallets,
          transactions: merged.transactions,
          categories: merged.categories,
          members: merged.members?.length ? merged.members : current.members,
          deletedTxIds: merged.deletedTxIds || current.deletedTxIds,
          deletedWalletIds: merged.deletedWalletIds || current.deletedWalletIds,
          deletedMemberIds: merged.deletedMemberIds || current.deletedMemberIds,
          deletedCategoryIds: merged.deletedCategoryIds || current.deletedCategoryIds,
          commonFundInitial: merged.commonFundInitial ?? current.commonFundInitial,
          commonFundInitialUpdatedAt: merged.commonFundInitialUpdatedAt ?? current.commonFundInitialUpdatedAt,
          lastServerUpdate,
          lastSyncedAt: new Date().toISOString(),
          syncStatus: isPushingLock ? 'syncing' : 'synced',
        });
        broadcastChange();
      }

      function removeTransactions(state: FinanceState, ids: ReadonlySet<string>) {
        if (!ids.size) return;
        const removedAt = new Date().toISOString();
        const removedTxs = state.transactions.filter(tx => ids.has(tx.id));
        const transactions = state.transactions.filter(tx => !ids.has(tx.id));
        const byId = new Map(state.transactions.map(tx => [tx.id, tx]));
        const removed = Object.fromEntries(Array.from(ids, id => [id, deletionTime(byId.get(id)?.updatedAt)]));
        let wallets = recalculateWalletBalances(state.wallets, transactions);
        for (const tx of removedTxs) {
          if (tx.type === TransactionType.TRANSFER && tx.toWalletId) {
            wallets = wallets.map(w => w.id === tx.toWalletId
              ? revertCardPaymentFromStatement(w, tx.amount, tx.date, removedAt)
              : w);
          }
        }
        set({ transactions, wallets,
          deletedTxIds: mergeTombstones(state.deletedTxIds, removed) });
        broadcastChange();
        void get().pushToCloud();
      }

      function replaceFinanceData(data: DataSnapshot['data'], title: string, stage?: () => StagedNotebookRestore) {
        const current = get();
        const timestamp = Date.now();
        const now = new Date(timestamp).toISOString();
        function replacement<T extends { id: string; updatedAt?: string }>(
          previous: T[], next: T[], previousDeleted: Record<string, string>, nextDeleted: Record<string, string> = {},
        ) {
          const deleted = mergeTombstones(previousDeleted, nextDeleted);
          const currentRows = new Map(previous.map(row => [row.id, row]));
          const nextIds = new Set(next.map(row => row.id));
          for (const row of previous) {
            if (!nextIds.has(row.id)) {
              deleted[row.id] = new Date(Math.max(timestamp, Date.parse(deleted[row.id]) || 0, Date.parse(row.updatedAt || '') || 0)).toISOString();
            }
          }
          const rows = next.map(row => {
            const replacedAt = currentRows.get(row.id)?.updatedAt;
            const updatedAt = new Date(Math.max(timestamp, (Date.parse(deleted[row.id]) || 0) + 1,
              (Date.parse(replacedAt || '') || 0) + 1, Date.parse(row.updatedAt || '') || 0)).toISOString();
            return { ...row, updatedAt };
          });
          return { rows, deleted };
        }
        const txs = replacement(current.transactions, data.transactions, current.deletedTxIds, data.deletedTxIds);
        const wallets = replacement(current.wallets, migrateWalletBalances(data.wallets, data.transactions), current.deletedWalletIds, data.deletedWalletIds);
        const members = replacement(current.members, data.members, current.deletedMemberIds, data.deletedMemberIds);
        const categories = replacement(current.categories, migrateCategories(data.categories, data.deletedCategoryIds),
          current.deletedCategoryIds, data.deletedCategoryIds);
        const nextCommonFundInitial = typeof data.commonFundInitial === 'number' && Number.isFinite(data.commonFundInitial)
          ? data.commonFundInitial
          : COMMON_SAVINGS_FUND_INITIAL;
        const nextCommonFundUpdatedAt = new Date(Math.max(timestamp, (Date.parse(current.commonFundInitialUpdatedAt || '') || 0) + 1)).toISOString();
        const prepared = {
          wallets: recalculateWalletBalances(wallets.rows, txs.rows),
          transactions: txs.rows,
          members: members.rows,
          categories: categories.rows, deletedCategoryIds: categories.deleted,
          deletedTxIds: txs.deleted, deletedWalletIds: wallets.deleted, deletedMemberIds: members.deleted,
          commonFundInitial: nextCommonFundInitial,
          commonFundInitialUpdatedAt: nextCommonFundUpdatedAt,
        };
        // Persist the recovery point before mutating any finance record.
        get().createSnapshot(title);
        if (stage) {
          const restore = stage();
          try {
            set(prepared);
          } catch (error) {
            try {
              set({ wallets: current.wallets, transactions: current.transactions, categories: current.categories, members: current.members,
                deletedTxIds: current.deletedTxIds, deletedWalletIds: current.deletedWalletIds, deletedMemberIds: current.deletedMemberIds, deletedCategoryIds: current.deletedCategoryIds,
                commonFundInitial: current.commonFundInitial, commonFundInitialUpdatedAt: current.commonFundInitialUpdatedAt });
            } finally { restore.rollback(); }
            throw error;
          }
          restore.commit();
        } else {
          set(prepared);
        }
        broadcastChange();
        get().pushToCloud();
      }

      return {
        wallets: dataSandbox ? DEFAULT_CLEAN_WALLETS : [],
        transactions: [],
        categories: migrateCategories(DEFAULT_CATEGORIES),
        members: DEFAULT_MEMBERS,
        snapshots: [],
        deletedTxIds: {},
        deletedWalletIds: {},
        deletedMemberIds: {},
        deletedCategoryIds: {},
        commonFundInitial: COMMON_SAVINGS_FUND_INITIAL,
        commonFundInitialUpdatedAt: undefined,
        familySyncCode: '',
        pendingCloudWrite: false,
        selectedYear: new Date().getFullYear(),
        selectedMonth: new Date().getMonth() + 1,
        isDarkMode: false,
        includeResale: false,
        setIncludeResale: includeResale => set({ includeResale }),

        isSyncing: false,
        syncStatus: 'synced',
        lastSyncedAt: null,
        lastServerUpdate: null,

        toggleDarkMode: () => {
          set((state) => {
            const next = !state.isDarkMode;
            if (typeof document !== 'undefined') {
              if (next) {
                document.documentElement.classList.add('dark');
              } else {
                document.documentElement.classList.remove('dark');
              }
            }
            return { isDarkMode: next };
          });
        },

        setSelectedMonth: (month: number, year?: number) => {
          set((state) => ({
            selectedMonth: month,
            selectedYear: year !== undefined ? year : state.selectedYear,
          }));
        },

        // Kéo dữ liệu từ Cloud về (Auto-Pull với Smart Conflict-Free Merge)
        fetchFromCloud: async (force: boolean = false) => {
          if (dataSandbox || !get().familySyncCode) return false;
          try {
            const family = get().familySyncCode;
            const knownRev = lastServerRev?.family === family ? lastServerRev.rev : null;
            const res = await fetch(
              knownRev ? `/api/v1/sync?rev=${encodeURIComponent(knownRev)}` : '/api/v1/sync',
              {
                headers: { 'Cache-Control': 'no-cache' },
                cache: 'no-store',
              }
            );

            if (!res.ok) {
              if (res.status === 401 && typeof window !== 'undefined') window.dispatchEvent(new Event('supernabo:session-expired'));
              set({ syncStatus: 'offline' });
              return false;
            }

            const json = await res.json();
            // Server xác nhận revision không đổi: dữ liệu đang giữ đã là mới
            // nhất, chỉ cập nhật trạng thái (và đẩy bản chờ ghi nếu có).
            if (json.success && json.unchanged) {
              rememberServerRev(family, json.rev);
              const current = get();
              if (current.pendingCloudWrite && !isPushingLock) return await get().pushToCloud();
              if (current.syncStatus !== 'synced') {
                set({ syncStatus: isPushingLock ? 'syncing' : 'synced', lastSyncedAt: new Date().toISOString() });
              }
              return true;
            }
            if (json.success && json.data) {
              rememberServerRev(family, json.rev);
              const serverData = json.data;
              const serverLastUpdated = serverData.lastUpdated;
              const current = get();

              // Nếu server rỗng/mặc định mà máy client có sẵn dữ liệu -> PUSH lên để khởi tạo cho server!
              if (
                serverData.updatedBy === 'SYSTEM_DEFAULT' &&
                (current.transactions.length > 0 || current.wallets.some((w) => (w.balance || 0) !== 0 || (w.initialBalance || 0) !== 0))
              ) {
                return await get().pushToCloud();
              }

              // Nếu server không có cập nhật mới và không phải force pull, chỉ cập nhật trạng thái
              if (!force && serverLastUpdated && serverLastUpdated === current.lastServerUpdate) {
                if (current.pendingCloudWrite && !isPushingLock) return await get().pushToCloud();
                if (current.syncStatus !== 'synced') {
                  set({ syncStatus: isPushingLock ? 'syncing' : 'synced', lastSyncedAt: new Date().toISOString() });
                }
                return true;
              }

              applyServerData(serverData);
              if (get().pendingCloudWrite && !isPushingLock) return await get().pushToCloud();
              return true;
            }

            set({ syncStatus: 'offline' });
            return false;
          } catch (e) {
            set({ syncStatus: 'offline' });
            return false;
          }
        },

        // Đẩy dữ liệu lên Cloud (Auto-Push với Smart Merge & Queue Lock)
        pushToCloud: async () => {
          if (dataSandbox || !get().familySyncCode) return false;
          set({ pendingCloudWrite: true });
          if (isPushingLock) {
            pendingPush = true;
            return true;
          }

          isPushingLock = true;
          const state = get();
          set({ isSyncing: true, syncStatus: 'syncing' });
          broadcastChange();

          try {
            const res = await fetch('/api/v1/sync', {
              method: 'POST',
              signal: AbortSignal.timeout(20_000),
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                wallets: state.wallets,
                transactions: state.transactions,
                categories: state.categories,
                members: state.members,
                deletedTxIds: state.deletedTxIds,
                deletedWalletIds: state.deletedWalletIds,
                deletedMemberIds: state.deletedMemberIds,
                deletedCategoryIds: state.deletedCategoryIds,
                ...(state.commonFundInitialUpdatedAt ? {
                  commonFundInitial: state.commonFundInitial,
                  commonFundInitialUpdatedAt: state.commonFundInitialUpdatedAt,
                } : {}),
                updatedBy: 'CLIENT_DEVICE',
              }),
            });

            if (res.ok) {
              const json = await res.json();
              if (!json.success || !json.data) throw Error('Unconfirmed cloud write');
              rememberServerRev(state.familySyncCode, json.rev);
              applyServerData(json.data);
              set({
                isSyncing: false,
                syncStatus: 'synced',
                pendingCloudWrite: pendingPush,
              });
            } else {
              if (res.status === 401 && typeof window !== 'undefined') window.dispatchEvent(new Event('supernabo:session-expired'));
              set({ isSyncing: false, syncStatus: 'offline' });
              return false;
            }
          } catch (e) {
            set({ isSyncing: false, syncStatus: 'offline' });
            return false;
          } finally {
            isPushingLock = false;
            if (pendingPush) {
              pendingPush = false;
              setTimeout(() => {
                get().pushToCloud();
              }, 300);
            }
          }

          return true;
        },

        activateProfile: (profile, initialDebt) => {
          const state = get();
          const card = activateCardProfile(profile, state.wallets, state.members, initialDebt, new Date().toISOString());
          if (state.wallets.includes(card)) return;
          set({ wallets: sortWallets([...state.wallets.filter(wallet => wallet.id !== card.id), card]) });
          broadcastChange();
          void get().pushToCloud();
        },

        savePhoneLedger: (phone, persist) => {
          const state = get();
          const plan = planPhoneLedger(phone, state.wallets, state.transactions, new Date().toISOString());
          for (const tx of plan.writes) {
            if (state.deletedTxIds[tx.id]) throw Error('Giao dịch liên kết đã bị xóa. Khôi phục giao dịch trước khi thử lại.');
          }
          // The notebook retains the full plan when the ledger write cannot be saved yet.
          if (!persist(plan.phone)) return false;
          if (!plan.writes.length) return true;
          const replacement = new Set(plan.writes.map(tx => tx.id));
          const transactions = [...plan.writes, ...state.transactions.filter(tx => !replacement.has(tx.id))];
          try {
            set({ transactions, wallets: recalculateWalletBalances(state.wallets, transactions) });
          } catch {
            // Zustand updates memory before writing storage; restore the previous ledger if storage failed.
            try { set({ transactions: state.transactions, wallets: state.wallets }); } catch { /* Memory was restored. */ }
            throw Error('Đã lưu máy nhưng chưa lưu được giao dịch. Kiểm tra dung lượng rồi mở máy để thử lại.');
          }
          broadcastChange();
          void get().pushToCloud();
          return true;
        },

        addTransaction: (txData) => {
          const id = `tx-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
          const now = new Date().toISOString();
          const cleanDate = txData.date
            ? (txData.date.includes('T') ? txData.date.split('T')[0] : txData.date.split(' ')[0]).slice(0, 10)
            : vietnamDate();
          const newTx: Transaction = {
            ...txData,
            date: cleanDate,
            id,
            createdAt: now,
            updatedAt: now,
          };

          set((state) => {
            const newTransactions = [newTx, ...state.transactions];
            // Tự động tính toán lại số dư ví chính xác 100%
            let updatedWallets = recalculateWalletBalances(state.wallets, newTransactions);
            if (newTx.type === TransactionType.TRANSFER && newTx.toWalletId) {
              updatedWallets = updatedWallets.map(w => w.id === newTx.toWalletId
                ? applyCardPaymentToStatement(w, newTx.amount, newTx.date, now)
                : w);
            }

            return {
              transactions: newTransactions,
              wallets: updatedWallets,
            };
          });

          broadcastChange();
          // Tự động đẩy ngay lên Cloud
          get().pushToCloud();

          return newTx;
        },

        confirmBankTransaction: (id, choice) => {
          const state = get();
          const tx = state.transactions.find(row => row.id === id);
          if (!tx) throw Error('Không tìm thấy giao dịch.');
          const now = new Date().toISOString();
          const { confirmed, pairedId } = planBankTriage(tx, choice, state.wallets, state.categories, state.transactions, now);
          const transactions = state.transactions.filter(row => row.id !== pairedId).map(row => row.id === id ? confirmed : row);
          set({
            transactions,
            wallets: recalculateWalletBalances(state.wallets, transactions),
            deletedTxIds: pairedId ? { ...state.deletedTxIds, [pairedId]: now } : state.deletedTxIds,
          });
          broadcastChange();
          void get().pushToCloud();
          return confirmed;
        },

        updateTransaction: (id, updates) => {
          const now = new Date().toISOString();
          set((state) => {
            const oldTx = state.transactions.find((t) => t.id === id);
            if (!oldTx || oldTx.phoneTradeRole) return state;

            const cleanDate = updates.date
              ? (updates.date.includes('T') ? updates.date.split('T')[0] : updates.date.split(' ')[0]).slice(0, 10)
              : (oldTx.date ? (oldTx.date.includes('T') ? oldTx.date.split('T')[0] : oldTx.date.split(' ')[0]).slice(0, 10) : undefined);

            const isFundOnly = updates.fundOnly !== undefined ? updates.fundOnly : Boolean(oldTx.fundOnly);
            const resolvedFundFlow = isFundOnly
              ? (updates.fundFlow ?? oldTx.fundFlow)
              : ('fundFlow' in updates ? updates.fundFlow : oldTx.fundFlow);

            const updatedTx: Transaction = {
              ...oldTx,
              ...updates,
              ...(isFundOnly
                ? {
                    type: TransactionType.TRANSFER,
                    flowType: 'INTERNAL',
                    fundOnly: true,
                    fundFlow: resolvedFundFlow,
                    walletId: undefined,
                    toWalletId: undefined,
                    categoryId: undefined,
                  }
                : { fundFlow: resolvedFundFlow }),
              ...(cleanDate ? { date: cleanDate } : {}),
              updatedAt: now,
            };

            const updatedTransactions = state.transactions.map((t) => (t.id === id ? updatedTx : t));
            const updatedWallets = recalculateWalletBalances(state.wallets, updatedTransactions);

            return {
              transactions: updatedTransactions,
              wallets: updatedWallets,
            };
          });

          broadcastChange();
          get().pushToCloud();
        },

        deleteTransaction: (id) => {
          const state = get();
          const transaction = state.transactions.find(tx => tx.id === id);
          if (!transaction || transaction.phoneTradeRole) return;
          removeTransactions(state, new Set([id]));
        },

        deletePhoneEntries: (ids, stage) => {
          const state = get();
          const notebook = stage?.();
          try {
            removeTransactions(state, ids);
          } catch (error) {
            try {
              set({ transactions: state.transactions, wallets: state.wallets, deletedTxIds: state.deletedTxIds });
            } finally {
              notebook?.rollback();
            }
            throw error;
          }
          notebook?.commit();
        },

        addWallet: (walletData) => {
          if (isCommonSavingsFundWalletName(walletData.name || '')) {
            throw Error('Quỹ tiết kiệm chung không phải là ví riêng (tránh tính trùng tài sản). Hãy dùng nút Nạp/Rút ở thẻ Quỹ tiết kiệm chung.');
          }
          const id = `w-${Date.now()}`;
          const now = new Date().toISOString();
          const newWallet: Wallet = {
            ...walletData,
            id,
            initialBalance: walletData.balance || 0,
            createdAt: now,
            updatedAt: now,
          };

          set((state) => ({
            wallets: [...state.wallets, newWallet],
          }));

          broadcastChange();
          get().pushToCloud();
          return newWallet;
        },

        updateCreditDetails: (id, details) => {
          set(state => ({wallets: state.wallets.map(w => w.id === id && w.type === WalletType.CREDIT ? {...w, creditDetails: details, updatedAt: new Date().toISOString()} : w)}));
          broadcastChange();
          get().pushToCloud();
        },

        updateWallet: (id, updates) => {
          const now = new Date().toISOString();
          set((state) => {
            const updatedWallets = state.wallets.map((w) => {
              if (w.id !== id) return w;
              
              let newInitial = w.initialBalance !== undefined ? w.initialBalance : w.balance;
              if (updates.balance !== undefined) {
                // Điều chỉnh initialBalance để balance cuối cùng bằng đúng con số người dùng chỉ định
                const currentDelta = w.balance - (w.initialBalance !== undefined ? w.initialBalance : 0);
                newInitial = updates.balance - currentDelta;
              }

              return {
                ...w,
                ...updates,
                initialBalance: newInitial,
                updatedAt: now,
              };
            });

            return {
              wallets: recalculateWalletBalances(updatedWallets, state.transactions),
            };
          });

          broadcastChange();
          get().pushToCloud();
        },

        deleteWallet: (id) => {
          const state = get();
          const wallet = state.wallets.find(row => row.id === id);
          if (!wallet) return;
          const related = state.transactions.filter(tx => tx.walletId === id || tx.toWalletId === id);
          if (related.some(tx => tx.phoneTradeRole)) throw Error('Ví đang gắn với Máy mua bán. Hãy xử lý giao dịch liên kết trước.');
          const ids = new Set(related.map(tx => tx.id));
          const transactions = state.transactions.filter(tx => !ids.has(tx.id));
          set({
            wallets: recalculateWalletBalances(state.wallets.filter(row => row.id !== id), transactions),
            transactions,
            deletedTxIds: mergeTombstones(state.deletedTxIds,
              Object.fromEntries(related.map(tx => [tx.id, deletionTime(tx.updatedAt)]))),
            deletedWalletIds: { ...state.deletedWalletIds, [id]: deletionTime(wallet.updatedAt) },
          });
          broadcastChange();
          void get().pushToCloud();
        },

        addCategory: (catData) => {
          const id = `cat-${Date.now()}`;
          const newCat: Category = {
            ...catData,
            id, keywordVersion, updatedAt: new Date().toISOString(),
          };
          set((state) => ({
            categories: [...state.categories, newCat],
          }));
          broadcastChange();
          get().pushToCloud();
          return newCat;
        },

        updateCategory: (id, updates) => {
          set((state) => ({
            categories: state.categories.map((c) => (c.id === id ? { ...c, ...updates, keywordVersion, updatedAt: new Date().toISOString() } : c)),
          }));
          broadcastChange();
          get().pushToCloud();
        },

        deleteCategory: (id) => {
          set((state) => {
            const category = state.categories.find(c => c.id === id);
            const fallback = category ? fallbackCategory(category.type, state.categories) : undefined;
            return {
              categories: state.categories.filter((c) => c.id !== id),
              transactions: reassignCategoryTransactions(state.transactions, id, fallback?.id),
              deletedCategoryIds: { ...state.deletedCategoryIds, [id]: deletionTime(category?.updatedAt) },
            };
          });
          broadcastChange();
          get().pushToCloud();
        },

        // Actions - Quản lý thành viên linh hoạt (Dynamic Members)
        addMember: (memberData) => {
          const id = `mem-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
          const now = new Date().toISOString();
          const newMember: MemberProfile = {
            ...memberData,
            id,
            createdAt: now,
            updatedAt: now,
          };
          set((state) => ({
            members: [...state.members, newMember],
          }));
          broadcastChange();
          get().pushToCloud();
          return newMember;
        },

        updateMember: (id, updates) => {
          const now = new Date().toISOString();
          set((state) => ({
            members: state.members.map((m) =>
              m.id === id ? { ...m, ...updates, updatedAt: now } : m
            ),
          }));
          broadcastChange();
          get().pushToCloud();
        },

        deleteMember: (id) => {
          const now = new Date().toISOString();
          set((state) => {
            if (state.members.length <= 1) {
              return state;
            }
            return {
              members: state.members.filter((m) => m.id !== id),
              deletedMemberIds: { ...state.deletedMemberIds, [id]: now },
              wallets: state.wallets.map((w) =>
                w.owner === id ? { ...w, owner: undefined, updatedAt: now } : w
              ),
            };
          });
          broadcastChange();
          get().pushToCloud();
        },

        createSnapshot: (title?: string) => {
          const state = get();
          const now = new Date().toISOString();
          const autoTitle =
            title ||
            `Bản chụp lúc ${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} (${state.transactions.length} giao dịch)`;

          const newSnapshot: DataSnapshot = {
            id: `snap-${Date.now()}`,
            timestamp: now,
            title: autoTitle,
            txCount: state.transactions.length,
            data: {
              wallets: JSON.parse(JSON.stringify(state.wallets)),
              transactions: JSON.parse(JSON.stringify(state.transactions)),
              categories: JSON.parse(JSON.stringify(state.categories)),
              members: JSON.parse(JSON.stringify(state.members)),
              deletedTxIds: { ...state.deletedTxIds },
              deletedWalletIds: { ...state.deletedWalletIds },
              deletedMemberIds: { ...state.deletedMemberIds },
              deletedCategoryIds: { ...state.deletedCategoryIds },
              commonFundInitial: state.commonFundInitial,
            },
          };

          set((s) => ({
            // Giữ tối đa 10 điểm khôi phục gần nhất
            snapshots: [newSnapshot, ...(s.snapshots || []).slice(0, 9)],
          }));
        },

        restoreSnapshot: (snapshotId, confirmation) => {
          const snapshot = get().snapshots.find(item => item.id === snapshotId);
          if (!snapshot || confirmation !== 'XAC NHAN') return false;
          replaceFinanceData(snapshot.data, 'Trước khi khôi phục');
          return true;
        },

        deleteSnapshot: (snapshotId: string) => {
          set((s) => ({
            snapshots: (s.snapshots || []).filter((snap) => snap.id !== snapshotId),
          }));
        },

        clearAllDataToZero: (confirmation) => {
          if (confirmation !== 'XAC NHAN') return false;
          const state = get();
          replaceFinanceData({
            wallets: state.wallets.map(wallet => ({ ...wallet, balance: 0, initialBalance: 0 })),
            transactions: [], categories: state.categories, members: state.members, deletedTxIds: {}, deletedCategoryIds: state.deletedCategoryIds,
            commonFundInitial: 0,
          }, 'Trước khi làm sạch về 0đ');
          return true;
        },

        loadSampleDemoData: (confirmation) => {
          if (confirmation !== 'XAC NHAN') return false;
          const now = new Date().toISOString();
          const demoTxs = DEMO_SAMPLE_TRANSACTIONS.map((tx, idx) => ({
            ...tx,
            id: `tx-demo-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
            createdAt: now,
            updatedAt: now,
          }));

          const demoWallets: Wallet[] = [
            {
              id: 'w-mb-chong',
              name: 'Tài khoản MB',
              type: WalletType.CHECKING,
              owner: Member.HUSBAND,
              balance: 18500000,
              initialBalance: 18500000,
              currency: 'VND',
              color: '#3b82f6',
              icon: 'Landmark',
              accountNumber: '2668',
              cardHolder: 'NGUYỄN THÀNH NAM',
              isArchived: false,
              createdAt: now,
              updatedAt: now,
            },
            {
              id: 'w-bidv-vo',
              name: 'Tài khoản BIDV',
              type: WalletType.CHECKING,
              owner: Member.WIFE,
              balance: 14200000,
              initialBalance: 14200000,
              currency: 'VND',
              color: '#10b981',
              icon: 'Building2',
              accountNumber: '7213',
              cardHolder: 'NGUYỄN NHẬT HÀ',
              isArchived: false,
              createdAt: now,
              updatedAt: now,
            },
            {
              id: 'w-cc-mb',
              name: 'Thẻ Tín Dụng MB',
              type: WalletType.CREDIT,
              owner: Member.HUSBAND,
              balance: -4000000,
              initialBalance: 0,
              creditLimit: 50000000,
              statementDay: 20,
              dueDay: 5,
              gracePeriodDays: 45,
              currency: 'VND',
              color: '#2563eb',
              icon: 'CreditCard',
              accountNumber: '2831',
              cardHolder: 'NGUYỄN THÀNH NAM',
              isArchived: false,
              createdAt: now,
              updatedAt: now,
            },
            {
              id: 'w-cc-vpbank',
              name: 'Thẻ Tín Dụng VPBank',
              type: WalletType.CREDIT,
              owner: Member.WIFE,
              balance: -2100000,
              initialBalance: 0,
              creditLimit: 30000000,
              statementDay: 20,
              dueDay: 5,
              gracePeriodDays: 45,
              currency: 'VND',
              color: '#06b6d4',
              icon: 'CreditCard',
              accountNumber: '2450',
              cardHolder: 'NGUYỄN NHẬT HÀ',
              isArchived: false,
              createdAt: now,
              updatedAt: now,
            },
            {
              id: 'w-cash',
              name: 'Ví Tiền Mặt',
              type: WalletType.CASH,
              owner: Member.FAMILY,
              balance: 4800000,
              initialBalance: 4800000,
              currency: 'VND',
              color: '#f59e0b',
              icon: 'Banknote',
              cardHolder: 'Tiền mặt chi tiêu',
              isArchived: false,
              createdAt: now,
              updatedAt: now,
            },
          ];

          replaceFinanceData({
            wallets: demoWallets.map(wallet => ({ ...wallet, initialBalance: wallet.initialBalance ?? wallet.balance })), transactions: demoTxs, categories: get().categories, deletedCategoryIds: get().deletedCategoryIds,
            members: get().members, deletedTxIds: {},
          }, 'Trước khi nạp dữ liệu mẫu');
          set({ selectedYear: 2026, selectedMonth: 8 });
          return true;
        },

        exportDataJSON: (notebook) => {
          const state = get();
          return JSON.stringify(
            {
              familyId: state.familySyncCode,
              wallets: state.wallets,
              transactions: state.transactions,
              categories: state.categories,
              members: state.members,
              deletedTxIds: state.deletedTxIds,
              deletedWalletIds: state.deletedWalletIds,
              deletedMemberIds: state.deletedMemberIds,
              deletedCategoryIds: state.deletedCategoryIds,
              commonFundInitial: state.commonFundInitial,
              exportedAt: new Date().toISOString(),
              ...(notebook ? { notebook: validateResource('notebook', notebook) } : {}),
              version: notebook ? '1.5.0' : '1.4.0',
            },
            null,
            2
          );
        },

        importDataJSON: (jsonString, confirmation, stageNotebook) => {
          if (confirmation !== 'XAC NHAN') return false;
          try {
            const data = JSON.parse(jsonString);
            const validRows = (rows: unknown) => Array.isArray(rows) &&
              rows.every(row => row && typeof row.id === 'string' && row.id) &&
              new Set(rows.map(row => row.id)).size === rows.length;
            const validTombstones = (value: unknown) => value === undefined ||
              (value !== null && typeof value === 'object' && !Array.isArray(value) &&
                Object.values(value).every(date => typeof date === 'string' && Number.isFinite(Date.parse(date))));
            if (!data || !validRows(data.wallets) || !validRows(data.transactions) ||
              !data.wallets.every((wallet: Wallet) => Object.values(WalletType).includes(wallet.type) &&
                typeof wallet.name === 'string' && Number.isFinite(wallet.balance) &&
                (wallet.initialBalance === undefined || Number.isFinite(wallet.initialBalance))) ||
              !data.transactions.every((tx: Transaction) => Object.values(TransactionType).includes(tx.type) &&
                Number.isFinite(tx.amount) && tx.amount > 0 && typeof tx.date === 'string') ||
              (data.categories !== undefined && !validRows(data.categories)) ||
              (data.members !== undefined && !validRows(data.members)) ||
              (data.commonFundInitial !== undefined && (typeof data.commonFundInitial !== 'number' || !Number.isFinite(data.commonFundInitial))) ||
              ![data.deletedTxIds, data.deletedWalletIds, data.deletedMemberIds, data.deletedCategoryIds].every(validTombstones) ||
              ((data.familyId || data.familySyncCode) && (data.familyId || data.familySyncCode) !== get().familySyncCode)) return false;
            const notebook = data.notebook === undefined ? undefined : validateResource('notebook', data.notebook) as Notebook;
            if (notebook && !stageNotebook) return false;
            replaceFinanceData({
              wallets: data.wallets, transactions: data.transactions,
              categories: data.categories ?? get().categories, members: data.members ?? get().members,
              deletedTxIds: data.deletedTxIds ?? {}, deletedWalletIds: data.deletedWalletIds, deletedMemberIds: data.deletedMemberIds,
              deletedCategoryIds: data.deletedCategoryIds,
              ...(typeof data.commonFundInitial === 'number' ? { commonFundInitial: data.commonFundInitial } : {}),
            }, 'Trước khi nhập bản sao lưu', notebook && stageNotebook ? () => stageNotebook(notebook) : undefined);
            return true;
          } catch {
            return false;
          }
        },

        getMonthlySummary: (targetYear, targetMonth) => {
          const state = get();
          const year = targetYear || state.selectedYear;
          const month = targetMonth || state.selectedMonth;

          let totalIncome = 0;
          let husbandIncome = 0;
          let wifeIncome = 0;
          let otherIncome = 0;

          let savingsContributions = 0;
          const walletById = new Map(state.wallets.map(wallet => [wallet.id, wallet]));
          let totalExpense = 0;
          let cashExpense = 0;
          let creditExpense = 0;
          let husbandExpense = 0;
          let wifeExpense = 0;
          let familyExpense = 0;

          const memberExpenses: Record<string, number> = {};
          const memberIncomes: Record<string, number> = {};

          state.members.forEach((m) => {
            memberExpenses[m.id] = 0;
            memberIncomes[m.id] = 0;
          });

          state.transactions.forEach((tx) => {
            try {
              const txDate = parseISO(tx.date);
              const txYear = getYear(txDate);
              const txMonth = getMonth(txDate) + 1;

              if (txYear === year && txMonth === month) {
                savingsContributions += savingsContribution(tx, walletById);
                if (!inFinancialReport(tx, state.includeResale)) return;
                const memKey = (tx.member as string) || 'FAMILY';
                const wallet = tx.walletId ? walletById.get(tx.walletId) : undefined;
                const isCreditCard = wallet?.type === WalletType.CREDIT;

                if (tx.type === TransactionType.INCOME) {
                  totalIncome += tx.amount;
                  memberIncomes[memKey] = (memberIncomes[memKey] || 0) + tx.amount;

                  if (tx.member === Member.HUSBAND || tx.member === 'HUSBAND' || tx.categoryId === 'cat-sal-hus') {
                    husbandIncome += tx.amount;
                  } else if (tx.member === Member.WIFE || tx.member === 'WIFE' || tx.categoryId === 'cat-sal-wife') {
                    wifeIncome += tx.amount;
                  } else {
                    otherIncome += tx.amount;
                  }
                } else if (tx.type === TransactionType.EXPENSE) {
                  totalExpense += tx.amount;
                  memberExpenses[memKey] = (memberExpenses[memKey] || 0) + tx.amount;

                  if (isCreditCard) {
                    creditExpense += tx.amount;
                  } else {
                    cashExpense += tx.amount;
                  }

                  if (tx.member === Member.HUSBAND || tx.member === 'HUSBAND') {
                    husbandExpense += tx.amount;
                  } else if (tx.member === Member.WIFE || tx.member === 'WIFE') {
                    wifeExpense += tx.amount;
                  } else {
                    familyExpense += tx.amount;
                  }
                }
              }
            } catch (e) {}
          });

          const netSavings = totalIncome - totalExpense;
          const cashFlowNet = totalIncome - cashExpense;
          const savingsRate = totalIncome > 0 ? (netSavings / totalIncome) * 100 : 0;

          const creditCardDebt = freeCash(state.wallets).cardDebt;

          return {
            year,
            month,
            totalIncome,
            husbandIncome,
            wifeIncome,
            otherIncome,
            totalExpense,
            cashExpense,
            creditExpense,
            cashFlowNet,
            husbandExpense,
            wifeExpense,
            familyExpense,
            memberExpenses,
            memberIncomes,
            netSavings,
            savingsContributions,
            savingsRate,
            creditCardDebt,
          };
        },

        getWalletById: (id: string) => {
          return get().wallets.find((w) => w.id === id);
        },

        getCategoryById: (id: string) => {
          return get().categories.find((c) => c.id === id);
        },
      };
    },
    {
      name: dataSandbox ? 'familyfin-card-preview-v1' : 'familyfin-storage-v7',
      storage: createJSONStorage(() => localStorage),
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        // Ví quỹ tiết kiệm chung đã nghỉ hưu: migrateWalletBalances đã loại
        // nó khỏi danh sách; ghi tombstone để lần đẩy cloud tiếp theo xóa nó
        // khỏi cloud và các thiết bị khác, không bao giờ hợp nhất trở lại.
        if (state.wallets.some(wallet => wallet && RETIRED_WALLET_IDS.includes(wallet.id))) {
          state.deletedWalletIds = { ...state.deletedWalletIds, ...Object.fromEntries(RETIRED_WALLET_IDS.map(id => [id, new Date().toISOString()])) };
        }
        state.wallets = sortWallets(migrateWalletBalances(state.wallets, state.transactions));
        state.categories = migrateCategories(state.categories, state.deletedCategoryIds);

      },
      partialize: (state) => ({
        wallets: state.wallets,
        transactions: state.transactions,
        categories: state.categories,
        members: state.members,
        deletedTxIds: state.deletedTxIds,
        deletedWalletIds: state.deletedWalletIds,
        deletedMemberIds: state.deletedMemberIds,
        deletedCategoryIds: state.deletedCategoryIds,
        commonFundInitial: state.commonFundInitial,
        commonFundInitialUpdatedAt: state.commonFundInitialUpdatedAt,
        snapshots: state.snapshots,
        familySyncCode: state.familySyncCode,
        pendingCloudWrite: state.pendingCloudWrite,
        isDarkMode: state.isDarkMode,
      }),
    }
  )
);
