const { randomBytes, scryptSync } = require('node:crypto');
const { readFileSync } = require('node:fs');
const pin = readFileSync(0, 'utf8').trim();
if (!/^\d{4,6}$/.test(pin)) {
  console.error('Nhập PIN 4–6 chữ số qua stdin.');
  process.exit(1);
}
const salt = randomBytes(16);
console.log(salt.toString('hex') + ':' + scryptSync(pin, salt, 32).toString('hex'));
