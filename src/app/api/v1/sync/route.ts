import { NextRequest, NextResponse } from 'next/server';
import { CloudDbManager } from '@/lib/server/cloudDb';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: NextRequest) {
  try {
    const familyCode = req.nextUrl.searchParams.get('familyCode') || 'FAMILY-FIN-8888';
    const data = await CloudDbManager.getFamilyData(familyCode);

    return NextResponse.json(
      {
        success: true,
        data,
        serverTime: new Date().toISOString(),
      },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
          'Pragma': 'no-cache',
          'Expires': '0',
        },
      }
    );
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
    const {
      familyCode = 'FAMILY-FIN-8888',
      wallets,
      transactions,
      categories,
      members,
      deletedTxIds,
      deletedWalletIds,
      deletedMemberIds,
      updatedBy = 'DEVICE',
    } = body;

    const mergedData = await CloudDbManager.saveFamilyData(familyCode, {
      wallets,
      transactions,
      categories,
      members,
      deletedTxIds,
      deletedWalletIds,
      deletedMemberIds,
      updatedBy,
    });

    return NextResponse.json(
      {
        success: true,
        message: 'Đồng bộ dữ liệu gia đình thành công!',
        data: mergedData,
        serverTime: new Date().toISOString(),
      },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate',
        },
      }
    );
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to save sync data' },
      { status: 500 }
    );
  }
}
