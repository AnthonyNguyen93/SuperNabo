const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const code = ts.transpileModule(fs.readFileSync('src/lib/utils/phoneNotebook.ts', 'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
const context = {exports:{}}; vm.runInNewContext(code, context);
const {validTrade, readNotebook, summarizeMonth, phoneNetProfit} = context.exports;
const base = {id:'1', brand:'Apple', model:'iPhone 16', version:'128GB', condition:'', activated:'', purchased:'2026-10-02', cost:20000000, fees:100000, card:'MB', status:'holding', sold:'', sale:0, cashback:0, notes:''};
// May cu van doc tuong thich (co version, phi, hoan the) va may moi gon (version rong) deu hop le.
assert.equal(validTrade(base), true);
assert.equal(validTrade({...base, id:'1b', version:''}), true);
assert.equal(readNotebook(JSON.stringify({version:1, quotes:[], trades:[base]})).trades.length, 1);
// May cu thieu phi/hoan the: lai khong NaN, tinh bang gia ban - gia mua.
assert.equal(phoneNetProfit({...base, status:'sold', sold:'2026-10-05', sale:21000000, fees:undefined, cashback:undefined}), 1000000);
// Tom tat thang 10: mua 2 may (20tr + 15tr), ban 1 may 21tr, lai 900k (21tr - 20tr - 100k phi + 0).
const sold = {...base, id:'2', status:'sold', sold:'2026-10-05', sale:21000000, cashback:200000};
const unsold = {...base, id:'3', model:'iPhone 15', cost:15000000, fees:0, purchased:'2026-10-10'};
const nov = {...base, id:'4', model:'iPhone 14', cost:10000000, fees:0, purchased:'2026-11-01', status:'sold', sold:'2026-11-03', sale:11000000};
const oct = summarizeMonth([sold, unsold, nov], '2026-10');
assert.equal(oct.purchasedCount, 2);
assert.equal(oct.soldCount, 1);
assert.equal(oct.totalPurchase, 35000000);
assert.equal(oct.totalSale, 21000000);
assert.equal(oct.totalCashback, 200000);
assert.equal(oct.netProfit, 1100000); // (21tr - 20tr - 100k + 200k) = 1,1tr, 1 o duy nhat.
assert.equal(oct.rows.length, 2);
assert.equal(oct.rows.find(r => r.id === '2').profit, 1100000);
assert.equal(oct.rows.find(r => r.id === '3').sold, false);
assert.equal(oct.rows.find(r => r.id === '3').profit, 0);
// May ban thang 11 khong roi vao tom tat thang 10.
assert.equal(summarizeMonth([nov], '2026-10').soldCount, 0);
assert.equal(summarizeMonth([nov], '2026-11').netProfit, 1000000);
// Form rut gon: khong con o Dung luong/phien ban rieng, khong con o Ghi chu nguon mua rieng;
// muc chi tiet gap lai ten "Them chi tiet"; dropdown gan giao dich an khi khong co ung vien;
// nut "Xuat so JSON" khong con trong giao dien gia dinh; tom tat thang chi co 1 o lai rong.
const form = fs.readFileSync('src/components/settings/PhoneTradeForm.tsx', 'utf8');
assert.equal(form.includes('label="Dung lượng / phiên bản"'), false);
assert.equal(form.includes('label="Ghi chú nguồn mua"'), false);
assert.equal(form.includes('Thêm chi tiết'), true);
assert.equal(form.includes('showTxSelect'), true);
assert.equal(form.includes('Chỉ lưu trong Sổ máy, không ghi tiền mua vào ví'), true);
const tradesView = fs.readFileSync('src/components/settings/PhoneTrades.tsx', 'utf8');
assert.equal(tradesView.includes('Lời bán máy'), false);
assert.equal(tradesView.includes('Lỗ bán máy'), false);
assert.equal(tradesView.includes('Lãi ròng tháng'), true);
assert.equal(tradesView.includes('Tổng giá mua'), true);
const prices = fs.readFileSync('src/components/settings/ProductPrices.tsx', 'utf8');
assert.equal(prices.includes('Xuất sổ JSON'), false);
assert.equal(prices.includes('Quản Lý & Sao Lưu Dữ Liệu'), true);
console.log('PASS: phone notebook simplified — month summary (buy/sell/net profit), old-data compat, collapsed details, no JSON export in family UI');
