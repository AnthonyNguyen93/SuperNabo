import { familyScope } from '@/lib/server/session';
import { NextRequest, NextResponse } from 'next/server';
import {
  PushNotificationManager,
  VAPID_PUBLIC_KEY,
  assertPushConfigured,
} from '@/lib/server/pushManager';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  if (req.nextUrl.searchParams.get('view') === 'devices') {
    const familyCode = familyScope();
    if (!familyCode) return NextResponse.json({ success: false }, { status: 403 });
    try {
      const subscriptions = await PushNotificationManager.getSubscriptions(familyCode);
      const devices = subscriptions.map(({ memberName, deviceName, updatedAt }) => ({ memberName, deviceName, updatedAt }));
      return NextResponse.json({ success: true, devices }, { headers: { 'Cache-Control': 'no-store' } });
    } catch {
      return NextResponse.json({ success: false }, { status: 503 });
    }
  }
  try {
    assertPushConfigured();
  } catch {
    return NextResponse.json({ success: false, error: 'Push chưa được cấu hình trên máy chủ.' }, { status: 503 });
  }
  return NextResponse.json({
    success: true,
    publicKey: VAPID_PUBLIC_KEY,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action, subscription, memberName, deviceName } = body;
    const familyCode = familyScope(body.familyCode);
    if (!familyCode) return NextResponse.json({ success: false }, { status: 403 });

    if (action === 'subscribe' || action === 'test') assertPushConfigured();

    if (action === 'subscribe') {
      if (!subscription || !subscription.endpoint || !subscription.keys) {
        return NextResponse.json(
          { success: false, error: 'Thiếu thông tin đăng ký Push (subscription)' },
          { status: 400 }
        );
      }

      const saved = await PushNotificationManager.saveSubscription({
        subscription,
        familyCode,
        memberName: memberName || 'Thành viên',
        deviceName: deviceName || 'iPhone',
      });

      return NextResponse.json({
        success: saved,
        ...(saved ? {message: 'Đăng ký nhận thông báo iPhone thành công!'} : {error: 'Không thể lưu đăng ký thông báo trên máy chủ. Hãy thử lại.'}),
      }, {status: saved ? 200 : 503});
    }

    if (action === 'unsubscribe') {
      if (subscription?.endpoint) {
        await PushNotificationManager.removeSubscription(subscription.endpoint, familyCode);
      }
      return NextResponse.json({
        success: true,
        message: 'Đã hủy đăng ký nhận thông báo!',
      });
    }

    if (action === 'test') {
      if (!subscription?.endpoint) {
        return NextResponse.json(
          { success: false, error: 'Thiếu subscription endpoint' },
          { status: 400 }
        );
      }

      const registered = (await PushNotificationManager.getSubscriptions(familyCode))
        .find(row => row.endpoint === subscription.endpoint);
      if (!registered) return NextResponse.json(
        { success: false, error: 'Thiết bị này chưa đăng ký trên máy chủ. Hãy bật lại thông báo.' }, { status: 404 });
      await PushNotificationManager.sendTestPush(registered);
      return NextResponse.json({
        success: true,
        message: 'Đã gửi thông báo thử nghiệm tới iPhone!',
      });
    }

    return NextResponse.json(
      { success: false, error: `Hành động ${action} không hợp lệ` },
      { status: 400 }
    );
  } catch (error: any) {
    console.error('Push API Error:', error);
    const statusCode = error?.statusCode || 500;
    const bodyStr = error?.body ? (typeof error.body === 'string' ? error.body : JSON.stringify(error.body)) : '';
    const errText = bodyStr
      ? `${error?.message || 'Push Error'} (${statusCode}): ${bodyStr}`
      : (error?.message || 'Push API error');
    return NextResponse.json(
      { success: false, error: errText, statusCode, details: bodyStr },
      { status: statusCode >= 400 && statusCode < 600 ? statusCode : 500 }
    );
  }
}

