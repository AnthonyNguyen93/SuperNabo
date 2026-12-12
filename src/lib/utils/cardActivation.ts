import { Member, WalletType } from '@/types';
import type { MemberProfile, Wallet } from '@/types';
import type { CardDraft } from '@/lib/utils/cardIntake';
import { containsPhrase, normalizeVi } from '@/lib/utils/autoCategorize';

export function cardProfileId(card: CardDraft) {
  return JSON.stringify([card.bankId, card.last4, normalizeVi(card.holder).trim().replace(/\s+/g, ' ')]);
}

export function profileWallet(card: CardDraft, wallets: Wallet[]) {
  const id = cardProfileId(card);
  return wallets.find(wallet => wallet.type === WalletType.CREDIT &&
    (wallet.creditDetails?.profileId === id ||
     (wallet.accountNumber?.replace(/\D/g, '').slice(-4) === card.last4 &&
      (!wallet.cardHolder || normalizeVi(wallet.cardHolder).trim().replace(/\s+/g, ' ') === normalizeVi(card.holder).trim().replace(/\s+/g, ' ')) &&
      (wallet.bankId?.toUpperCase() === card.bankId || (!wallet.bankId && containsPhrase(wallet.name, card.bankId))))));
}

export function activateCardProfile(card: CardDraft, wallets: Wallet[], members: MemberProfile[], debt: number | undefined, now: string) {
  const existing = profileWallet(card, wallets);
  if (!existing && (debt === undefined || !Number.isSafeInteger(debt) || debt < 0)) {
    throw Error('Nhập dư nợ ban đầu đã đối chiếu, kể cả 0 ₫.');
  }
  const id = cardProfileId(card);
  const foundOwner = members.find(member => containsPhrase(card.holder, member.name));
  const creditDetails = {
    ...existing?.creditDetails,
    profileId: id,
    cashbackTerms: existing?.creditDetails?.cashbackTerms ?? card.cashback,
    sharedLimitNote: existing?.creditDetails?.sharedLimitNote ?? card.limitNote,
    autopayNote: existing?.creditDetails?.autopayNote ?? card.autopay,
    annualFeeNote: existing?.creditDetails?.annualFeeNote ?? card.annualFee,
  };
  if (existing) {
    if (existing.creditDetails?.profileId === id) return existing;
    return {
      ...existing, creditDetails, updatedAt: now,
      creditLimit: existing.creditLimit ?? card.limit,
      statementDay: existing.statementDay ?? card.statementDay ?? undefined,
      dueDay: existing.dueDay ?? card.dueDay ?? undefined,
    };
  }
  const balance = debt ? -debt : 0;
  return {
    id: 'card-profile:' + encodeURIComponent(id), name: card.name, type: WalletType.CREDIT,
    bankId: card.bankId, cardHolder: card.holder, accountNumber: card.last4,
    creditLimit: card.limit, statementDay: card.statementDay ?? undefined, dueDay: card.dueDay ?? undefined,
    balance, initialBalance: balance, owner: foundOwner?.id || Member.FAMILY, currency: 'VND',
    color: '#2563eb', icon: 'CreditCard', isArchived: false, creditDetails, createdAt: now, updatedAt: now,
  };
}
