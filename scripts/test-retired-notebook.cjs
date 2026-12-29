const assert = require('node:assert/strict');
const fs = require('node:fs');

const source = file => fs.readFileSync('src/' + file, 'utf8');
for (const name of ['ProductPrices', 'PhoneTrades', 'PhoneTradeForm']) {
  assert.equal(fs.existsSync('src/components/settings/' + name + '.tsx'), false);
}
const page = source('app/page.tsx');
assert.doesNotMatch(page, /openNotebook|onNotebook|deletePhoneEntries|useNotebookCloud/);
const settings = source('components/settings/SettingsView.tsx');
assert.match(settings, /useNotebookCloud\('notebook', isDataManagementExpanded\)/);
assert.match(settings, /exportDataJSON\(notebookSync.data as Notebook\)/);
assert.match(settings, /stageNotebook.current\(book\)/);
const ui = fs.readdirSync('src/components', { recursive: true })
  .filter(file => file.endsWith('.tsx')).map(file => source('components/' + file)).join('\n');
assert.doesNotMatch(ui, /Máy mua bán|Mua bán máy|Sổ máy|pass máy|Tiền bán máy|onNotebook|savePhoneLedger/i);
assert.doesNotMatch(source('components/dashboard/BankTriageInbox.tsx'), /RESALE/);
assert.match(source('components/transactions/TransactionDetailModal.tsx'), /tx.phoneTradeId \|\| tx.phoneTradeRole/);
assert.doesNotMatch(source('lib/constants/bankBranding.ts'), /https?:\/\//);
console.log('PASS: retired notebook has no UI, legacy backup retained, bank marks local');
