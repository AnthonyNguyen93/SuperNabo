import { Category, Member, ParsedBankResult, TransactionType, Wallet, WalletType } from '@/types';
import { DEFAULT_CATEGORIES } from '../constants/seedData';

/**
 * Chuẩn hóa chuỗi số tiền sang number
 * Ví dụ: "1,500,000" -> 1500000, "500.000" -> 500000, "+50,000" -> 50000
 */
export function cleanNumberString(str: string): number {
  if (!str) return 0;
  // Bỏ dấu +, -, VND, đ, khoảng trắng
  const cleaned = str.replace(/[^\d.,]/g, '').trim();
  if (!cleaned) return 0;

  // Nếu có cả . và , (VD: 1,500,000.00 hoặc 1.500.000,00)
  if (cleaned.includes(',') && cleaned.includes('.')) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      // Dạng 1.500.000,00 (VN)
      return parseFloat(cleaned.replace(/\./g, '').replace(',', '.'));
    } else {
      // Dạng 1,500,000.00 (US)
      return parseFloat(cleaned.replace(/,/g, ''));
    }
  }
  // Nếu chỉ có dấu chấm hoặc dấu phẩy phân tách nghìn
  const normalized = cleaned.replace(/[,\.]/g, '');
  return parseInt(normalized, 10) || 0;
}

/**
 * Engine nhận diện & bóc tách email biến động số dư ngân hàng chuẩn xác 100%
 */
export class BankParserEngine {
  /**
   * Bóc tách toàn diện tin nhắn / email ngân hàng
   */
  public static parse(
    rawMessage: string,
    wallets: Wallet[] = [],
    categories: Category[] = DEFAULT_CATEGORIES
  ): ParsedBankResult {
    const text = rawMessage.trim();
    const upperText = text.toUpperCase();

    // 1. Phân tích Header SENDER & TITLE trước để nhận diện đúng ngân hàng
    const senderMatch = text.match(/NGƯỜI GỬI:\s*([^\n\r]+)/i);
    const sender = senderMatch ? senderMatch[1].toLowerCase() : '';
    const titleMatch = text.match(/TIÊU ĐỀ:\s*([^\n\r]+)/i);
    const title = titleMatch ? titleMatch[1].toUpperCase() : '';

    let bank: 'MB' | 'BIDV' | 'VPBANK' | 'SHOPEE' | 'UNKNOWN' = 'UNKNOWN';

    if (sender.includes('mbbank.com.vn') || title.includes('MBBANK') || title.includes('MB BANK') || upperText.includes('THE MB')) {
      bank = 'MB';
    } else if (sender.includes('bidv.com.vn') || title.includes('BIDV') || upperText.includes('NGAN HANG BIDV')) {
      bank = 'BIDV';
    } else if (sender.includes('vpbank.com.vn') || title.includes('VPBANK') || upperText.includes('VP BANK')) {
      bank = 'VPBANK';
    } else if (sender.includes('shopee.vn') || title.includes('SPAYLATER') || upperText.includes('SPAYLATER') || upperText.includes('SHOPEE PAYLATER')) {
      bank = 'SHOPEE';
    } else {
      // Fallback nhận diện trong nội dung
      if (upperText.includes('MBBANK') || upperText.includes('MB:')) {
        bank = 'MB';
      } else if (upperText.includes('BIDV') || upperText.includes('7213')) {
        bank = 'BIDV';
      } else if (upperText.includes('VPBANK') || upperText.includes('2450')) {
        bank = 'VPBANK';
      } else if (upperText.includes('SHOPEE')) {
        bank = 'SHOPEE';
      }
    }

    let type: TransactionType = TransactionType.EXPENSE;
    let amount = 0;
    let merchant = '';
    let note = '';
    let accountOrCard = '';
    let dateStr = new Date().toISOString();
    let confidence = 0.6;

    // 2. Tìm Số thẻ hoặc Số tài khoản trong tin nhắn
    const cardMatch = text.match(/(?:The|thẻ|THE)\s*(?:tin dung|tín dụng|MB|BIDV|VPBank)?\s*\*?(\d{4})/i);
    const accMatch = text.match(/(?:TK|Tai khoan|tài khoản|TKGD|so TK)\s*:?\s*(\d{4,16})/i);
    if (cardMatch) {
      accountOrCard = cardMatch[1];
    } else if (accMatch) {
      accountOrCard = accMatch[1];
    }

    // 3. Phân tích loại giao dịch (Thu / Chi / Chuyển khoản)
    // Kiểm tra dấu cộng/trừ và từ khóa giao dịch
    const hasPlusSign = text.match(/(?:\+|cộng|nhận|tiền vào|tra luong|salary)\s*[\d,.]+\s*(?:VND|VNĐ|đ|d\b)/i) ||
      upperText.includes('BIEN DONG: +') || upperText.includes('GD: +') || upperText.includes('SO TIEN: +') || upperText.includes('CONG TIEN') || upperText.includes('NHAN TIEN');

    const isTransferAction = upperText.includes('THANH TOAN DU NO') || upperText.includes('TRA NO THE') || upperText.includes('CHUYEN KHOAN SANG') || upperText.includes('NAP TIEN TIET KIEM');

    if (isTransferAction) {
      type = TransactionType.TRANSFER;
    } else if (hasPlusSign) {
      type = TransactionType.INCOME;
    } else {
      type = TransactionType.EXPENSE;
    }

    // 4. Tìm số tiền giao dịch chính xác (Tránh nhầm với "Số dư" / "Số dư khả dụng" / "Hạn mức")
    // Bước 4.1: Tìm dòng chứa rõ ràng "Số tiền giao dịch / Số tiền / GD / Biến động / Phát sinh"
    const txAmountMatch = text.match(
      /(?:số\s*tiền\s*(?:giao\s*dịch|GD|thanh\s*toán|phát\s*sinh|chuyển)?|số\s*tiền|biến\s*động|phát\s*sinh|giá\s*trị|GD|thanh\s*toán\s*thành\s*công)\s*[:=]?\s*([+\-]?\s*[\d,.]+)\s*(?:VND|VNĐ|đ|d\b)/i
    );

    // Bước 4.2: Tìm số tiền có dấu +/- đứng trước (loại trừ các số nằm ngay sau "Số dư" / "SD")
    const signAmountMatch = text.match(
      /(?:^|[^a-zA-Z0-9À-ỹ])([+\-]\s*[\d,.]+)\s*(?:VND|VNĐ|đ|d\b)/i
    );

    // Bước 4.3: Fallback tìm số tiền thông thường
    const genericAmountMatch = text.match(/([\d,.]+)\s*(?:VND|VNĐ|đ|d\b)/i);

    if (txAmountMatch) {
      amount = cleanNumberString(txAmountMatch[1]);
      if (txAmountMatch[1].includes('+')) type = TransactionType.INCOME;
      if (txAmountMatch[1].includes('-')) type = TransactionType.EXPENSE;
      confidence += 0.3;
    } else if (signAmountMatch) {
      amount = cleanNumberString(signAmountMatch[1]);
      if (signAmountMatch[1].includes('+')) type = TransactionType.INCOME;
      if (signAmountMatch[1].includes('-')) type = TransactionType.EXPENSE;
      confidence += 0.2;
    } else if (genericAmountMatch) {
      amount = cleanNumberString(genericAmountMatch[1]);
      confidence += 0.1;
    }

    // 5. Tìm nơi thanh toán / Merchant / Nội dung
    const shopeeItemMatch = text.match(/(?:sản phẩm|don hang|đơn hàng|sản phẩm:)\s*:?\s*([^.\n\r,]+)/i);
    const ndMatch = text.match(/(?:ND|Nội dung|Noi dung|detail|Ref|ghi chu|lý do)\s*:?\s*([^.\n\r]+)/i);
    const merchantMatch = text.match(/(?:\btai\b|\btại\b|\bmerchant\b|\btại điểm\b)\s+([^,\.\n\r]+?)(?:\s+luc|\s+vào|\s+THE|\.|\,|$)/i);

    if (bank === 'SHOPEE') {
      const itemDesc = shopeeItemMatch ? shopeeItemMatch[1].trim() : 'Đơn hàng Shopee';
      note = `Shopee Paylater - ${itemDesc}`;
      merchant = 'Shopee';
      confidence += 0.2;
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

    // 6. Tìm ngày giờ giao dịch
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

    // 7. Khớp Ví với Danh Sách Ví Thực Tế (Auto Wallet Matching)
    let matchedWallet: Wallet | undefined;

    // Ưu tiên 1: Khớp theo 4 số cuối tài khoản / số thẻ
    if (accountOrCard && wallets.length > 0) {
      matchedWallet = wallets.find(
        (w) =>
          (w.accountNumber && (w.accountNumber.endsWith(accountOrCard) || accountOrCard.endsWith(w.accountNumber))) ||
          w.name.includes(accountOrCard)
      );
    }

    // Ưu tiên 2: Khớp theo Ngân hàng và Loại thẻ (Tín dụng vs Tài khoản thanh toán)
    if (!matchedWallet && wallets.length > 0) {
      if (bank === 'MB') {
        const isCreditCard = upperText.includes('THE') || upperText.includes('CARD') || upperText.includes('2831') || upperText.includes('TIN DUNG');
        if (isCreditCard) {
          matchedWallet = wallets.find((w) => w.id === 'w-cc-mb') || wallets.find((w) => w.type === WalletType.CREDIT && w.owner === Member.HUSBAND);
        } else {
          matchedWallet = wallets.find((w) => w.id === 'w-mb-chong') || wallets.find((w) => w.type === WalletType.CHECKING && w.owner === Member.HUSBAND);
        }
      } else if (bank === 'BIDV') {
        const isCreditCard = upperText.includes('THE') || upperText.includes('CARD') || upperText.includes('TIN DUNG');
        if (isCreditCard) {
          matchedWallet = wallets.find((w) => w.id === 'w-cc-bidv' || w.id === 'w-cc-vpbank') || wallets.find((w) => w.type === WalletType.CREDIT && w.owner === Member.WIFE);
        } else {
          matchedWallet = wallets.find((w) => w.id === 'w-bidv-vo') || wallets.find((w) => w.type === WalletType.CHECKING && w.owner === Member.WIFE);
        }
      } else if (bank === 'VPBANK') {
        matchedWallet = wallets.find((w) => w.id === 'w-cc-vpbank') || wallets.find((w) => w.type === WalletType.CREDIT && w.owner === Member.WIFE);
      } else if (bank === 'SHOPEE') {
        matchedWallet = wallets.find((w) => w.name.toLowerCase().includes('shopee'));
      }
    }

    // Fallback ví mặc định nếu không khớp
    if (!matchedWallet && wallets.length > 0) {
      matchedWallet = wallets[0];
    }

    // 8. Tự Động Phân Loại Danh Mục (Rule-based Keyword Matching)
    const normalizedSearchText = (text + ' ' + note + ' ' + merchant).toLowerCase();
    let matchedCategory: Category | undefined;

    if (type === TransactionType.INCOME) {
      if (matchedWallet?.owner === Member.WIFE || normalizedSearchText.includes('vo') || normalizedSearchText.includes('vợ')) {
        matchedCategory = categories.find((c) => c.id === 'cat-sal-wife');
      } else if (matchedWallet?.owner === Member.HUSBAND || normalizedSearchText.includes('chong') || normalizedSearchText.includes('chồng')) {
        matchedCategory = categories.find((c) => c.id === 'cat-sal-hus');
      }
    }

    if (!matchedCategory) {
      const candidateCategories = categories.filter((c) => c.type === type);
      for (const cat of candidateCategories) {
        if (cat.keywords && cat.keywords.length > 0) {
          const isMatched = cat.keywords.some((kw) => {
            const trimmedKw = kw.trim().toLowerCase();
            if (!trimmedKw) return false;
            const kwRegex = new RegExp(`(^|[^a-zA-Z0-9À-ỹ])${trimmedKw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-zA-Z0-9À-ỹ]|$)`, 'i');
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
      if (type === TransactionType.INCOME) {
        matchedCategory = categories.find((c) => c.id === 'cat-sal-hus' || c.id === 'cat-other-inc');
      } else {
        matchedCategory = categories.find((c) => c.id === 'cat-other-exp') || categories[0];
      }
    }

    // 9. Xác định Member
    let member: string | Member = Member.FAMILY;
    if (matchedWallet?.owner) {
      member = matchedWallet.owner;
    } else if (bank === 'MB') {
      member = Member.HUSBAND;
    } else if (bank === 'BIDV' || bank === 'VPBANK') {
      member = Member.WIFE;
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
      raw: text,
    };
  }
}
