import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

const sourceImage = 'C:\\Users\\Admin\\.gemini\\antigravity-ide\\brain\\6f34a091-9036-4f5c-891a-1b113a66b735\\media__1787138183438.jpg';
const publicDir = path.join(process.cwd(), 'public');
const appDir = path.join(process.cwd(), 'src', 'app');

async function generate() {
  console.log('Generating icons from:', sourceImage);
  
  if (!fs.existsSync(publicDir)) {
    fs.mkdirSync(publicDir, { recursive: true });
  }

  // 1. logo.png (1024x1024 / 512x512 high res)
  await sharp(sourceImage)
    .resize(512, 512, { fit: 'cover' })
    .png({ quality: 100 })
    .toFile(path.join(publicDir, 'logo.png'));
  console.log('✓ public/logo.png');

  // 2. icon.png (512x512)
  await sharp(sourceImage)
    .resize(512, 512, { fit: 'cover' })
    .png({ quality: 100 })
    .toFile(path.join(publicDir, 'icon.png'));
  console.log('✓ public/icon.png');

  // 3. icon-512.png
  await sharp(sourceImage)
    .resize(512, 512, { fit: 'cover' })
    .png({ quality: 100 })
    .toFile(path.join(publicDir, 'icon-512.png'));
  console.log('✓ public/icon-512.png');

  // 4. icon-192.png
  await sharp(sourceImage)
    .resize(192, 192, { fit: 'cover' })
    .png({ quality: 100 })
    .toFile(path.join(publicDir, 'icon-192.png'));
  console.log('✓ public/icon-192.png');

  // 5. apple-touch-icon.png (180x180)
  await sharp(sourceImage)
    .resize(180, 180, { fit: 'cover' })
    .png({ quality: 100 })
    .toFile(path.join(publicDir, 'apple-touch-icon.png'));
  console.log('✓ public/apple-touch-icon.png');

  // 6. favicon.png (48x48) & favicon.ico
  await sharp(sourceImage)
    .resize(48, 48, { fit: 'cover' })
    .png()
    .toFile(path.join(publicDir, 'favicon.png'));
  
  await sharp(sourceImage)
    .resize(32, 32, { fit: 'cover' })
    .png()
    .toFile(path.join(publicDir, 'favicon.ico'));
  console.log('✓ public/favicon.ico');

  // Also copy to src/app for Next.js App Router static metadata icons
  try {
    await sharp(sourceImage)
      .resize(180, 180, { fit: 'cover' })
      .png()
      .toFile(path.join(appDir, 'apple-icon.png'));
    await sharp(sourceImage)
      .resize(32, 32, { fit: 'cover' })
      .png()
      .toFile(path.join(appDir, 'icon.png'));
    console.log('✓ src/app/apple-icon.png & icon.png');
  } catch (e) {
    console.error(e);
  }

  console.log('All icons generated successfully!');
}

generate().catch(console.error);
