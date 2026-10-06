import { NextResponse } from 'next/server';
import webpush from 'web-push';
import { authorizeCron, deliverCardReminders, ReminderSubscription } from '@/lib/server/cardReminderRunner';
import { planCardReminders } from '@/lib/utils/cardReminders';
import type { Wallet } from '@/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!authorizeCron(request.headers.get('authorization'), process.env.CRON_SECRET)) return NextResponse.json({error: 'Unauthorized'}, {status: 401});
  const env = process.env;
  if (env.VERCEL_ENV !== 'production' || env.CARD_REMINDERS_ENABLED !== 'true') return NextResponse.json({error: 'Reminders are disabled'}, {status: 503});
  const family = env.CARD_REMINDER_FAMILY_CODE;
  const url = env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL || env.STORAGE_KV_REST_API_URL || env.STORAGE_REST_API_URL || env.STORAGE_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN || env.STORAGE_KV_REST_API_TOKEN || env.STORAGE_REST_API_TOKEN || env.STORAGE_TOKEN;
  const publicKey = env.VAPID_PUBLIC_KEY, privateKey = env.VAPID_PRIVATE_KEY, subject = env.VAPID_SUBJECT;
  // No local files, seeded balances, or hard-coded credentials as a fallback.
  if (!family || !/^[\w-]{1,100}$/.test(family) || !url?.startsWith('https://') || !token || !publicKey || !privateKey || !subject) return NextResponse.json({error: 'Reminder configuration incomplete'}, {status: 503});
  const command = async (args: unknown[]) => {
    const response = await fetch(url, {method: 'POST', headers: {Authorization: `Bearer ${token}`, 'Content-Type': 'application/json'}, body: JSON.stringify(args), cache: 'no-store', signal: AbortSignal.timeout(8000)});
    if (!response.ok) throw new Error('Reminder storage unavailable');
    const body = await response.json();
    if (body.error) throw new Error('Reminder storage command failed');
    return body.result;
  };
  const decode = (value: unknown) => typeof value === 'string' ? JSON.parse(value) : value;
  try {
    const [data, subscriptions] = await Promise.all([command(['GET', `familyfin_${family}`]).then(decode), command(['GET', `familyfin_push_${family}`]).then(decode)]);
    if (!Array.isArray(data?.wallets) || !Array.isArray(subscriptions)) throw new Error('Reminder source unavailable');
    const plans = planCardReminders(data.wallets as Wallet[]);
    const recipients = subscriptions.filter((s: ReminderSubscription & {familyCode: string}) => s && s.familyCode === family);
    const result = await deliverCardReminders(family, plans, recipients, {
      claim: async (key, claimToken) => (await command(['SET', key, claimToken, 'NX', 'EX', 7776000])) === 'OK',
      release: async (key, claimToken) => {await command(['EVAL', "if redis.call('get',KEYS[1]) == ARGV[1] then return redis.call('del',KEYS[1]) else return 0 end", 1, key, claimToken]);},
      send: (subscription, payload) => webpush.sendNotification(subscription, payload, {vapidDetails: {subject, publicKey, privateKey}, TTL: 3600, timeout: 10000}),
    });
    // Counts only: no cardholder names, balances, endpoints or secrets in logs.
    console.info('card-reminders', result);
    return NextResponse.json(result, {status: result.failed ? 502 : 200});
  } catch {
    console.error('card-reminders: storage or delivery unavailable');
    return NextResponse.json({error: 'Reminder run failed'}, {status: 503});
  }
}
