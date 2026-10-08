import {NextRequest,NextResponse} from 'next/server';
import {previewMode,validOrigin} from './notebookAuth';
export function apiError(status:number,code:string,message:string) {
  return NextResponse.json({error:{code,message}},{status,headers:{'Cache-Control':'no-store'}});
}
export function sameOrigin(request:NextRequest) {
  // No permissive CORS; browser writes must originate from this app.
  // NextURL canonicalizes loopback IPs to "localhost"; preserve actual Host for origin checks.
  return validOrigin(request.headers.get('origin'),request.headers.get('host'),request.nextUrl.protocol);
}
// Profiles and notebook use the same family-code access model as financial sync.
// Keep the existing storage namespace so previously synced cards remain visible.
export function resourceFamily(request:NextRequest) {
  const family = request.nextUrl.searchParams.get('family');
  if (!family || !/^[\w-]{1,100}$/.test(family)) return null;
  if (previewMode() && family !== 'PREVIEW-NOTEBOOK') return null;
  return family;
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

