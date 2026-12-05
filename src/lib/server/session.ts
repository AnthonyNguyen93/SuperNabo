import type { NextRequest } from 'next/server';

export const SESSION_COOKIE = 'supernabo_session';
export const SESSION_SECONDS = 30 * 24 * 60 * 60;
const encode = new TextEncoder();

function configuredFamily() {
  const family = process.env.APP_FAMILY_CODE;
  return family && /^[\w-]{1,100}$/.test(family) ? family : null;
}

export function openAccessEnabled() {
  return process.env.APP_ACCESS_MODE === 'open';
}

export function appConfig() {
  const hash = process.env.APP_PASSCODE_HASH;
  const secret = process.env.APP_SESSION_SECRET;
  const family = configuredFamily();
  if (!hash || !/^[a-f0-9]{32}:[a-f0-9]{64}$/i.test(hash) ||
      !secret || secret.length < 32 || !family) return null;
  return { hash, secret, family };
}

async function sign(payload: string, config: NonNullable<ReturnType<typeof appConfig>>) {
  const key = await crypto.subtle.importKey('raw', encode.encode(config.secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, encode.encode(JSON.stringify([payload, config.hash, config.family]))));
}

export async function issueSession(now = Date.now()) {
  const config = appConfig();
  if (!config) throw Error('Session configuration missing');
  const payload = String(Math.floor(now / 1000) + SESSION_SECONDS);
  const signature = await sign(payload, config);
  return payload + '.' + Array.from(signature, byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function validSession(cookie?: string, now = Date.now()) {
  const config = appConfig();
  const parts = cookie?.match(/^(\d{1,12})\.([\da-f]{64})$/);
  if (!parts || !config || Number(parts[1]) <= Math.floor(now / 1000)) return false;
  const signature = await sign(parts[1], config);
  const supplied = parts[2];
  let diff = 0;
  for (let i = 0; i < signature.length; i++) diff |= signature[i] ^ parseInt(supplied.slice(i * 2, i * 2 + 2), 16);
  return diff === 0;
}

export function isSameSiteWrite(request: NextRequest) {
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  if (!origin || !host) return false;
  try {
    const url = new URL(origin);
    return url.origin === origin && url.host === host &&
      (url.protocol === 'https:' || (url.protocol === 'http:' && !process.env.VERCEL));
  } catch { return false; }
}

export function familyScope(requested?: unknown) {
  const family = openAccessEnabled() ? configuredFamily() : appConfig()?.family;
  return family && (requested == null || requested === '' || requested === family) ? family : null;
}

export function hasAppAccess(request: NextRequest) {
  return openAccessEnabled() ? Boolean(configuredFamily()) : validSession(request.cookies.get(SESSION_COOKIE)?.value);
}
