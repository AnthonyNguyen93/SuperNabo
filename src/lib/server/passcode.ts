import { scrypt, timingSafeEqual } from 'node:crypto';

export async function verifyPasscode(pin: unknown, hash: string): Promise<boolean> {
  if (typeof pin !== 'string' || !/^\d{4,6}$/.test(pin)) return false;
  const [salt, expected] = hash.split(':');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    scrypt(pin, Buffer.from(salt, 'hex'), 32, (error, value) => error ? reject(error) : resolve(value));
  });
  return timingSafeEqual(derived, Buffer.from(expected, 'hex'));
}

const windowSeconds = 15 * 60;
const maxAttempts = 8;
let attempts = 0;
let expires = 0;

// A single household-wide limit prevents distributed guessing of a short PIN.
export async function permitPasscodeAttempt() {
  const env = process.env;
  const url = env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL || env.STORAGE_KV_REST_API_URL || env.STORAGE_REST_API_URL || env.STORAGE_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN || env.STORAGE_KV_REST_API_TOKEN || env.STORAGE_REST_API_TOKEN || env.STORAGE_TOKEN;
  if (url?.startsWith('https://') && token) {
    const response = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(['EVAL', "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end; return n", 1, 'supernabo_pin_attempts_v1', windowSeconds]),
      cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) throw Error('Passcode limiter unavailable');
    const { result } = await response.json();
    if (!Number.isSafeInteger(result) || result <= 0) throw Error('Passcode limiter unavailable');
    return result <= maxAttempts;
  }
  if (env.VERCEL === '1') throw Error('Passcode limiter unavailable');
  if (Date.now() >= expires) {
    expires = Date.now() + windowSeconds * 1000;
    attempts = 0;
  }
  return ++attempts <= maxAttempts;
}
