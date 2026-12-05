import { NextRequest, NextResponse } from 'next/server';
import { appConfig, familyScope, isSameSiteWrite, issueSession, openAccessEnabled,
  SESSION_COOKIE, SESSION_SECONDS, validSession } from '@/lib/server/session';
import { permitPasscodeAttempt, verifyPasscode } from '@/lib/server/passcode';
import { boundedJson } from '@/lib/server/notebookHttp';
import { previewMode } from '@/lib/server/notebookAuth';
import { familyStorageId, PREVIEW_FAMILY_ID } from '@/lib/utils/familyStorage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function reply(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(request: NextRequest) {
  if (previewMode()) return reply({ familyId: PREVIEW_FAMILY_ID });
  if (openAccessEnabled()) {
    const family = familyScope();
    return family ? reply({ familyId: await familyStorageId(family), openAccess: true }) :
      reply({ error: 'Máy chủ chưa cấu hình sổ gia đình.', openAccess: true }, 503);
  }
  const config = appConfig();
  if (!config) return reply({ error: 'Máy chủ chưa cấu hình khóa PIN.' }, 503);
  if (!await validSession(request.cookies.get(SESSION_COOKIE)?.value)) return reply({}, 401);
  return reply({ familyId: await familyStorageId(config.family) });
}

export async function POST(request: NextRequest) {
  if (previewMode() || !isSameSiteWrite(request)) return reply({}, 403);
  if (openAccessEnabled()) return reply({}, 405);
  const config = appConfig();
  if (!config) return reply({ error: 'Máy chủ chưa cấu hình khóa PIN.' }, 503);
  let pin: unknown;
  try { pin = (await boundedJson(request, 128))?.pin; }
  catch { return reply({ error: 'Yêu cầu không hợp lệ.' }, 400); }
  if (typeof pin !== 'string' || !/^\d{4,6}$/.test(pin)) return reply({ error: 'Nhập PIN gồm 4–6 chữ số.' }, 400);

  try {
    if (!await permitPasscodeAttempt()) return reply({ error: 'Quá nhiều lần thử. Hãy đợi 15 phút.' }, 429);
    if (!await verifyPasscode(pin, config.hash)) return reply({ error: 'Mã PIN không đúng.' }, 401);
    const response = reply({ familyId: await familyStorageId(config.family) });
    response.cookies.set(SESSION_COOKIE, await issueSession(), {
      httpOnly: true, sameSite: 'lax', secure: true, path: '/', maxAge: SESSION_SECONDS,
    });
    return response;
  } catch {
    return reply({ error: 'Tạm thời chưa xác thực được. Hãy thử lại sau.' }, 503);
  }
}


export async function DELETE(request: NextRequest) {
  if (!isSameSiteWrite(request)) return reply({}, 403);
  if (openAccessEnabled()) return reply({}, 405);
  const response = reply({ success: true });
  response.cookies.set(SESSION_COOKIE, '', { httpOnly: true, sameSite: 'lax', secure: true, path: '/', maxAge: 0 });
  return response;
}
