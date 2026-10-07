import {ResourceKind,ResourceSnapshot,ResourceData,emptyResource,readSnapshot,sameData} from '@/lib/utils/notebookSync';
import {previewMode} from '@/lib/server/notebookAuth';

// A separate namespace: never read/write familyfin_<family> (financial ledger).
export const resourceKey = (family:string,kind:ResourceKind) => `nabo_notes_v1:${family}:${kind}`;
const previewState = globalThis as typeof globalThis & {notebookPreview?:Map<string,string>; notebookAttempts?:Map<string,{count:number;until:number}>};
const sandboxRows = () => previewState.notebookPreview ||= new Map();
export async function redisCommand(args:(string|number)[]): Promise<unknown> {
  if (previewMode()) throw Error('Preview must not contact Redis');
  const env = process.env;
  const url = env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL || env.STORAGE_KV_REST_API_URL || env.STORAGE_REST_API_URL || env.STORAGE_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN || env.STORAGE_KV_REST_API_TOKEN || env.STORAGE_REST_API_TOKEN || env.STORAGE_TOKEN;
  if (!url?.startsWith('https://') || !token) throw Error('Persistent storage unavailable');
  const response = await fetch(url,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify(args),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
  if (!response.ok) throw Error('Persistent storage unavailable');
  const result = await response.json();
  if (!result || result.error || !Object.hasOwn(result,'result')) throw Error('Persistent storage unavailable');
  return result.result;
}
async function readRaw(key:string) {
  const value = previewMode() ? sandboxRows().get(key) ?? null : await redisCommand(['GET',key]);
  if (value !== null && typeof value !== 'string') throw Error('Invalid stored data');
  return value as string|null;
}
export async function getResource(family:string,kind:ResourceKind) {
  const raw = await readRaw(resourceKey(family,kind));
  return raw === null ? {revision:0,data:emptyResource(kind)} : readSnapshot(kind,JSON.parse(raw));
}
export class RevisionConflict extends Error {}
export async function putResource(family:string,kind:ResourceKind,revision:number,data:ResourceData):Promise<ResourceSnapshot> {
  const key = resourceKey(family,kind), raw = await readRaw(key);
  const current = raw === null ? {revision:0,data:emptyResource(kind)} : readSnapshot(kind,JSON.parse(raw));
  // Retrying an acknowledged-or-unknown PUT is harmless; no duplicate records.
  if (sameData(current.data,data)) return current;
  if (current.revision !== revision) throw new RevisionConflict();
  const next = {revision:revision+1,data};
  const encoded = JSON.stringify(next);
  if (previewMode()) {
    if ((sandboxRows().get(key) ?? null) !== raw) throw new RevisionConflict();
    sandboxRows().set(key,encoded);
  } else {
    const applied = await redisCommand(['EVAL',"local old=redis.call('GET',KEYS[1]); if (old or '')~=ARGV[1] then return 0 end; redis.call('SET',KEYS[1],ARGV[2]); return 1",1,key,raw ?? '',encoded]);
    if (applied !== 1) throw new RevisionConflict();
  }
  return next; // Only acknowledge after durable Redis SET completed.
}
export async function allowLogin(family:string) {
  if (previewMode()) {
    const attempts = previewState.notebookAttempts ||= new Map();
    const previous = attempts.get(family), now = Date.now();
    const next = previous && previous.until > now ? {...previous,count:previous.count+1} : {count:1,until:now+900000};
    attempts.set(family,next);return next.count <= 10;
  }
  const count = await redisCommand(['EVAL',"local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],900) end; return n",1,`nabo_notes_login_v1:${family}`]);
  return typeof count === 'number' && count <= 10;
}

