import { NextRequest, NextResponse } from 'next/server';
import { isDataSandbox } from '@/lib/utils/cardManagement';
import { isSameSiteWrite, SESSION_COOKIE, validSession } from '@/lib/server/session';

export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const error = (status: number, message: string) => NextResponse.json(
    { success: false, error: message }, { status, headers: { 'Cache-Control': 'no-store' } }
  );

  if (path === '/api/auth/session') return NextResponse.next();
  if (isDataSandbox(process.env.VERCEL_ENV, process.env.DATA_SANDBOX)) {
    if (path.startsWith('/api/notebook/')) return NextResponse.next();
    return error(403, 'Preview: cloud/API disabled');
  }
  // These routes authenticate machines with their own configured credentials.
  if (path === '/api/cron/card-reminders' || path === '/api/v1/webhook/ingest') return NextResponse.next();
  if (!await validSession(request.cookies.get(SESSION_COOKIE)?.value)) return error(401, 'Cần mở khóa bằng mã PIN.');
  if (!['GET', 'HEAD'].includes(request.method) && !isSameSiteWrite(request)) return error(403, 'Nguồn yêu cầu không hợp lệ.');
  return NextResponse.next();
}
export const config = { matcher: '/api/:path*' };
