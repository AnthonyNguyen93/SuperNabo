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

    if (sender.includes('bidv.com.vn') || title.includes('BIDV') || upperText.includes('NGAN HANG BIDV') || upperText.includes('BIDV SMARTBANKING')) {
      bank = 'BIDV';
    } else if (sender.includes('mbbank.com.vn') || title.includes('MBBANK') || title.includes('MB BANK') || upperText.includes('MB BANK')) {
      bank = 'MB';
    } else if (sender.includes('vpbank.com.vn') || title.includes('VPBANK') || upperText.includes('VP BANK')) {
      bank = 'VPBANK';
    } else if (sender.includes('shopee.vn') || title.includes('SPAYLATER') || upperText.includes('SPAYLATER') || upperText.includes('SHOPEE PAYLATER')) {
      bank = 'SHOPEE';
    } else {
      // Fallback nhận diện trong nội dung
      if (upperText.includes('BIDV') || upperText.includes('7213')) {
        bank = 'BIDV';
      } else if (upperText.includes('MBBANK') || upperText.includes('MB:')) {
        bank = 'MB';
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
    let toWalletId: string | undefined = undefined;
    let confidence = 0.6;

    // 2. Tìm Số thẻ hoặc Số tài khoản trong tin nhắn
    const cardMatch = text.match(/(?:The|thẻ|THE)\s*(?:tin dung|tín dụng|MB|BIDV|VPBank)?\s*\*?(\d{4})/i);
    const accMatch = text.match(/(?:TK|Tai khoan|tài khoản|TKGD|so TK|Debit account|Tài khoản nguồn|Credit account|Tài khoản nhận|Tài khoản ghi có)\s*:?\s*(\d{4,16})/i);
    if (cardMatch) {
      accountOrCard = cardMatch[1];
    } else if (accMatch) {
      accountOrCard = accMatch[1];
    }

    // 3. Phân tích loại giao dịch (Thu / Chi / Chuyển khoản nội bộ)
    const hasPlusSign =
      text.match(/(?:\+|cộng|nhận|tiền vào|tra luong|salary)\s*[\d,.]+\s*(?:VND|VNĐ|đ|d\b)/i) ||
      upperText.includes('BIEN DONG: +') ||
      upperText.includes('GD: +') ||
      upperText.includes('SO TIEN: +') ||
      upperText.includes('CONG TIEN') ||
      upperText.includes('NHAN TIEN') ||
      upperText.includes('CHUYEN TIEN DEN') ||
      upperText.includes('NHAN TIEN CHUYEN KHOAN') ||
      (upperText.includes('SO TIEN GHI CO') && !upperText.includes('TAI KHOAN NGUON'));

    const isInternalPayDebt =
      upperText.includes('THANH TOAN DU NO') ||
      upperText.includes('TRA NO THE') ||
      upperText.includes('THANH TOAN THE TIN DUNG');

    if (isInternalPayDebt) {
      type = TransactionType.TRANSFER;
    } else if (hasPlusSign) {
      type = TransactionType.INCOME;
    } else {
      type = TransactionType.EXPENSE;
    }

    // 4. Tìm số tiền giao dịch chính xác (Tránh nhầm với "Số dư" / "Số dư khả dụng" / "Hạn mức")
    const txAmountMatch = text.match(
      /(?:số\s*tiền\s*(?:giao\s*dịch|GD|thanh\s*toán|phát\s*sinh|chuyển|ghi\s*có|ghi\s*nợ)?|transaction\s*amount|credit\s*amount|debit\s*amount|số\s*tiền|biến\s*động|phát\s*sinh|giá\s*trị|GD|thanh\s*toán\s*thành\s*công)\s*[:=]?\s*([+\-]?\s*[\d,.]+)\s*(?:VND|VNĐ|đ|d\b)/i
    );

    const signAmountMatch = text.match(
      /(?:^|[^a-zA-Z0-9À-ỹ])([+\-]\s*[\d,.]+)\s*(?:VND|VNĐ|đ|d\b)/i
    );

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

    // 7. KHỚP VÍ CHUẨN XÁC THEO HỆ THỐNG VÍ THỰC TẾ (Exact Wallet Matching)
    let matchedWallet: Wallet | undefined;

    // Ưu tiên 1: Khớp theo số tài khoản / số thẻ
    if (accountOrCard && wallets.length > 0) {
      matchedWallet = wallets.find(
        (w) =>
          (w.accountNumber && (w.accountNumber.endsWith(accountOrCard) || accountOrCard.endsWith(w.accountNumber))) ||
          w.name.includes(accountOrCard)
      );
    }

    // Ưu tiên 2: Khớp theo Ngân Hàng & Vai Trò Gia Đình
    if (!matchedWallet && wallets.length > 0) {
      if (bank === 'BIDV') {
        // BIDV của gia đình là TÀI KHOẢN THANH TOÁN (CHECKING) của Vợ (STK 7213)
        matchedWallet =
          wallets.find((w) => w.id === 'w-bidv-vo') ||
          wallets.find((w) => w.type === WalletType.CHECKING && w.owner === Member.WIFE) ||
          wallets.find((w) => w.type === WalletType.CHECKING);
      } else if (bank === 'VPBANK') {
        // VPBank của gia đình là THẺ TÍN DỤNG (CREDIT) của Vợ (STK 2450)
        matchedWallet =
          wallets.find((w) => w.id === 'w-cc-vpbank') ||
          wallets.find((w) => w.type === WalletType.CREDIT && w.owner === Member.WIFE);
      } else if (bank === 'MB') {
        // MBBank của Chồng: Kiểm tra xem có phải Thẻ Tín Dụng (STK 2831) không
        const isStrictCreditCard =
          upperText.includes('2831') ||
          /\b(?:THẺ\s*TÍN\s*DỤNG|CREDIT\s*CARD|VISA|MASTERCARD|JCB|QUẸT\s*THẺ|POS)\b/i.test(text);

        if (isStrictCreditCard) {
          matchedWallet =
            wallets.find((w) => w.id === 'w-cc-mb') ||
            wallets.find((w) => w.type === WalletType.CREDIT && w.owner === Member.HUSBAND);
        } else {
          // Mặc định là Tài Khoản Thanh Toán MB của Chồng (STK 2668)
          matchedWallet =
            wallets.find((w) => w.id === 'w-mb-chong') ||
            wallets.find((w) => w.type === WalletType.CHECKING && w.owner === Member.HUSBAND);
        }
      } else if (bank === 'SHOPEE') {
        matchedWallet = wallets.find((w) => w.name.toLowerCase().includes('shopee'));
      }
    }

    // Fallback ví mặc định nếu không khớp
    if (!matchedWallet && wallets.length > 0) {
      matchedWallet = wallets[0];
    }

    // Kiểm tra nếu là chuyển tiền nội bộ giữa 2 vợ chồng (BẮT BUỘC KHỚP ĐÚNG SỐ TÀI KHOẢN TRONG VÍ & ĐÚNG NGÂN HÀNG)
    const isStrictTransferToHusbandMB =
      bank === 'BIDV' &&
      (upperText.includes('2668') || upperText.includes('MBBANK') || upperText.includes('QUAN DOI')) &&
      (upperText.includes('2668') || (upperText.includes('MB') && (upperText.includes('NGUYEN THANH NAM') || upperText.includes('THÀNH NAM'))));

    const isStrictTransferToWifeBIDV =
      bank === 'MB' &&
      (upperText.includes('7213') || upperText.includes('BIDV') || upperText.includes('DAU TU VA PHAT TRIEN')) &&
      (upperText.includes('7213') || (upperText.includes('BIDV') && (upperText.includes('NGUYEN NHAT HA') || upperText.includes('NHẬT HÀ'))));

    if (isStrictTransferToHusbandMB) {
      const mbHusbandWallet = wallets.find((w) => w.id === 'w-mb-chong');
      if (mbHusbandWallet && matchedWallet && matchedWallet.id !== mbHusbandWallet.id) {
        type = TransactionType.TRANSFER;
        toWalletId = mbHusbandWallet.id;
        note = 'Chuyển tiền nội bộ cho Chồng (MBBank 2668)';
      }
    } else if (isStrictTransferToWifeBIDV) {
      const bidvWifeWallet = wallets.find((w) => w.id === 'w-bidv-vo');
      if (bidvWifeWallet && matchedWallet && matchedWallet.id !== bidvWifeWallet.id) {
        type = TransactionType.TRANSFER;
        toWalletId = bidvWifeWallet.id;
        note = 'Chuyển tiền nội bộ cho Vợ (BIDV 7213)';
      }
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

    if (!matchedCategory && type !== TransactionType.TRANSFER) {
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

    if (!matchedCategory && type !== TransactionType.TRANSFER) {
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
      toWalletId,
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
