import { categoryDisplayName, memberDisplayName } from '@/lib/utils/memberPresentation';
import { familyScope } from '@/lib/server/session';
import { NextRequest, NextResponse } from 'next/server';
import { CloudDbManager, financeDataForClient } from '@/lib/server/cloudDb';
import { PushNotificationManager } from '@/lib/server/pushManager';
import { Transaction } from '@/types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: NextRequest) {
  try {
    const familyCode = familyScope(req.nextUrl.searchParams.get('familyCode'));
    if (!familyCode) return NextResponse.json({ success: false }, { status: 403 });
    // Client poll gửi revision đang giữ: không đổi thì trả gọn vài byte,
    // không đọc/tải cả cục dữ liệu (chống đốt băng thông Upstash khi poll).
    const knownRevision = req.nextUrl.searchParams.get('rev');
    const result = await CloudDbManager.getFamilyDataWithRevision(familyCode, knownRevision);
    const headers = {
      'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
      Pragma: 'no-cache',
      Expires: '0',
    };
    if (result.unchanged) {
      return NextResponse.json(
        { success: true, unchanged: true, rev: result.revision, serverTime: new Date().toISOString() },
        { headers }
      );
    }

    return NextResponse.json(
      {
        success: true,
        data: financeDataForClient(result.data),
        rev: result.revision,
        serverTime: new Date().toISOString(),
      },
      { headers }
    );
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to fetch sync data' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      wallets,
      transactions,
      categories,
      members,
      deletedTxIds,
      deletedWalletIds,
      deletedCategoryIds,
      deletedMemberIds,
      commonFundInitial,
      commonFundInitialUpdatedAt,
      updatedBy = 'DEVICE',
    } = body;
    const familyCode = familyScope(body.familyCode);
    if (!familyCode) return NextResponse.json({ success: false }, { status: 403 });

    // 1+2. Hợp nhất và lưu dữ liệu (Smart Merge an toàn 100%); dữ liệu trước
    // merge lấy ngay trong cùng lần ghi để phát hiện giao dịch mới/sửa cho
    // thông báo, khỏi đọc thêm một lần cả cục JSON.
    let previousData: any;
    const { result: mergedData, revision } = await CloudDbManager.saveFamilyDataWithRevision(familyCode, {
      wallets,
      transactions,
      categories,
      members,
      deletedTxIds,
      deletedWalletIds,
      deletedCategoryIds,
      deletedMemberIds,
      ...(typeof commonFundInitial === 'number' && Number.isFinite(commonFundInitial)
        ? { commonFundInitial, commonFundInitialUpdatedAt }
        : {}),
      updatedBy,
    }, current => { previousData = current; });

    // 3. Kích hoạt gửi thông báo Web Push tới tất cả các máy trong gia đình
    try {
      await triggerPushNotificationsInBackground({
        familyCode,
        previousData,
        incomingTransactions: transactions || [],
        mergedData,
        incomingDeletedTxIds: deletedTxIds || {},
      });
    } catch (pushErr) {
      console.warn('Background push notification error:', pushErr);
    }

    return NextResponse.json(
      {
        success: true,
        message: 'Đồng bộ dữ liệu gia đình thành công!',
        data: financeDataForClient(mergedData),
        rev: revision,
        serverTime: new Date().toISOString(),
      },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate',
        },
      }
    );
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to save sync data' },
      { status: 500 }
    );
  }
}

/**
 * Xử lý phát hiện giao dịch mới, giao dịch bị sửa số tiền, hoặc giao dịch bị xóa,
 * sau đó gửi Web Push tới TẤT CẢ các thiết bị trong gia đình (máy nào cũng nhận được).
 */
async function triggerPushNotificationsInBackground({
  familyCode,
  previousData,
  incomingTransactions,
  mergedData,
  incomingDeletedTxIds = {},
}: {
  familyCode: string;
  previousData: any;
  incomingTransactions: Transaction[];
  mergedData: any;
  incomingDeletedTxIds?: Record<string, string>;
}) {
  const prevTransactions: Transaction[] = previousData.transactions || [];
  // Nếu máy chủ trước đó chưa có giao dịch nào (lần sync đầu tiên khởi tạo DB), không spam thông báo
  if (prevTransactions.length === 0 && incomingTransactions.length === 0) return;

  const prevTxMap = new Map<string, Transaction>(
    prevTransactions.map((t) => [t.id, t])
  );

  const allMembers = mergedData.members || previousData.members || [];
  const allWallets = mergedData.wallets || previousData.wallets || [];
  const allCategories = mergedData.categories || previousData.categories || [];

  const getMemberDisplayName = (memberId?: string) => memberDisplayName(allMembers, memberId);

  const getWalletName = (walletId?: string) => {
    if (!walletId) return 'Ví';
    const found = allWallets.find((w: any) => w.id === walletId);
    return found ? found.name : 'Ví';
  };

  const getCategoryName = (categoryId?: string, note?: string) => {
    if (note && note.trim()) return note.trim();
    if (!categoryId) return 'Khoản chi tiêu';
    const found = allCategories.find((c: any) => c.id === categoryId);
    return categoryDisplayName(found, allMembers) || 'Khoản chi tiêu';
  };

  const formatVND = (num: number) => {
    return new Intl.NumberFormat('vi-VN').format(Math.abs(num)) + 'đ';
  };

  // 1. Tìm các giao dịch mới thêm
  const newTxs: Transaction[] = [];
  // 2. Tìm các giao dịch bị sửa số tiền (CHỈ thông báo khi tx.amount !== prevTx.amount)
  const modifiedAmountTxs: { tx: Transaction; prevAmount: number }[] = [];

  for (const tx of incomingTransactions) {
    const prevTx = prevTxMap.get(tx.id);
    if (!prevTx) {
      // Chỉ thông báo nếu giao dịch mới tạo trong vòng 48h (tránh thông báo lịch sử cũ)
      const txTime = new Date(tx.createdAt || tx.date).getTime();
      const now = Date.now();
      if (!isNaN(txTime) && now - txTime < 48 * 60 * 60 * 1000) {
        newTxs.push(tx);
      }
    } else if (tx.amount !== prevTx.amount) {
      // Đúng yêu cầu đặc biệt của người dùng: CHỈ thông báo khi sửa SỐ TIỀN!
      modifiedAmountTxs.push({ tx, prevAmount: prevTx.amount });
    }
  }

  // Gửi thông báo cho các giao dịch mới (Gửi tới TẤT CẢ các thiết bị của gia đình)
  if (newTxs.length > 0) {
    if (newTxs.length > 3) {
      // Nếu nhập hàng loạt (ví dụ dùng Nút Sét nhập 5-10 giao dịch cùng lúc), gom thành 1 thông báo tổng hợp sang trọng
      const author = getMemberDisplayName(newTxs[0].member as string);
      const totalAmount = newTxs.reduce((sum, t) => sum + (t.amount || 0), 0);
      await PushNotificationManager.sendFamilyPush({
        familyCode,
        title: `⚡ ${author} vừa thêm ${newTxs.length} giao dịch mới`,
        body: `Tổng số tiền: ${formatVND(totalAmount)}. Chạm để xem chi tiết!`,
        senderMember: author,
        excludeSender: false,
        data: { url: '/' },
      });
    } else {
      // 1 đến 3 giao dịch: gửi thông báo chi tiết từng giao dịch
      for (const tx of newTxs) {
        const memberName = getMemberDisplayName(tx.member as string);
        const amountStr = formatVND(tx.amount);
        const catOrNote = getCategoryName(tx.categoryId, tx.note);
        const walletName = getWalletName(tx.walletId);
        const toWalletName = getWalletName(tx.toWalletId);

        let title = '';
        let body = '';

        if (tx.fundOnly) {
          const fundIn = tx.fundFlow === 'IN';
          title = fundIn ? `🐷 Nạp Quỹ tiết kiệm: +${amountStr}` : `🐷 Rút Quỹ tiết kiệm: -${amountStr}`;
          body = `${memberName} vừa ${fundIn ? 'nạp' : 'rút'} ${amountStr} ${fundIn ? 'vào' : 'từ'} Quỹ tiết kiệm chung${tx.note ? ` (${tx.note})` : ''}`;
        } else if (tx.type === 'INCOME') {
          title = `💵 Thu nhập mới: +${amountStr}`;
          body = `${memberName} vừa ghi nhận thu nhập: ${catOrNote} (+${amountStr}) vào ${walletName}`;
        } else if (tx.type === 'TRANSFER') {
          title = `🔄 Chuyển tiền: ${amountStr}`;
          body = `${memberName} vừa chuyển ${amountStr} từ ${walletName} sang ${toWalletName}`;
        } else {
          // EXPENSE
          title = `💸 Chi tiêu mới: -${amountStr}`;
          body = `${memberName} vừa chi: ${catOrNote} (${amountStr}) từ ${walletName}`;
        }

        await PushNotificationManager.sendFamilyPush({
          familyCode,
          title,
          body,
          senderMember: memberName,
          excludeSender: false,
          data: { url: '/', txId: tx.id },
        });
      }
    }
  }

  // Gửi thông báo cho các giao dịch bị sửa số tiền (Gửi cho tất cả để minh bạch tài chính)
  for (const item of modifiedAmountTxs) {
    const { tx, prevAmount } = item;
    const memberName = getMemberDisplayName(tx.member as string);
    const oldStr = formatVND(prevAmount);
    const newStr = formatVND(tx.amount);
    const catOrNote = getCategoryName(tx.categoryId, tx.note);

    const title = `✏️ Cập nhật số tiền: ${oldStr} ➔ ${newStr}`;
    const body = `${memberName} đã sửa số tiền giao dịch "${catOrNote}" từ ${oldStr} thành ${newStr}`;

    await PushNotificationManager.sendFamilyPush({
      familyCode,
      title,
      body,
      senderMember: memberName,
      excludeSender: false,
      data: { url: '/', txId: tx.id },
    });
  }

  // Gửi thông báo cho các giao dịch VỪA BỊ XÓA (Gửi tới TẤT CẢ các thiết bị vì ảnh hưởng đến tổng tiền)
  const prevDeletedIds = previousData?.deletedTxIds || {};
  const newlyDeletedIds = Object.keys(incomingDeletedTxIds).filter(
    (id) => !prevDeletedIds[id]
  );

  if (newlyDeletedIds.length > 0) {
    const deletedTxs: Transaction[] = [];
    for (const id of newlyDeletedIds) {
      const found = prevTransactions.find((t) => t.id === id);
      if (found) {
        deletedTxs.push(found);
      }
    }

    if (deletedTxs.length > 0) {
      if (deletedTxs.length > 3) {
        const totalDeletedAmount = deletedTxs.reduce((sum, t) => sum + (t.amount || 0), 0);
        await PushNotificationManager.sendFamilyPush({
          familyCode,
          title: `🗑️ Đã xóa ${deletedTxs.length} giao dịch`,
          body: `Tổng số tiền đã xóa: ${formatVND(totalDeletedAmount)}. Số dư tổng tiền đã được cập nhật lại!`,
          excludeSender: false,
          data: { url: '/' },
        });
      } else {
        for (const delTx of deletedTxs) {
          const memberName = getMemberDisplayName(delTx.member as string);
          const amountStr = formatVND(delTx.amount);
          const catOrNote = getCategoryName(delTx.categoryId, delTx.note);
          const walletName = delTx.fundOnly ? 'Quỹ tiết kiệm chung' : getWalletName(delTx.walletId);

          const title = `🗑️ Xóa giao dịch: ${amountStr}`;
          const body = `${memberName} vừa xóa giao dịch "${catOrNote}" (${amountStr}) khỏi ${walletName}. Tổng tiền đã được tính lại.`;

          await PushNotificationManager.sendFamilyPush({
            familyCode,
            title,
            body,
            senderMember: memberName,
            excludeSender: false,
            data: { url: '/' },
          });
        }
      }
    }
  }
}
