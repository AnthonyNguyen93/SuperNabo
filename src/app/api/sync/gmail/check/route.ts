import { NextRequest, NextResponse } from 'next/server';
import { bankRequestStatus } from '@/lib/server/bankAuth';
import { checkGmailMailboxes } from '@/lib/server/gmailImap';
import { familyScope } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 25;

export async function POST(request: NextRequest) {
  const status = await bankRequestStatus(request);
  if (status !== 200) return NextResponse.json({ success: false }, { status });
  const family = familyScope();
  if (!family) return NextResponse.json({ success: false }, { status: 403 });
  try {
    const result = await checkGmailMailboxes(family);
    return NextResponse.json(result, { status: result.status === 'unconfigured' ? 503 : result.success ? 200 : 502 });
  } catch {
    return NextResponse.json({ success: false, status: 'error' }, { status: 502 });
  }
}
