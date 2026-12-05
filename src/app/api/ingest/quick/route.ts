import { NextRequest, NextResponse } from 'next/server';
import { parseBankAlert } from '@/lib/email-parsers';
import { bankRequestStatus } from '@/lib/server/bankAuth';
import { ingestBankAlert, pushBankAlert, quickReceipt } from '@/lib/server/bankIngest';
import { familyScope } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function POST(request: NextRequest) {
  const status = await bankRequestStatus(request);
  if (status !== 200) return NextResponse.json({ success: false }, { status });
  const family = familyScope();
  if (!family) return NextResponse.json({ success: false }, { status: 403 });
  if (Number(request.headers.get('content-length')) > 16_384) return NextResponse.json({ success: false }, { status: 413 });
  let text: unknown;
  let eventId: unknown;
  try {
    const payload = await request.text();
    if (payload.length > 16_384) return NextResponse.json({ success: false }, { status: 413 });
    if (request.headers.get('content-type')?.includes('application/json')) {
      const json = JSON.parse(payload);
      text = json?.text;
      eventId = json?.eventId;
    } else text = payload;
  } catch {
    return NextResponse.json({ success: false }, { status: 400 });
  }
  if (typeof text !== 'string' || !text.trim() || text.length > 12_000 ||
    (eventId !== undefined && (typeof eventId !== 'string' || !eventId.trim() || eventId.length > 200))) {
    return NextResponse.json({ success: false }, { status: 400 });
  }
  try {
    const alert = parseBankAlert({ plainText: text });
    const result = await ingestBankAlert(family, { receipt: quickReceipt(text, eventId), alert, source: 'WEBHOOK' });
    if (result.status === 'duplicate') return NextResponse.json({ success: true, status: 'duplicate' });
    if (!result.tx) return NextResponse.json({ success: false, status: result.status }, { status: 422 });
    await pushBankAlert(family, result);
    return NextResponse.json({ success: true, status: result.status, transaction: result.tx }, { status: 201 });
  } catch {
    return NextResponse.json({ success: false, status: 'error' }, { status: 503 });
  }
}
