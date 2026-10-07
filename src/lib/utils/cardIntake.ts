export interface CardDraft {
  name:string; bankId:'MB'|'VPBANK'; last4:string; holder:string; limit:number;
  limitNote:string; statementDay:number|null; dueDay:number|null;
  cashback:string; autopay:string; annualFee:string;
}
export function cardProfileKey(sandbox:boolean) {
  return sandbox?'nabo-preview-card-profiles-v1':'nabo-card-profiles-v1';
}
export function mergeCardDrafts(existing:CardDraft[],incoming:unknown):CardDraft[] {
  const saved = readCardDrafts(existing);
  const added = readCardDrafts(incoming).filter(card=>!saved.some(c=>c.bankId===card.bankId&&c.last4===card.last4&&c.holder===card.holder));
  return readCardDrafts([...saved,...added]);
}
export function readCardDrafts(value:unknown): CardDraft[] {
  if (!Array.isArray(value)||value.length>20) throw Error('Invalid card drafts');
  const fields = ['name','bankId','last4','holder','limit','limitNote','statementDay','dueDay','cashback','autopay','annualFee'];
  const dates = (day:unknown) => day === null || (typeof day==='number' && Number.isInteger(day) && day>=1 && day<=31);
  const ids = new Set<string>();
  return value.map(raw=>{
    if (!raw || typeof raw!=='object' || Object.keys(raw).some(key=>!fields.includes(key))) throw Error('Unexpected draft fields');
    const card = raw as CardDraft;
    if (!['name','last4','holder','limitNote','cashback','autopay','annualFee'].every(key=>typeof raw[key]==='string'&&raw[key].length>0&&raw[key].length<=6000)
      || !['MB','VPBANK'].includes(card.bankId) || !/^\d{4}$/.test(card.last4)
      || !Number.isSafeInteger(card.limit) || card.limit<=0
      || !dates(card.statementDay) || !dates(card.dueDay)) throw Error('Invalid draft');
    const id = card.bankId+':'+card.last4+':'+card.holder;
    if (ids.has(id)) throw Error('Duplicate draft');
    ids.add(id); return {...card};
  });
}
