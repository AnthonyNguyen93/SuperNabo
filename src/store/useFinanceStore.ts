import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { Category, Member, MemberProfile, MonthlyFinancialSummary, Transaction, TransactionType, Wallet, WalletType } from '@/types';
import { DEFAULT_CATEGORIES, DEFAULT_CLEAN_WALLETS, DEFAULT_MEMBERS, DEMO_SAMPLE_TRANSACTIONS } from '@/lib/constants/seedData';
import { parseISO, getYear, getMonth } from 'date-fns';
import { mergeFullState, recalculateWalletBalances, sortWallets } from '@/lib/sync/merger';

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
  deletedMemberIds: Record<string, string>;
  webhookApiKey: string;
  familySyncCode: string;
  selectedYear: number;
  selectedMonth: number; // 1 - 12
  isDarkMode: boolean;

  // Trạng thái đồng bộ đám mây
  isSyncing: boolean;
  syncStatus: 'synced' | 'syncing' | 'offline' | 'error';
  lastSyncedAt: string | null;
  lastServerUpdate: string | null;

  // Actions - Giao dịch
  addTransaction: (tx: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>) => Transaction;
  updateTransaction: (id: string, updates: Partial<Transaction>) => void;
  deleteTransaction: (id: string) => void;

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
  setWebhookApiKey: (key: string) => void;
  setFamilySyncCode: (code: string) => void;

  // Cloud Sync Actions
  fetchFromCloud: (force?: boolean) => Promise<boolean>;
  pushToCloud: () => Promise<boolean>;

  // Dữ liệu, Snapshots & Backup
  createSnapshot: (title?: string) => void;
  restoreSnapshot: (snapshotId: string) => boolean;
  deleteSnapshot: (snapshotId: string) => void;
  clearAllDataToZero: () => void;
  loadSampleDemoData: () => void;
  resetToSeedData: () => void;
  importDataJSON: (jsonString: string) => boolean;
  exportDataJSON: () => string;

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
            const merged = mergeFullState(current, incoming);
            set({
              wallets: merged.wallets,
              transactions: merged.transactions,
              categories: merged.categories,
              members: merged.members || current.members,
              deletedTxIds: merged.deletedTxIds || current.deletedTxIds,
              deletedWalletIds: merged.deletedWalletIds || current.deletedWalletIds,
              deletedMemberIds: merged.deletedMemberIds || current.deletedMemberIds,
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
                familySyncCode: current.familySyncCode,
                lastUpdated: new Date().toISOString(),
              },
            });
          }
        } catch (e) {}
      };

      return {
        wallets: DEFAULT_CLEAN_WALLETS,
        transactions: [],
        categories: DEFAULT_CATEGORIES,
        members: DEFAULT_MEMBERS,
        snapshots: [],
        deletedTxIds: {},
        deletedWalletIds: {},
        deletedMemberIds: {},
        webhookApiKey: 'ff_live_secret_key_8888',
        familySyncCode: 'FAMILY-FIN-8888',
        selectedYear: new Date().getFullYear(),
        selectedMonth: new Date().getMonth() + 1,
        isDarkMode: false,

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

        setWebhookApiKey: (key: string) => {
          set({ webhookApiKey: key });
        },

        setFamilySyncCode: (code: string) => {
          const cleaned = code.trim().toUpperCase() || 'FAMILY-FIN-8888';
          set({ familySyncCode: cleaned });
          setTimeout(() => {
            get().fetchFromCloud(true);
          }, 50);
        },

        // Kéo dữ liệu từ Cloud về (Auto-Pull với Smart Conflict-Free Merge)
        fetchFromCloud: async (force: boolean = false) => {
          if (dataSandbox) return false;
          const state = get();
          try {
            const res = await fetch(
              `/api/v1/sync?familyCode=${encodeURIComponent(state.familySyncCode)}&t=${Date.now()}`,
              {
                headers: { 'Cache-Control': 'no-cache' },
                cache: 'no-store',
              }
            );

            if (!res.ok) {
              set({ syncStatus: 'offline' });
              return false;
            }

            const json = await res.json();
            if (json.success && json.data) {
              const serverData = json.data;
              const serverLastUpdated = serverData.lastUpdated;
              const current = get();

              // Nếu server rỗng/mặc định mà máy client có sẵn dữ liệu -> PUSH lên để khởi tạo cho server!
              if (
                serverData.updatedBy === 'SYSTEM_DEFAULT' &&
                (current.transactions.length > 0 || current.wallets.some((w) => (w.balance || 0) !== 0 || (w.initialBalance || 0) !== 0))
              ) {
                get().pushToCloud();
                return true;
              }

              // Nếu server không có cập nhật mới và không phải force pull, chỉ cập nhật trạng thái
              if (!force && serverLastUpdated && serverLastUpdated === current.lastServerUpdate) {
                if (current.syncStatus !== 'synced') {
                  set({ syncStatus: 'synced', lastSyncedAt: new Date().toISOString() });
                }
                return true;
              }

              // Hợp nhất thông minh state local và server
              const merged = mergeFullState(current, serverData);

              set({
                wallets: merged.wallets,
                transactions: merged.transactions,
                categories: merged.categories,
                members: merged.members && merged.members.length > 0 ? merged.members : current.members,
                deletedTxIds: merged.deletedTxIds || current.deletedTxIds,
                deletedWalletIds: merged.deletedWalletIds || current.deletedWalletIds,
                deletedMemberIds: merged.deletedMemberIds || current.deletedMemberIds,
                lastServerUpdate: serverLastUpdated || new Date().toISOString(),
                lastSyncedAt: new Date().toISOString(),
                syncStatus: 'synced',
              });

              broadcastChange();
              return true;
            }

            set({ syncStatus: 'synced' });
            return true;
          } catch (e) {
            set({ syncStatus: 'offline' });
            return false;
          }
        },

        // Đẩy dữ liệu lên Cloud (Auto-Push với Smart Merge & Queue Lock)
        pushToCloud: async () => {
          if (dataSandbox) return false;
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
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                familyCode: state.familySyncCode,
                wallets: state.wallets,
                transactions: state.transactions,
                categories: state.categories,
                members: state.members,
                deletedTxIds: state.deletedTxIds,
                deletedWalletIds: state.deletedWalletIds,
                deletedMemberIds: state.deletedMemberIds,
                updatedBy: 'CLIENT_DEVICE',
              }),
            });

            if (res.ok) {
              const json = await res.json();
              const serverData = json.data;

              set({
                isSyncing: false,
                syncStatus: 'synced',
                lastSyncedAt: new Date().toISOString(),
                lastServerUpdate: serverData?.lastUpdated || new Date().toISOString(),
              });
              broadcastChange();
            } else {
              set({ isSyncing: false, syncStatus: 'offline' });
            }
          } catch (e) {
            set({ isSyncing: false, syncStatus: 'offline' });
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

        addTransaction: (txData) => {
          const id = `tx-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
          const now = new Date().toISOString();
          const cleanDate = txData.date
            ? (txData.date.includes('T') ? txData.date.split('T')[0] : txData.date.split(' ')[0]).slice(0, 10)
            : new Date().toLocaleDateString('en-CA');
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
            const updatedWallets = recalculateWalletBalances(state.wallets, newTransactions);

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

        updateTransaction: (id, updates) => {
          const now = new Date().toISOString();
          set((state) => {
            const oldTx = state.transactions.find((t) => t.id === id);
            if (!oldTx) return state;

            const cleanDate = updates.date
              ? (updates.date.includes('T') ? updates.date.split('T')[0] : updates.date.split(' ')[0]).slice(0, 10)
              : (oldTx.date ? (oldTx.date.includes('T') ? oldTx.date.split('T')[0] : oldTx.date.split(' ')[0]).slice(0, 10) : undefined);

            const updatedTx: Transaction = {
              ...oldTx,
              ...updates,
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
          const now = new Date().toISOString();
          set((state) => {
            const updatedTransactions = state.transactions.filter((t) => t.id !== id);
            const updatedWallets = recalculateWalletBalances(state.wallets, updatedTransactions);

            return {
              transactions: updatedTransactions,
              wallets: updatedWallets,
              deletedTxIds: { ...state.deletedTxIds, [id]: now },
            };
          });

          broadcastChange();
          get().pushToCloud();
        },

        addWallet: (walletData) => {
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
          const now = new Date().toISOString();
          set((state) => ({
            wallets: state.wallets.filter((w) => w.id !== id),
            transactions: state.transactions.filter((t) => t.walletId !== id && t.toWalletId !== id),
            deletedWalletIds: { ...state.deletedWalletIds, [id]: now },
          }));
          broadcastChange();
          get().pushToCloud();
        },

        addCategory: (catData) => {
          const id = `cat-${Date.now()}`;
          const newCat: Category = {
            ...catData,
            id,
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
            categories: state.categories.map((c) => (c.id === id ? { ...c, ...updates } : c)),
          }));
          broadcastChange();
          get().pushToCloud();
        },

        deleteCategory: (id) => {
          set((state) => ({
            categories: state.categories.filter((c) => c.id !== id),
          }));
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
            },
          };

          set((s) => ({
            // Giữ tối đa 10 điểm khôi phục gần nhất
            snapshots: [newSnapshot, ...(s.snapshots || []).slice(0, 9)],
          }));
        },

        restoreSnapshot: (snapshotId: string) => {
          const snapshot = get().snapshots.find((s) => s.id === snapshotId);
          if (!snapshot) return false;

          const snapshotData = snapshot.data;
          const restoredWallets = recalculateWalletBalances(
            snapshotData.wallets || DEFAULT_CLEAN_WALLETS,
            snapshotData.transactions || []
          );

          set({
            wallets: restoredWallets,
            transactions: snapshotData.transactions || [],
            categories: snapshotData.categories || DEFAULT_CATEGORIES,
            members: snapshotData.members || DEFAULT_MEMBERS,
            deletedTxIds: snapshotData.deletedTxIds || {},
          });

          broadcastChange();
          get().pushToCloud();
          return true;
        },

        deleteSnapshot: (snapshotId: string) => {
          set((s) => ({
            snapshots: (s.snapshots || []).filter((snap) => snap.id !== snapshotId),
          }));
        },

        clearAllDataToZero: () => {
          // Tự động chụp lại 1 snapshot trước khi xóa để nhỡ bấm nhầm vẫn cứu lại được!
          get().createSnapshot('Trước khi làm sạch về 0đ');

          const now = new Date().toISOString();
          const zeroCleanWallets = DEFAULT_CLEAN_WALLETS.map((w) => ({
            ...w,
            balance: 0,
            initialBalance: 0,
            updatedAt: now,
          }));

          const currentTxs = get().transactions;
          const newDeletedTxs: Record<string, string> = { ...get().deletedTxIds };
          currentTxs.forEach((tx) => {
            newDeletedTxs[tx.id] = now;
          });

          set({
            wallets: zeroCleanWallets,
            transactions: [],
            deletedTxIds: newDeletedTxs,
            selectedYear: new Date().getFullYear(),
            selectedMonth: new Date().getMonth() + 1,
          });

          broadcastChange();
          get().pushToCloud();
        },

        loadSampleDemoData: () => {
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
              color: '#6366f1',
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
            {
              id: 'w-saving',
              name: 'Quỹ Tiết Kiệm Chung',
              type: WalletType.SAVINGS,
              owner: Member.FAMILY,
              balance: 150000000,
              initialBalance: 150000000,
              currency: 'VND',
              color: '#14b8a6',
              icon: 'PiggyBank',
              cardHolder: 'Tích lũy gia đình',
              isArchived: false,
              createdAt: now,
              updatedAt: now,
            },
          ];

          set({
            wallets: recalculateWalletBalances(demoWallets, demoTxs),
            transactions: demoTxs,
            deletedTxIds: {},
            deletedWalletIds: {},
            members: DEFAULT_MEMBERS,
            selectedYear: 2026,
            selectedMonth: 8,
          });

          broadcastChange();
          get().pushToCloud();
        },

        resetToSeedData: () => {
          const now = new Date().toISOString();
          set({
            wallets: DEFAULT_CLEAN_WALLETS.map((w) => ({ ...w, initialBalance: 0, balance: 0, updatedAt: now })),
            transactions: [],
            categories: DEFAULT_CATEGORIES,
            members: DEFAULT_MEMBERS,
            deletedTxIds: {},
            deletedWalletIds: {},
            deletedMemberIds: {},
            selectedYear: new Date().getFullYear(),
            selectedMonth: new Date().getMonth() + 1,
          });
          broadcastChange();
          get().pushToCloud();
        },

        exportDataJSON: () => {
          const state = get();
          return JSON.stringify(
            {
              familySyncCode: state.familySyncCode,
              wallets: state.wallets,
              transactions: state.transactions,
              categories: state.categories,
              members: state.members,
              deletedTxIds: state.deletedTxIds,
              deletedWalletIds: state.deletedWalletIds,
              deletedMemberIds: state.deletedMemberIds,
              exportedAt: new Date().toISOString(),
              version: '1.4.0',
            },
            null,
            2
          );
        },

        importDataJSON: (jsonString: string) => {
          try {
            const data = JSON.parse(jsonString);
            if (Array.isArray(data.wallets) && Array.isArray(data.transactions)) {
              set({
                wallets: recalculateWalletBalances(data.wallets, data.transactions),
                transactions: data.transactions,
                categories: data.categories || DEFAULT_CATEGORIES,
                members: data.members || DEFAULT_MEMBERS,
                deletedTxIds: data.deletedTxIds || {},
                deletedWalletIds: data.deletedWalletIds || {},
                deletedMemberIds: data.deletedMemberIds || {},
                familySyncCode: data.familySyncCode || get().familySyncCode,
              });
              broadcastChange();
              get().pushToCloud();
              return true;
            }
            return false;
          } catch (e) {
            console.error('Failed to import JSON', e);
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
                const memKey = (tx.member as string) || 'FAMILY';
                const wallet = state.wallets.find((w) => w.id === tx.walletId);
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

          const creditCardDebt = state.wallets
            .filter((w) => w.type === WalletType.CREDIT && w.balance < 0)
            .reduce((sum, w) => sum + Math.abs(w.balance), 0);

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
        let currentWallets = [...(state.wallets || [])];

        // Bổ sung hoặc cập nhật các ví mặc định
        for (const defaultW of DEFAULT_CLEAN_WALLETS) {
          const idx = currentWallets.findIndex((w) => w.id === defaultW.id);
          if (idx === -1) {
            currentWallets.push(defaultW);
          } else {
            // Cập nhật tên, STK và chủ thẻ theo chuẩn mới nhất
            currentWallets[idx] = {
              ...currentWallets[idx],
              name: defaultW.name,
              accountNumber: defaultW.accountNumber,
              cardHolder: defaultW.cardHolder,
              color: defaultW.color,
            };
          }
        }

        // Lọc bỏ ví Shopee Paylater mặc định cũ nếu có (theo yêu cầu user)
        currentWallets = currentWallets.filter(w => w.id !== 'w-sp-chong' && w.id !== 'w-sp-vo');

        state.wallets = sortWallets(currentWallets);
        state.members = DEFAULT_MEMBERS;
      },
      partialize: (state) => ({
        wallets: state.wallets,
        transactions: state.transactions,
        categories: state.categories,
        members: state.members,
        deletedTxIds: state.deletedTxIds,
        deletedWalletIds: state.deletedWalletIds,
        deletedMemberIds: state.deletedMemberIds,
        webhookApiKey: state.webhookApiKey,
        familySyncCode: state.familySyncCode,
        isDarkMode: state.isDarkMode,
      }),
    }
  )
);
