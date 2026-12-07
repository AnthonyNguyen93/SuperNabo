// Test tự động cho 2 điểm nhỏ tìm được ở đợt 7 (KB33 nguồn tiền mua thiếu
// Ví Tiền Mặt, KB35 hộp xóa ví không ghi số giao dịch).
// Chạy bằng `node scripts/test-batch7-fixes.cjs` (sau `npm ci` để có typescript).
// Chỉ dùng dữ liệu giả, không chạm production.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS ${name}`);
}

// KB33: nguồn tiền mua máy phải có Ví Tiền Mặt như bên bán (bán đã có CASH).
// Trước đây purchaseWallets chỉ có CHECKING + CREDIT nên mua bằng tiền mặt
// không ghi đúng nguồn được.
check('KB33: nguồn tiền mua máy gồm cả Ví Tiền Mặt', () => {
  const src = fs.readFileSync(path.resolve('src/components/settings/PhoneTradeForm.tsx'), 'utf8');
  const line = src.split('\n').find(l => l.includes('purchaseWallets = wallets.filter'));
  assert.ok(line, 'không tìm thấy purchaseWallets');
  assert.ok(line.includes('WalletType.CASH'), 'purchaseWallets thiếu WalletType.CASH');
  assert.ok(line.includes('WalletType.CHECKING') && line.includes('WalletType.CREDIT'), 'purchaseWallets mất CHECKING/CREDIT');
});

// KB35: hộp xóa ví phải ghi số giao dịch sẽ bị xóa cùng ví (như hộp xóa
// danh mục/thành viên đã ghi), đếm cả giao dịch đi và đến (store xóa cả 2 chiều).
check('KB35: hộp xóa ví ghi số giao dịch sẽ bị xóa cùng ví', () => {
  const src = fs.readFileSync(path.resolve('src/components/wallets/WalletList.tsx'), 'utf8');
  assert.ok(src.includes('Ví đang có ${usedBy} giao dịch'), 'hộp xóa ví chưa ghi số giao dịch');
  assert.ok(src.includes('tx.walletId === deletingWallet.id || tx.toWalletId === deletingWallet.id'),
    'số giao dịch chưa đếm cả 2 chiều (đi và đến)');
  assert.ok(src.includes('Ví chưa có giao dịch nào.'), 'thiếu nhánh ví không có giao dịch');
});

console.log(`\n${passed} nhóm PASS`);
