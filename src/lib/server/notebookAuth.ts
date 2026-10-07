import {createHmac,scryptSync,timingSafeEqual} from 'node:crypto';
import {isDataSandbox} from '@/lib/utils/cardManagement';
export interface AccessConfig {family:string; salt:string; passwordHash:string; secret:string}
export const SESSION_SECONDS = 30*86400;
export function validOrigin(origin:string|null,host:string|null,protocol:string) {
  if (!origin || !host) return false;
  try {const url = new URL(origin);return url.origin===origin && url.host===host && url.protocol===protocol;} catch {return false;}
}
export function previewMode() {return isDataSandbox(process.env.VERCEL_ENV,process.env.DATA_SANDBOX);}
export function accessConfig(): AccessConfig {
  if (previewMode()) return {family:'PREVIEW-NOTEBOOK',salt:'ab'.repeat(16),passwordHash:scryptSync('preview-only', 'ab'.repeat(16),64).toString('hex'),secret:'cd'.repeat(32)};
  const config = JSON.parse(process.env.NOTEBOOK_ACCESS_CONFIG || 'null') as AccessConfig;
  if (!config || !/^[\w-]{1,100}$/.test(config.family) || !/^[a-f0-9]{32}$/.test(config.salt) || !/^[a-f0-9]{128}$/.test(config.passwordHash) || !/^[a-f0-9]{64}$/.test(config.secret)) throw Error('Access not configured');
  return config;
}
export function verifyPassword(password:string,config:AccessConfig) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) return false;
  return timingSafeEqual(scryptSync(password,config.salt,64),Buffer.from(config.passwordHash,'hex'));
}
const signature = (value:string,config:AccessConfig) => createHmac('sha256',config.secret).update(config.passwordHash+':'+value).digest('hex');
export function signSession(config:AccessConfig,now = Math.floor(Date.now()/1000)) {
  const payload = Buffer.from(JSON.stringify({family:config.family,expires:now+SESSION_SECONDS})).toString('base64url');
  return payload+'.'+signature(payload,config);
}
export function verifySession(cookie:string|undefined,config:AccessConfig,family:string,now = Math.floor(Date.now()/1000)) {
  if (!cookie || cookie.length > 600) return false;
  const [payload,mac,...extra] = cookie.split('.');
  if (extra.length || !mac || !/^[a-f0-9]{64}$/.test(mac)) return false;
  if (!timingSafeEqual(Buffer.from(mac,'hex'),Buffer.from(signature(payload,config),'hex'))) return false;
  try {
    const value = JSON.parse(Buffer.from(payload,'base64url').toString());
    return value.family === family && family === config.family && Number.isSafeInteger(value.expires) && value.expires > now && value.expires <= now+SESSION_SECONDS;
  } catch {return false;}
}

