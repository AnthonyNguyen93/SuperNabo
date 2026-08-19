import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { Category, Member, MonthlyFinancialSummary, Transaction, TransactionType, Wallet, WalletType } from '@/types';
import { DEFAULT_CATEGORIES, DEFAULT_CLEAN_WALLETS, DEMO_SAMPLE_TRANSACTIONS } from '@/lib/constants/seedData';
import { parseISO, getYear, getMonth } from 'date-fns';

interface FinanceState {
  wallets: Wallet[];
  transactions: Transaction[];
  categories: Category[];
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
    (set, get) => ({
      wallets: DEFAULT_CLEAN_WALLETS,
      transactions: [],
      categories: DEFAULT_CATEGORIES,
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
        // Kéo dữ liệu từ phòng gia đình mới
        setTimeout(() => {
          get().fetchFromCloud(true);
        }, 100);
      },

      // Kéo dữ liệu từ Cloud về (Auto-Pull)
      fetchFromCloud: async (force: boolean = false) => {
        const state = get();
        try {
          const res = await fetch(`/api/v1/sync?familyCode=${encodeURIComponent(state.familySyncCode)}`);
          if (!res.ok) {
            set({ syncStatus: 'offline' });
            return false;
          }
          const json = await res.json();
          if (json.success && json.data) {
            const serverData = json.data;
            const serverLastUpdated = serverData.lastUpdated;

            // Nếu server có dữ liệu mới hơn hoặc là force pull
            if (force || serverLastUpdated !== state.lastServerUpdate) {
              set({
                wallets: serverData.wallets || DEFAULT_CLEAN_WALLETS,
                transactions: serverData.transactions || [],
                categories: serverData.categories || DEFAULT_CATEGORIES,
                lastServerUpdate: serverLastUpdated,
                lastSyncedAt: new Date().toISOString(),
                syncStatus: 'synced',
              });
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

      // Đẩy dữ liệu lên Cloud (Auto-Push)
      pushToCloud: async () => {
        const state = get();
        set({ isSyncing: true, syncStatus: 'syncing' });
        try {
          const res = await fetch('/api/v1/sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              familyCode: state.familySyncCode,
              wallets: state.wallets,
              transactions: state.transactions,
              categories: state.categories,
            }),
          });
          if (res.ok) {
            const json = await res.json();
            set({
              isSyncing: false,
              syncStatus: 'synced',
              lastSyncedAt: new Date().toISOString(),
              lastServerUpdate: json.data?.lastUpdated || new Date().toISOString(),
            });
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

        // Tự động đẩy lên Cloud đồng bộ cho vợ
        setTimeout(() => get().pushToCloud(), 50);

        return newTx;
      },

      updateTransaction: (id, updates) => {
        set((state) => {
          const oldTx = state.transactions.find((t) => t.id === id);
          if (!oldTx) return state;

          const updatedTx: Transaction = {
            ...oldTx,
            ...updates,
            updatedAt: new Date().toISOString(),
          };

          let walletsCopy = [...state.wallets];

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
            return { ...w, balance: b };
          });

          return {
            transactions: state.transactions.map((t) => (t.id === id ? updatedTx : t)),
            wallets: walletsCopy,
          };
        });

        setTimeout(() => get().pushToCloud(), 50);
      },

      deleteTransaction: (id) => {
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
            return { ...w, balance: b };
          });

          return {
            transactions: state.transactions.filter((t) => t.id !== id),
            wallets: updatedWallets,
          };
        });

        setTimeout(() => get().pushToCloud(), 50);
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

        setTimeout(() => get().pushToCloud(), 50);
        return newWallet;
      },

      updateWallet: (id, updates) => {
        set((state) => ({
          wallets: state.wallets.map((w) =>
            w.id === id ? { ...w, ...updates, updatedAt: new Date().toISOString() } : w
          ),
        }));
        setTimeout(() => get().pushToCloud(), 50);
      },

      deleteWallet: (id) => {
        set((state) => ({
          wallets: state.wallets.filter((w) => w.id !== id),
          transactions: state.transactions.filter((t) => t.walletId !== id && t.toWalletId !== id),
        }));
        setTimeout(() => get().pushToCloud(), 50);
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
        setTimeout(() => get().pushToCloud(), 50);
        return newCat;
      },

      updateCategory: (id, updates) => {
        set((state) => ({
          categories: state.categories.map((c) => (c.id === id ? { ...c, ...updates } : c)),
        }));
        setTimeout(() => get().pushToCloud(), 50);
      },

      deleteCategory: (id) => {
        set((state) => ({
          categories: state.categories.filter((c) => c.id !== id),
        }));
        setTimeout(() => get().pushToCloud(), 50);
      },

      clearAllDataToZero: () => {
        set({
          wallets: DEFAULT_CLEAN_WALLETS,
          transactions: [],
          selectedYear: new Date().getFullYear(),
          selectedMonth: new Date().getMonth() + 1,
        });
        setTimeout(() => get().pushToCloud(), 50);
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
        setTimeout(() => get().pushToCloud(), 50);
      },

      resetToSeedData: () => {
        set({
          wallets: DEFAULT_CLEAN_WALLETS,
          transactions: [],
          categories: DEFAULT_CATEGORIES,
          selectedYear: new Date().getFullYear(),
          selectedMonth: new Date().getMonth() + 1,
        });
        setTimeout(() => get().pushToCloud(), 50);
      },

      exportDataJSON: () => {
        const state = get();
        return JSON.stringify(
          {
            familySyncCode: state.familySyncCode,
            wallets: state.wallets,
            transactions: state.transactions,
            categories: state.categories,
            exportedAt: new Date().toISOString(),
            version: '1.0.0',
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
              familySyncCode: data.familySyncCode || get().familySyncCode,
            });
            setTimeout(() => get().pushToCloud(), 50);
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
          } catch (e) {
            // Skip invalid date
          }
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
    }),
    {
      name: 'familyfin-storage-v3',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        wallets: state.wallets,
        transactions: state.transactions,
        categories: state.categories,
        webhookApiKey: state.webhookApiKey,
        familySyncCode: state.familySyncCode,
        isDarkMode: state.isDarkMode,
      }),
    }
  )
);
