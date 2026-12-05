// Run locally; the output contains secrets. Never commit or paste it into chat.
const fs = require('node:fs');
const path = require('node:path');
const webPush = require('web-push');
const destination = process.argv[2];
if (!destination || !path.isAbsolute(destination) || !destination.endsWith('.env.local')) {
  throw Error('Provide an absolute output path ending in .env.local');
}
const keys = webPush.generateVAPIDKeys();
fs.writeFileSync(destination, [
  `VAPID_PUBLIC_KEY=${keys.publicKey}`,
  `VAPID_PRIVATE_KEY=${keys.privateKey}`,
  'VAPID_SUBJECT=mailto:anthonynguyen93@users.noreply.github.com',
  'CARD_REMINDERS_ENABLED=false',
  'CARD_REMINDER_FAMILY_CODE=<same value as APP_FAMILY_CODE>',
  '',
].join('\n'), {flag: 'wx', mode: 0o600});
console.log('Created local-only push configuration. Import it into Vercel Production yourself; do not share it.');
