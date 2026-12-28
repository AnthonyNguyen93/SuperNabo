import { createHash, randomUUID, timingSafeEqual } from 'crypto';
import type { CardReminder } from '../utils/cardReminders';

export function authorizeCron(header: string | null, secret?: string): boolean {
  if (!secret || secret.length < 16 || !header) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(header);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export interface ReminderSubscription {endpoint: string; keys: {p256dh: string; auth: string}}
interface DeliveryDependencies {
  claim: (key: string, token: string) => Promise<boolean>;
  release: (key: string, token: string) => Promise<void>;
  send: (subscription: ReminderSubscription, payload: string) => Promise<unknown>;
}

function validSubscription(subscription: ReminderSubscription): boolean {
  try {
    const url = new URL(subscription.endpoint);
    const host = url.hostname;
    return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
      (host === 'web.push.apple.com' || host.endsWith('.push.apple.com') || host === 'fcm.googleapis.com' || host === 'updates.push.services.mozilla.com') &&
      typeof subscription.keys?.p256dh === 'string' && typeof subscription.keys?.auth === 'string';
  } catch { return false; }
}

export async function deliverCardReminders(family: string, plans: CardReminder[], subscriptions: ReminderSubscription[], deps: DeliveryDependencies) {
  const result = {sent: 0, skipped: 0, failed: 0};
  for (const plan of plans) for (const subscription of subscriptions) {
    if (!validSubscription(subscription)) {result.skipped++; continue;}
    const hash = createHash('sha256').update(JSON.stringify([family, plan.walletId, plan.period, plan.dueDate, plan.days, subscription.endpoint, ...(plan.kind ? [plan.kind] : [])])).digest('hex');
    const key = `familyfin_card_reminder_v1_${hash}`;
    const token = randomUUID();
    // Persistent NX claim prevents concurrent cron runs and duplicate daily delivery.
    if (!await deps.claim(key, token)) {result.skipped++; continue;}
    try {
      await deps.send(subscription, JSON.stringify({
        title: plan.kind === 'review' ? 'SuperNaBo · Kiểm tra sao kê' : 'SuperNaBo · Nhắc thanh toán thẻ',
        body: plan.kind === 'review' ? 'Đến lịch dự kiến kiểm tra sao kê thẻ. Mở app để xem tình trạng thực tế.' : plan.days === 0 ? 'Có kỳ sao kê đến hạn hôm nay. Mở app để kiểm tra.' : `Có kỳ sao kê đến hạn sau ${plan.days} ngày. Mở app để kiểm tra.`,
        icon: '/icon-192.png?v=neon2', badge: '/icon-192.png?v=neon2', tag: `card-reminder-${hash}`,
        data: {url: '/'},
      }));
      result.sent++;
    } catch {
      result.failed++;
      // Compare token before releasing: never delete a claim belonging to another run.
      await deps.release(key, token);
    }
  }
  return result;
}
