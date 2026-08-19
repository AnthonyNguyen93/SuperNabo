import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { Category, Member, MonthlyFinancialSummary, Transaction, TransactionType, Wallet, WalletType } from '@/types';
import { DEFAULT_CATEGORIES, DEFAULT_CLEAN_WALLETS, DEMO_SAMPLE_TRANSACTIONS } from '@/lib/constants/seedData';
import { parseISO, getYear, getMonth } from 'date-fns';
import { mergeFullState, mergeTransactions, mergeWallets, mergeCategories } from '@/lib/sync/merger';

// BroadcastChannel cho giao tiếp tức thời giữa các tab / PWA trên cùng thiết bị (< 5ms)
let localSyncChannel: BroadcastChannel | null = null;
if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
  try {
    localSyncChannel = new BroadcastChannel('familyfin_sync_channel');
  } catch (e) {}
}

interface FinanceState {
  wallets: Wallet[];
  transactions: Transaction[];
  categories: Category[];
  deletedTxIds: Record<string, string>; // txId -> deletedAt ISO string
  deletedWalletIds: Record<string, string>;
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
  deleteWallet: (id: string) => void;

  // Actions - Danh mục
  addCategory: (category: Omit<Category, 'id'>) => Category;
  updateCategory: (id: string, updates: Partial<Category>) => void;
  deleteCategory: (id: string) => void;

  // State controls
  setSelectedMonth: (month: number, year?: number) => void;
  toggleDarkMode: () => void;
  setWebhookApiKey: (key: string) => void;
  setFamilySyncCode: (code: string) => void;

  // Cloud Sync Actions
  fetchFromCloud: (force?: boolean) => Promise<boolean>;
  pushToCloud: () => Promise<boolean>;

  // Dữ liệu & Backup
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
      // Lắng nghe tin nhắn từ BroadcastChannel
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
              deletedTxIds: merged.deletedTxIds || current.deletedTxIds,
              deletedWalletIds: merged.deletedWalletIds || current.deletedWalletIds,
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
                deletedTxIds: current.deletedTxIds,
                deletedWalletIds: current.deletedWalletIds,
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
        deletedTxIds: {},
        deletedWalletIds: {},
        webhookApiKey: 'ff_live_secret_key_8888',
        familySyncCode: 'FAMILY-FIN-8888',
        selectedYear: new Date().getFullYear(),
        selectedMonth: new Date().getMonth() + 1,
        isDarkMode: true,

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

              // Nếu server có dữ liệu hoặc force pull
              if (force || serverLastUpdated !== state.lastServerUpdate) {
                // Hợp nhất thông minh state local và server
                const merged = mergeFullState(state, serverData);

                set({
                  wallets: merged.wallets,
                  transactions: merged.transactions,
                  categories: merged.categories,
                  deletedTxIds: merged.deletedTxIds || state.deletedTxIds,
                  deletedWalletIds: merged.deletedWalletIds || state.deletedWalletIds,
                  lastServerUpdate: serverLastUpdated,
                  lastSyncedAt: new Date().toISOString(),
                  syncStatus: 'synced',
                });

                broadcastChange();
                return true;
              }
            }

            set({ syncStatus: 'synced' });
            return true;
          } catch (e) {
            set({ syncStatus: 'offline' });
            return false;
          }
        },

        // Đẩy dữ liệu lên Cloud (Auto-Push với Smart Merge)
        pushToCloud: async () => {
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
                deletedTxIds: state.deletedTxIds,
                deletedWalletIds: state.deletedWalletIds,
                updatedBy: 'CLIENT_DEVICE',
              }),
            });

            if (res.ok) {
              const json = await res.json();
              const serverData = json.data;
              const merged = serverData ? mergeFullState(get(), serverData) : null;

              set({
                isSyncing: false,
                syncStatus: 'synced',
                lastSyncedAt: new Date().toISOString(),
                lastServerUpdate: serverData?.lastUpdated || new Date().toISOString(),
                ...(merged
                  ? {
                      wallets: merged.wallets,
                      transactions: merged.transactions,
                      categories: merged.categories,
                    }
                  : {}),
              });
              broadcastChange();
              return true;
            }

            set({ isSyncing: false, syncStatus: 'offline' });
            return false;
          } catch (e) {
            set({ isSyncing: false, syncStatus: 'offline' });
            return false;
          }
        },

        addTransaction: (txData) => {
          const id = `tx-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
          const now = new Date().toISOString();
          const newTx: Transaction = {
            ...txData,
            id,
            createdAt: now,
            updatedAt: now,
          };

          set((state) => {
            const updatedWallets = state.wallets.map((wallet) => {
              if (wallet.id === newTx.walletId) {
                if (newTx.type === TransactionType.EXPENSE) {
                  return { ...wallet, balance: wallet.balance - newTx.amount, updatedAt: now };
                } else if (newTx.type === TransactionType.INCOME) {
                  return { ...wallet, balance: wallet.balance + newTx.amount, updatedAt: now };
                } else if (newTx.type === TransactionType.TRANSFER) {
                  return { ...wallet, balance: wallet.balance - newTx.amount, updatedAt: now };
                }
              }
              if (newTx.type === TransactionType.TRANSFER && wallet.id === newTx.toWalletId) {
                return { ...wallet, balance: wallet.balance + newTx.amount, updatedAt: now };
              }
              return wallet;
            });

            return {
              transactions: [newTx, ...state.transactions],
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

            const updatedTx: Transaction = {
              ...oldTx,
              ...updates,
              updatedAt: now,
            };

            let walletsCopy = [...state.wallets];

            // Hoàn lại số dư theo giao dịch cũ
            walletsCopy = walletsCopy.map((w) => {
              let b = w.balance;
              if (w.id === oldTx.walletId) {
                if (oldTx.type === TransactionType.EXPENSE) b += oldTx.amount;
                else if (oldTx.type === TransactionType.INCOME) b -= oldTx.amount;
                else if (oldTx.type === TransactionType.TRANSFER) b += oldTx.amount;
              }
              if (oldTx.type === TransactionType.TRANSFER && w.id === oldTx.toWalletId) {
                b -= oldTx.amount;
              }
              return { ...w, balance: b };
            });

            // Áp dụng số dư theo giao dịch mới
            walletsCopy = walletsCopy.map((w) => {
              let b = w.balance;
              if (w.id === updatedTx.walletId) {
                if (updatedTx.type === TransactionType.EXPENSE) b -= updatedTx.amount;
                else if (updatedTx.type === TransactionType.INCOME) b += updatedTx.amount;
                else if (updatedTx.type === TransactionType.TRANSFER) b -= updatedTx.amount;
              }
              if (updatedTx.type === TransactionType.TRANSFER && w.id === updatedTx.toWalletId) {
                b += updatedTx.amount;
              }
              return { ...w, balance: b, updatedAt: now };
            });

            return {
              transactions: state.transactions.map((t) => (t.id === id ? updatedTx : t)),
              wallets: walletsCopy,
            };
          });

          broadcastChange();
          get().pushToCloud();
        },

        deleteTransaction: (id) => {
          const now = new Date().toISOString();
          set((state) => {
            const txToDelete = state.transactions.find((t) => t.id === id);
            if (!txToDelete) return state;

            const updatedWallets = state.wallets.map((w) => {
              let b = w.balance;
              if (w.id === txToDelete.walletId) {
                if (txToDelete.type === TransactionType.EXPENSE) b += txToDelete.amount;
                else if (txToDelete.type === TransactionType.INCOME) b -= txToDelete.amount;
                else if (txToDelete.type === TransactionType.TRANSFER) b += txToDelete.amount;
              }
              if (txToDelete.type === TransactionType.TRANSFER && w.id === txToDelete.toWalletId) {
                b -= txToDelete.amount;
              }
              return { ...w, balance: b, updatedAt: now };
            });

            return {
              transactions: state.transactions.filter((t) => t.id !== id),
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

        updateWallet: (id, updates) => {
          const now = new Date().toISOString();
          set((state) => ({
            wallets: state.wallets.map((w) =>
              w.id === id ? { ...w, ...updates, updatedAt: now } : w
            ),
          }));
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

        clearAllDataToZero: () => {
          const now = new Date().toISOString();
          const zeroCleanWallets = DEFAULT_CLEAN_WALLETS.map((w) => ({
            ...w,
            balance: 0,
            updatedAt: now,
          }));

          // Đánh dấu tất cả giao dịch hiện tại đã bị xoá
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
          const demoWallets: Wallet[] = [
            {
              id: 'w-mb-chong',
              name: 'Tài khoản MB (Chồng)',
              type: WalletType.CHECKING,
              owner: Member.HUSBAND,
              balance: 18500000,
              currency: 'VND',
              color: '#3b82f6',
              icon: 'Landmark',
              accountNumber: '99998888',
              isArchived: false,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
            {
              id: 'w-bidv-vo',
              name: 'Tài khoản BIDV (Vợ Yêu)',
              type: WalletType.CHECKING,
              owner: Member.WIFE,
              balance: 14200000,
              currency: 'VND',
              color: '#10b981',
              icon: 'Building2',
              accountNumber: '12345678',
              isArchived: false,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
            {
              id: 'w-cc-mb',
              name: 'Thẻ Tín Dụng MB (Chồng)',
              type: WalletType.CREDIT,
              owner: Member.HUSBAND,
              balance: -4000000,
              creditLimit: 50000000,
              statementDay: 20,
              dueDay: 5,
              gracePeriodDays: 45,
              currency: 'VND',
              color: '#6366f1',
              icon: 'CreditCard',
              accountNumber: '6868',
              isArchived: false,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
            {
              id: 'w-cc-bidv',
              name: 'Thẻ Tín Dụng BIDV (Vợ Yêu)',
              type: WalletType.CREDIT,
              owner: Member.WIFE,
              balance: -1450000,
              creditLimit: 30000000,
              statementDay: 25,
              dueDay: 10,
              gracePeriodDays: 45,
              currency: 'VND',
              color: '#a855f7',
              icon: 'CreditCard',
              accountNumber: '8989',
              isArchived: false,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
            {
              id: 'w-sp-chong',
              name: 'Shopee Paylater (Chồng)',
              type: WalletType.CREDIT,
              owner: Member.HUSBAND,
              balance: -650000,
              creditLimit: 10000000,
              statementDay: 24,
              dueDay: 10,
              gracePeriodDays: 45,
              currency: 'VND',
              color: '#ee4d2d',
              icon: 'ShoppingBag',
              accountNumber: 'SP-CHONG',
              isArchived: false,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
            {
              id: 'w-sp-vo',
              name: 'Shopee Paylater (Vợ Yêu)',
              type: WalletType.CREDIT,
              owner: Member.WIFE,
              balance: -420000,
              creditLimit: 10000000,
              statementDay: 24,
              dueDay: 10,
              gracePeriodDays: 45,
              currency: 'VND',
              color: '#f97316',
              icon: 'ShoppingBag',
              accountNumber: 'SP-VO',
              isArchived: false,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
            {
              id: 'w-cash',
              name: 'Ví Tiền Mặt',
              type: WalletType.CASH,
              owner: Member.FAMILY,
              balance: 3200000,
              currency: 'VND',
              color: '#f59e0b',
              icon: 'Banknote',
              isArchived: false,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
            {
              id: 'w-saving',
              name: 'Quỹ Tiết Kiệm Chung',
              type: WalletType.SAVINGS,
              owner: Member.FAMILY,
              balance: 85000000,
              currency: 'VND',
              color: '#14b8a6',
              icon: 'PiggyBank',
              isArchived: false,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          ];

          set({
            wallets: demoWallets,
            transactions: DEMO_SAMPLE_TRANSACTIONS,
            selectedYear: new Date().getFullYear(),
            selectedMonth: new Date().getMonth() + 1,
          });

          broadcastChange();
          get().pushToCloud();
        },

        resetToSeedData: () => {
          set({
            wallets: DEFAULT_CLEAN_WALLETS,
            transactions: [],
            categories: DEFAULT_CATEGORIES,
            deletedTxIds: {},
            deletedWalletIds: {},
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
              deletedTxIds: state.deletedTxIds,
              deletedWalletIds: state.deletedWalletIds,
              exportedAt: new Date().toISOString(),
              version: '1.2.0',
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
                wallets: data.wallets,
                transactions: data.transactions,
                categories: data.categories || DEFAULT_CATEGORIES,
                deletedTxIds: data.deletedTxIds || {},
                deletedWalletIds: data.deletedWalletIds || {},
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
          let husbandExpense = 0;
          let wifeExpense = 0;
          let familyExpense = 0;

          state.transactions.forEach((tx) => {
            try {
              const txDate = parseISO(tx.date);
              const txYear = getYear(txDate);
              const txMonth = getMonth(txDate) + 1;

              if (txYear === year && txMonth === month) {
                if (tx.type === TransactionType.INCOME) {
                  totalIncome += tx.amount;
                  if (tx.member === Member.HUSBAND || tx.categoryId === 'cat-sal-hus') {
                    husbandIncome += tx.amount;
                  } else if (tx.member === Member.WIFE || tx.categoryId === 'cat-sal-wife') {
                    wifeIncome += tx.amount;
                  } else {
                    otherIncome += tx.amount;
                  }
                } else if (tx.type === TransactionType.EXPENSE) {
                  totalExpense += tx.amount;
                  if (tx.member === Member.HUSBAND) {
                    husbandExpense += tx.amount;
                  } else if (tx.member === Member.WIFE) {
                    wifeExpense += tx.amount;
                  } else {
                    familyExpense += tx.amount;
                  }
                }
              }
            } catch (e) {}
          });

          const netSavings = totalIncome - totalExpense;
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
            husbandExpense,
            wifeExpense,
            familyExpense,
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
      name: 'familyfin-storage-v4',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        wallets: state.wallets,
        transactions: state.transactions,
        categories: state.categories,
        deletedTxIds: state.deletedTxIds,
        deletedWalletIds: state.deletedWalletIds,
        webhookApiKey: state.webhookApiKey,
        familySyncCode: state.familySyncCode,
        isDarkMode: state.isDarkMode,
      }),
    }
  )
);
