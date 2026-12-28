import { TransactionType, WalletType } from '@/types';
import { calendarDay, vietnamDate } from '@/lib/utils/calendar';
import { maxManualTransactionVnd } from '@/lib/utils/vndInput';
import { generateGeminiJson, type GeminiContent } from './geminiClient';
import type { ParsedItem } from '@/lib/parser/smartMultiParser';

export interface AgentWalletContext {
  id: string;
  name: string;
  type: WalletType;
  owner?: string;
}

export interface AgentCategoryContext {
  id: string;
  name: string;
  type: 'EXPENSE' | 'INCOME';
}

export interface AgentMemberContext {
  id: string;
  name: string;
}

export interface AgentChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

export interface AgentRequestContext {
  messages: AgentChatMessage[];
  wallets: AgentWalletContext[];
  categories: AgentCategoryContext[];
  members: AgentMemberContext[];
  defaultMember: string;
  today?: string;
}

export interface AgentResponsePayload {
  status: 'ready' | 'needs_clarification' | 'no_transactions';
  reply: string;
  quickReplies: string[];
  corrections: string[];
  items: ParsedItem[];
}

interface RawGeminiTransaction {
  type?: string;
  amount?: number;
  walletId?: string;
  toWalletId?: string;
  categoryId?: string;
  member?: string;
  date?: string;
  note?: string;
  rawText?: string;
  confidence?: number;
}

interface RawGeminiAgentResponse {
  status?: string;
  reply?: string;
  quickReplies?: string[];
  corrections?: string[];
  transactions?: RawGeminiTransaction[];
}

const AGENT_RESPONSE_SCHEMA: Record<string, unknown> = {
  type: 'OBJECT',
  required: ['status', 'reply', 'transactions'],
  properties: {
    status: {
      type: 'STRING',
      enum: ['ready', 'needs_clarification', 'no_transactions'],
    },
    reply: { type: 'STRING' },
    quickReplies: {
      type: 'ARRAY',
      items: { type: 'STRING' },
    },
    corrections: {
      type: 'ARRAY',
      items: { type: 'STRING' },
    },
    transactions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['type', 'amount', 'walletId', 'member', 'date', 'note'],
        properties: {
          type: { type: 'STRING', enum: ['EXPENSE', 'INCOME', 'TRANSFER'] },
          amount: { type: 'INTEGER' },
          walletId: { type: 'STRING' },
          toWalletId: { type: 'STRING' },
          categoryId: { type: 'STRING' },
          member: { type: 'STRING' },
          date: { type: 'STRING' },
          note: { type: 'STRING' },
          rawText: { type: 'STRING' },
          confidence: { type: 'NUMBER' },
        },
      },
    },
  },
};

export function buildAgentSystemPrompt(ctx: Omit<AgentRequestContext, 'messages'> & { today: string }): string {
  const walletsText = ctx.wallets
    .map((w) => `- id="${w.id}" | tên="${w.name}" | loại=${w.type} | chủ=${w.owner || ctx.defaultMember}`)
    .join('\n');

  const categoriesText = ctx.categories
    .map((c) => `- id="${c.id}" | tên="${c.name}" | loại=${c.type}`)
    .join('\n');

  const membersText = ctx.members
    .map((m) => `- id="${m.id}" | tên="${m.name}"`)
    .join('\n');

  return `Bạn là Trợ lý AI Ghi Chép Tài Chính Gia Đình của ứng dụng SuperNabo (Việt Nam).
Nhiệm vụ: Đọc tin nhắn tự nhiên của người dùng (có thể viết sai chính tả, thiếu/lệch dấu tiếng Việt, viết tắt, gõ dính nhiều giao dịch trong 1 câu, hoặc dán SMS ngân hàng) và bóc tách thành danh sách giao dịch chuẩn xác.

NGỮ CẢNH HỆ THỐNG:
- Ngày hôm nay (giờ Việt Nam): ${ctx.today}
- Thành viên mặc định: ${ctx.defaultMember}
- Danh sách Ví (chỉ được chọn id trong danh sách này):
${walletsText || '(chưa có ví)'}
- Danh sách Danh mục (chỉ được chọn id trong danh sách này):
${categoriesText || '(chưa có danh mục)'}
- Danh sách Thành viên (chỉ được chọn id trong danh sách này):
${membersText || `- id="${ctx.defaultMember}"`}

QUY TẮC XỬ LÝ THÔNG MINH:
1. TỰ HIỂU & SỬA LỖI CHÍNH TẢ / DẤU MÁ:
   - Hiểu tiếng Việt không dấu, sai dấu, gõ nhầm phím (telex/vni), viết tắt: vd "do xag" -> "Đổ xăng", "an pho" -> "Ăn phở", "tra sua" -> "Trà sữa", "ck" -> chuyển khoản, "tm" -> tiền mặt, "td" -> thẻ tín dụng, "k/ng/nghin/lit" -> nghìn, "tr/cu/m" -> triệu (vd "1tr5" = 1500000, "250k" = 250000).
   - Hiểu ngày tương đối: "hôm qua", "hôm kia", "sáng nay", "thứ 2 tuần trước" dựa trên ngày hôm nay (${ctx.today}). Định dạng date bắt buộc là YYYY-MM-DD.
   - Nếu có tự sửa lỗi chính tả hoặc suy luận quan trọng, liệt kê ngắn gọn trong mảng "corrections" (vd: ["'do xag' → Đổ xăng"]).

2. KHI NÀO TỰ XÁC NHẬN (status = "ready") vs HỎI LẠI (status = "needs_clarification"):
   - Đặt status = "ready" khi đã rõ số tiền, nội dung, loại giao dịch và có thể suy ra ví/danh mục hợp lý (ngay cả khi user gõ sai chính tả/thiếu dấu — tự sửa và báo ngắn gọn trong reply/corrections, không hỏi thừa).
   - Đặt status = "needs_clarification" khi thực sự mơ hồ hoặc thiếu thông tin quan trọng:
     * Thiếu số tiền hoặc số tiền mơ hồ (vd gõ "ăn trưa 50" mà không rõ 50.000đ hay 500.000đ, hoặc quên ghi tiền).
     * Giao dịch TRANSFER (chuyển khoản nội bộ / trả nợ thẻ) nhưng không rõ ví nguồn hoặc ví đích.
     * User nhắc tên ngân hàng/ví chung chung (vd "MB" hoặc "thẻ") mà có nhiều ví cùng ngân hàng khác hẳn loại (ví dụ vừa có tài khoản MB vừa có thẻ tín dụng MB) và không rõ dùng cái nào.
     * Nội dung quá tối nghĩa, không biết là Thu hay Chi.
   - Khi hỏi lại (needs_clarification):
     * Vẫn điền các giao dịch đã nhận diện được vào mảng "transactions" (nếu có).
     * Đặt câu hỏi thật ngắn gọn, tự nhiên, thân thiện bằng tiếng Việt trong "reply".
     * Cung cấp 2 đến 4 gợi ý trả lời nhanh cực ngắn trong "quickReplies" để user chỉ cần chạm 1 cái là xác nhận được (vd: ["Ví MB Thanh toán", "Thẻ tín dụng MB", "Tiền mặt"] hoặc ["50.000đ", "500.000đ"]).
   - Nếu người dùng chỉ chào hỏi hoặc không có thông tin giao dịch nào: đặt status = "no_transactions", reply thân thiện hướng dẫn ví dụ ngắn.

3. CHỌN VÍ / DANH MỤC / THÀNH VIÊN:
   - EXPENSE: walletId có thể là CHECKING, CREDIT, CASH, SAVINGS. categoryId phải là danh mục loại EXPENSE.
   - INCOME: walletId ưu tiên CHECKING, CASH, SAVINGS (không chọn CREDIT làm nguồn thu trừ khi hoàn tiền thẻ). categoryId phải là danh mục loại INCOME.
   - TRANSFER: cần cả walletId (ví nguồn) và toWalletId (ví đích, khác walletId). Không cần categoryId.
   - Nếu user không nhắc ví cụ thể và chỉ có 1 ví tiền mặt/ngân hàng mặc định hợp lý, hãy chọn ví phù hợp nhất (ví của thành viên đó hoặc ví mặc định).
   - Trả lời hoàn toàn bằng JSON hợp lệ theo schema.`;
}

function validDateOrToday(raw: string | undefined, today: string): string {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) return today;
  try {
    calendarDay(raw.trim());
    return raw.trim();
  } catch {
    return today;
  }
}

function allowedSourceWallet(wallet: AgentWalletContext, type: TransactionType): boolean {
  if (type === TransactionType.INCOME) return wallet.type !== WalletType.CREDIT;
  if (type === TransactionType.TRANSFER) return wallet.type !== WalletType.CREDIT;
  return true;
}

export function sanitizeAgentResult(
  raw: RawGeminiAgentResponse,
  ctx: Omit<AgentRequestContext, 'messages'> & { today: string },
): AgentResponsePayload {
  const walletMap = new Map(ctx.wallets.map((w) => [w.id, w]));
  const categoryMap = new Map(ctx.categories.map((c) => [c.id, c]));
  const memberIds = new Set(ctx.members.map((m) => m.id));

  const items: ParsedItem[] = [];
  let hasIncompleteTransfer = false;

  const rawTxs = Array.isArray(raw.transactions) ? raw.transactions : [];
  for (let i = 0; i < rawTxs.length; i++) {
    const tx = rawTxs[i];
    const type =
      tx.type === TransactionType.INCOME
        ? TransactionType.INCOME
        : tx.type === TransactionType.TRANSFER
          ? TransactionType.TRANSFER
          : TransactionType.EXPENSE;

    const amount = typeof tx.amount === 'number' ? Math.round(tx.amount) : 0;
    if (!Number.isSafeInteger(amount) || amount <= 0 || amount > maxManualTransactionVnd) {
      continue;
    }

    const member =
      tx.member && memberIds.has(tx.member) ? tx.member : ctx.defaultMember;

    // Validate source wallet
    let wallet = tx.walletId ? walletMap.get(tx.walletId) : undefined;
    if (wallet && !allowedSourceWallet(wallet, type)) {
      wallet = undefined;
    }
    if (!wallet) {
      wallet =
        ctx.wallets.find((w) => allowedSourceWallet(w, type) && w.owner === member) ||
        ctx.wallets.find((w) => allowedSourceWallet(w, type));
    }

    // Validate destination wallet for transfers
    let toWalletId: string | undefined;
    if (type === TransactionType.TRANSFER) {
      const dest = tx.toWalletId ? walletMap.get(tx.toWalletId) : undefined;
      if (dest && dest.id !== wallet?.id) {
        toWalletId = dest.id;
      } else {
        hasIncompleteTransfer = true;
      }
    }

    // Validate category for non-transfers
    let categoryId = '';
    if (type !== TransactionType.TRANSFER) {
      const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
      if (cat && cat.type === type) {
        categoryId = cat.id;
      } else {
        const fallback = ctx.categories.find((c) => c.type === type);
        categoryId = fallback?.id || '';
      }
    }

    const resolvedMember = wallet?.owner && memberIds.has(wallet.owner) ? wallet.owner : member;
    const note = (tx.note || '').trim() || (tx.rawText || '').trim() || 'Giao dịch';
    const rawText = (tx.rawText || note).trim();
    const confidence =
      typeof tx.confidence === 'number' && Number.isFinite(tx.confidence)
        ? Math.max(0, Math.min(1, tx.confidence))
        : 0.9;

    items.push({
      id: `ai_item_${i}_${Date.now()}`,
      type,
      amount,
      walletId: wallet?.id || '',
      toWalletId,
      categoryId,
      member: resolvedMember,
      date: validDateOrToday(tx.date, ctx.today),
      note: note.charAt(0).toUpperCase() + note.slice(1),
      rawText,
      confidence,
    });
  }

  let status: AgentResponsePayload['status'] =
    raw.status === 'needs_clarification' || raw.status === 'no_transactions' || raw.status === 'ready'
      ? raw.status
      : items.length > 0
        ? 'ready'
        : 'no_transactions';

  if (hasIncompleteTransfer && status === 'ready') {
    status = 'needs_clarification';
  }

  const quickReplies = Array.isArray(raw.quickReplies)
    ? raw.quickReplies
        .map((q) => (typeof q === 'string' ? q.trim() : ''))
        .filter(Boolean)
        .slice(0, 4)
    : [];

  const corrections = Array.isArray(raw.corrections)
    ? raw.corrections
        .map((c) => (typeof c === 'string' ? c.trim() : ''))
        .filter(Boolean)
        .slice(0, 5)
    : [];

  let reply = (raw.reply || '').trim();
  if (!reply) {
    if (status === 'ready' && items.length > 0) {
      reply = `Mình đã nhận diện ${items.length} giao dịch. Bạn kiểm tra rồi bấm Ghi nhận nhé!`;
    } else if (status === 'needs_clarification') {
      reply = 'Bạn cho mình thêm thông tin để xác nhận chính xác giao dịch nhé?';
    } else {
      reply = 'Mình chưa thấy giao dịch nào rõ ràng. Bạn thử nhập như "ăn phở 45k tiền mặt" hoặc "đổ xăng 70k MB" nhé.';
    }
  }

  return { status, reply, quickReplies, corrections, items };
}

export async function runTransactionAgent(ctx: AgentRequestContext): Promise<AgentResponsePayload> {
  const today = validDateOrToday(ctx.today, vietnamDate(new Date()));
  const recentMessages = ctx.messages
    .filter((m) => m.text.trim().length > 0)
    .slice(-10);

  const contents: GeminiContent[] = recentMessages.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.text.trim().slice(0, 2000) }],
  }));

  if (contents.length === 0) {
    return {
      status: 'no_transactions',
      reply: 'Bạn hãy nhập nội dung giao dịch để mình hỗ trợ phân tích nhé.',
      quickReplies: [],
      corrections: [],
      items: [],
    };
  }

  const systemInstruction = buildAgentSystemPrompt({
    wallets: ctx.wallets,
    categories: ctx.categories,
    members: ctx.members,
    defaultMember: ctx.defaultMember,
    today,
  });

  const raw = await generateGeminiJson<RawGeminiAgentResponse>({
    systemInstruction,
    contents,
    responseSchema: AGENT_RESPONSE_SCHEMA,
    temperature: 0.1,
    maxOutputTokens: 2048,
    timeoutMs: 20_000,
  });

  return sanitizeAgentResult(raw, {
    wallets: ctx.wallets,
    categories: ctx.categories,
    members: ctx.members,
    defaultMember: ctx.defaultMember,
    today,
  });
}
