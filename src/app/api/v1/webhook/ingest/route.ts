import { NextRequest, NextResponse } from 'next/server';
import { BankParserEngine } from '@/lib/parser/bankParser';
import { DEFAULT_CATEGORIES, DEFAULT_CLEAN_WALLETS } from '@/lib/constants/seedData';
import { Transaction, TransactionType } from '@/types';
import fs from 'fs';
import path from 'path';

// Thư mục lưu trữ database server: nếu trên Vercel thì dùng /tmp
const isVercel = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
const DATA_DIR = isVercel ? path.join('/tmp', 'familyfin') : path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'family-db.json');

const EXPECTED_API_KEY = process.env.WEBHOOK_API_KEY || 'ff_live_secret_key_8888';

let memoryDb: any = null;

function readDb() {
  if (memoryDb) return memoryDb;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DB_FILE)) {
      const initData = {
        'FAMILY-FIN-8888': {
          wallets: DEFAULT_CLEAN_WALLETS,
          transactions: [],
          categories: DEFAULT_CATEGORIES,
          lastUpdated: new Date().toISOString(),
          updatedBy: 'SYSTEM',
        },
      };
      try {
        fs.writeFileSync(DB_FILE, JSON.stringify(initData, null, 2), 'utf-8');
      } catch (e) {}
      memoryDb = initData;
      return initData;
    }
    const content = fs.readFileSync(DB_FILE, 'utf-8');
    memoryDb = JSON.parse(content);
    return memoryDb;
  } catch (error) {
    console.error('Error reading DB file:', error);
    memoryDb = {};
    return memoryDb;
  }
}

function writeDb(data: any) {
  memoryDb = data;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf-8');
    return true;
  } catch (error) {
    console.error('Error writing DB file:', error);
    return true;
  }
}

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
    const contentType = req.headers.get('content-type') || '';

    if (contentType.includes('application/json')) {
      const body = await req.json();
      rawText = body.rawMessage || body.text || body.message || body.body || JSON.stringify(body);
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

    const db = readDb();
    const currentFamilyData = db[familyCode] || {
      wallets: DEFAULT_CLEAN_WALLETS,
      transactions: [],
      categories: DEFAULT_CATEGORIES,
    };

    const parsed = BankParserEngine.parse(rawText, currentFamilyData.wallets, currentFamilyData.categories);

    const now = new Date().toISOString();
    const newTransaction: Transaction = {
      id: `tx-auto-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      type: parsed.type,
      amount: parsed.amount,
      walletId: parsed.walletId || (currentFamilyData.wallets[0]?.id || 'w-mb-chong'),
      categoryId: parsed.categoryId || 'cat-other-exp',
      member: parsed.member || (parsed.bank === 'BIDV' ? 1 : 0) as any,
      date: parsed.date || now,
      note: parsed.note || (parsed.merchant ? `Thanh toán tại ${parsed.merchant}` : 'Giao dịch tự động qua SMS'),
      source: 'WEBHOOK',
      rawMessage: rawText,
      isAutoCategorized: true,
      createdAt: now,
      updatedAt: now,
    };

    const updatedWallets = currentFamilyData.wallets.map((wallet: any) => {
      if (wallet.id === newTransaction.walletId) {
        if (newTransaction.type === TransactionType.EXPENSE) {
          return { ...wallet, balance: wallet.balance - newTransaction.amount, updatedAt: now };
        } else if (newTransaction.type === TransactionType.INCOME) {
          return { ...wallet, balance: wallet.balance + newTransaction.amount, updatedAt: now };
        }
      }
      return wallet;
    });

    db[familyCode] = {
      wallets: updatedWallets,
      transactions: [newTransaction, ...(currentFamilyData.transactions || [])],
      categories: currentFamilyData.categories,
      lastUpdated: now,
      updatedBy: 'AUTOMATION_WEBHOOK',
    };

    writeDb(db);

    return NextResponse.json(
      {
        success: true,
        message: 'Đã tự động bóc tách và ghi nhận giao dịch vào sổ tài chính gia đình thành công!',
        data: {
          transaction: newTransaction,
          parsedResult: parsed,
          updatedWallets,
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
    version: '1.0.0',
    supportedBanks: ['MBBank (Quân Đội)', 'BIDV'],
    docs: 'Gửi POST request chứa raw text SMS hoặc JSON { rawMessage: "..." } kèm header x-api-key',
  });
}
