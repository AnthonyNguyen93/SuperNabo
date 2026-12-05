import type { NextRequest } from 'next/server';
import { hasAppAccess, isSameSiteWrite, openAccessEnabled } from './session';

export const gmailPath = '/api/sync/gmail';
export const quickIngestPath = '/api/ingest/quick';

export function bankAutomationDisabled() {
  return process.env.VERCEL_ENV === 'preview' || process.env.DATA_SANDBOX === 'true';
}

async function matchesSecret(supplied: string | null | undefined, secret?: string) {
  if (!supplied || !secret || secret.length < 32 || supplied.length > 1024) return false;
  const encode = new TextEncoder();
  const hash = async (value: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', encode.encode(value)));
  const [a, b] = await Promise.all([hash(supplied), hash(secret)]);
  let different = 0;
  for (let i = 0; i < a.length; i++) different |= a[i] ^ b[i];
  return different === 0;
}

export async function bankRequestStatus(request: NextRequest): Promise<200 | 401 | 403> {
  if (bankAutomationDisabled()) return 403;
  if (request.method === 'POST') {
    const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
    const path = request.nextUrl.pathname;
    if (path === gmailPath && await matchesSecret(token, process.env.CRON_SECRET)) return 200;
    if (path === quickIngestPath && (await matchesSecret(token, process.env.WEBHOOK_API_KEY) ||
      await matchesSecret(request.headers.get('x-api-key'), process.env.WEBHOOK_API_KEY))) return 200;
  }
  if (openAccessEnabled() && request.nextUrl.pathname === quickIngestPath) return 401;
  if (!await hasAppAccess(request)) return 401;
  return ['GET', 'HEAD'].includes(request.method) || isSameSiteWrite(request) ? 200 : 403;
}
