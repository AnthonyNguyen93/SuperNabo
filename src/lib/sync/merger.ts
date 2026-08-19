import { Category, Transaction, TransactionType, Wallet } from '@/types';

export interface SyncPayload {
  wallets: Wallet[];
  transactions: Transaction[];
  categories: Category[];
  deletedTxIds?: Record<string, string>; // txId -> deletedAt ISO string
  deletedWalletIds?: Record<string, string>;
  lastUpdated?: string;
  updatedBy?: string;
}

/**
 * Tính toán số dư chuẩn xác cho từng ví dựa trên initialBalance + tất cả giao dịch thực tế
 */
export function recalculateWalletBalances(
  wallets: Wallet[] = [],
  transactions: Transaction[] = []
): Wallet[] {
  // Tính tổng dòng tiền cho từng ví từ danh sách giao dịch
  const deltas: Record<string, number> = {};

  for (const tx of transactions) {
    if (!tx || !tx.amount) continue;

    // Ví nguồn
    if (tx.walletId) {
      if (deltas[tx.walletId] === undefined) deltas[tx.walletId] = 0;
      if (tx.type === TransactionType.EXPENSE) {
        deltas[tx.walletId] -= tx.amount;
      } else if (tx.type === TransactionType.INCOME) {
        deltas[tx.walletId] += tx.amount;
      } else if (tx.type === TransactionType.TRANSFER) {
        deltas[tx.walletId] -= tx.amount;
      }
    }

    // Ví nhận tiền chuyển đến (TRANSFER)
    if (tx.type === TransactionType.TRANSFER && tx.toWalletId) {
      if (deltas[tx.toWalletId] === undefined) deltas[tx.toWalletId] = 0;
      deltas[tx.toWalletId] += tx.amount;
    }
  }

  return wallets.map((w) => {
    const netDelta = deltas[w.id] || 0;
    const baseInitial = w.initialBalance !== undefined ? w.initialBalance : (w.balance - netDelta);
    return {
      ...w,
      initialBalance: baseInitial,
      balance: baseInitial + netDelta,
    };
  });
}

/**
 * Hợp nhất 2 danh sách giao dịch an toàn (Conflict-Free Smart Merge).
 * - Không bao giờ làm mất giao dịch của bên kia
 * - Nếu trùng ID: lấy bản ghi có updatedAt mới hơn
 * - Lọc bỏ các giao dịch đã bị xoá (tombstones)
 * - Sắp xếp theo ngày giao dịch giảm dần (mới nhất lên đầu)
 */
export function mergeTransactions(
  localTxs: Transaction[] = [],
  remoteTxs: Transaction[] = [],
  deletedTxIds: Record<string, string> = {}
): Transaction[] {
  const txMap = new Map<string, Transaction>();

  // 1. Nạp danh sách local
  for (const tx of localTxs) {
    if (!tx || !tx.id) continue;
    const deletedAt = deletedTxIds[tx.id];
    if (deletedAt && new Date(deletedAt).getTime() >= new Date(tx.updatedAt || tx.createdAt || 0).getTime()) {
      continue; // Đã bị xoá
    }
    txMap.set(tx.id, tx);
  }

  // 2. Hợp nhất với danh sách remote
  for (const tx of remoteTxs) {
    if (!tx || !tx.id) continue;
    const deletedAt = deletedTxIds[tx.id];
    if (deletedAt && new Date(deletedAt).getTime() >= new Date(tx.updatedAt || tx.createdAt || 0).getTime()) {
      continue; // Đã bị xoá
    }

    const existing = txMap.get(tx.id);
    if (!existing) {
      txMap.set(tx.id, tx);
    } else {
      // So sánh thời điểm cập nhật mới nhất
      const existingTime = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
      const remoteTime = new Date(tx.updatedAt || tx.createdAt || 0).getTime();

      if (remoteTime > existingTime) {
        txMap.set(tx.id, tx);
      }
    }
  }

  // 3. Sắp xếp theo date giảm dần, sau đó theo createdAt giảm dần
  return Array.from(txMap.values()).sort((a, b) => {
    const dateDiff = new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime();
    if (dateDiff !== 0) return dateDiff;
    return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
  });
}

/**
 * Hợp nhất 2 danh sách ví
 * - Ghép tất cả các ví từ 2 bên theo ID
 * - Nếu trùng ID: lấy thuộc tính ví có updatedAt mới hơn
 */
export function mergeWallets(
  localWallets: Wallet[] = [],
  remoteWallets: Wallet[] = [],
  deletedWalletIds: Record<string, string> = {}
): Wallet[] {
  const walletMap = new Map<string, Wallet>();

  for (const w of localWallets) {
    if (!w || !w.id) continue;
    if (deletedWalletIds[w.id]) continue;
    walletMap.set(w.id, w);
  }

  for (const w of remoteWallets) {
    if (!w || !w.id) continue;
    if (deletedWalletIds[w.id]) continue;

    const existing = walletMap.get(w.id);
    if (!existing) {
      walletMap.set(w.id, w);
    } else {
      const existingTime = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
      const remoteTime = new Date(w.updatedAt || w.createdAt || 0).getTime();
      if (remoteTime >= existingTime) {
        walletMap.set(w.id, {
          ...w,
          initialBalance: w.initialBalance !== undefined ? w.initialBalance : existing.initialBalance,
        });
      }
    }
  }

  return Array.from(walletMap.values());
}

/**
 * Hợp nhất danh mục
 */
export function mergeCategories(
  localCategories: Category[] = [],
  remoteCategories: Category[] = []
): Category[] {
  const catMap = new Map<string, Category>();

  for (const c of localCategories) {
    if (!c || !c.id) continue;
    catMap.set(c.id, c);
  }

  for (const c of remoteCategories) {
    if (!c || !c.id) continue;
    if (!catMap.has(c.id)) {
      catMap.set(c.id, c);
    }
  }

  return Array.from(catMap.values());
}

/**
 * Hợp nhất toàn bộ State tài chính (Conflict-Free Smart Merge)
 */
export function mergeFullState(
  local: Partial<SyncPayload>,
  remote: Partial<SyncPayload>
): SyncPayload {
  const combinedDeletedTxs = {
    ...(local.deletedTxIds || {}),
    ...(remote.deletedTxIds || {}),
  };

  const combinedDeletedWallets = {
    ...(local.deletedWalletIds || {}),
    ...(remote.deletedWalletIds || {}),
  };

  const mergedTxs = mergeTransactions(
    local.transactions || [],
    remote.transactions || [],
    combinedDeletedTxs
  );

  const rawMergedWallets = mergeWallets(
    local.wallets || [],
    remote.wallets || [],
    combinedDeletedWallets
  );

  // Tự động tính toán lại số dư ví chính xác 100% dựa trên toàn bộ giao dịch đã hợp nhất
  const finalWallets = recalculateWalletBalances(rawMergedWallets, mergedTxs);

  const mergedCats = mergeCategories(
    local.categories || [],
    remote.categories || []
  );

  const now = new Date().toISOString();
  const localTime = new Date(local.lastUpdated || 0).getTime();
  const remoteTime = new Date(remote.lastUpdated || 0).getTime();
  const lastUpdated = localTime > remoteTime ? local.lastUpdated || now : remote.lastUpdated || now;

  return {
    wallets: finalWallets,
    transactions: mergedTxs,
    categories: mergedCats,
    deletedTxIds: combinedDeletedTxs,
    deletedWalletIds: combinedDeletedWallets,
    lastUpdated,
    updatedBy: remote.updatedBy || local.updatedBy || 'SYNC_MERGER',
  };
}
