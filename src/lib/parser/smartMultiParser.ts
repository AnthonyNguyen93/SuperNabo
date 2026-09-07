import { Category, Member, TransactionType, Wallet, WalletType } from '@/types';
import { BankParserEngine } from './bankParser';

export interface ParsedItem {
  id: string;
  type: TransactionType;
  amount: number;
  walletId: string;
  toWalletId?: string;
  categoryId: string;
  member: string;
  date: string;
  note: string;
  rawText: string;
  confidence: number;
}

export class SmartMultiParser {
  /**
   * Parse multi-line or multi-sentence Vietnamese natural language text
   */
  public static parseAll(
    inputText: string,
    wallets: Wallet[] = [],
    categories: Category[] = [],
    defaultMemberId: string = 'FAMILY'
  ): ParsedItem[] {
    const raw = inputText.trim();
    if (!raw) return [];

    // Tách thành từng dòng hoặc theo dấu chấm phẩy
    let lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length === 1 && lines[0].includes(';')) {
      lines = lines[0].split(';').map((l) => l.trim()).filter(Boolean);
    }

    const results: ParsedItem[] = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const parsed = this.parseSingleLine(line, wallets, categories, defaultMemberId, i);
      if (parsed && parsed.amount > 0) {
        results.push(parsed);
      }
    }

    // Nếu không tách được theo dòng hoặc không có kết quả hợp lệ, thử parse theo chuẩn SMS ngân hàng đơn lẻ
    if (results.length === 0 && raw) {
      const singleSms = BankParserEngine.parse(raw, wallets, categories);
      if (singleSms.amount > 0) {
        results.push({
          id: `item_0_${Date.now()}`,
          type: singleSms.type,
          amount: singleSms.amount,
          walletId: singleSms.walletId || (wallets[0]?.id || ''),
          toWalletId: singleSms.toWalletId,
          categoryId: singleSms.categoryId || (categories.find(c => c.type === (singleSms.type === TransactionType.INCOME ? 'INCOME' : 'EXPENSE'))?.id || categories[0]?.id || ''),
          member: singleSms.member || defaultMemberId,
          date: singleSms.date || new Date().toISOString(),
          note: singleSms.note || raw,
          rawText: raw,
          confidence: singleSms.confidence,
        });
      }
    }

    return results;
  }

  private static parseSingleLine(
    line: string,
    wallets: Wallet[],
    categories: Category[],
    defaultMemberId: string,
    index: number
  ): ParsedItem | null {
    const text = line.trim();
    if (!text) return null;
    const lower = text.toLowerCase();

    // 1. Nhận diện số tiền (Amount)
    let amount = 0;
    let amountMatchedStr = '';

    // Compound tr + k: "1tr5", "1tr250", "2tr500k"
    const compoundTrMatch = lower.match(/(\d+)\s*(?:tr|triệu|trieu|củ|cu)\s*(\d+)(?:\s*k)?/i);
    if (compoundTrMatch) {
      const millions = parseInt(compoundTrMatch[1], 10);
      let remainder = parseInt(compoundTrMatch[2], 10);
      if (compoundTrMatch[2].length === 1) remainder *= 100_000;
      else if (compoundTrMatch[2].length === 2) remainder *= 10_000;
      else if (compoundTrMatch[2].length === 3) remainder *= 1_000;
      amount = millions * 1_000_000 + remainder;
      amountMatchedStr = compoundTrMatch[0];
    }

    // Decimal tr: "1.5tr", "2,5 triệu", "10 triệu", "3 củ"
    if (!amount) {
      const trMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:tr|triệu|trieu|củ|cu|m)(?:\s*(?:đ|₫|vnd|vnđ))?/i);
      if (trMatch) {
        const num = parseFloat(trMatch[1].replace(',', '.'));
        amount = Math.round(num * 1_000_000);
        amountMatchedStr = trMatch[0];
      }
    }

    // k / nghìn: "35k", "100k", "700k", "50 nghìn", "200 ngàn", "500 lít"
    if (!amount) {
      const kMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:k|nghìn|nghin|ngàn|ngan|ng|lít|lit)(?:\s*(?:đ|₫|vnd|vnđ))?/i);
      if (kMatch) {
        const num = parseFloat(kMatch[1].replace(',', '.'));
        amount = Math.round(num * 1_000);
        amountMatchedStr = kMatch[0];
      }
    }

    // Tiền có dấu chấm / phẩy rõ ràng: "35.000", "150,000"
    if (!amount) {
      const formattedMatch = lower.match(/(\d{1,3}(?:[.,]\d{3})+)(?:\s*(?:đ|₫|vnd|vnđ))?/i);
      if (formattedMatch) {
        const cleanDigits = formattedMatch[1].replace(/[.,]/g, '');
        amount = parseInt(cleanDigits, 10);
        amountMatchedStr = formattedMatch[0];
      }
    }

    // Số tự nhiên đứng một mình có từ 4 chữ số trở lên: "50000", "700000"
    if (!amount) {
      const rawNumMatch = lower.match(/(?:^|\s)(\d{4,})(?:\s*(?:đ|₫|vnd|vnđ))?(?:$|\s)/i);
      if (rawNumMatch) {
        amount = parseInt(rawNumMatch[1], 10);
        amountMatchedStr = rawNumMatch[1];
      }
    }

    if (amount <= 0) return null;

    // 2. Nhận diện Loại giao dịch (TransactionType)
    let type: TransactionType = TransactionType.EXPENSE;
    const isIncome = /(?:thưởng|thuong|lương|luong|thu nhập|thu nhap|nhận được|nhan duoc|được cho|duoc cho|tiền về|tien ve|hoàn tiền|hoan tien|\+)/i.test(lower);
    const isTransfer = /(?:trả nợ thẻ|tra no the|trả thẻ|tra the|thanh toán thẻ|thanh toan the|chuyển khoản sang|chuyen sang the|trả nợ)/i.test(lower);

    if (isTransfer) {
      type = TransactionType.TRANSFER;
    } else if (isIncome) {
      type = TransactionType.INCOME;
    } else {
      type = TransactionType.EXPENSE;
    }

    // 3. Nhận diện Ví nguồn / Ví đích (Wallet Matching)
    let matchedWalletId = '';
    let matchedToWalletId = '';

    const isCreditMentioned = /(?:tín dụng|tin dung|thẻ td|the td|thẻ visa|the visa|thẻ master|the master|thẻ|the|credit)/i.test(lower);
    const isCheckingMentioned = /(?:chuyển khoản|chuyen khoan|ck|tk|tài khoản|tai khoan|debit|checking|atm)/i.test(lower);

    // Tìm ví phù hợp nhất theo tên ngân hàng
    let bestWalletScore = -1;
    let selectedWallet: Wallet | null = null;

    for (const w of wallets) {
      const wName = w.name.toLowerCase();
      let score = 0;

      // So khớp các từ khóa ngân hàng phổ biến
      if (lower.includes('mb') && (wName.includes('mb') || wName.includes('mbbank'))) score += 5;
      if ((lower.includes('vcb') || lower.includes('vietcombank')) && (wName.includes('vcb') || wName.includes('vietcombank'))) score += 5;
      if ((lower.includes('tcb') || lower.includes('techcombank')) && (wName.includes('tcb') || wName.includes('techcombank'))) score += 5;
      if ((lower.includes('vpb') || lower.includes('vpbank')) && (wName.includes('vpb') || wName.includes('vpbank'))) score += 5;
      if (lower.includes('bidv') && wName.includes('bidv')) score += 5;
      if (lower.includes('tpbank') && wName.includes('tpbank')) score += 5;
      if (lower.includes('momo') && wName.includes('momo')) score += 5;
      if ((lower.includes('tiền mặt') || lower.includes('tien mat') || lower.includes('tiền')) && (w.type === WalletType.CASH || wName.includes('tiền mặt') || wName.includes('tien mat'))) score += 5;

      // Ưu tiên loại ví: Thẻ tín dụng vs Tài khoản thanh toán
      if (score > 0) {
        if (isCreditMentioned && w.type === WalletType.CREDIT) score += 4;
        if (isCheckingMentioned && w.type === WalletType.CHECKING) score += 4;
        if (!isCreditMentioned && !isCheckingMentioned && w.type === WalletType.CHECKING) score += 2;
      }

      if (score > bestWalletScore) {
        bestWalletScore = score;
        selectedWallet = w;
      }
    }

    // 4. Nhận diện Thành viên (Member Matching)
    let member = defaultMemberId;
    if (/(?:nam|thành nam|thanh nam|chồng|chong)/i.test(lower)) {
      member = 'HUSBAND';
    } else if (/(?:hà|nhật hà|nhat ha|vợ|vo)/i.test(lower)) {
      member = 'WIFE';
    }

    if (selectedWallet) {
      matchedWalletId = selectedWallet.id;
    } else {
      // Mặc định chọn ví theo loại giao dịch & người thực hiện
      if (type === TransactionType.INCOME) {
        matchedWalletId = member === 'WIFE' ? 'w-bidv-vo' : 'w-mb-chong';
      } else {
        matchedWalletId = member === 'WIFE' ? 'w-bidv-vo' : (wallets[0]?.id || 'w-mb-chong');
      }
    }

    // Nếu là TRANSFER: tự động tìm thẻ tín dụng làm ví đích
    if (type === TransactionType.TRANSFER) {
      const creditWallet = wallets.find((w) => w.type === WalletType.CREDIT && w.id !== matchedWalletId) || wallets.find((w) => w.id !== matchedWalletId);
      if (creditWallet) {
        matchedToWalletId = creditWallet.id;
      }
    }

    // 5. Nhận diện Danh mục (Category Matching)
    const availableCats = categories.filter((c) => c.type === (type === TransactionType.INCOME ? 'INCOME' : 'EXPENSE'));
    let matchedCategoryId = availableCats[0]?.id || categories[0]?.id || '';

    // Ưu tiên danh mục lương theo thành viên
    if (type === TransactionType.INCOME && /(?:lương|luong|salary)/i.test(lower)) {
      matchedCategoryId = member === 'WIFE' ? 'cat-sal-wife' : 'cat-sal-hus';
    } else {
      // Dictionary từ khóa nhận diện danh mục
      const catKeywords: Record<string, RegExp> = {
        'Ăn uống': /(?:uống nước|uong nuoc|nước|nuoc|cà phê|ca phe|cafe|coffee|trà sữa|tra sua|ăn|an|phở|pho|cơm|com|bún|bun|bánh|banh|quán|quan|nhậu|nhau|ăn trưa|ăn tối|ăn sáng|bữa trưa|bữa tối)/i,
        'Mua sắm': /(?:mua áo|mua ao|áo|ao|quần|quan|váy|vay|giày|giay|dép|dep|mua sắm|mua sam|shopee|lazada|tiki|tiktok|siêu thị|sieu thi|chợ|cho|vinmart|winmart|coopmart|bách hóa|bach hoa)/i,
        'Đi lại': /(?:xăng|xang|đổ xăng|do xang|grab|be|taxi|gửi xe|gui xe|bảo dưỡng|bao duong|rửa xe|rua xe|vé|ve xe)/i,
        'Nhà cửa': /(?:tiền điện|tien dien|điện|dien|tiền nước|tien nuoc|nước sinh hoạt|tiền mạng|tien mang|internet|wifi|tiền nhà|tien nha|thuê nhà|phí dịch vụ|phi dich vu)/i,
        'Sức khỏe': /(?:thuốc|thuoc|khám|kham|bệnh viện|benh vien|nha khoa|răng|rang|tiêm|tiem|vitamin)/i,
        'Giáo dục': /(?:học|hoc|học phí|hoc phi|sách|sach|vở|vo|khóa học|khoa hoc|sữa|sua|bỉm|bim|đồ chơi|do choi)/i,
        'Lương': /(?:lương|luong|tiền lương|tien luong|salary)/i,
        'Thưởng': /(?:thưởng|thuong|bonus|quà|qua|tiền thưởng|tien thuong)/i,
        'Thu nhập khác': /(?:tiền về|tien ve|hoàn tiền|hoan tien|được cho|duoc cho|lãi|lai)/i,
      };

      for (const cat of availableCats) {
        const reg = catKeywords[cat.name] || new RegExp(cat.name, 'i');
        if (reg.test(lower)) {
          matchedCategoryId = cat.id;
          break;
        }
      }
    }

    // 6. Làm sạch Ghi chú (Clean Note)
    let note = text;
    // Bỏ chuỗi số tiền đã nhận diện
    if (amountMatchedStr) {
      note = note.replace(amountMatchedStr, '');
    }
    // Bỏ các từ khóa ví / phương thức thanh toán
    note = note
      .replace(/\b(?:chuyển khoản|chuyen khoan|tín dụng|tin dung|thẻ|the|tk|ck|ví|vi|tiền mặt|tien mat|mbbank|mb|vcb|vietcombank|techcombank|tcb|vpbank|vpb|bidv|tpbank|momo)\b/gi, '')
      .replace(/[-:=–—+•*]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    // Viết hoa chữ cái đầu cho ghi chú
    if (note.length > 0) {
      note = note.charAt(0).toUpperCase() + note.slice(1);
    } else {
      note = type === TransactionType.INCOME ? 'Khoản thu' : 'Chi tiêu';
    }

    return {
      id: `item_${index}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type,
      amount,
      walletId: matchedWalletId,
      toWalletId: type === TransactionType.TRANSFER ? matchedToWalletId : undefined,
      categoryId: matchedCategoryId,
      member,
      date: new Date().toISOString(),
      note,
      rawText: text,
      confidence: 0.95,
    };
  }
}
