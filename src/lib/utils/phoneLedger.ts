import { Member, TransactionType, WalletType } from '@/types';
import type { Transaction, Wallet } from '@/types';
import { phoneNetProfit, validTrade } from '@/lib/utils/phoneNotebook';
import type { PhoneTrade } from '@/lib/utils/phoneNotebook';

type Role = NonNullable<Transaction['phoneTradeRole']>;
export const phoneEntryId = (phone: Pick<PhoneTrade, 'id'>, role: Role) => `phone:${encodeURIComponent(phone.id)}:${role}`;

export function planPhoneLedger(phone: PhoneTrade, wallets: Wallet[], transactions: Transaction[], now: string) {
  if (!validTrade(phone)) throw Error('Thông tin máy chưa hợp lệ.');
  const writes: Transaction[] = [];
  const plan = { ...phone };

  function connect(role: 'purchase' | 'sale', walletId: string | undefined, selectedId: string | undefined, amount: number, date: string) {
    if (!walletId && !selectedId) return undefined;
    const type = role === 'purchase' ? TransactionType.EXPENSE : TransactionType.INCOME;
    const verb = role === 'purchase' ? 'Mua máy' : 'Bán máy';
    const generatedId = phoneEntryId(phone, role);
    const prior = transactions.find(tx => tx.phoneTradeId === phone.id && tx.phoneTradeRole === role);
    const requestedId = prior && selectedId === generatedId ? prior.id : selectedId;
    const selected = requestedId && requestedId !== generatedId ? transactions.find(tx => tx.id === requestedId) : undefined;
    if (requestedId && requestedId !== generatedId && !selected) throw Error('Giao dịch đã chọn chưa có trên thiết bị. Hãy đồng bộ rồi thử lại.');
    const wallet = wallets.find(candidate => candidate.id === (selected?.walletId || walletId)) ||
      (prior ? wallets.find(candidate => candidate.id === prior.walletId) : undefined);
    const allowed = role === 'purchase' ? [WalletType.CHECKING, WalletType.CASH, WalletType.CREDIT] : [WalletType.CHECKING, WalletType.CASH];
    if (!wallet || wallet.isArchived || !allowed.includes(wallet.type)) throw Error(`${verb}: chọn ví đang sử dụng.`);
    if (role === 'purchase') plan.purchaseWalletId = wallet.id;
    else plan.saleWalletId = wallet.id;
    const id = selected?.id || generatedId;
    if (prior && prior.id !== id) throw Error(`${verb}: máy đã liên kết giao dịch khác.`);
    const existing = transactions.find(tx => tx.id === id);
    const matches = (tx: Transaction) => tx.type === type && tx.walletId === wallet.id &&
      tx.amount === amount && tx.date.slice(0, 10) === date;
    if (existing && existing.phoneTradeId && (existing.phoneTradeId !== phone.id || existing.phoneTradeRole !== role)) {
      throw Error('Giao dịch đã liên kết với bản ghi khác.');
    }
    if (selected && !matches(selected)) throw Error(`${verb}: giao dịch đã chọn phải khớp ngày, số tiền và ví.`);
    if (!existing && !selected && transactions.some(tx => !tx.phoneTradeId && matches(tx))) {
      throw Error(`${verb}: đã có giao dịch khớp. Hãy chọn liên kết giao dịch đó để tránh ghi trùng.`);
    }
    const cashbackTags = role === 'purchase' && phone.purchaseTag ? [phone.purchaseTag] : existing?.cashbackTags;
    if (existing && matches(existing) && existing.phoneTradeId === phone.id && existing.flowType === 'RESALE' && existing.triageStatus !== 'PENDING_TRIAGE' &&
      JSON.stringify(cashbackTags) === JSON.stringify(existing.cashbackTags)) return id;
    writes.push({
      ...existing, id, type, amount, date, walletId: wallet.id, flowType: 'RESALE',
      toWalletId: undefined, cashbackTags, triageStatus: existing?.triageStatus ? 'CONFIRMED' : undefined, phoneTradeId: phone.id, phoneTradeRole: role,
      member: existing?.member || wallet.owner || Member.FAMILY, source: existing?.source || 'MANUAL',
      note: existing?.note || `${verb} · ${phone.model}`, createdAt: existing?.createdAt || now, updatedAt: now,
    });
    return id;
  }

  plan.linkedTransactionId = connect('purchase', phone.purchaseWalletId, phone.linkedTransactionId, phone.cost, phone.purchased);
  if (phone.status !== 'sold' && (phone.saleTransactionId || phone.profitTransactionId)) {
    throw Error('Máy đã ghi nhận bán hoặc chốt lãi. Giữ trạng thái đã bán.');
  }
  if (phone.status === 'sold') {
    plan.saleTransactionId = connect('sale', phone.saleWalletId, phone.saleTransactionId, phone.sale, phone.sold);
  }
  if (phone.profitTransactionId) {
    const id = phoneEntryId(phone, 'profit');
    if (id !== phone.profitTransactionId || phoneNetProfit(phone) <= 0) throw Error('Chỉ chốt lãi dương cho máy đã bán.');
    const existing = transactions.find(tx => tx.id === id);
    if (existing && (existing.phoneTradeId !== phone.id || existing.phoneTradeRole !== 'profit')) throw Error('Mã chốt lãi đã được sử dụng.');
    if (!existing && !plan.saleTransactionId) throw Error('Ghi nhận tiền bán vào một ví trước khi chốt lãi.');
    const amount = phoneNetProfit(phone);
    const walletId = plan.saleWalletId || existing?.walletId;
    if (!existing || existing.amount !== amount || existing.date !== phone.sold || existing.walletId !== walletId) {
      writes.push({
        id, type: TransactionType.INCOME, flowType: 'FAMILY', amount, date: phone.sold, walletId,
        categoryId: 'cat-bonus', member: Member.FAMILY, phoneTradeId: phone.id, phoneTradeRole: 'profit',
        note: `Lãi Sổ máy · ${phone.model}`, source: 'MANUAL', createdAt: existing?.createdAt || now, updatedAt: now,
      });
    }
  }
  return { phone: plan, writes };
}

export function planPhoneDeletion(phone: PhoneTrade, transactions: Transaction[], transaction?: Transaction) {
  const references = {
    purchase: phone.linkedTransactionId,
    sale: phone.saleTransactionId,
    profit: phone.profitTransactionId,
  };
  const role = transaction && (transaction.phoneTradeRole ||
    (Object.keys(references) as Role[]).find(key => references[key] === transaction.id));
  if (transaction && (!role || (transaction.phoneTradeId !== phone.id && references[role] !== transaction.id))) {
    throw Error('Giao dịch không thuộc máy này.');
  }
  const roles: Role[] = !transaction ? ['purchase', 'sale', 'profit'] :
    role === 'sale' ? ['sale', 'profit'] : [role!];
  const ids = new Set(roles.flatMap(key => references[key] ? [references[key]!] : []));
  for (const tx of transactions) {
    if (tx.phoneTradeId === phone.id && tx.phoneTradeRole && roles.includes(tx.phoneTradeRole)) ids.add(tx.id);
  }
  if (transaction) ids.add(transaction.id);
  if (!transaction) return { ids, phone: undefined };

  const next = { ...phone };
  if (roles.includes('purchase')) {
    delete next.purchaseWalletId;
    delete next.linkedTransactionId;
  }
  if (roles.includes('sale')) {
    delete next.saleWalletId;
    delete next.saleTransactionId;
    // Xóa giao dịch bán phải gỡ cả trạng thái đã bán: nếu chỉ gỡ liên kết mà
    // giữ status 'sold' + sale, phoneNetProfit vẫn tính lãi và Sổ máy vẫn ghi
    // máy đã bán (KB36). Đưa máy về 'holding', bán = 0, ngày bán trống thì
    // validTrade vẫn đúng (nhánh chưa bán) và lãi ròng tháng về 0.
    next.status = 'holding';
    next.sold = '';
    next.sale = 0;
  }
  if (roles.includes('profit')) delete next.profitTransactionId;
  return { ids, phone: next };
}
