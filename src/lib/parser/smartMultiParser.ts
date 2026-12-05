import { Member, TransactionType } from '@/types';
import type { Category, MemberProfile, Wallet } from '@/types';
import { vietnamDate } from '@/lib/utils/calendar';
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
  static parseAll(input: string, wallets: Wallet[] = [], categories: Category[] = [], defaultMember: string = Member.FAMILY, now = new Date(), members: MemberProfile[] = []): ParsedItem[] {
    return input.split(/[\r\n;]+/).flatMap((text, index) => {
      const parsed = BankParserEngine.parse(text, wallets, categories, now, defaultMember, members);
      if (parsed.amount <= 0) return [];
      return [{
        id: `item_${index}`, type: parsed.type, amount: parsed.amount, walletId: parsed.walletId || '',
        toWalletId: parsed.toWalletId, categoryId: parsed.categoryId || '', member: parsed.member || defaultMember,
        date: parsed.date || vietnamDate(now), note: parsed.note || text.trim(), rawText: text.trim(), confidence: parsed.confidence,
      }];
    });
  }
}
