import { NextRequest, NextResponse } from 'next/server';
import { bankRequestStatus } from '@/lib/server/bankAuth';
import { automationSettings, setTriageThreshold } from '@/lib/server/bankIngest';
import { CloudDbManager } from '@/lib/server/cloudDb';
import { gmailConfigured, syncGmail } from '@/lib/server/gmailImap';
import { familyScope } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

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

export function GET(request: NextRequest) {
  return authorized(request, async family => NextResponse.json({
    success: true, configured: gmailConfigured(), ...automationSettings(await CloudDbManager.getFamilyData(family)),
  }));
}

export function POST(request: NextRequest) {
  return authorized(request, async family => {
    if (!gmailConfigured()) return NextResponse.json({ success: true, status: 'unconfigured', added: 0 });
    const result = await syncGmail(family);
    return NextResponse.json({ success: result.status !== 'error', ...result }, { status: result.status === 'error' ? 502 : 200 });
  });
}

export function PATCH(request: NextRequest) {
  return authorized(request, async family => {
    const body = await request.json().catch(() => null);
    const threshold = body?.triageThreshold;
    if (!Number.isSafeInteger(threshold) || threshold <= 0) return NextResponse.json({ success: false }, { status: 400 });
    await setTriageThreshold(family, threshold);
    return NextResponse.json({ success: true, triageThreshold: threshold });
  });
}
