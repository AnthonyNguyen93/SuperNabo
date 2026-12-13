import { NextRequest, NextResponse } from 'next/server';
import { isDataSandbox } from '@/lib/utils/cardManagement';
import { bankRequestStatus, gmailPath, quickIngestPath } from '@/lib/server/bankAuth';
import { hasAppAccess, isSameSiteWrite } from '@/lib/server/session';

export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const error = (status: number, message: string) => NextResponse.json(
    { success: false, error: message }, { status, headers: { 'Cache-Control': 'no-store' } }
  );

  if (path === gmailPath || path === quickIngestPath || path === gmailPath + '/check') {
    const status = await bankRequestStatus(request);
    return status === 200 ? NextResponse.next() : error(status, status === 401 ?
      'Cần mở khóa bằng mã PIN hoặc cung cấp khóa hợp lệ.' : 'Yêu cầu bị từ chối.');
  }
  if (path === '/api/auth/session') return NextResponse.next();
  // Icon PNG công khai cho iOS home screen/manifest/push: iOS tải icon
  // không kèm session nên phải mở đúng hai đường dẫn này.
  if (path === '/api/icon/180' || path === '/api/icon/192') return NextResponse.next();
  if (isDataSandbox(process.env.VERCEL_ENV, process.env.DATA_SANDBOX)) {
    if (path.startsWith('/api/notebook/')) return NextResponse.next();
    return error(403, 'Preview: cloud/API disabled');
  }
  // These routes authenticate machines with their own configured credentials.
  if (path === '/api/cron/card-reminders' || path === '/api/v1/webhook/ingest') return NextResponse.next();
  if (!await hasAppAccess(request)) return error(401, 'Chưa có quyền truy cập ứng dụng.');
  if (!['GET', 'HEAD'].includes(request.method) && !isSameSiteWrite(request)) return error(403, 'Nguồn yêu cầu không hợp lệ.');
  return NextResponse.next();
}
export const config = { matcher: '/api/:path*' };
