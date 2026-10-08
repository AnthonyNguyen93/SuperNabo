import {isDataSandbox} from '@/lib/utils/cardManagement';
export function validOrigin(origin:string|null,host:string|null,protocol:string) {
  if (!origin || !host) return false;
  try {const url = new URL(origin);return url.origin===origin && url.host===host && url.protocol===protocol;} catch {return false;}
}
export function previewMode() {return isDataSandbox(process.env.VERCEL_ENV,process.env.DATA_SANDBOX);}
