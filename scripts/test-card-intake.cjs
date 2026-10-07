const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const context = {exports:{}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/utils/cardIntake.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,context);
const {readCardDrafts} = context.exports;
const card = {name:'MB JCB',bankId:'MB',last4:'9009',holder:'Test',limit:100000000,limitNote:'Hạn mức chung',statementDay:8,dueDay:23,cashback:'Theo ảnh cung cấp',autopay:'Tối thiểu',annualFee:'Chưa đủ thông tin'};
const result = readCardDrafts([card]);
assert.equal(result[0].last4,'9009');
assert.equal(result[0].balance,undefined);
assert.equal(result[0].statement,undefined);
assert.throws(()=>readCardDrafts([{...card,balance:0}])); // Unknown real debt cannot be substituted with zero.
assert.throws(()=>readCardDrafts([{...card,statementDay:32}]));
assert.throws(()=>readCardDrafts([{...card,last4:'1234567890123456'}]));
assert.throws(()=>readCardDrafts([card,card]));
assert.equal(readCardDrafts([{...card,statementDay:null,dueDay:null}])[0].dueDay,null);
console.log('PASS: card intake is metadata-only; unknown dates/debts preserved, duplicates and invalid input rejected');
const {mergeCardDrafts,cardProfileKey} = context.exports;
const merged = mergeCardDrafts([{...card,name:'Đã sửa'}],[card,{...card,last4:'1374'}]);
assert.equal(merged.length,2);
assert.equal(merged[0].name,'Đã sửa'); // Reimport never overwrites a saved profile.
assert.equal(mergeCardDrafts(merged,[card]).length,2);
assert.equal(cardProfileKey(false),'nabo-card-profiles-v1');
assert.notEqual(cardProfileKey(true),cardProfileKey(false));
assert.throws(()=>mergeCardDrafts([card],[{...card,balance:0}]));
console.log('PASS: additive private import preserves existing profiles and separates preview/production');
