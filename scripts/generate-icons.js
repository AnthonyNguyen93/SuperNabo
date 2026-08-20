const sharp = require('sharp');
const path = require('path');
const fs = require('fs');

const sourceImage = 'C:\\Users\\ADMIN\\.gemini\\antigravity-ide\\brain\\442e3cec-673c-4ebb-82a8-fafd7237a590\\.user_uploaded\\media_1787193139589.jpg';
const publicDir = path.join(__dirname, '..', 'public');
const appDir = path.join(__dirname, '..', 'src', 'app');

async function generateIcons() {
  console.log('Generating crisp icons and logos from source...');

  if (!fs.existsSync(sourceImage)) {
    console.error('Source image not found:', sourceImage);
    process.exit(1);
  }

  // 1. public/logo.png (512x512)
  await sharp(sourceImage)
    .resize(512, 512, { fit: 'cover' })
    .png({ quality: 100, compressionLevel: 9 })
    .toFile(path.join(publicDir, 'logo.png'));
  console.log('Generated public/logo.png');

  // 2. public/icon.png (512x512)
  await sharp(sourceImage)
    .resize(512, 512, { fit: 'cover' })
    .png({ quality: 100, compressionLevel: 9 })
    .toFile(path.join(publicDir, 'icon.png'));
  console.log('Generated public/icon.png');

  // 3. public/icon-512.png (512x512)
  await sharp(sourceImage)
    .resize(512, 512, { fit: 'cover' })
    .png({ quality: 100, compressionLevel: 9 })
    .toFile(path.join(publicDir, 'icon-512.png'));
  console.log('Generated public/icon-512.png');

  // 4. public/icon-192.png (192x192)
  await sharp(sourceImage)
    .resize(192, 192, { fit: 'cover' })
    .png({ quality: 100, compressionLevel: 9 })
    .toFile(path.join(publicDir, 'icon-192.png'));
  console.log('Generated public/icon-192.png');

  // 5. public/apple-touch-icon.png (180x180)
  await sharp(sourceImage)
    .resize(180, 180, { fit: 'cover' })
    .png({ quality: 100, compressionLevel: 9 })
    .toFile(path.join(publicDir, 'apple-touch-icon.png'));
  console.log('Generated public/apple-touch-icon.png');

  // 6. public/favicon.png (64x64)
  await sharp(sourceImage)
    .resize(64, 64, { fit: 'cover' })
    .png({ quality: 100 })
    .toFile(path.join(publicDir, 'favicon.png'));
  console.log('Generated public/favicon.png');

  // 7. public/favicon.ico (as PNG 32x32 for modern browsers)
  await sharp(sourceImage)
    .resize(32, 32, { fit: 'cover' })
    .png({ quality: 100 })
    .toFile(path.join(publicDir, 'favicon.ico'));
  console.log('Generated public/favicon.ico');

  // 8. src/app/apple-icon.png (180x180)
  await sharp(sourceImage)
    .resize(180, 180, { fit: 'cover' })
    .png({ quality: 100, compressionLevel: 9 })
    .toFile(path.join(appDir, 'apple-icon.png'));
  console.log('Generated src/app/apple-icon.png');

  // 9. src/app/icon.png (512x512)
  await sharp(sourceImage)
    .resize(512, 512, { fit: 'cover' })
    .png({ quality: 100, compressionLevel: 9 })
    .toFile(path.join(appDir, 'icon.png'));
  console.log('Generated src/app/icon.png');

  console.log('All icons generated successfully!');
}

generateIcons().catch((err) => {
  console.error('Error generating icons:', err);
  process.exit(1);
});
