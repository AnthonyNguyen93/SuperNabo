import { NextRequest, NextResponse } from 'next/server';
import { WalletType } from '@/types';
import { GeminiError, geminiModel, isGeminiConfigured } from '@/lib/server/geminiClient';
import {
  runTransactionAgent,
  type AgentCategoryContext,
  type AgentChatMessage,
  type AgentMemberContext,
  type AgentWalletContext,
} from '@/lib/server/aiTransactionAgent';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const VALID_WALLET_TYPES = new Set<string>(Object.values(WalletType));

export async function GET() {
  return NextResponse.json(
    {
      success: true,
      configured: isGeminiConfigured(),
      model: geminiModel(),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function POST(request: NextRequest) {
  if (!isGeminiConfigured()) {
    return NextResponse.json(
      {
        success: false,
        code: 'UNCONFIGURED',
        error: 'Chưa cấu hình GEMINI_API_KEY trên máy chủ. Bạn có thể dùng chế độ Nhanh (Offline).',
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, error: 'Dữ liệu gửi lên không hợp lệ.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const rawMessages = Array.isArray(body.messages) ? body.messages : [];
  const messages: AgentChatMessage[] = rawMessages
    .filter(
      (m): m is { role: 'user' | 'assistant'; text: string } =>
        Boolean(m) &&
        typeof m === 'object' &&
        ((m as { role?: unknown }).role === 'user' || (m as { role?: unknown }).role === 'assistant') &&
        typeof (m as { text?: unknown }).text === 'string' &&
        (m as { text: string }).text.trim().length > 0,
    )
    .map((m) => ({ role: m.role, text: m.text.trim().slice(0, 2000) }))
    .slice(-10);

  if (messages.length === 0) {
    return NextResponse.json(
      { success: false, error: 'Vui lòng nhập nội dung giao dịch.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  // Only accept minimal non-sensitive metadata (no balances, no account numbers).
  const wallets: AgentWalletContext[] = (Array.isArray(body.wallets) ? body.wallets : [])
    .filter(
      (w): w is Record<string, unknown> =>
        Boolean(w) &&
        typeof w === 'object' &&
        typeof (w as { id?: unknown }).id === 'string' &&
        typeof (w as { name?: unknown }).name === 'string' &&
        VALID_WALLET_TYPES.has(String((w as { type?: unknown }).type)),
    )
    .slice(0, 50)
    .map((w) => ({
      id: String(w.id).slice(0, 80),
      name: String(w.name).slice(0, 80),
      type: w.type as WalletType,
      owner: typeof w.owner === 'string' ? w.owner.slice(0, 80) : undefined,
    }));

  const categories: AgentCategoryContext[] = (Array.isArray(body.categories) ? body.categories : [])
    .filter(
      (c): c is Record<string, unknown> =>
        Boolean(c) &&
        typeof c === 'object' &&
        typeof (c as { id?: unknown }).id === 'string' &&
        typeof (c as { name?: unknown }).name === 'string' &&
        ((c as { type?: unknown }).type === 'EXPENSE' || (c as { type?: unknown }).type === 'INCOME'),
    )
    .slice(0, 80)
    .map((c) => ({
      id: String(c.id).slice(0, 80),
      name: String(c.name).slice(0, 80),
      type: c.type as 'EXPENSE' | 'INCOME',
    }));

  const members: AgentMemberContext[] = (Array.isArray(body.members) ? body.members : [])
    .filter(
      (m): m is Record<string, unknown> =>
        Boolean(m) &&
        typeof m === 'object' &&
        typeof (m as { id?: unknown }).id === 'string' &&
        typeof (m as { name?: unknown }).name === 'string',
    )
    .slice(0, 20)
    .map((m) => ({
      id: String(m.id).slice(0, 80),
      name: String(m.name).slice(0, 80),
    }));

  const defaultMember =
    typeof body.defaultMember === 'string' && body.defaultMember.trim()
      ? body.defaultMember.trim().slice(0, 80)
      : 'FAMILY';

  const today = typeof body.today === 'string' ? body.today.trim().slice(0, 10) : undefined;

  try {
    const result = await runTransactionAgent({
      messages,
      wallets,
      categories,
      members,
      defaultMember,
      today,
    });
    return NextResponse.json(
      { success: true, ...result },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    if (err instanceof GeminiError) {
      const httpStatus =
        err.code === 'RATE_LIMIT' ? 429 : err.code === 'TIMEOUT' ? 504 : 502;
      return NextResponse.json(
        { success: false, code: err.code, error: err.message },
        { status: httpStatus, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    return NextResponse.json(
      { success: false, code: 'UPSTREAM', error: 'Trợ lý AI đang gặp sự cố tạm thời. Bạn có thể chuyển sang chế độ Nhanh (Offline).' },
      { status: 502, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
