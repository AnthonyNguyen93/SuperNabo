import {Notebook, readNotebook} from '@/lib/utils/phoneNotebook';
import {CardDraft, readCardDrafts} from '@/lib/utils/cardIntake';

export type ResourceKind = 'notebook' | 'profiles';
export type ResourceData = Notebook | CardDraft[];
export interface ResourceSnapshot {revision: number; data: ResourceData}
export interface ResourceCache {version: 1; base: ResourceSnapshot; data: ResourceData}
const canonicalJson = (value:unknown) => JSON.stringify(value,(_key,item)=>item && typeof item==='object' && !Array.isArray(item) ? Object.keys(item).sort().reduce((result,key)=>{result[key]=item[key];return result;},{} as Record<string,unknown>) : item);
export const sameData = (a: unknown,b: unknown) => canonicalJson(a) === canonicalJson(b);
export function emptyResource(kind: ResourceKind): ResourceData {
  return kind === 'notebook' ? {version:1,quotes:[],trades:[]} : [];
}
function fields(value: object, allowed: string[]) {
  if (Object.keys(value).some(key => !allowed.includes(key))) throw Error('Unexpected field');
}
export function validateResource(kind: ResourceKind,value: unknown): ResourceData {
  if (JSON.stringify(value).length > 500000) throw Error('Resource too large');
  if (kind === 'profiles') return readCardDrafts(value);
  const book = readNotebook(JSON.stringify(value));
  fields(book,['version','quotes','trades']);
  if (book.quotes.length > 1000 || book.trades.length > 1000) throw Error('Too many records');
  book.quotes.forEach(q => fields(q,['id','product','buyer','date','price','brand','version','condition','activated']));
  book.trades.forEach(p => fields(p,['id','brand','model','version','condition','activated','purchased','cost','fees','card','status','sold','sale','cashback','cashbackReceivedAt','notes','shopeeXu','purchaseTag','purchaseWalletId','saleWalletId','linkedTransactionId','saleTransactionId','profitTransactionId']));
  return book;
}
export const profileIdentity = (card: CardDraft) => JSON.stringify([card.bankId,card.last4,card.holder]);
function mergeRows<T>(base:T[],local:T[],remote:T[],identity:(row:T)=>string) {
  const before = new Map(base.map(row => [identity(row),row]));
  const here = new Map(local.map(row => [identity(row),row]));
  const there = new Map(remote.map(row => [identity(row),row]));
  const conflicts:string[] = [], rows:T[] = [];
  // Prefer the cloud order so two idle clients cannot endlessly reorder each other's rows.
  for (const id of Array.from(new Set([...Array.from(there.keys()),...Array.from(here.keys()),...Array.from(before.keys())]))) {
    const b = before.get(id), l = here.get(id), r = there.get(id);
    const changedHere = !sameData(b,l), changedThere = !sameData(b,r);
    if (changedHere && changedThere && !sameData(l,r)) conflicts.push(id);
    const result = changedHere ? l : r;
    if (result !== undefined) rows.push(result);
  }
  return {rows,conflicts};
}
export function mergeResource(kind:ResourceKind,base:ResourceData,local:ResourceData,remote:ResourceData) {
  if (kind === 'profiles') {
    const result = mergeRows(base as CardDraft[],local as CardDraft[],remote as CardDraft[],profileIdentity);
    return {data:result.rows as ResourceData,conflicts:result.conflicts};
  }
  const b = base as Notebook, l = local as Notebook, r = remote as Notebook;
  const quotes = mergeRows(b.quotes,l.quotes,r.quotes,row => row.id);
  const trades = mergeRows(b.trades,l.trades,r.trades,row => row.id);
  return {data:{version:1,quotes:quotes.rows,trades:trades.rows} as ResourceData,conflicts:[...quotes.conflicts,...trades.conflicts]};
}
export function readSnapshot(kind:ResourceKind,value:unknown): ResourceSnapshot {
  const snapshot = value as ResourceSnapshot;
  if (!snapshot || !Number.isSafeInteger(snapshot.revision) || snapshot.revision < 0) throw Error('Invalid revision');
  return {revision:snapshot.revision,data:validateResource(kind,snapshot.data)};
}
export function reconcileSnapshot(kind:ResourceKind,cache:ResourceCache,remote:ResourceSnapshot,sandbox:boolean) {
  if (remote.revision===cache.base.revision && !sameData(remote.data,cache.base.data)) throw Error('Revision content changed; preserve device copy');
  if (remote.revision < cache.base.revision) {
    if (!sandbox || remote.revision!==0) throw Error('Cloud revision regressed; preserve device copy');
    // Preview memory may restart; restore from the device, never discard its acknowledged rows.
    return mergeResource(kind,emptyResource(kind),cache.data,remote.data);
  }
  return mergeResource(kind,cache.base.data,cache.data,remote.data);
}

