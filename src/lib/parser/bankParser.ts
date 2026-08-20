import { Category, Member, ParsedBankResult, TransactionType, Wallet, WalletType } from '@/types';
import { DEFAULT_CATEGORIES } from '../constants/seedData';

/**
 * Chuẩn hóa chuỗi số tiền sang number
 * Ví dụ: "1,500,000" -> 1500000, "500.000" -> 500000
 */
export function cleanNumberString(str: string): number {
  if (!str) return 0;
  // Bỏ dấu +, -, VND, đ, khoảng trắng
  const cleaned = str.replace(/[^\d.,]/g, '').trim();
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
 * Engine nhận diện & phân tích tin nhắn ngân hàng (MBBank, BIDV, v.v.)
 */
export class BankParserEngine {
  /**
   * Bóc tách toàn diện tin nhắn
   */
  public static parse(rawMessage: string, wallets: Wallet[] = [], categories: Category[] = DEFAULT_CATEGORIES): ParsedBankResult {
    const text = rawMessage.trim();
    const upperText = text.toUpperCase();

    let bank: 'MB' | 'BIDV' | 'VPBANK' | 'SHOPEE' | 'UNKNOWN' = 'UNKNOWN';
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

    let type: TransactionType = TransactionType.EXPENSE;
    let amount = 0;
    let merchant = '';
    let note = '';
    let accountOrCard = '';
    let dateStr = new Date().toISOString();
    let confidence = 0.5;

    // 1. Phân tích loại giao dịch (Thu / Chi)
    if (upperText.includes('+') || upperText.includes('CONG TIEN') || upperText.includes('NHAN TIEN') || upperText.includes('TRA LUONG') || upperText.includes('CHUYEN LUONG')) {
      type = TransactionType.INCOME;
    } else if (upperText.includes('THANH TOAN DU NO') || upperText.includes('TRA NO THE') || upperText.includes('CHUYEN KHOAN SANG')) {
      type = TransactionType.TRANSFER;
    } else {
      type = TransactionType.EXPENSE;
    }

    // 2. Tìm số tiền giao dịch chính xác
    // Regex 1: Tìm theo các từ khóa báo giao dịch ngân hàng
    const gdAmountMatch = text.match(
      /(?:so tien GD|so tien giao dich|so tien thanh toan|thanh toan thanh cong|da thanh toan|GD|so tien|thanh toan|biendong|TK[^\d]*\d+|tong tien|tổng tiền|gia tri|giá trị|phat sinh)\s*:?\s*([\+\-]?[\d\.,]+)\s*(?:VND|VNĐ|đ|d)/i
    );
    // Regex 2: -1,200,000VND hoặc +26,000,000VND đứng độc lập
    const generalAmountMatch = text.match(/([\+\-]\s*[\d\.,]+)\s*(?:VND|VNĐ|đ|d)/i);
    // Regex 3: số tiền bất kỳ đi liền sau/trước "VND", "đ"
    const fallbackAmountMatch = text.match(/([\d\.,]{4,})\s*(?:VND|VNĐ|đ|d)/i);

    if (gdAmountMatch) {
      amount = cleanNumberString(gdAmountMatch[1]);
      if (gdAmountMatch[1].includes('+')) type = TransactionType.INCOME;
      if (gdAmountMatch[1].includes('-')) type = TransactionType.EXPENSE;
      confidence += 0.2;
    } else if (generalAmountMatch) {
      amount = cleanNumberString(generalAmountMatch[1]);
      if (generalAmountMatch[1].includes('+')) type = TransactionType.INCOME;
      if (generalAmountMatch[1].includes('-')) type = TransactionType.EXPENSE;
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

    // 5. Tìm ngày giờ (Hỗ trợ header NGÀY từ GAS hoặc chuỗi ngày trong tin nhắn)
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
        } catch (e) {
          // Fallback to current time
        }
      }
    }

    // 6. Ghép với Danh sách Ví thực tế (Auto Wallet Matching)
    let matchedWallet: Wallet | undefined;
    if (accountOrCard && wallets.length > 0) {
      matchedWallet = wallets.find(w => 
        (w.accountNumber && w.accountNumber.endsWith(accountOrCard)) ||
        w.name.includes(accountOrCard)
      );
    }

    if (!matchedWallet && wallets.length > 0) {
      if (bank === 'MB') {
        if (upperText.includes('THE') || upperText.includes('CARD') || upperText.includes('2831')) {
          matchedWallet = wallets.find(w => w.id === 'w-cc-mb') || wallets.find(w => w.type === WalletType.CREDIT && w.owner === Member.HUSBAND);
        } else {
          matchedWallet = wallets.find(w => w.id === 'w-mb-chong') || wallets.find(w => w.type === WalletType.CHECKING && w.owner === Member.HUSBAND);
        }
      } else if (bank === 'BIDV') {
        matchedWallet = wallets.find(w => w.id === 'w-bidv-vo') || wallets.find(w => w.type === WalletType.CHECKING && w.owner === Member.WIFE);
      } else if (bank === 'VPBANK') {
        matchedWallet = wallets.find(w => w.id === 'w-cc-vpbank') || wallets.find(w => w.type === WalletType.CREDIT && w.owner === Member.WIFE);
      } else if (bank === 'SHOPEE') {
        matchedWallet = wallets.find(w => w.name.toLowerCase().includes('shopee'));
      }
    }

    // Fallback wallet if none matched
    if (!matchedWallet && wallets.length > 0) {
      matchedWallet = wallets[0];
    }

    // 7. Auto Categorization (Rule-based Keyword Matching with Word Boundaries)
    const normalizedSearchText = (text + ' ' + note + ' ' + merchant).toLowerCase();
    let matchedCategory: Category | undefined;

    // Ưu tiên phân loại lương vợ nếu ví là BIDV Vợ hoặc có chữ "vợ"
    if (type === TransactionType.INCOME) {
      if (matchedWallet?.owner === Member.WIFE || normalizedSearchText.includes('vo') || normalizedSearchText.includes('vợ')) {
        matchedCategory = categories.find(c => c.id === 'cat-sal-wife');
      } else if (matchedWallet?.owner === Member.HUSBAND || normalizedSearchText.includes('chong') || normalizedSearchText.includes('chồng')) {
        matchedCategory = categories.find(c => c.id === 'cat-sal-hus');
      }
    }

    if (!matchedCategory) {
      // Tìm trong danh mục phù hợp theo loại (Expense / Income)
      const candidateCategories = categories.filter(c => c.type === type);
      for (const cat of candidateCategories) {
        if (cat.keywords && cat.keywords.length > 0) {
          const isMatched = cat.keywords.some(kw => {
            const trimmedKw = kw.trim().toLowerCase();
            if (!trimmedKw) return false;
            // Sử dụng word boundary để tránh "com" dính vào "vincom"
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

    // Fallback category
    if (!matchedCategory) {
      if (type === TransactionType.INCOME) {
        matchedCategory = categories.find(c => c.id === 'cat-sal-hus' || c.id === 'cat-other-inc');
      } else {
        matchedCategory = categories.find(c => c.id === 'cat-other-exp') || categories[0];
      }
    }

    // 8. Xác định Member (Chồng / Vợ / Gia đình hoặc ID động)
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
