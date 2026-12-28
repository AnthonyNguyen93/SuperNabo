import { ICON_PNG_BASE64 } from '@/lib/server/iconPngData';

/**
 * Trả PNG icon lợn đất kính neon cho iOS home screen (apple-touch-icon),
 * manifest và push notification. PNG được nhúng base64 trong iconPngData.ts
 * vì đường push GitHub hiện tại chỉ nhận file text, không thay trực tiếp
 * được các file PNG cũ trong public/.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-static';
export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(ICON_PNG_BASE64).map((size) => ({ size }));
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ size: string }> },
) {
  const { size } = await params;
  const base64 = ICON_PNG_BASE64[size];
  if (!base64) return new Response('Not found', { status: 404 });
  const png = Buffer.from(base64, 'base64');
  return new Response(new Uint8Array(png), {
    headers: {
      'Content-Type': 'image/png',
      'Content-Length': String(png.length),
      'Cache-Control': 'public, max-age=3600, must-revalidate',
    },
  });
}
