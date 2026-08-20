// Standalone test for BankParserEngine logic

function cleanNumberString(str) {
  if (!str) return 0;
  const cleaned = str.replace(/[^\d.,]/g, '').trim();
  if (cleaned.includes(',') && cleaned.includes('.')) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      return parseFloat(cleaned.replace(/\./g, '').replace(',', '.'));
    } else {
      return parseFloat(cleaned.replace(/,/g, ''));
    }
  }
  const normalized = cleaned.replace(/[,\.]/g, '');
  return parseInt(normalized, 10) || 0;
}

const DEFAULT_CATEGORIES = [
  { id: 'cat-food', name: 'Ăn uống & Cà phê', type: 'EXPENSE', keywords: ["highlands", "starbucks", "phuc long", "the coffee house", "kfc", "cafe", "coffee", "circle k"] },
  { id: 'cat-market', name: 'Đi chợ & Siêu thị', type: 'EXPENSE', keywords: ["winmart", "winmart+", "coopmart", "big c", "cho", "tap hoa"] },
  { id: 'cat-shopping', name: 'Mua sắm & Gia đình', type: 'EXPENSE', keywords: ["shopee", "lazada", "uniqlo", "zara", "h&m"] },
  { id: 'cat-sal-hus', name: 'Lương Chồng (Nam)', type: 'INCOME', keywords: ["luong chong", "thanh nam", "nam", "luong cty", "salary husband", "chuyen luong"] },
  { id: 'cat-sal-wife', name: 'Lương Vợ (Hà)', type: 'INCOME', keywords: ["luong vo", "nhat ha", "ha", "salary wife", "giao duc", "luong cty"] },
  { id: 'cat-other-exp', name: 'Chi tiêu khác', type: 'EXPENSE', keywords: [] },
  { id: 'cat-other-inc', name: 'Thu nhập khác', type: 'INCOME', keywords: [] },
];

class BankParserEngine {
  static parse(rawMessage, wallets = [], categories = DEFAULT_CATEGORIES) {
    const text = rawMessage.trim();
    const upperText = text.toUpperCase();

    let bank = 'UNKNOWN';
    if (
      upperText.includes('MBBANK') ||
      upperText.includes('MB:') ||
      upperText.includes('THE MB') ||
      upperText.includes('2831') ||
      upperText.includes('2668') ||
      upperText.includes('TK 99998888')
    ) {
      bank = 'MB';
    } else if (
      upperText.includes('VPBANK') ||
      upperText.includes('VP BANK') ||
      upperText.includes('VPB') ||
      upperText.includes('2450') ||
      upperText.includes('THE *8989')
    ) {
      bank = 'VPBANK';
    } else if (
      upperText.includes('BIDV') ||
      upperText.includes('7213') ||
      upperText.includes('TK 12345678')
    ) {
      bank = 'BIDV';
    } else if (upperText.includes('SPAYLATER') || upperText.includes('SHOPEE') || upperText.includes('PAYLATER')) {
      bank = 'SHOPEE';
    }

    let type = 'EXPENSE';
    let amount = 0;
    let merchant = '';
    let note = '';
    let accountOrCard = '';
    let dateStr = new Date().toISOString();
    let confidence = 0.5;

    // 1. Phân tích loại giao dịch (Thu / Chi)
    if (upperText.includes('+') || upperText.includes('CONG TIEN') || upperText.includes('NHAN TIEN') || upperText.includes('TRA LUONG') || upperText.includes('CHUYEN LUONG')) {
      type = 'INCOME';
    } else if (upperText.includes('THANH TOAN DU NO') || upperText.includes('TRA NO THE') || upperText.includes('CHUYEN KHOAN SANG')) {
      type = 'TRANSFER';
    } else {
      type = 'EXPENSE';
    }

    // 2. Tìm số tiền giao dịch chính xác
    const gdAmountMatch = text.match(
      /(?:so tien GD|so tien giao dich|so tien thanh toan|thanh toan thanh cong|da thanh toan|GD|so tien|thanh toan|biendong|TK[^\d]*\d+|tong tien|tổng tiền|gia tri|giá trị|phat sinh)\s*:?\s*([\+\-]?[\d\.,]+)\s*(?:VND|VNĐ|đ|d)/i
    );
    const generalAmountMatch = text.match(/([\+\-]\s*[\d\.,]+)\s*(?:VND|VNĐ|đ|d)/i);
    const fallbackAmountMatch = text.match(/([\d\.,]{4,})\s*(?:VND|VNĐ|đ|d)/i);

    if (gdAmountMatch) {
      amount = cleanNumberString(gdAmountMatch[1]);
      if (gdAmountMatch[1].includes('+')) type = 'INCOME';
      if (gdAmountMatch[1].includes('-')) type = 'EXPENSE';
      confidence += 0.2;
    } else if (generalAmountMatch) {
      amount = cleanNumberString(generalAmountMatch[1]);
      if (generalAmountMatch[1].includes('+')) type = 'INCOME';
      if (generalAmountMatch[1].includes('-')) type = 'EXPENSE';
      confidence += 0.2;
    } else if (fallbackAmountMatch) {
      amount = cleanNumberString(fallbackAmountMatch[1]);
      confidence += 0.1;
    }

    // 3. Tìm Số thẻ hoặc Số tài khoản
    const cardMatch = text.match(/(?:The|thẻ|THE)\s*(?:tin dung|MB|BIDV|VPBank)?\s*\*?(\d{4})/i);
    const accMatch = text.match(/(?:TK|Tai khoan|tài khoản)\s*:?\s*(\d{4,14})/i);
    if (cardMatch) {
      accountOrCard = cardMatch[1];
    } else if (accMatch) {
      accountOrCard = accMatch[1];
    }

    // 4. Tìm Nơi quẹt / Merchant / Nội dung
    const shopeeItemMatch = text.match(/(?:sản phẩm|don hang|đơn hàng|sản phẩm:)\s*:?\s*([^.\n\r,]+)/i);
    const ndMatch = text.match(/(?:ND|Nội dung|Noi dung|detail|Ref)\s*:?\s*([^.\n\r]+)/i);
    const merchantMatch = text.match(/(?:\btai\b|\btại\b|\bmerchant\b|\btại điểm\b)\s+([^,\.\n\r]+?)(?:\s+luc|\s+vào|\s+THE|\.|\,|$)/i);
    
    if (bank === 'SHOPEE') {
      const itemDesc = shopeeItemMatch ? shopeeItemMatch[1].trim() : 'Đơn hàng Shopee';
      note = `Shopee Paylater - ${itemDesc}`;
      merchant = 'Shopee';
      confidence += 0.3;
    } else if (merchantMatch) {
      merchant = merchantMatch[1].trim();
      note = `Thanh toán tại ${merchant}`;
      confidence += 0.2;
    } else if (ndMatch) {
      note = ndMatch[1].trim();
      merchant = note;
      confidence += 0.2;
    } else {
      note = text.length > 60 ? text.substring(0, 60) + '...' : text;
    }

    // 5. Tìm ngày giờ
    const isoDateMatch = text.match(/NGÀY:\s*([0-9T:\-\.Z]+)/i);
    if (isoDateMatch && !isNaN(new Date(isoDateMatch[1]).getTime())) {
      dateStr = new Date(isoDateMatch[1]).toISOString();
    } else {
      const timeMatch = text.match(/(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?(?:\s+(?:luc\s+|lúc\s+|at\s+)?(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/i);
      if (timeMatch) {
        try {
          const day = parseInt(timeMatch[1], 10);
          const month = parseInt(timeMatch[2], 10) - 1;
          let year = timeMatch[3] ? parseInt(timeMatch[3], 10) : new Date().getFullYear();
          if (year < 100) year += 2000;
          const hour = timeMatch[4] ? parseInt(timeMatch[4], 10) : 12;
          const min = timeMatch[5] ? parseInt(timeMatch[5], 10) : 0;
          const d = new Date(year, month, day, hour, min);
          if (!isNaN(d.getTime())) {
            dateStr = d.toISOString();
          }
        } catch (e) {}
      }
    }

    // 6. Ghép với Danh sách Ví thực tế
    let matchedWallet;
    if (accountOrCard && wallets.length > 0) {
      matchedWallet = wallets.find(w => 
        (w.accountNumber && w.accountNumber.endsWith(accountOrCard)) ||
        w.name.includes(accountOrCard)
      );
    }

    if (!matchedWallet && wallets.length > 0) {
      if (bank === 'MB') {
        if (upperText.includes('THE') || upperText.includes('CARD') || upperText.includes('2831')) {
          matchedWallet = wallets.find(w => w.id === 'w-cc-mb') || wallets.find(w => w.type === 'CREDIT' && w.owner === 'HUSBAND');
        } else {
          matchedWallet = wallets.find(w => w.id === 'w-mb-chong') || wallets.find(w => w.type === 'CHECKING' && w.owner === 'HUSBAND');
        }
      } else if (bank === 'BIDV') {
        matchedWallet = wallets.find(w => w.id === 'w-bidv-vo') || wallets.find(w => w.type === 'CHECKING' && w.owner === 'WIFE');
      } else if (bank === 'VPBANK') {
        matchedWallet = wallets.find(w => w.id === 'w-cc-vpbank') || wallets.find(w => w.type === 'CREDIT' && w.owner === 'WIFE');
      } else if (bank === 'SHOPEE') {
        matchedWallet = wallets.find(w => w.name.toLowerCase().includes('shopee'));
      }
    }

    if (!matchedWallet && wallets.length > 0) {
      matchedWallet = wallets[0];
    }

    // 7. Auto Categorization
    const normalizedSearchText = (text + ' ' + note + ' ' + merchant).toLowerCase();
    let matchedCategory;

    if (type === 'INCOME') {
      if (matchedWallet?.owner === 'WIFE' || normalizedSearchText.includes('vo') || normalizedSearchText.includes('vợ')) {
        matchedCategory = categories.find(c => c.id === 'cat-sal-wife');
      } else if (matchedWallet?.owner === 'HUSBAND' || normalizedSearchText.includes('chong') || normalizedSearchText.includes('chồng')) {
        matchedCategory = categories.find(c => c.id === 'cat-sal-hus');
      }
    }

    if (!matchedCategory) {
      const candidateCategories = categories.filter(c => c.type === type);
      for (const cat of candidateCategories) {
        if (cat.keywords && cat.keywords.length > 0) {
          const isMatched = cat.keywords.some(kw => {
            const trimmedKw = kw.trim().toLowerCase();
            if (!trimmedKw) return false;
            const kwRegex = new RegExp(`(^|[^a-zA-Z0-9À-ỹ])${trimmedKw.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\$&')}([^a-zA-Z0-9À-ỹ]|$)`, 'i');
            return kwRegex.test(normalizedSearchText);
          });

          if (isMatched) {
            matchedCategory = cat;
            confidence += 0.2;
            break;
          }
        }
      }
    }

    if (!matchedCategory) {
      if (type === 'INCOME') {
        matchedCategory = categories.find(c => c.id === 'cat-sal-hus' || c.id === 'cat-other-inc');
      } else {
        matchedCategory = categories.find(c => c.id === 'cat-other-exp') || categories[0];
      }
    }

    let member = 'FAMILY';
    if (matchedWallet?.owner) {
      member = matchedWallet.owner;
    } else if (bank === 'MB') {
      member = 'HUSBAND';
    } else if (bank === 'BIDV' || bank === 'VPBANK') {
      member = 'WIFE';
    }

    return {
      bank,
      type,
      amount,
      walletId: matchedWallet?.id,
      categoryId: matchedCategory?.id,
      categoryName: matchedCategory?.name,
      member,
      date: dateStr,
      note,
      merchant,
      accountOrCard,
      confidence: Math.min(1.0, confidence),
    };
  }
}

// Mock Wallets
const wallets = [
  { id: 'w-mb-chong', name: 'Tài khoản MB', type: 'CHECKING', owner: 'HUSBAND', balance: 18500000, accountNumber: '2668', cardHolder: 'NGUYỄN THÀNH NAM' },
  { id: 'w-bidv-vo', name: 'Tài khoản BIDV', type: 'CHECKING', owner: 'WIFE', balance: 14200000, accountNumber: '7213', cardHolder: 'NGUYỄN NHẬT HÀ' },
  { id: 'w-cc-mb', name: 'Thẻ Tín Dụng MB', type: 'CREDIT', owner: 'HUSBAND', balance: -4000000, creditLimit: 50000000, accountNumber: '2831', cardHolder: 'NGUYỄN THÀNH NAM' },
  { id: 'w-cc-vpbank', name: 'Thẻ Tín Dụng VPBank', type: 'CREDIT', owner: 'WIFE', balance: -2100000, creditLimit: 30000000, accountNumber: '2450', cardHolder: 'NGUYỄN NHẬT HÀ' },
  { id: 'w-cash', name: 'Ví Tiền Mặt', type: 'CASH', owner: 'FAMILY', balance: 4800000 },
  { id: 'w-saving', name: 'Quỹ Tiết Kiệm Chung', type: 'SAVINGS', owner: 'FAMILY', balance: 150000000 },
];

const testCases = [
  {
    name: '1. MB Credit Card Payment at Highlands Coffee (*2831)',
    raw: `TIÊU ĐỀ: MBBank: Thong bao phat sinh giao dich the tin dung *2831
NGƯỜI GỬI: notice@mbbank.com.vn
NGÀY: 2026-08-20T07:15:00.000Z

Thong bao: The tin dung MB *2831 cua Quy khach da thanh toan so tien 150,000 VND tai HIGHLANDS COFFEE luc 14:15 20/08/2026. So du kha dung con lai: 45,850,000 VND.`,
    expectedWallet: 'w-cc-mb',
    expectedAmount: 150000,
    expectedType: 'EXPENSE',
    expectedCategory: 'cat-food',
    expectedMember: 'HUSBAND',
  },
  {
    name: '2. MB Credit Card Online Payment at Winmart (*2831)',
    raw: `MB: The *2831 GD: -450,000VND 20/08/2026 15:30 tai WINMART+. So du the: 45,400,000VND. ND: WINMART THANH XUAN`,
    expectedWallet: 'w-cc-mb',
    expectedAmount: 450000,
    expectedType: 'EXPENSE',
    expectedCategory: 'cat-market',
    expectedMember: 'HUSBAND',
  },
  {
    name: '3. VPBank Wife Credit Card at Uniqlo (*2450)',
    raw: `VPBank: The tin dung *2450 thanh toan 1,450,000 VND tai UNIQLO VINCOM luc 15:40 20/08/2026`,
    expectedWallet: 'w-cc-vpbank',
    expectedAmount: 1450000,
    expectedType: 'EXPENSE',
    expectedCategory: 'cat-shopping',
    expectedMember: 'WIFE',
  },
  {
    name: '4. BIDV Wife Salary Transfer (TK 7213)',
    raw: `BIDV: TK 7213 bien dong: +26,000,000 VND ngay 20/08/2026. ND: Cong ty Giao Duc Ha Noi chuyen luong Thang 8`,
    expectedWallet: 'w-bidv-vo',
    expectedAmount: 26000000,
    expectedType: 'INCOME',
    expectedCategory: 'cat-sal-wife',
    expectedMember: 'WIFE',
  },
  {
    name: '5. MB Husband Checking Account Salary (TK 2668)',
    raw: `MBBank: TK 2668 bien dong: +35,000,000 VND ngay 20/08/2026. ND: CT CP CONG NGHE CHUYEN LUONG THANG 8 NGUYEN THANH NAM`,
    expectedWallet: 'w-mb-chong',
    expectedAmount: 35000000,
    expectedType: 'INCOME',
    expectedCategory: 'cat-sal-hus',
    expectedMember: 'HUSBAND',
  },
];

console.log('=== SENIOR QA TEST SUITE: BANK PARSER & AUTOMATION AUDIT ===');
let passed = 0;
testCases.forEach((tc) => {
  const result = BankParserEngine.parse(tc.raw, wallets);
  const isWalletOk = result.walletId === tc.expectedWallet;
  const isAmountOk = result.amount === tc.expectedAmount;
  const isTypeOk = result.type === tc.expectedType;
  const isCatOk = result.categoryId === tc.expectedCategory;
  const isMemberOk = result.member === tc.expectedMember;

  const isAllOk = isWalletOk && isAmountOk && isTypeOk && isCatOk && isMemberOk;
  if (isAllOk) {
    console.log(`✅ [PASS] ${tc.name}`);
    passed++;
  } else {
    console.error(`❌ [FAIL] ${tc.name}`);
    console.error('Details:', {
      gotWallet: result.walletId,
      expectedWallet: tc.expectedWallet,
      gotAmount: result.amount,
      expectedAmount: tc.expectedAmount,
      gotCategory: result.categoryId,
      expectedCategory: tc.expectedCategory,
      gotMember: result.member,
      expectedMember: tc.expectedMember,
      gotType: result.type,
      expectedType: tc.expectedType,
    });
  }
});

console.log(`\n🏆 FINAL QA RESULT: ${passed}/${testCases.length} TESTS PASSED PERFECTLY!`);
