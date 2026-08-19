import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { DEFAULT_CATEGORIES, DEFAULT_CLEAN_WALLETS } from '@/lib/constants/seedData';

// Thư mục lưu trữ: nếu chạy trên Vercel Serverless thì dùng /tmp, chạy local thì dùng folder ./data
const isVercel = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
const DATA_DIR = isVercel ? path.join('/tmp', 'familyfin') : path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'family-db.json');

// In-memory memory cache để giữ state trên cùng Serverless instance
let memoryDb: any = null;

function getInitialDb() {
  return {
    'FAMILY-FIN-8888': {
      wallets: DEFAULT_CLEAN_WALLETS,
      transactions: [],
      categories: DEFAULT_CATEGORIES,
      lastUpdated: new Date().toISOString(),
      updatedBy: 'SYSTEM',
    },
  };
}

function readDb() {
  if (memoryDb) return memoryDb;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DB_FILE)) {
      const initData = getInitialDb();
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
    console.error('Error reading DB file, fallback to initial:', error);
    memoryDb = getInitialDb();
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
    return true; // Memory cache still holds the state
  }
}

export async function GET(req: NextRequest) {
  try {
    const familyCode = req.nextUrl.searchParams.get('familyCode') || 'FAMILY-FIN-8888';
    const db = readDb();

    if (!db[familyCode]) {
      db[familyCode] = {
        wallets: DEFAULT_CLEAN_WALLETS,
        transactions: [],
        categories: DEFAULT_CATEGORIES,
        lastUpdated: new Date().toISOString(),
        updatedBy: 'SYSTEM',
      };
      writeDb(db);
    }

    return NextResponse.json({
      success: true,
      data: db[familyCode],
      serverTime: new Date().toISOString(),
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to fetch sync data' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { familyCode = 'FAMILY-FIN-8888', wallets, transactions, categories, updatedBy = 'DEVICE' } = body;

    const db = readDb();
    const now = new Date().toISOString();

    db[familyCode] = {
      wallets: wallets || (db[familyCode]?.wallets || DEFAULT_CLEAN_WALLETS),
      transactions: transactions || (db[familyCode]?.transactions || []),
      categories: categories || (db[familyCode]?.categories || DEFAULT_CATEGORIES),
      lastUpdated: now,
      updatedBy,
    };

    writeDb(db);

    return NextResponse.json({
      success: true,
      message: 'Đồng bộ dữ liệu gia đình thành công!',
      data: db[familyCode],
      serverTime: now,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to save sync data' },
      { status: 500 }
    );
  }
}
