const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const code = ts.transpileModule(fs.readFileSync('src/lib/utils/phoneNotebook.ts', 'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
const context = {exports:{}}; vm.runInNewContext(code, context);
const {validTrade, validQuote, summarizeTrades, readNotebook, mergeLegacyQuotes} = context.exports;
const phone = {id:'1', brand:'Apple', model:'iPhone 16', version:'128GB', condition:'Đã kích hoạt', activated:'2026-09-01', purchased:'2026-09-30', cost:20000000, fees:100000, card:'MB', status:'holding', sold:'', sale:0, cashback:0, notes:''};
assert.equal(validTrade(phone), true);
assert.equal(validTrade({...phone, activated:'2026-02-30'}), false);
assert.equal(validTrade({...phone, cost:1.5}), false);
assert.equal(validTrade({...phone, status:'sold', sold:'2026-09-29', sale:21000000}), false);
assert.equal(validTrade({...phone, status:'holding', sale:21000000}), false);
const sold = {...phone, status:'sold', sold:'2026-10-02', sale:21000000, cashback:200000};
assert.equal(validTrade(sold), true);
const stats = summarizeTrades([phone, {...sold,id:'2'}], '2026-10');
assert.equal(stats.purchases, 0); // Purchase cash belongs to September, not sale month.
assert.equal(stats.sales, 21000000);
assert.equal(stats.profit, 900000);
assert.equal(stats.inventory, 20100000); // Unsold capital is not income.
assert.equal(stats.ranking[0].count, 1);
assert.equal(stats.ranking[0].model, 'iPhone 16');
assert.equal(summarizeTrades([phone], '').profit, 0);
const loss = {...sold,id:'3',sale:19_000_000,cashback:100_000,cashbackReceivedAt:'2026-11-01'};
assert.equal(validTrade(loss),true);
assert.equal(validTrade({...loss,cashbackReceivedAt:'2026-09-29'}),false);
const october = summarizeTrades([phone, {...sold,id:'2'},loss],'2026-10');
assert.equal(october.purchasedCount,0);
assert.equal(october.soldCount,2);
assert.equal(october.gains,900_000);
assert.equal(october.losses,1_100_000);
assert.equal(october.netProfit,100_000);
assert.equal(october.sales,40_000_000);
assert.equal(october.cashback,200_000);
assert.equal(summarizeTrades([loss],'2026-11').cashback,100_000);
assert.equal(validQuote({id:'q',product:'iPhone',buyer:'Thợ',date:'2026-10-07',price:21000000}), true);
assert.equal(validQuote({id:'q',product:'iPhone',buyer:'Thợ',date:'2026-13-01',price:21000000}), false);
assert.throws(()=>readNotebook('{broken'));
assert.throws(()=>readNotebook(JSON.stringify({version:1,quotes:[],trades:[{...phone,cost:-1}]})));
assert.equal(readNotebook(null).trades.length, 0);
const legacy = [{id:'q',product:'iPhone',buyer:'Thợ',date:'2026-10-07',price:21000000}];
const legacyRaw = JSON.stringify(legacy);
const original = {version:1,quotes:[],trades:[phone]};
const merged = mergeLegacyQuotes(original,legacyRaw);
assert.equal(original.quotes.length,0); // Pure adapter, no mutation.
assert.equal(merged.trades[0],phone);
assert.equal(merged.quotes.length,1);
assert.equal(mergeLegacyQuotes(merged,legacyRaw).quotes.length,1);
assert.equal(JSON.stringify(legacy),legacyRaw);
assert.throws(()=>mergeLegacyQuotes(original,'{}'));
assert.throws(()=>readNotebook(JSON.stringify({...original,trades:[phone,phone]})));
assert.equal(summarizeTrades([{...sold,sale:19000000,cashback:5000000}], '').profit,-1100000); // Received cashback cannot mask trade loss in base profit.
console.log('PASS: phone notebook validation, independent cash dates, realized profit, unsold capital, ranking, fail-closed storage');

const recordedCashbackBeforeSale = {...phone, id:'unsold-cashback', cashback:500_000};
const withUnsold = summarizeTrades([sold, recordedCashbackBeforeSale], '');
assert.equal(withUnsold.cashback, sold.cashback + 500_000);
assert.equal(withUnsold.netProfit, summarizeTrades([sold], '').netProfit);
