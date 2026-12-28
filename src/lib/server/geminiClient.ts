// Shared server-side Gemini REST client for SuperNabo AI features.
// Uses native fetch with x-goog-api-key header (never in URL query string)
// and Structured Output (application/json).

export interface GeminiPart {
  text: string;
}

export interface GeminiContent {
  role: 'user' | 'model';
  parts: GeminiPart[];
}

export type GeminiErrorCode =
  | 'UNCONFIGURED'
  | 'AUTH'
  | 'RATE_LIMIT'
  | 'TIMEOUT'
  | 'UPSTREAM'
  | 'PARSE';

export class GeminiError extends Error {
  readonly code: GeminiErrorCode;
  readonly httpStatus?: number;

  constructor(code: GeminiErrorCode, message: string, httpStatus?: number) {
    super(message);
    this.name = 'GeminiError';
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
export const FALLBACK_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-helium',
  'gemini-3.6-flash',
];
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

export function normalizeModelName(raw: string): string {
  return raw.trim().replace(/^models\//i, '');
}

export function geminiApiKey(): string {
  return process.env.GEMINI_API_KEY?.trim() || '';
}

export function geminiModel(): string {
  return normalizeModelName(process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL) || DEFAULT_GEMINI_MODEL;
}

export function isGeminiConfigured(): boolean {
  return geminiApiKey().length > 0;
}

export interface GenerateGeminiJsonOptions {
  systemInstruction: string;
  contents: GeminiContent[];
  responseSchema?: Record<string, unknown>;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
  model?: string;
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

export async function generateGeminiJson<T>(options: GenerateGeminiJsonOptions): Promise<T> {
  const apiKey = geminiApiKey();
  if (!apiKey) {
    throw new GeminiError('UNCONFIGURED', 'Chưa cấu hình GEMINI_API_KEY trên máy chủ.');
  }

  const preferredModel = normalizeModelName(options.model || geminiModel()) || DEFAULT_GEMINI_MODEL;
  const modelsToTry = [preferredModel, ...FALLBACK_GEMINI_MODELS.filter((m) => m !== preferredModel)];
  const timeoutMs = options.timeoutMs ?? 20_000;

  const body: Record<string, unknown> = {
    systemInstruction: {
      parts: [{ text: options.systemInstruction }],
    },
    contents: options.contents,
    generationConfig: {
      responseMimeType: 'application/json',
      temperature: options.temperature ?? 0.1,
      maxOutputTokens: options.maxOutputTokens ?? 2048,
      ...(options.responseSchema ? { responseSchema: options.responseSchema } : {}),
    },
  };

  let response: Response | undefined;
  let lastErrorDetail = '';

  for (let i = 0; i < modelsToTry.length; i++) {
    const model = modelsToTry[i];
    const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent`;

    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(body),
        cache: 'no-store',
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      const isTimeout = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
      throw new GeminiError(
        isTimeout ? 'TIMEOUT' : 'UPSTREAM',
        isTimeout ? 'Gemini phản hồi quá thời gian chờ.' : 'Không thể kết nối tới Gemini API.',
      );
    }

    if (response.ok) break;

    const errBody = await response.json().catch(() => null) as { error?: { message?: unknown } } | null;
    const rawDetail = typeof errBody?.error?.message === 'string' ? errBody.error.message.trim() : '';
    lastErrorDetail = rawDetail.slice(0, 160);

    if (response.status === 404 && i < modelsToTry.length - 1) {
      continue;
    }
    if (response.status === 401 || response.status === 403) {
      throw new GeminiError('AUTH', 'GEMINI_API_KEY không hợp lệ hoặc chưa được cấp quyền.', response.status);
    }
    if (response.status === 429) {
      throw new GeminiError('RATE_LIMIT', 'Gemini đang bận hoặc chạm giới hạn gọi. Thử lại sau vài giây.', response.status);
    }
    throw new GeminiError(
      'UPSTREAM',
      lastErrorDetail
        ? `Gemini trả về lỗi (${response.status}): ${lastErrorDetail}`
        : `Gemini trả về lỗi (${response.status}).`,
      response.status,
    );
  }

  if (!response || !response.ok) {
    throw new GeminiError(
      'UPSTREAM',
      lastErrorDetail
        ? `Gemini trả về lỗi (${response?.status ?? 502}): ${lastErrorDetail}`
        : `Gemini trả về lỗi (${response?.status ?? 502}).`,
      response?.status,
    );
  }

  let payload: {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
      finishReason?: string;
    }>;
  };
  try {
    payload = await response.json();
  } catch {
    throw new GeminiError('PARSE', 'Không đọc được phản hồi JSON từ Gemini.');
  }

  const text = payload.candidates?.[0]?.content?.parts
    ?.map((part) => part.text || '')
    .join('')
    .trim();

  if (!text) {
    throw new GeminiError('PARSE', 'Gemini không trả về nội dung nào.');
  }

  try {
    return JSON.parse(stripJsonFences(text)) as T;
  } catch {
    throw new GeminiError('PARSE', 'Dữ liệu Gemini trả về không đúng định dạng JSON.');
  }
}
