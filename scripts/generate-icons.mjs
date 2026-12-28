import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

const logoSvgPath = path.join(process.cwd(), 'public', 'logo.svg');
const publicDir = path.join(process.cwd(), 'public');
const appDir = path.join(process.cwd(), 'src', 'app');
const iconPngDataPath = path.join(process.cwd(), 'src', 'lib', 'server', 'iconPngData.ts');

function extractEmbeddedRaster(svgPath) {
  const svg = fs.readFileSync(svgPath, 'utf8');
  const match = svg.match(/href="data:image\/(?:webp|png|jpeg);base64,([A-Za-z0-9+/=]+)"/);
  if (!match) {
    throw new Error(`No embedded raster data URI found in ${svgPath}`);
  }
  return Buffer.from(match[1], 'base64');
}

function wrapPngInIco(pngBuffer, size) {
  const header = Buffer.alloc(22);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(1, 4); // count: 1 image
  header.writeUInt8(size >= 256 ? 0 : size, 6); // width
  header.writeUInt8(size >= 256 ? 0 : size, 7); // height
  header.writeUInt8(0, 8); // color palette
  header.writeUInt8(0, 9); // reserved
  header.writeUInt16LE(1, 10); // color planes
  header.writeUInt16LE(32, 12); // bits per pixel
  header.writeUInt32LE(pngBuffer.length, 14); // image size in bytes
  header.writeUInt32LE(22, 18); // offset of image data
  return Buffer.concat([header, pngBuffer]);
}

function formatBase64Lines(base64, width = 100) {
  const lines = [];
  for (let i = 0; i < base64.length; i += width) {
    lines.push(`  '${base64.slice(i, i + width)}'${i + width < base64.length ? ' +' : ','}`);
  }
  return lines.join('\n');
}

async function generate() {
  console.log('Extracting embedded raster from:', logoSvgPath);
  const sourceBuffer = extractEmbeddedRaster(logoSvgPath);

  if (!fs.existsSync(publicDir)) {
    fs.mkdirSync(publicDir, { recursive: true });
  }

  // 1. 512x512 icons
  const png512 = await sharp(sourceBuffer)
    .resize(512, 512, { fit: 'cover' })
    .png({ compressionLevel: 9 })
    .toBuffer();
  fs.writeFileSync(path.join(publicDir, 'logo.png'), png512);
  fs.writeFileSync(path.join(publicDir, 'icon.png'), png512);
  fs.writeFileSync(path.join(publicDir, 'icon-512.png'), png512);
  console.log('✓ public/logo.png, icon.png, icon-512.png');

  // 2. 192x192 icon (PNG)
  const png192 = await sharp(sourceBuffer)
    .resize(192, 192, { fit: 'cover' })
    .png({ compressionLevel: 9 })
    .toBuffer();
  fs.writeFileSync(path.join(publicDir, 'icon-192.png'), png192);
  console.log('✓ public/icon-192.png');

  // 3. 180x180 apple-touch-icon (flattened opaque background for iOS home screen)
  const png180 = await sharp(sourceBuffer)
    .resize(180, 180, { fit: 'cover' })
    .flatten({ background: '#0b1021' })
    .png({ compressionLevel: 9 })
    .toBuffer();
  fs.writeFileSync(path.join(publicDir, 'apple-touch-icon.png'), png180);
  console.log('✓ public/apple-touch-icon.png');

  // 4. favicon.png (48x48) & favicon.ico (valid ICO wrapper around 32x32 PNG)
  const png48 = await sharp(sourceBuffer)
    .resize(48, 48, { fit: 'cover' })
    .png({ compressionLevel: 9 })
    .toBuffer();
  fs.writeFileSync(path.join(publicDir, 'favicon.png'), png48);

  const png32 = await sharp(sourceBuffer)
    .resize(32, 32, { fit: 'cover' })
    .png({ compressionLevel: 9 })
    .toBuffer();
  fs.writeFileSync(path.join(publicDir, 'favicon.ico'), wrapPngInIco(png32, 32));
  console.log('✓ public/favicon.png, public/favicon.ico');

  // 5. Next.js App Router static icons
  fs.writeFileSync(path.join(appDir, 'apple-icon.png'), png180);
  fs.writeFileSync(path.join(appDir, 'icon.png'), png192);
  console.log('✓ src/app/apple-icon.png, src/app/icon.png');

  // 6. Regenerate src/lib/server/iconPngData.ts (quantized palette PNGs for small payload)
  const data180 = await sharp(sourceBuffer)
    .resize(180, 180, { fit: 'cover' })
    .flatten({ background: '#0b1021' })
    .png({ palette: true, colours: 256, compressionLevel: 9 })
    .toBuffer();
  const data192 = await sharp(sourceBuffer)
    .resize(192, 192, { fit: 'cover' })
    .flatten({ background: '#0b1021' })
    .png({ palette: true, colours: 256, compressionLevel: 9 })
    .toBuffer();

  const tsContent = `/**
 * PNG icon lợn đất kính neon (180/192) nhúng base64.
 * Tạo tự động bằng scripts/generate-icons.mjs từ public/logo.svg.
 * Route /api/icon/[size] giải mã các chuỗi này và trả PNG thật cho
 * iOS home screen, manifest và push notification.
 */
export const ICON_PNG_BASE64: Record<string, string> = {
  '180':
${formatBase64Lines(data180.toString('base64'))}
  '192':
${formatBase64Lines(data192.toString('base64'))}
};
`;
  fs.writeFileSync(iconPngDataPath, tsContent);
  console.log('✓ src/lib/server/iconPngData.ts');

  console.log('All icons generated successfully from public/logo.svg!');
}

generate().catch((err) => {
  console.error(err);
  process.exit(1);
});
