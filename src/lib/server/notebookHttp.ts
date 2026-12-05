import {NextRequest,NextResponse} from 'next/server';
import {previewMode,validOrigin} from './notebookAuth';
import {familyScope, isSameSiteWrite} from './session';
import {PREVIEW_FAMILY_ID} from '@/lib/utils/familyStorage';
export function apiError(status:number,code:string,message:string) {
  return NextResponse.json({error:{code,message}},{status,headers:{'Cache-Control':'no-store'}});
}
export function sameOrigin(request:NextRequest) {
  // No permissive CORS; browser writes must originate from this app.
  // NextURL canonicalizes loopback IPs to "localhost"; preserve actual Host for origin checks.
  return previewMode()
    ? validOrigin(request.headers.get('origin'),request.headers.get('host'),request.nextUrl.protocol)
    : isSameSiteWrite(request);
}
// Profiles and notebook use the same family-code access model as financial sync.
// Keep the existing storage namespace so previously synced cards remain visible.
export function resourceFamily(request:NextRequest) {
  const family = request.nextUrl.searchParams.get('family');
  if (!previewMode()) return family === '' ? null : familyScope(family);
  return family === PREVIEW_FAMILY_ID ? PREVIEW_FAMILY_ID : null;
}
export async function boundedJson(request:NextRequest,maxBytes:number) {
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw Error('Invalid content type');
  const reader = request.body?.getReader();
  if (!reader) throw Error('Empty body');
  let size = 0;const parts:Uint8Array[] = [];
  try {
    while (true) {const chunk = await reader.read();if (chunk.done) break;size += chunk.value.byteLength;if (size > maxBytes) throw Error('Body too large');parts.push(chunk.value);}
    return JSON.parse(Buffer.concat(parts).toString('utf8'));
  } finally {await reader.cancel();}
}

