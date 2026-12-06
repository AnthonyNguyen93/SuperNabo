export interface PriceQuote {
  id: string; product: string; buyer: string; date: string; price: number;
  brand?: string; version?: string; condition?: string; activated?: string;
}
export interface PhoneTrade {
  id: string; brand: string; model: string; version: string; condition: string;
  activated: string; purchased: string; cost: number; fees: number; card: string;
  status: 'arriving' | 'holding' | 'sold'; sold: string; sale: number;
  cashback: number; notes: string;
  cashbackReceivedAt?: string;
  shopeeXu?: number;
  purchaseTag?: 'shopee' | 'tiktok' | 'dining' | 'supermarket' | 'online' | 'all';
  purchaseWalletId?: string;
  saleWalletId?: string;
  linkedTransactionId?: string;
  saleTransactionId?: string;
  profitTransactionId?: string;
}
export interface Notebook {version: 1; quotes: PriceQuote[]; trades: PhoneTrade[]}
export function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
const money = (n: unknown) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= 1e12;
const text = (v: unknown) => typeof v === 'string' && v.length <= 2000;
export function validQuote(value: unknown): value is PriceQuote {
  if (!value || typeof value !== 'object') return false;
  const q = value as PriceQuote;
  return text(q.id) && !!q.id && text(q.product) && !!q.product.trim() && text(q.buyer) && !!q.buyer.trim()
    && validDate(q.date) && money(q.price) && q.price > 0
    && [q.brand,q.version,q.condition].every(v => v === undefined || text(v))
    && (q.activated === undefined || q.activated === '' || validDate(q.activated));
}
export function validTrade(value: unknown): value is PhoneTrade {
  if (!value || typeof value !== 'object') return false;
  const p = value as PhoneTrade;
  return [p.id,p.brand,p.model,p.version,p.condition,p.card,p.notes,p.sold,p.activated].every(text)
    && !!p.id && !!p.model.trim() && validDate(p.purchased)
    && (p.activated === '' || validDate(p.activated))
    && [p.cost,p.fees,p.sale,p.cashback].every(money) && p.cost > 0
    && (p.cashbackReceivedAt === undefined || (validDate(p.cashbackReceivedAt) && p.cashbackReceivedAt >= p.purchased))
    && (p.shopeeXu === undefined || money(p.shopeeXu))
    && (p.purchaseTag === undefined || ['shopee','tiktok','dining','supermarket','online','all'].includes(p.purchaseTag))
    && [p.purchaseWalletId,p.saleWalletId,p.linkedTransactionId,p.saleTransactionId,p.profitTransactionId]
      .every(value => value === undefined || (text(value) && value.length > 0))
    && (p.status === 'sold' ? validDate(p.sold) && p.sold >= p.purchased && p.sale > 0
      : ['arriving','holding'].includes(p.status) && p.sold === '' && p.sale === 0);
}
export function readNotebook(raw: string | null): Notebook {
  if (raw === null) return {version:1,quotes:[],trades:[]};
  const data = JSON.parse(raw) as Notebook;
  if (!data || data.version !== 1 || !Array.isArray(data.quotes) || !data.quotes.every(validQuote)
    || !Array.isArray(data.trades) || !data.trades.every(validTrade)
    || new Set(data.quotes.map(q => q.id)).size !== data.quotes.length
    || new Set(data.trades.map(p => p.id)).size !== data.trades.length) throw Error('Invalid notebook');
  return data;
}
export function phoneNetProfit(phone: PhoneTrade): number {
  return phone.status === 'sold' ? phone.sale - phone.cost - phone.fees + phone.cashback : 0;
}

export function summarizeTrades(trades: PhoneTrade[], month: string) {
  const within = (date: string) => !month || date.startsWith(month);
  const purchased = trades.filter(p => within(p.purchased));
  const sold = trades.filter(p => p.status === 'sold' && within(p.sold));
  const sum = (rows: PhoneTrade[], field: 'cost' | 'fees' | 'sale' | 'cashback') => rows.reduce((n,p) => n + p[field],0);
  let gains = 0, losses = 0;
  const ranked = new Map<string,{model:string;count:number;profit:number}>();
  sold.forEach(p => {
    const net = phoneNetProfit(p);
    const margin = net - p.cashback;
    gains += Math.max(0, margin);
    losses += Math.max(0, -margin);
    const key = p.model.trim().toLocaleLowerCase('vi');
    const row = ranked.get(key) || {model:p.model.trim(),count:0,profit:0};
    row.count++; row.profit += net; ranked.set(key,row);
  });
  return {
    purchases:sum(purchased,'cost'), fees:sum(purchased,'fees'), sales:sum(sold,'sale'),
    purchasedCount:purchased.length, soldCount:sold.length, gains, losses,
    cashback:sum(trades.filter(p => within(p.cashbackReceivedAt || p.sold || p.purchased)),'cashback'),
    profit:gains-losses,
    netProfit:gains-losses+sum(sold,'cashback'),
    shopeeXu:trades.reduce((n,p) => n + (p.shopeeXu || 0),0),
    inventory:trades.filter(p => p.status !== 'sold').reduce((n,p) => n + p.cost + p.fees,0),
    ranking:Array.from(ranked.values()).sort((a,b) => b.count - a.count || b.profit - a.profit),
  };
}
export function mergeLegacyQuotes(notebook: Notebook, raw: string | null): Notebook {
  const legacy: unknown = JSON.parse(raw || '[]');
  if (!Array.isArray(legacy) || !legacy.every(validQuote)) throw Error('Invalid legacy quotes');
  const ids = new Set(notebook.quotes.map(q => q.id));
  const additional: PriceQuote[] = [];
  legacy.forEach(q => {if (!ids.has(q.id)) {additional.push(q);ids.add(q.id);}});
  return {...notebook,quotes:[...notebook.quotes,...additional]};
}

export function phoneDisplayName(phone: Pick<PhoneTrade, 'model' | 'version'>) {
  const model = phone.model.trim();
  const version = phone.version.trim();
  if (!version) return model;
  const normalized = (value: string) => value.toLowerCase().replace(/\s+/g, '');
  return normalized(model).endsWith(normalized(version)) ? model : `${model} ${version}`;
}
