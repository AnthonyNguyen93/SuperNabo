import { NextRequest, NextResponse } from 'next/server';
import { bankRequestStatus } from '@/lib/server/bankAuth';
import { listReconcileItems, resolveReconcileItem } from '@/lib/server/bankIngest';
import { familyScope } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

async function authorized(request: NextRequest, action: (family: string) => Promise<NextResponse>) {
  const status = await bankRequestStatus(request);
  if (status !== 200) return NextResponse.json({ success: false }, { status });
  const family = familyScope();
  if (!family) return NextResponse.json({ success: false }, { status: 403 });
  try {
    const response = await action(family);
    response.headers.set('Cache-Control', 'no-store');
    return response;
  } catch {
    return NextResponse.json({ success: false, status: 'error' }, { status: 503 });
  }
}

// Danh sách thư quét tay chưa xử lý dứt trong Hộp Chờ Xác Nhận.
export function GET(request: NextRequest) {
  return authorized(request, async family => {
    const items = await listReconcileItems(family);
    return NextResponse.json({ success: true, items });
  });
}

// Xử lý một khoản trong Hộp Chờ: link (gắn vào giao dịch nhập tay đã chọn),
// create (tạo giao dịch mới từ thư), dismiss (bỏ qua).
export async function POST(request: NextRequest) {
  return authorized(request, async family => {
    const body = await request.json().catch(() => null);
    const externalId = typeof body?.externalId === 'string' ? body.externalId : '';
    const action = body?.action;
    const txId = typeof body?.txId === 'string' ? body.txId : undefined;
    if (!externalId || (action !== 'link' && action !== 'create' && action !== 'dismiss' && action !== 'complete_card_payment')) {
      return NextResponse.json({ success: false }, { status: 400 });
    }
    try {
      const result = await resolveReconcileItem(family, externalId, action, { txId });
      return NextResponse.json({ success: true, ...result });
    } catch (error) {
      return NextResponse.json({ success: false, error: error instanceof Error ? error.message : 'Chưa xử lý được khoản này.' }, { status: 400 });
    }
  });
}
