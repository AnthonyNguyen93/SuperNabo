import { createHash, timingSafeEqual } from 'node:crypto';
import { familyScope } from '@/lib/server/session';
import { NextRequest, NextResponse } from 'next/server';
import { BankParserEngine } from '@/lib/parser/bankParser';
import { DEFAULT_CATEGORIES, DEFAULT_CLEAN_WALLETS } from '@/lib/constants/seedData';
import { Member, Transaction, TransactionType } from '@/types';
import { CloudDbManager } from '@/lib/server/cloudDb';
import { recalculateWalletBalances } from '@/lib/sync/merger';

export const runtime = 'nodejs';

function authorized(req: NextRequest) {
  const expected = process.env.WEBHOOK_API_KEY;
  const supplied = req.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1] || req.headers.get('x-api-key');
  if (!expected || expected.length < 32 || !supplied) return false;
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(expected), digest(supplied));
}

export async function POST(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ success: false }, { status: 401 });
  const familyCode = familyScope(req.nextUrl.searchParams.get('familyCode'));
  if (!familyCode) return NextResponse.json({ success: false }, { status: 403 });
  try {
    let rawText = '';
    let messageId = '';
    const contentType = req.headers.get('content-type') || '';

    if (contentType.includes('application/json')) {
      const body = await req.json();
      rawText = body.rawMessage || body.text || body.message || body.body || JSON.stringify(body);
      messageId = body.messageId || '';
    } else {
      rawText = await req.text();
    }

    if (typeof rawText !== 'string' || !rawText.trim()) {
      return NextResponse.json(
        {
          success: false,
          error: 'Payload rỗng. Vui lòng gửi nội dung SMS hoặc biến động số dư ngân hàng.',
        },
        { status: 400 }
      );
    }

    const currentFamilyData = await CloudDbManager.getFamilyData(familyCode);

    const parsed = BankParserEngine.parse(
      rawText,
      currentFamilyData.wallets || DEFAULT_CLEAN_WALLETS,
      currentFamilyData.categories || DEFAULT_CATEGORIES,
      undefined, Member.FAMILY, currentFamilyData.members || []
    );

    // Nếu số tiền bằng 0 hoặc không bóc tách được số tiền hợp lệ -> Bỏ qua an toàn
    if (!parsed.amount || parsed.amount <= 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'Không tìm thấy số tiền hợp lệ trong email biến động số dư. Đã bỏ qua an toàn.',
          rawText,
        },
        { status: 200 }
      );
    }

    const now = new Date().toISOString();
    const targetWalletId = parsed.walletId;
    if (!targetWalletId || (parsed.type === TransactionType.TRANSFER &&
        (!parsed.toWalletId || parsed.toWalletId === targetWalletId))) {
      return NextResponse.json({ success: false, error: 'Không xác định được ví giao dịch.' }, { status: 422 });
    }

    // === CHỐNG TRÙNG LẶP GIAO DỊCH (Anti-Duplication Protection) ===
    const existingTransactions = currentFamilyData.transactions || [];
    const isDuplicate = existingTransactions.some((existingTx) => {
      if (!existingTx) return false;
      // 1. Trùng messageId từ Gmail
      if (messageId && existingTx.rawMessage && existingTx.rawMessage.includes(messageId)) {
        return true;
      }
      // 2. Trùng hoàn toàn nội dung rawMessage
      if (existingTx.rawMessage && existingTx.rawMessage === rawText) {
        return true;
      }
      // 3. Trùng Ví, Loại giao dịch, Số tiền và thời điểm giao dịch cách nhau dưới 15 phút
      const isSameWallet = existingTx.walletId === targetWalletId;
      const isSameType = existingTx.type === parsed.type;
      const isSameAmount = existingTx.amount === parsed.amount;
      const timeDiff = Math.abs(
        new Date(existingTx.createdAt || existingTx.date).getTime() - Date.parse(now)
      );

      if (isSameWallet && isSameType && isSameAmount && timeDiff < 15 * 60 * 1000) {
        return true;
      }
      return false;
    });

    if (isDuplicate) {
      return NextResponse.json(
        {
          success: true,
          message: 'Giao dịch này đã được ghi nhận trước đó. Hệ thống tự động bỏ qua để tránh trùng lặp số dư!',
          isDuplicate: true,
          amount: parsed.amount,
        },
        { status: 200 }
      );
    }

    const newTransaction: Transaction = {
      id: `tx-auto-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      type: parsed.type,
      amount: parsed.amount,
      walletId: targetWalletId,
      toWalletId: parsed.type === TransactionType.TRANSFER ? parsed.toWalletId : undefined,
      categoryId: parsed.type !== TransactionType.TRANSFER ? (parsed.categoryId || (parsed.type === TransactionType.INCOME ? 'cat-other-inc' : 'cat-other-exp')) : undefined,
      member: parsed.member || Member.FAMILY,
      date: parsed.date || now,
      note: parsed.note || (parsed.merchant ? `Thanh toán tại ${parsed.merchant}` : 'Giao dịch bóc tách tự động qua Email'),
      source: 'WEBHOOK',
      rawMessage: messageId ? `ID: ${messageId}\n${rawText}` : rawText,
      isAutoCategorized: true,
      createdAt: now,
      updatedAt: now,
    };

    const newTransactionsList = [newTransaction, ...existingTransactions];
    const updatedWallets = recalculateWalletBalances(
      currentFamilyData.wallets || DEFAULT_CLEAN_WALLETS,
      newTransactionsList
    );

    const updatedData = await CloudDbManager.saveFamilyData(familyCode, {
      wallets: updatedWallets,
      transactions: newTransactionsList,
      categories: currentFamilyData.categories,
      updatedBy: 'AUTOMATION_WEBHOOK',
    });

    return NextResponse.json(
      {
        success: true,
        message: 'Đã tự động bóc tách và ghi nhận giao dịch vào sổ tài chính gia đình thành công!',
        data: {
          transaction: newTransaction,
          parsedResult: parsed,
          updatedWallets: updatedData.wallets,
        },
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error('Webhook Ingestion Error:', error);
    return NextResponse.json(
      {
        success: false,
        error: 'Lỗi máy chủ khi xử lý Webhook: ' + (error?.message || 'Unknown error'),
      },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ success: false }, { status: 401 });
  return NextResponse.json({ status: 'online', service: 'SuperNaBo Bank Webhook' });
}
