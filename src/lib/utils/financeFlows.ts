import { TransactionType, WalletType } from '@/types';
import type { FlowType, Transaction, Wallet } from '@/types';

export function transactionFlow(tx: Transaction): FlowType {
  if (tx.type === TransactionType.TRANSFER || tx.flowType === 'INTERNAL') return 'INTERNAL';
  return tx.flowType === 'RESALE' ? 'RESALE' : 'FAMILY';
}

export function inFinancialReport(tx: Transaction, includeResale: boolean): boolean {
  if (tx.triageStatus === 'PENDING_TRIAGE') return false;
  const flow = transactionFlow(tx);
  // Recognized notebook profit is attribution only; the combined view contains the underlying sales and purchases.
  return flow === 'FAMILY' ? !(includeResale && tx.phoneTradeRole === 'profit') : includeResale && flow === 'RESALE';
}

export function savingsContribution(tx: Transaction, _walletById?: Map<string, Wallet>) {
  if (tx.triageStatus === 'PENDING_TRIAGE') return 0;
  // Tiền tiết kiệm của tháng chỉ tính từ giao dịch gắn Quỹ tiết kiệm chung
  // (+IN khi nạp / thu nhập "Cho vào Quỹ", −OUT khi rút / chi tiêu "Rút từ Quỹ").
  // Không cộng chuyển khoản vào ví loại SAVINGS (như TK Siêu lãi ngày MB) vì đó
  // là tiền bán máy đỗ tạm chờ trả thẻ, không phải tiền tiết kiệm.
  if (tx.fundFlow === 'IN') return tx.amount;
  if (tx.fundFlow === 'OUT') return -tx.amount;
  return 0;
}

export function freeCash(wallets: Wallet[]) {
  let cash = 0;
  let cardDebt = 0;
  let reserved = 0;
  wallets.forEach(wallet => {
    if (wallet.type === WalletType.CREDIT) cardDebt += Math.max(0, -wallet.balance);
    if (wallet.isArchived || ![WalletType.CHECKING, WalletType.CASH].includes(wallet.type)) return;
    cash += wallet.balance;
    reserved += Math.max(0, Number(wallet.cardPaymentReserve) || 0);
  });
  return { cash, cardDebt, reserved, free: cash - cardDebt - reserved };
}

// Quỹ tiết kiệm chung: số tiền ban đầu Nam và Hà đã có trong quỹ (09/12/2026).
// Quỹ là số tiền khái niệm — tiền nằm lẫn trong VIB / Siêu lãi MB, không phải
// số dư ví. Ví "Quỹ Tiết Kiệm Chung" (w-saving) đã bị xóa hoàn toàn (xem
// RETIRED_WALLET_IDS trong src/lib/sync/merger.ts): gõ số dư vào ví sẽ tính
// trùng (tiền đã nằm trong số dư VIB / Siêu lãi rồi), nên quỹ không bao giờ
// được sửa tay qua ví nữa.
export const COMMON_SAVINGS_FUND_INITIAL = 5_000_000;

export function isCommonSavingsFundWalletName(name: string): boolean {
  const normalized = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ').trim();
  return normalized === 'quy tiet kiem' || normalized === 'quy tiet kiem chung';
}

// Số dư quỹ = số ban đầu + các khoản nạp vào − các khoản rút ra, tính từ các
// giao dịch có gắn fundFlow (thu nhập "Cho vào Quỹ", chi tiêu "Rút từ Quỹ",
// giao dịch nạp/rút quỹ). Quỹ không sửa tay — chỉ đổi bằng giao dịch.
export function commonSavingsFund(
  transactions: ReadonlyArray<Pick<Transaction, 'fundFlow' | 'amount'>>,
  initialFund: number = COMMON_SAVINGS_FUND_INITIAL,
) {
  let fund = Number.isFinite(initialFund) ? initialFund : COMMON_SAVINGS_FUND_INITIAL;
  for (const tx of transactions) {
    if (!tx || !tx.fundFlow || !Number.isFinite(tx.amount)) continue;
    fund += tx.fundFlow === 'IN' ? tx.amount : -tx.amount;
  }
  return fund;
}

export function householdMoney(wallets: Wallet[], commonFund = 0) {
  let total = 0;
  let forCards = 0;
  let otherReserved = 0;
  let creditBalance = 0;
  let cardDebt = 0;

  for (const wallet of wallets) {
    if (wallet.isArchived || (wallet.currency || 'VND') !== 'VND') continue;
    if (wallet.type === WalletType.CREDIT) {
      // Số dư có của thẻ (trả thừa) là tiền của gia đình đang nằm ở thẻ,
      // phải cộng vào Tiền đang có. Dư nợ (số dư âm) không trừ vào tổng này
      // vì đã theo dõi riêng ở Tổng dư nợ thẻ; chỉ cộng phần dương.
      creditBalance += Math.max(0, wallet.balance);
      cardDebt += Math.max(0, -wallet.balance);
      total += Math.max(0, wallet.balance);
      continue;
    }
    total += wallet.balance;
    const positiveBalance = Math.max(0, wallet.balance);
    if (wallet.reserveForCardPayments) {
      forCards += positiveBalance;
    } else if (wallet.type === WalletType.SAVINGS) {
      otherReserved += positiveBalance;
    } else {
      otherReserved += Math.min(positiveBalance, Math.max(0, Number(wallet.cardPaymentReserve) || 0));
    }
  }

  // Mô hình tiền đã chốt với Nam (09/12/2026):
  // - Tiền đang có (total) gồm cả tiền bán máy chờ trả thẻ (Siêu lãi MB, VIB)
  //   — đó là tài khoản ngân hàng bình thường, không phải khoản giữ riêng.
  // - Tài sản ròng = total − nợ thẻ chưa trả. Mua bằng thẻ là nợ, nợ thì phải
  //   trả (vay trước trả sau) nên trừ hết, kể cả phần chưa đến hạn. Máy chưa
  //   bán không tính vào tài sản.
  // - Tiền được phép tiêu = Tài sản ròng − Quỹ tiết kiệm chung. Không trừ
  //   Siêu lãi MB (35.269.027đ) như trước nữa — nó không phải quỹ tiết kiệm.
  const netWorth = total - cardDebt;
  return { total, forCards, otherReserved, creditBalance, cardDebt, netWorth, spendable: netWorth - commonFund };
}

export function walletAssetValue(wallet: Wallet) {
  if (wallet.isArchived || (wallet.currency || 'VND') !== 'VND') return 0;
  return wallet.type === WalletType.CREDIT ? Math.max(0, wallet.balance) : wallet.balance;
}

// Chuyển số tiền nhập tay trên thẻ tín dụng về đúng dấu lưu trữ:
// mode='debt' (đang nợ thẻ) lưu âm (hoặc 0); mode='credit' (số dư có / trả thừa) lưu dương.
export function creditWalletSignedBalance(amount: number, mode: 'debt' | 'credit'): number {
  if (!Number.isFinite(amount)) return 0;
  const abs = Math.abs(amount);
  if (abs === 0) return 0;
  return mode === 'credit' ? abs : -abs;
}
