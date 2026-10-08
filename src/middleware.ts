import { NextRequest, NextResponse } from 'next/server';
import { isDataSandbox } from '@/lib/utils/cardManagement';

export function middleware(request: NextRequest) {
  // Notes endpoints enforce preview isolation and resource-specific access.
  if (request.nextUrl.pathname.startsWith('/api/notebook/')) return NextResponse.next();
  if (isDataSandbox(process.env.VERCEL_ENV, process.env.DATA_SANDBOX)) {
    return NextResponse.json({success: false, error: 'Preview: cloud/API disabled'}, {status: 403});
  }
  return NextResponse.next();
}
export const config = {matcher: '/api/:path*'};

