import { migrateCategories } from '@/lib/utils/categoryDefaults';
import { Category, MemberProfile, Transaction, TransactionType, Wallet } from '@/types';

export interface SyncPayload {
  wallets: Wallet[];
  transactions: Transaction[];
  categories: Category[];
  members?: MemberProfile[];
  deletedTxIds?: Record<string, string>; // txId -> deletedAt ISO string
  deletedWalletIds?: Record<string, string>;
  deletedCategoryIds?: Record<string, string>;
  deletedMemberIds?: Record<string, string>;
  commonFundInitial?: number;
  commonFundInitialUpdatedAt?: string;
  lastUpdated?: string;
  updatedBy?: string;
}

/**
 * Tính toán số dư chuẩn xác cho từng ví dựa trên initialBalance + tất cả giao dịch thực tế
 */
export type BalanceMovement = Pick<Transaction, 'walletId' | 'toWalletId' | 'amount' | 'type' | 'member' | 'categoryId' | 'note' | 'phoneTradeRole' | 'fundFlow' | 'fundOnly'>;

export function recalculateWalletBalances(
  wallets: Wallet[] = [],
  transactions: ReadonlyArray<BalanceMovement> = []
): Wallet[] {
  // Tính tổng dòng tiền cho từng ví từ danh sách giao dịch
  const deltas: Record<string, number> = Object.create(null);

  for (const tx of transactions) {
    // Profit recognition classifies proceeds already received; it must never post a second cash movement.
    if (!tx || !tx.amount || tx.phoneTradeRole === 'profit') continue;
    // Giao dịch quỹ thuần túy (nạp/rút Quỹ tiết kiệm chung) chỉ đổi số quỹ,
    // không chạm số dư ví — tiền đã nằm trong tài khoản, chỉ đổi cách phân bổ.
    if (tx.fundOnly) continue;
    const amountNum = typeof tx.amount === 'number' ? tx.amount : parseFloat(tx.amount) || 0;
    if (amountNum <= 0) continue;

    // Xác định ví nguồn (nếu không gán ví cụ thể: Vợ về BIDV, Chồng về MB)
    let effectiveWalletId = tx.walletId;
    if (!effectiveWalletId) {
      const isWife =
        tx.member === 'WIFE' ||
        (typeof tx.member === 'string' && tx.member.toLowerCase().includes('hà')) ||
        tx.categoryId === 'cat-sal-wife' ||
        (tx.note && tx.note.toLowerCase().includes('vợ'));
      effectiveWalletId = isWife ? 'w-bidv-vo' : 'w-mb-chong';
    }

    // Ví nguồn
    if (effectiveWalletId) {
      if (deltas[effectiveWalletId] === undefined) deltas[effectiveWalletId] = 0;
      if (tx.type === TransactionType.EXPENSE) {
        deltas[effectiveWalletId] -= amountNum;
      } else if (tx.type === TransactionType.INCOME) {
        deltas[effectiveWalletId] += amountNum;
      } else if (tx.type === TransactionType.TRANSFER) {
        deltas[effectiveWalletId] -= amountNum;
      }
    }

    // Ví nhận tiền chuyển đến (TRANSFER)
    if (tx.type === TransactionType.TRANSFER && tx.toWalletId) {
      if (deltas[tx.toWalletId] === undefined) deltas[tx.toWalletId] = 0;
      deltas[tx.toWalletId] += amountNum;
    }
  }

  return wallets.map((w) => {
    const netDelta = deltas[w.id] || 0;
    const cleanInitial =
      typeof w.initialBalance === 'number'
        ? w.initialBalance
        : parseFloat(w.initialBalance as any) || 0;

    return {
      ...w,
      initialBalance: cleanInitial,
      balance: cleanInitial + netDelta,
    };
  });
}

/**
 * Ví đã nghỉ hưu: "Quỹ Tiết Kiệm Chung" (w-saving) không còn là ví từ
 * 09/12/2026 — quỹ tiết kiệm chung là số tiền khái niệm, chỉ đổi bằng giao
 * dịch nạp/rút (fundFlow). Giữ ví lại thì vẫn sửa tay được số quỹ (tính trùng
 * với tiền đã nằm trong VIB / Siêu lãi MB) và gây nhầm với số quỹ thật, nên
 * mọi đường nạp dữ liệu đều phải loại ví này và ghi tombstone để đồng bộ
 * không bao giờ hợp nhất nó trở lại.
 */
export const RETIRED_WALLET_IDS = ['w-saving'];

export function dropRetiredWallets<T extends { id: string }>(wallets: T[]): T[] {
  if (!wallets.some(wallet => wallet && RETIRED_WALLET_IDS.includes(wallet.id))) return wallets;
  return wallets.filter(wallet => wallet && !RETIRED_WALLET_IDS.includes(wallet.id));
}

// Older exports may have a current balance but no base balance. Derive the base
// exactly once from that copy's own transactions before merging newer entries.
export function migrateWalletBalances(wallets: Wallet[], transactions: Transaction[]): Wallet[] {
  const kept = dropRetiredWallets(wallets);
  const legacy = kept.filter(wallet => wallet && wallet.initialBalance == null && Number.isFinite(wallet.balance));
  if (!legacy.length) return kept;
  const deltas = new Map(recalculateWalletBalances(legacy, transactions).map(wallet => [wallet.id, wallet.balance]));
  return kept.map(wallet => deltas.has(wallet?.id) ?
    { ...wallet, initialBalance: wallet.balance - (deltas.get(wallet.id) || 0) } : wallet);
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

  const normalizeTx = (t: Transaction): Transaction => {
    if (!t.date) return t;
    const datePart = (t.date.includes('T') ? t.date.split('T')[0] : t.date.split(' ')[0]).slice(0, 10);
    return datePart !== t.date ? { ...t, date: datePart } : t;
  };

  // 1. Nạp danh sách local
  for (const rawTx of localTxs) {
    if (!rawTx || !rawTx.id) continue;
    const tx = normalizeTx(rawTx);
    const deletedAt = deletedTxIds[tx.id];
    if (deletedAt && new Date(deletedAt).getTime() >= new Date(tx.updatedAt || tx.createdAt || 0).getTime()) {
      continue; // Đã bị xoá
    }
    txMap.set(tx.id, tx);
  }

  // 2. Hợp nhất với danh sách remote
  for (const rawTx of remoteTxs) {
    if (!rawTx || !rawTx.id) continue;
    const tx = normalizeTx(rawTx);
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

  // 3. Sắp xếp theo ngày (YYYY-MM-DD) giảm dần, nếu cùng ngày: cái nào tạo sau / gần nhất (createdAt) lên đầu
  const attached = new Set(Array.from(txMap.values()).filter(tx => tx.phoneTradeId && tx.phoneTradeRole &&
    tx.id !== `phone:${encodeURIComponent(tx.phoneTradeId)}:${tx.phoneTradeRole}`).map(tx =>
    JSON.stringify([tx.phoneTradeId, tx.phoneTradeRole])));
  return Array.from(txMap.values()).filter(tx => !(tx.phoneTradeId && tx.phoneTradeRole &&
    tx.id === `phone:${encodeURIComponent(tx.phoneTradeId)}:${tx.phoneTradeRole}` &&
    attached.has(JSON.stringify([tx.phoneTradeId, tx.phoneTradeRole])))).sort((a, b) => {
    const dayA = a.date ? a.date.slice(0, 10) : '';
    const dayB = b.date ? b.date.slice(0, 10) : '';
    if (dayB !== dayA) {
      return dayB.localeCompare(dayA);
    }
    const createdA = new Date(a.createdAt || a.date || 0).getTime();
    const createdB = new Date(b.createdAt || b.date || 0).getTime();
    return createdB - createdA;
  });
}

/**
 * Sắp xếp thứ tự ví hiển thị chuẩn
 */
export function sortWallets(wallets: Wallet[] = []): Wallet[] {
  const getScore = (w: Wallet): number => {
    if (w.id === 'w-mb-chong') return 10;
    if (w.id === 'w-bidv-vo') return 20;
    if (w.id === 'w-cc-mb') return 30;
    if (w.id === 'w-cc-vpbank' || w.id === 'w-cc-bidv') return 40;
    if (w.type === 'CHECKING') return 50;
    if (w.type === 'CREDIT') return 60;
    if (w.type === 'CASH') return 70;
    if (w.type === 'SAVINGS') return 80;
    return 90;
  };

  return [...wallets].sort((a, b) => getScore(a) - getScore(b));
}

/**
 * Hợp nhất danh sách ví an toàn theo thời gian cập nhật mới nhất (Last-Write-Wins)
 */
export function mergeWallets(
  localWallets: Wallet[] = [],
  remoteWallets: Wallet[] = [],
  deletedWalletIds: Record<string, string> = {}
): Wallet[] {
  const walletMap = new Map<string, Wallet>();

  for (const w of localWallets) {
    if (!w || !w.id) continue;
    if (isDeleted(w, deletedWalletIds)) continue;
    walletMap.set(w.id, w);
  }

  for (const w of remoteWallets) {
    if (!w || !w.id) continue;
    if (isDeleted(w, deletedWalletIds)) continue;

    const actualId = w.id;
    const actualWallet = w;
    const existing = walletMap.get(actualId);
    if (!existing) {
      walletMap.set(actualId, actualWallet);
    } else {
      const existingTime = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
      const remoteTime = new Date(actualWallet.updatedAt || actualWallet.createdAt || 0).getTime();

      // Bản ghi nào có updatedAt mới hơn sẽ là bản ghi chuẩn xác nhất
      if (remoteTime >= existingTime) {
        walletMap.set(actualId, {
          ...existing,
          ...actualWallet,
          initialBalance:
            actualWallet.initialBalance !== undefined
              ? actualWallet.initialBalance
              : existing.initialBalance,
        });
      } else {
        walletMap.set(actualId, {
          ...actualWallet,
          ...existing,
          initialBalance:
            existing.initialBalance !== undefined
              ? existing.initialBalance
              : actualWallet.initialBalance,
        });
      }
    }
  }

  return sortWallets(Array.from(walletMap.values()));
}

/**
 * Hợp nhất danh mục
 */
export function mergeCategories(
  localCategories: Category[] = [],
  remoteCategories: Category[] = [],
  deletedCategoryIds: Record<string, string> = {}
): Category[] {
  const catMap = new Map<string, Category>();

  for (const c of localCategories) {
    if (!c || !c.id || isDeleted(c, deletedCategoryIds)) continue;
    catMap.set(c.id, c);
  }

  for (const c of remoteCategories) {
    if (!c || !c.id || isDeleted(c, deletedCategoryIds)) continue;
    const existing = catMap.get(c.id);
    if (!existing || Date.parse(c.updatedAt || "") > (Date.parse(existing.updatedAt || "") || 0)) {
      catMap.set(c.id, c);
    }
  }

  return migrateCategories(Array.from(catMap.values()), deletedCategoryIds);
}

/**
 * Hợp nhất danh sách thành viên linh hoạt
 */
export function mergeMembers(
  localMembers: MemberProfile[] = [],
  remoteMembers: MemberProfile[] = [],
  deletedMemberIds: Record<string, string> = {}
): MemberProfile[] {
  const memberMap = new Map<string, MemberProfile>();

  for (const m of localMembers) {
    if (!m || !m.id) continue;
    if (isDeleted(m, deletedMemberIds)) continue;
    memberMap.set(m.id, m);
  }

  for (const m of remoteMembers) {
    if (!m || !m.id) continue;
    if (isDeleted(m, deletedMemberIds)) continue;

    const existing = memberMap.get(m.id);
    if (!existing) {
      memberMap.set(m.id, m);
    } else {
      const existingTime = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
      const remoteTime = new Date(m.updatedAt || m.createdAt || 0).getTime();
      if (remoteTime >= existingTime) {
        memberMap.set(m.id, m);
      }
    }
  }

  return Array.from(memberMap.values());
}

/**
 * Hợp nhất toàn bộ State tài chính (Conflict-Free Smart Merge)
 */
export function mergeFullState(
  local: Partial<SyncPayload>,
  remote: Partial<SyncPayload>
): SyncPayload {
  const combinedDeletedTxs = mergeTombstones(local.deletedTxIds, remote.deletedTxIds);
  const combinedDeletedWallets = mergeTombstones(local.deletedWalletIds, remote.deletedWalletIds);
  const combinedDeletedCategories = mergeTombstones(local.deletedCategoryIds, remote.deletedCategoryIds);
  const combinedDeletedMembers = mergeTombstones(local.deletedMemberIds, remote.deletedMemberIds);
  // Ví quỹ tiết kiệm chung đã nghỉ hưu: nếu ví đó còn ở một bên thì ghi
  // tombstone để mọi thiết bị/cloud đều loại nó và không hợp nhất nó trở
  // lại. Không ghi khi cả hai bên đều không có ví đó để khỏi làm bẩn
  // tombstone của dữ liệu chưa từng có ví quỹ.
  const hadRetiredWallet = [...(local.wallets || []), ...(remote.wallets || [])]
    .some(wallet => wallet && RETIRED_WALLET_IDS.includes(wallet.id));
  if (hadRetiredWallet) {
    for (const id of RETIRED_WALLET_IDS) {
      if (!combinedDeletedWallets[id]) combinedDeletedWallets[id] = new Date().toISOString();
    }
  }

  let mergedTxs = mergeTransactions(
    local.transactions || [],
    remote.transactions || [],
    combinedDeletedTxs
  );

  let rawMergedWallets = mergeWallets(
    migrateWalletBalances(local.wallets || [], local.transactions || []),
    migrateWalletBalances(remote.wallets || [], remote.transactions || []),
    combinedDeletedWallets
  );

  // An offline device may activate a profile before learning another device
  // linked it to the existing wallet. Keep that original ledger and map the
  // generated wallet's transactions to it instead of counting the card twice.
  const originals = new Map(rawMergedWallets.filter(wallet => wallet.creditDetails?.profileId &&
    !wallet.id.startsWith('card-profile:')).map(wallet => [wallet.creditDetails!.profileId!, wallet.id]));
  const aliases = new Map<string, string>();
  const profileCopies = new Map<string, Wallet>();
  rawMergedWallets = rawMergedWallets.filter(wallet => {
    const original = wallet.creditDetails?.profileId && originals.get(wallet.creditDetails.profileId);
    if (wallet.id.startsWith('card-profile:') && original) {
      aliases.set(wallet.id, original);
      profileCopies.set(original, wallet);
      return false;
    }
    return true;
  });
  if (profileCopies.size) rawMergedWallets = rawMergedWallets.map(wallet => {
    const copy = profileCopies.get(wallet.id);
    return copy ? { ...wallet, creditDetails: { ...copy.creditDetails, ...wallet.creditDetails } } : wallet;
  });
  if (aliases.size) mergedTxs = mergedTxs.map(tx => {
    const source = tx.walletId && aliases.get(tx.walletId);
    const destination = tx.toWalletId && aliases.get(tx.toWalletId);
    return source || destination ? { ...tx, walletId: source || tx.walletId, toWalletId: destination || tx.toWalletId } : tx;
  });

  // Tự động tính toán lại số dư ví chính xác 100% dựa trên toàn bộ giao dịch đã hợp nhất
  const finalWallets = recalculateWalletBalances(rawMergedWallets, mergedTxs);

  const mergedCats = mergeCategories(
    local.categories || [],
    remote.categories || [],
    combinedDeletedCategories
  );

  const mergedMembers = mergeMembers(
    local.members || [],
    remote.members || [],
    combinedDeletedMembers
  );

  const now = new Date().toISOString();
  const localTime = new Date(local.lastUpdated || 0).getTime();
  const remoteTime = new Date(remote.lastUpdated || 0).getTime();
  const lastUpdated = localTime > remoteTime ? local.lastUpdated || now : remote.lastUpdated || now;

  // Mốc đầu kỳ Quỹ tiết kiệm chung: hợp nhất theo LWW (nếu cả hai đều chưa
  // lưu trường này thì giữ undefined để mặc định 5.000.000đ cho dữ liệu cũ).
  const hasLocalFund = typeof local.commonFundInitial === 'number' && Number.isFinite(local.commonFundInitial);
  const hasRemoteFund = typeof remote.commonFundInitial === 'number' && Number.isFinite(remote.commonFundInitial);
  let commonFundInitial: number | undefined;
  let commonFundInitialUpdatedAt: string | undefined;
  if (hasLocalFund || hasRemoteFund) {
    const localFundTime = Date.parse(local.commonFundInitialUpdatedAt || '') || 0;
    const remoteFundTime = Date.parse(remote.commonFundInitialUpdatedAt || '') || 0;
    if (hasRemoteFund && (!hasLocalFund || remoteFundTime >= localFundTime)) {
      commonFundInitial = remote.commonFundInitial;
      commonFundInitialUpdatedAt = remote.commonFundInitialUpdatedAt;
    } else if (hasLocalFund) {
      commonFundInitial = local.commonFundInitial;
      commonFundInitialUpdatedAt = local.commonFundInitialUpdatedAt;
    }
  }

  return {
    wallets: finalWallets,
    transactions: mergedTxs,
    categories: mergedCats,
    members: mergedMembers,
    deletedTxIds: combinedDeletedTxs,
    deletedWalletIds: combinedDeletedWallets,
    deletedMemberIds: combinedDeletedMembers,
    deletedCategoryIds: combinedDeletedCategories,
    ...(commonFundInitial !== undefined ? { commonFundInitial, commonFundInitialUpdatedAt } : {}),
    lastUpdated,
    updatedBy: remote.updatedBy || local.updatedBy || 'SYNC_MERGER',
  };
}

export function mergeTombstones(local: Record<string, string> = {}, remote: Record<string, string> = {}) {
  const merged = { ...local };
  for (const [id, time] of Object.entries(remote)) {
    if (!Object.hasOwn(merged, id) || time > merged[id]) Object.defineProperty(merged, id, {
      value: time, writable: true, enumerable: true, configurable: true,
    });
  }
  return merged;
}

function isDeleted(row: { id: string; updatedAt?: string; createdAt?: string }, tombstones: Record<string, string>) {
  return Object.hasOwn(tombstones, row.id) &&
    Date.parse(tombstones[row.id]) >= (Date.parse(row.updatedAt || row.createdAt || '') || 0);
}
