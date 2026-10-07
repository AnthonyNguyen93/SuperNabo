const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

// Regression: imported cards belong in the existing wallet grid, after its cards.
const source = fs.readFileSync('src/components/wallets/WalletList.tsx', 'utf8');
const file = ts.createSourceFile('WalletList.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let sharedGrid = false;
function visit(node) {
  if (ts.isJsxElement(node) && node.openingElement.getText(file).includes('grid grid-cols-1 md:grid-cols-2 gap-4')) {
    const body = node.children.map(child => child.getText(file)).join('');
    sharedGrid = body.includes('filteredWallets.map') && body.includes('additionalCards')
      && body.indexOf('filteredWallets.map') < body.indexOf('additionalCards');
  }
  ts.forEachChild(node, visit);
}
visit(file);
assert.ok(sharedGrid, 'New cards must follow existing wallets inside the same grid');
assert.match(source, /filterType === 'ALL' \|\| filterType === WalletType.CREDIT/);
const page = fs.readFileSync('src/app/page.tsx', 'utf8');
assert.doesNotMatch(page, /<CardDraftPreview\s*\/>\s*<WalletList/);
const profiles = fs.readFileSync('src/components/wallets/CardDraftPreview.tsx', 'utf8');
assert.doesNotMatch(profiles, /THẺ TÍN DỤNG · BẢN NHÁP|Hồ sơ thẻ · chưa nhập dư nợ/);
assert.match(profiles, /Chưa xác nhận/);
assert.doesNotMatch(profiles, /addWallet|updateWallet|deleteWallet/);
console.log('PASS: one shared card grid, credit filtering, no separate draft header or financial writes');
