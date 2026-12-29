import { NextRequest, NextResponse } from 'next/server';
import { bankRequestStatus } from '@/lib/server/bankAuth';
import { syncGmailManual } from '@/lib/server/gmailImap';
import { familyScope } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Một lượt quét tay ("Cập nhật giao dịch"): quét cả hai Gmail trong 15 ngày
// gần nhất theo thời điểm thư đến. Nếu còn thư chưa quét hết (partial) thì
// giao diện gọi tiếp lượt sau, dùng chỗ dừng đã lưu trên server.
export async function POST(request: NextRequest) {
  const status = await bankRequestStatus(request);
  if (status !== 200) return NextResponse.json({ success: false }, { status });
  const family = familyScope();
  if (!family) return NextResponse.json({ success: false }, { status: 403 });
  try {
    const result = await syncGmailManual(family, request.nextUrl.searchParams.get('continue') === '1');
    const response = NextResponse.json({ success: result.status !== 'error', ...result },
      { status: result.status === 'error' ? 502 : 200 });
    response.headers.set('Cache-Control', 'no-store');
    return response;
  } catch {
    return NextResponse.json({ success: false, status: 'error' }, { status: 503 });
  }
}
