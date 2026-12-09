import { TransactionType, Wallet, WalletType } from '@/types';
import { containsPhrase, normalizeVi } from '@/lib/utils/autoCategorize';
import { RETIRED_WALLET_IDS } from '@/lib/sync/merger';

const banks = [
  ['mb', 'mbbank', 'quân đội'], ['bidv'], ['vpb', 'vpbank'],
  ['vcb', 'vietcombank'], ['tcb', 'techcombank'], ['tpbank'], ['momo'], ['hsbc'],
];

export function sourceWallets(wallets: Wallet[], type: TransactionType) {
  return wallets.filter(wallet => !wallet.isArchived && !RETIRED_WALLET_IDS.includes(wallet.id) &&
    (type !== TransactionType.TRANSFER || wallet.type !== WalletType.CREDIT) &&
    (type !== TransactionType.EXPENSE || wallet.type !== WalletType.SAVINGS));
}

export function matchWallet(text: string, candidates: Wallet[]): Wallet | undefined {
  const has = (...terms: string[]) => terms.some(term => containsPhrase(text, term));
  const cash = has('tiền mặt', 'tm', 'cash');
  const credit = has('thẻ', 'tín dụng', 'credit', 'visa', 'mastercard', 'jcb');
  let best: Wallet | undefined;
  let highScore = 0;

  for (const wallet of candidates) {
    // A cash wallet requires an explicit payment phrase, even for custom names.
    if (wallet.type === WalletType.CASH && !cash) continue;
    let score = 0;
    const identity = `${wallet.name} ${wallet.bankId || ''}`;
    if (wallet.name && has(wallet.name)) score += 20;
    if (wallet.type === WalletType.CASH && cash) score += 15;
    if (banks.some(aliases => has(...aliases) && aliases.some(alias => containsPhrase(identity, alias)))) score += 10;
    const last4 = wallet.accountNumber?.replace(/\D/g, '').slice(-4);
    if (last4?.length === 4 && has(last4)) score += 30;
    if (score) {
      if (credit && wallet.type === WalletType.CREDIT) score += 5;
      if (!credit && wallet.type === WalletType.CHECKING) score += 3;
    }
    if (score > highScore) { best = wallet; highScore = score; }
  }
  return best;
}

export function defaultWallet(wallets: Wallet[], member?: string) {
  return wallets.find(wallet => wallet.type === WalletType.CHECKING && wallet.owner === member) ||
    wallets.find(wallet => wallet.type === WalletType.CHECKING);
}

export function transferPair(wallets: Wallet[], purpose: 'saving' | 'card' | 'cash' | 'internal', walletId = '', note = '') {
  // Ví quỹ đã nghỉ hưu không bao giờ được chọn làm đích (kể cả mục đích
  // "gửi tiết kiệm" suy từ ghi chú — đích tiết kiệm giờ là Siêu lãi MB).
  const active = wallets.filter(wallet => !wallet.isArchived && !RETIRED_WALLET_IDS.includes(wallet.id));
  const sources = sourceWallets(active, TransactionType.TRANSFER);
  const targetType = purpose === 'saving' ? WalletType.SAVINGS : purpose === 'card' ? WalletType.CREDIT :
    purpose === 'cash' ? WalletType.CASH : undefined;
  const targets = targetType ? active.filter(wallet => wallet.type === targetType) :
    active.filter(wallet => wallet.type === WalletType.CHECKING || wallet.type === WalletType.CASH);
  const [before, after] = normalizeVi(note).split(/\b(?:sang|vao)\b/);
  const target = matchWallet(after ?? note, targets) || (targetType ? targets.find(wallet => wallet.id !== walletId) : undefined);
  const sourceOptions = sources.filter(wallet => wallet.id !== target?.id && (!targetType || wallet.type !== targetType));
  const writtenSource = after ? matchWallet(before, sourceOptions) : undefined;
  const source = writtenSource || sourceOptions.find(wallet => wallet.id === walletId) ||
    defaultWallet(sourceOptions, target?.owner) || sourceOptions[0];
  return { walletId: source?.id || '', toWalletId: target?.id || targets.find(wallet => wallet.id !== source?.id)?.id || '' };
}

// Giữ ví đích đã chọn sẵn khi bấm chip mục đích chuyển tiền (vd mở form từ
// nút "Trả nợ" của một thẻ cụ thể): chỉ đổi đích khi ví đích hiện tại không
// đúng loại của mục đích. Trước đây bấm chip "Trả nợ thẻ" luôn đổi đích về
// thẻ tín dụng đầu tiên trong danh sách nên dễ trả nhầm thẻ.
export function keepPurposeTarget(
  purpose: 'saving' | 'card' | 'cash' | 'internal',
  currentToWalletId: string,
  wallets: Wallet[],
): boolean {
  if (!currentToWalletId) return false;
  const target = wallets.find(wallet => wallet.id === currentToWalletId);
  if (!target || RETIRED_WALLET_IDS.includes(target.id)) return false;
  if (purpose === 'card') return target.type === WalletType.CREDIT;
  if (purpose === 'saving') return target.type === WalletType.SAVINGS;
  if (purpose === 'cash') return target.type === WalletType.CASH;
  return true; // internal: giữ mọi ví đích đã chọn
}
