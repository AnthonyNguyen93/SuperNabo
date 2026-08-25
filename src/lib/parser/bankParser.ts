import { Category, Member, ParsedBankResult, TransactionType, Wallet, WalletType } from '@/types';

export class BankParserEngine {
  /**
   * Parse Vietnamese quick amounts (e.g. 40k, 90 k, 400k, 1tr5, 25tr, 500 nghìn, 50.000)
   */
  public static parseAmount(rawInput: string): number {
    if (!rawInput) return 0;
    const raw = rawInput.trim().toLowerCase();

    // Compound 1tr5, 1tr250, 1tr250k
    const compoundTrMatch = raw.match(/^(\d+)\s*(?:tr|triệu|m)\s*(\d+)(?:\s*k)?$/i);
    if (compoundTrMatch) {
      const millions = parseInt(compoundTrMatch[1], 10);
      const remainderStr = compoundTrMatch[2];
      let remainder = parseInt(remainderStr, 10);
      if (remainderStr.length === 1) remainder *= 100_000;
      else if (remainderStr.length === 2) remainder *= 10_000;
      else if (remainderStr.length === 3) remainder *= 1_000;
      return millions * 1_000_000 + remainder;
    }

    // Decimal 1.5tr / 1,5tr / 2.5 triệu
    const trMatch = raw.match(/^(\d+(?:[.,]\d+)?)\s*(?:tr|triệu|trieu|m)(?:\s*(?:đ|₫|vnd|vnđ))?$/i);
    if (trMatch) {
      const num = parseFloat(trMatch[1].replace(',', '.'));
      return Math.round(num * 1_000_000);
    }

    // k / nghìn / ngàn / ng (e.g. 40k, 90 k, 100 k, 500 nghìn)
    const kMatch = raw.match(/^(\d+(?:[.,]\d+)?)\s*(?:k|nghìn|nghin|ngàn|ngan|ng)(?:\s*(?:đ|₫|vnd|vnđ))?$/i);
    if (kMatch) {
      const num = parseFloat(kMatch[1].replace(',', '.'));
      return Math.round(num * 1_000);
    }

    // Formatted digits
    const cleaned = raw.replace(/\s*(?:đ|₫|vnd|vnđ)$/i, '').trim();
    const dotsOnly = cleaned.replace(/\./g, '');
    const commasOnly = cleaned.replace(/,/g, '');

    if (/^\d{1,3}(?:\.\d{3})+$/.test(cleaned)) {
      return parseInt(dotsOnly, 10);
    }
    if (/^\d{1,3}(?:,\d{3})+$/.test(cleaned)) {
      return parseInt(commasOnly, 10);
    }

    const val = parseInt(cleaned, 10);
    return !isNaN(val) && val > 0 ? val : 0;
  }

  public static parse(
    rawText: string,
    wallets: Wallet[] = [],
    categories: Category[] = []
  ): ParsedBankResult {
    const text = rawText.trim();
    if (!text) {
      return {
        bank: 'UNKNOWN',
        type: TransactionType.EXPENSE,
        amount: 0,
        member: Member.FAMILY,
        date: new Date().toISOString(),
        confidence: 0,
        raw: text,
      };
    }

    // =========================================================================
    // 1. NLP NATURAL LANGUAGE QUICK FORMATS:
    // "ăn phở : 40k", "đi chợ 400k", "mua thuốc - 90 k", "quần áo Thóc 100 k"
    // =========================================================================
    const suffixRegex = /^(.+?)[-:=–—\s]+(\d+(?:[.,]\d+)?\s*(?:tr|triệu|m|k|nghìn|ngàn|ng|đ|₫|vnd)?(?:\s*\d+(?:k|nghìn)?)?|\d{1,3}(?:[.,]\d{3})+(?:\s*(?:đ|₫|vnd))?|\d{4,}(?:\s*(?:đ|₫|vnd))?)\s*$/i;
    const prefixRegex = /^(\d+(?:[.,]\d+)?\s*(?:tr|triệu|m|k|nghìn|ngàn|ng)(?:\s*\d+(?:k|nghìn)?)?|\d{1,3}(?:[.,]\d{3})+(?:\s*(?:đ|₫|vnd))?|\d{4,}(?:\s*(?:đ|₫|vnd))?)[-:=–—\s]+(.+)$/i;

    let naturalDesc = '';
    let naturalAmount = 0;

    const suffixMatch = text.match(suffixRegex);
    if (suffixMatch) {
      const parsedAmt = this.parseAmount(suffixMatch[2]);
      if (parsedAmt > 0) {
        naturalDesc = suffixMatch[1].replace(/^[-*•\s]+/, '').trim();
        naturalAmount = parsedAmt;
      }
    } else {
      const prefixMatch = text.match(prefixRegex);
      if (prefixMatch) {
        const parsedAmt = this.parseAmount(prefixMatch[1]);
        if (parsedAmt > 0) {
          naturalDesc = prefixMatch[2].replace(/^[-*•\s]+/, '').trim();
          naturalAmount = parsedAmt;
        }
      }
    }

    if (naturalAmount > 0 && naturalDesc) {
      const lowerDesc = naturalDesc.toLowerCase();
      const isIncome = /lương|thưởng|thu nhập|tiền về|hoàn tiền|lãi|bán hàng/i.test(lowerDesc);
      const transType = isIncome ? TransactionType.INCOME : TransactionType.EXPENSE;

      // Member extraction
      let matchedMember: string | Member = Member.FAMILY;
      if (/thóc|con|bé/i.test(lowerDesc)) matchedMember = 'THOC';
      else if (/vợ|vợ yêu|hà/i.test(lowerDesc)) matchedMember = Member.WIFE;
      else if (/chồng|nam/i.test(lowerDesc)) matchedMember = Member.HUSBAND;

      // Category matching
      let matchedCategory: Category | undefined;
      if (isIncome) {
        matchedCategory = categories.find((c) => c.type === TransactionType.INCOME);
      } else {
        if (/phở|bún|cơm|ăn|uống|cafe|cà phê|trà sữa|bánh|nhậu/i.test(lowerDesc)) {
          matchedCategory = categories.find((c) => c.id === 'cat-food' || /ăn|uống/i.test(c.name));
        } else if (/chợ|siêu thị|thực phẩm|rau|thịt|cá|trứng/i.test(lowerDesc)) {
          matchedCategory = categories.find((c) => c.id === 'cat-market' || /chợ|thực phẩm/i.test(c.name));
        } else if (/thuốc|bác sĩ|khám|bệnh viện|y tế|sức khỏe/i.test(lowerDesc)) {
          matchedCategory = categories.find((c) => c.id === 'cat-med' || /thuốc|y tế|sức khỏe/i.test(c.name));
        } else if (/quần áo|áo|quần|giày|dép|mua sắm|shopee/i.test(lowerDesc)) {
          matchedCategory = categories.find((c) => c.id === 'cat-baby' || c.id === 'cat-shop' || /mua|sắm/i.test(c.name));
        } else if (/xăng|xe|grab|be|gửi xe/i.test(lowerDesc)) {
          matchedCategory = categories.find((c) => c.id === 'cat-gas' || /xăng|di chuyển/i.test(c.name));
        } else if (/điện|nước|internet|wifi|hóa đơn/i.test(lowerDesc)) {
          matchedCategory = categories.find((c) => c.id === 'cat-bill' || /hóa đơn|điện/i.test(c.name));
        }
      }

      if (!matchedCategory) {
        matchedCategory = categories.find((c) => c.type === transType) || categories[0];
      }

      // Wallet matching
      let matchedWallet = wallets[0];
      if (/tiền mặt|tm/i.test(lowerDesc)) {
        matchedWallet = wallets.find((w) => w.type === WalletType.CASH) || wallets[0];
      } else if (/momo/i.test(lowerDesc)) {
        matchedWallet = wallets.find((w) => /momo/i.test(w.name)) || wallets[0];
      } else if (/vcb|vietcombank/i.test(lowerDesc)) {
        matchedWallet = wallets.find((w) => /vcb|vietcom/i.test(w.name)) || wallets[0];
      } else if (/bidv/i.test(lowerDesc)) {
        matchedWallet = wallets.find((w) => /bidv/i.test(w.name)) || wallets[0];
      } else if (/mb|mbbank/i.test(lowerDesc)) {
        matchedWallet = wallets.find((w) => /mb/i.test(w.name)) || wallets[0];
      }

      return {
        bank: 'UNKNOWN',
        type: transType,
        amount: naturalAmount,
        walletId: matchedWallet?.id,
        categoryId: matchedCategory?.id,
        categoryName: matchedCategory?.name,
        member: matchedMember,
        date: new Date().toISOString(),
        note: naturalDesc,
        confidence: 0.95,
        raw: text,
      };
    }

    // =========================================================================
    // 2. STANDARD BANK SMS / NOTIFICATION PARSER
    // =========================================================================
    let bank: 'MB' | 'BIDV' | 'VPBANK' | 'SHOPEE' | 'UNKNOWN' = 'UNKNOWN';
    let type: TransactionType = TransactionType.EXPENSE;
    let amount = 0;
    let note = '';
    let merchant = '';
    let accountOrCard = '';
    const dateStr = new Date().toISOString();
    const toWalletId: string | undefined = undefined;
    const confidence = 0.5;

    const upperText = text.toUpperCase();

    if (upperText.includes('MBBANK') || upperText.includes('THE MB') || upperText.includes('TK 2668') || upperText.includes('TK 2831')) {
      bank = 'MB';
    } else if (upperText.includes('BIDV') || upperText.includes('TK 7213')) {
      bank = 'BIDV';
    } else if (upperText.includes('VPBANK') || upperText.includes('TK 2450')) {
      bank = 'VPBANK';
    } else if (upperText.includes('SHOPEE')) {
      bank = 'SHOPEE';
    }

    const cardMatch = text.match(/(?:The|TK|the|tk|the tin dung)\s*(?:MB|VPBank|BIDV)?\s*\*?([0-9]{4})/i);
    if (cardMatch) {
      accountOrCard = cardMatch[1];
    }

    const amountMatch = text.match(/(?:GD:\s*([+-]))?(?:so tien|thanh toan|GD:|\+|phat sinh)?\s*([0-9]{1,3}(?:[.,][0-9]{3})+|[0-9]{4,})\s*(?:VND|VND|d|D)/i);
    if (amountMatch) {
      const sign = amountMatch[1];
      const rawAmt = amountMatch[2].replace(/[,.]/g, '');
      amount = parseInt(rawAmt, 10);
      if (sign === '+') type = TransactionType.INCOME;
      else type = TransactionType.EXPENSE;
    }

    if (bank === 'SHOPEE') {
      note = 'Shopee Paylater';
    } else {
      note = text.length > 50 ? text.substring(0, 50) + '...' : text;
    }

    const defaultWallet = wallets[0];
    const defaultCat = categories.find((c) => c.type === type) || categories[0];

    return {
      bank,
      type,
      amount: amount || 0,
      walletId: defaultWallet?.id,
      toWalletId,
      categoryId: defaultCat?.id,
      categoryName: defaultCat?.name,
      member: Member.FAMILY,
      date: dateStr,
      note,
      merchant,
      accountOrCard,
      confidence: Math.min(1.0, confidence),
      raw: text,
    };
  }
}
