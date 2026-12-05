import { NextRequest, NextResponse } from 'next/server';
import { bankRequestStatus } from '@/lib/server/bankAuth';
import { recordGmailConnection } from '@/lib/server/bankIngest';
import { gmailConfigured, withGmailMailbox } from '@/lib/server/gmailImap';
import { familyScope } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 25;

export async function POST(request: NextRequest) {
  const status = await bankRequestStatus(request);
  if (status !== 200) return NextResponse.json({ success: false }, { status });
  const family = familyScope();
  if (!family) return NextResponse.json({ success: false }, { status: 403 });
  if (!gmailConfigured()) return NextResponse.json({ success: false, status: 'unconfigured' }, { status: 503 });
  try {
    await withGmailMailbox(async () => undefined, 15_000);
    await recordGmailConnection(family);
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ success: false, status: 'error' }, { status: 502 });
  }
}
