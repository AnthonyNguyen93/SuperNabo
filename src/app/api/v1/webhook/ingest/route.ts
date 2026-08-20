import { NextRequest, NextResponse } from 'next/server';
import { BankParserEngine } from '@/lib/parser/bankParser';
import { DEFAULT_CATEGORIES, DEFAULT_CLEAN_WALLETS } from '@/lib/constants/seedData';
import { Transaction, TransactionType } from '@/types';
import { CloudDbManager } from '@/lib/server/cloudDb';
import { recalculateWalletBalances } from '@/lib/sync/merger';

const EXPECTED_API_KEY = process.env.WEBHOOK_API_KEY || 'ff_live_secret_key_8888';

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');
    const xApiKey = req.headers.get('x-api-key');
    const queryKey = req.nextUrl.searchParams.get('key');
    const familyCode = req.nextUrl.searchParams.get('familyCode') || 'FAMILY-FIN-8888';

    let providedKey = xApiKey || queryKey;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      providedKey = authHeader.substring(7);
    }

    let rawText = '';
    let messageId = '';
    const contentType = req.headers.get('content-type') || '';

    if (contentType.includes('application/json')) {
      const body = await req.json();
      rawText = body.rawMessage || body.text || body.message || body.body || JSON.stringify(body);
      messageId = body.messageId || '';
      if (!providedKey && body.apiKey) {
        providedKey = body.apiKey;
      }
    } else {
      rawText = await req.text();
    }

    if (!rawText || rawText.trim().length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'Payload rỗng. Vui lòng gửi nội dung SMS hoặc biến động số dư ngân hàng.',
        },
        { status: 400 }
      );
    }

    if (providedKey && providedKey !== EXPECTED_API_KEY && EXPECTED_API_KEY !== 'ff_live_secret_key_8888') {
      return NextResponse.json(
        {
          success: false,
          error: 'API Key không hợp lệ. Vui lòng kiểm tra x-api-key hoặc Bearer token.',
        },
        { status: 401 }
      );
    }

    const currentFamilyData = await CloudDbManager.getFamilyData(familyCode);

    const parsed = BankParserEngine.parse(
      rawText,
      currentFamilyData.wallets || DEFAULT_CLEAN_WALLETS,
      currentFamilyData.categories || DEFAULT_CATEGORIES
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
    const targetWalletId = parsed.walletId || (currentFamilyData.wallets?.[0]?.id || 'w-mb-chong');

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
        new Date(existingTx.date || existingTx.createdAt).getTime() -
        new Date(parsed.date || now).getTime()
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
      categoryId: parsed.type !== TransactionType.TRANSFER ? (parsed.categoryId || 'cat-other-exp') : undefined,
      member: parsed.member || (parsed.bank === 'BIDV' || parsed.bank === 'VPBANK' ? 'WIFE' : 'HUSBAND'),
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

export async function GET() {
  return NextResponse.json({
    status: 'online',
    service: 'FamilyFin Bank Webhook Ingestion Engine',
    version: '1.1.0',
    supportedBanks: ['MBBank (Quân Đội)', 'BIDV', 'Techcombank', 'Vietcombank', 'TPBank', 'VPBank', 'Shopee Paylater'],
    docs: 'Gửi POST request chứa raw text SMS hoặc JSON { rawMessage: "...", messageId: "..." } kèm header x-api-key',
  });
}
