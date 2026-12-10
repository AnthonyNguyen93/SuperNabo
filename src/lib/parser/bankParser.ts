import { Category, Member, MemberProfile, ParsedBankResult, TransactionType, Wallet } from '@/types';
import { categoryDisplayName } from '@/lib/utils/memberPresentation';
import { calendarDay, vietnamDate } from '@/lib/utils/calendar';
import { containsPhrase, fallbackCategory, internalPurpose, matchCategory } from '@/lib/utils/autoCategorize';
import { defaultWallet, matchWallet, sourceWallets, transferPair } from './walletMatching';

const datePattern = /(?<!\d)(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}(?:\/\d{4})?)(?![\d/])/g;
const moneyPattern = new RegExp(String.raw`(^|[^\p{L}\d.,])([+-]?\d+\s*(?:tr|triệu|trieu|củ|cu|m)\s*\d+(?:\s*k)?|[+-]?\d{1,3}(?:[.,]\d{3})+(?:\s*(?:vnd|vnđ|đ|₫))?|[+-]?\d+(?:[.,]\d+)?\s*(?:triệu|trieu|tr|củ|cu|m|nghìn|nghin|ngàn|ngan|ng|lít|lit|k|vnd|vnđ|đ|₫))(?![\p{L}\d.,])`, 'iu');
const bareMoneyPattern = /(^|[^\w.,])([+-]?\d{4,})(?![\w.,])/;
const cardOrAccount = /(?:\b(?:tk|the)\b|thẻ|\bmb(?:bank)?\b|\bbidv\b|\bvp\s?bank\b)\s*(?:(?:mb(?:bank)?|bidv|vp\s?bank|jcb|visa|mastercard|platinum|signature|priority|s\s+rewards)\s+)*\**(\d{4,})(?![A-ZÀ-ỹ\d.,])/i;



export class BankParserEngine {
  /**
   * Parse Vietnamese quick amounts (e.g. 40k, 90 k, 400k, 1tr5, 25tr, 500 nghìn, 50.000)
   */
  public static parseAmount(rawInput: string): number {
    if (!rawInput) return 0;
    const raw = rawInput.trim().toLowerCase().replace(/củ|\bcu\b|cu(?=\d)/g, 'tr').replace(/lít|lit/g, 'k');

    // Compound 1tr5, 1tr250, 1tr250k
    const compoundTrMatch = raw.match(/^(\d+)\s*(?:tr|triệu|trieu|m)\s*(\d+)(?:\s*k)?$/i);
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
    rawText: string, wallets: Wallet[] = [], categories: Category[] = [], now = new Date(),
    defaultMember: string = Member.FAMILY, members: MemberProfile[] = [], explicitDatesOnly = false,
  ): ParsedBankResult {
    const text = rawText.trim();
    const today = vietnamDate(now);
    let date = today;
    const dateMatch = Array.from(text.matchAll(datePattern)).find(match => {
      if (!explicitDatesOnly || /^\d{4}-|\/\d{4}$/.test(match[1])) return true;
      const before = text.slice(0, match.index).trim();
      if (!before || /(?:^|\s)(?:ngày|ngay|date)\s*[:=-]?$/i.test(before)) return true;
      return /^\d{2}\/\d{2}$/.test(match[1]) &&
        !['thưởng', 'dịp', 'lễ', 'sinh nhật', 'kỷ niệm'].some(word => containsPhrase(before, word));
    });
    if (dateMatch) {
      const [day, month, year = today.slice(0, 4)] = dateMatch[1].split('/');
      const candidate = month ? `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}` : day;
      try { calendarDay(candidate); date = candidate; } catch { /* Keep today for malformed dates. */ }
    }

    const withoutDate = dateMatch ? text.slice(0, dateMatch.index) + ' ' + text.slice(dateMatch.index! + dateMatch[0].length) : text;
    const sms = withoutDate.match(/(?:GD|giao dịch)\s*:\s*([+-])\s*([\d.,]+)\s*(?:vnd|vnđ|đ|₫)/i);
    const account = text.match(cardOrAccount);
    const accountIsBareAmount = account && !/(?:\btk\b|\bthe\b|thẻ)/i.test(account[0]) &&
      !withoutDate.replace(account[0], '').match(moneyPattern) &&
      !withoutDate.replace(account[0], '').match(bareMoneyPattern);
    const accountMatch = accountIsBareAmount ? null : account;
    const accountOrCard = accountMatch?.[1].slice(-4);
    // Account numbers are identifiers, even when a notification omits a currency code.
    const amountText = accountMatch ? withoutDate.replace(accountMatch[0], ' ') : withoutDate;
    const money = amountText.match(moneyPattern) || amountText.match(bareMoneyPattern);
    const rawAmount = sms?.[2] || money?.[2] || '';
    const amount = this.parseAmount(rawAmount.replace(/^[+-]/, ''));
    const noteText = (sms ? text.split(/\bND\s*:/i)[1]?.trim() || text :
      amountText.replace(rawAmount, ' ').replace(/^[\s:+=•*-]+/, '').trim()) || text;
    const has = (...keywords: string[]) => keywords.some(keyword => containsPhrase(noteText, keyword));
    const purpose = sms ? undefined : internalPurpose(noteText);
    const income = sms ? sms[1] === '+' : rawAmount.startsWith('+') ||
      has('lương', 'salary', 'thưởng', 'thu nhập', 'tiền về', 'hoàn tiền', 'nhận tiền', 'nhận được', 'được cho', 'lãi', 'bán hàng', 'làm thêm');
    const type = purpose ? TransactionType.TRANSFER : income ? TransactionType.INCOME : TransactionType.EXPENSE;
    const candidates = sourceWallets(wallets, type);
    const named = members.filter(member => member.id !== Member.FAMILY && member.name.trim() && has(member.name))
      .sort((a, b) => b.name.length - a.name.length)[0];
    const explicitMember = named?.id || (has('vợ') ? Member.WIFE : has('chồng') ? Member.HUSBAND : undefined);
    const explicitWallet = matchWallet(text + ' ' + (accountOrCard || ''), candidates);
    let walletId = explicitWallet?.id || defaultWallet(candidates, explicitMember || defaultMember)?.id;
    let toWalletId: string | undefined;
    if (purpose) {
      const pair = transferPair(wallets, purpose, explicitWallet?.id, text);
      walletId = pair.walletId;
      toWalletId = pair.toWalletId;
    }
    const member = wallets.find(wallet => wallet.id === walletId)?.owner || explicitMember || defaultMember;
    const category = type === TransactionType.TRANSFER ? undefined :
      matchCategory(noteText, type, categories, explicitMember || member) || fallbackCategory(type, categories);
    const bank = ['mbbank', 'mb'].some(term => containsPhrase(text, term)) ? 'MB' :
      containsPhrase(text, 'bidv') ? 'BIDV' : containsPhrase(text, 'vpbank') ? 'VPBANK' :
      containsPhrase(text, 'shopee') ? 'SHOPEE' : 'UNKNOWN';

    return {
      bank, type, amount, walletId, toWalletId, categoryId: category?.id, categoryName: categoryDisplayName(category, members),
      member, date, note: noteText.charAt(0).toUpperCase() + noteText.slice(1),
      accountOrCard, confidence: amount > 0 ? (sms ? 0.9 : 0.95) : 0, raw: text,
    };
  }
}
