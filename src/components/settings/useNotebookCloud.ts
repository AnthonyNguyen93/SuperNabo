'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {useFinanceStore} from '@/store/useFinanceStore';
import {cardProfileKey} from '@/lib/utils/cardIntake';
import {mergeLegacyQuotes,readNotebook} from '@/lib/utils/phoneNotebook';
import {ResourceCache,ResourceData,ResourceKind,emptyResource,reconcileSnapshot,readSnapshot,sameData,validateResource} from '@/lib/utils/notebookSync';
import {matchesStoredFamily, PREVIEW_FAMILY_ID} from '@/lib/utils/familyStorage';
import {previewCardProfiles} from '@/lib/constants/previewCardProfiles';
const sandbox = process.env.NEXT_PUBLIC_DATA_SANDBOX === 'true';
export type SyncStatus = 'loading'|'syncing'|'synced'|'pending'|'conflict'|'locked';
interface WorkingCopy {key:string;raw:string|null;cache:ResourceCache}
export function useNotebookCloud(kind:ResourceKind, enabled = true) {
  const actualFamily = useFinanceStore(s=>s.familySyncCode);
  const family = sandbox ? PREVIEW_FAMILY_ID : actualFamily;
  const [data,setData] = useState<ResourceData>(()=>emptyResource(kind));
  const [ready,setReady] = useState(false), [status,setStatus] = useState<SyncStatus>('loading');
  const [message,setMessage] = useState('');
  const working = useRef<WorkingCopy|null>(null), busy = useRef<number|null>(null), epoch = useRef(0);
  const paused = useRef(false);
  const endpoint = `/api/notebook/${kind}${sandbox ? '?family=' + PREVIEW_FAMILY_ID : ''}`;
  const storeCopy = useCallback((cache:ResourceCache) => {
    const current = working.current;
    if (!current) throw Error('Not ready');
    if (localStorage.getItem(current.key) !== current.raw) throw Error('Other tab changed local copy');
    const raw = JSON.stringify(cache);
    localStorage.setItem(current.key,raw);
    working.current = {...current,raw,cache};setData(cache.data);
  },[]);
  const synchronize = useCallback(async()=>{
    if (busy.current===epoch.current || paused.current || !working.current) return;
    const generation = epoch.current;busy.current = generation;
    const active = () => generation === epoch.current;
    try {
      // Bản trên thiết bị không có sửa chưa gửi và đã có revision cloud:
      // poll kèm revision để server trả gọn vài byte khi không có gì mới.
      // Có sửa chưa gửi thì phải đọc đủ bản cloud để ghép nên không gửi rev.
      const requested = working.current;
      const clean = sameData(requested.cache.data,requested.cache.base.data);
      const baseRevision = working.current?.cache.base.revision ?? 0;
      const pollEndpoint = clean && baseRevision > 0
        ? `${endpoint}${endpoint.includes('?') ? '&' : '?'}rev=${baseRevision}` : endpoint;
      const response = await fetch(pollEndpoint,{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(10000)});
      if (!active()) return;
      if (response.status===401) {window.dispatchEvent(new Event('supernabo:session-expired'));return;}
      if (!response.ok) throw Error('Cloud unavailable');
      const payload = await response.json();if (!active()) return;
      if (payload && payload.unchanged === true) {
        // A local edit can land while a clean revision poll is in flight.
        if (working.current !== requested) {
          if (!paused.current) {
            setStatus('pending');
            setMessage('Đã lưu trên thiết bị, đang chờ đồng bộ.');
            queueMicrotask(() => void synchronize());
          }
        } else if (!paused.current) {setStatus('synced');setMessage('Đã đồng bộ.');}
        return;
      }
      const remote = readSnapshot(kind,payload);if (!active()) return;
      if (paused.current) return; // Do not replace an open form's source/base beneath its draft.
      const current = working.current!;
      const merged = reconcileSnapshot(kind,current.cache,remote,sandbox);
      if (merged.conflicts.length) {setStatus('conflict');setMessage('Hai thiết bị đã sửa cùng một mục. Giữ cả hai bản; xuất bản thiết bị trước khi chọn lấy bản cloud.');return;}
      const next:ResourceCache = {version:1,base:remote,data:validateResource(kind,merged.data)};
      storeCopy(next);
      if (sameData(next.data,remote.data)) {setStatus('synced');setMessage('Đã đồng bộ.');return;}
      setStatus('syncing');setMessage('Đang gửi bản trên thiết bị lên cloud…');
      const saved = await fetch(endpoint,{method:'PUT',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:remote.revision,data:next.data}),signal:AbortSignal.timeout(10000)});
      if (!active()) return;
      if (saved.status===401) {window.dispatchEvent(new Event('supernabo:session-expired'));return;}
      if (saved.status===409) {setStatus('pending');setMessage('Thiết bị khác vừa cập nhật. Sẽ đọc lại và ghép các mục không xung đột.');return;}
      if (!saved.ok) throw Error('Cloud unavailable');
      const acknowledged = readSnapshot(kind,await saved.json());if (!active()) return;
      // Edits made while this request was in flight remain pending, not discarded.
      const latest = working.current!;
      storeCopy({version:1,base:acknowledged,data:latest.cache.data});
      const dirty = !sameData(latest.cache.data,acknowledged.data);
      setStatus(dirty?'pending':'synced');setMessage(dirty?'Bản mới đã lưu trên thiết bị, đang chờ đồng bộ.':'Đã đồng bộ.');
    } catch {
      if (active()) {setStatus('pending');setMessage('Chưa đồng bộ được. Bản trên thiết bị vẫn giữ nguyên; có thể xuất JSON và thử lại.');}
    } finally {if (busy.current===generation) busy.current=null;}
  },[endpoint,kind,storeCopy]);
  const pause = useCallback((value:boolean)=>{paused.current=value;if (!value) void synchronize();},[synchronize]);
  useEffect(()=>{
    epoch.current++;const generation = epoch.current;working.current=null;setReady(false);setStatus('loading');setMessage('');setData(emptyResource(kind));
    const prefix = `${sandbox?'nabo-preview':'nabo'}-cloud-${kind}-v1:`;
    const key = prefix + encodeURIComponent(family);
    if (!enabled) return;
    async function initialize() {
      try {
        const raw = localStorage.getItem(key);
        let saved = raw;
        if (saved === null && !sandbox) {
          // Copy the old scoped cache, including its revision and unsynced edits.
          for (const legacyKey of Object.keys(localStorage)) {
            if (!legacyKey.startsWith(prefix) || legacyKey === key) continue;
            const scope = legacyKey.slice(prefix.length);
            if (/^[\w-]{1,100}$/.test(scope) && await matchesStoredFamily(scope, family)) {
              saved = localStorage.getItem(legacyKey);
              break;
            }
          }
        }
        let cache:ResourceCache;
        if (saved !== null) {
          const value = JSON.parse(saved);
          if (value.version!==1) throw Error();
          cache = {version:1,base:readSnapshot(kind,value.base),data:validateResource(kind,value.data)};
        } else {
          let local = emptyResource(kind);
          // Legacy data has no family scope. Assign its owner once; never copy it to another family.
          const ownerKey = `${sandbox?'nabo-preview':'nabo'}-notes-legacy-owner:${kind}`;
          const owner = localStorage.getItem(ownerKey);
          if (!owner || await matchesStoredFamily(owner, family)) {
            if (generation !== epoch.current) return;
            localStorage.setItem(ownerKey,family);
            if (kind==='notebook') local = mergeLegacyQuotes(readNotebook(localStorage.getItem(sandbox?'nabo-preview-phone-notebook-v1':'nabo-phone-notebook-v1')),localStorage.getItem(sandbox?'nabo-preview-prices-v1':'nabo-prices-v1'));
            else {
              const old = localStorage.getItem(cardProfileKey(sandbox));
              if (old!==null) local = validateResource(kind,JSON.parse(old));
              else if (sandbox) {
                local = previewCardProfiles;
                // This optional fixture isn't a saved copy. An absent/unreachable or invalid
                // file must not lock an otherwise healthy preview's cloud profile list.
                if (process.env.NEXT_PUBLIC_HAS_PREVIEW_CARDS === 'true') {
                  try {
                    const response = await fetch('/preview-card-intake.json',{cache:'no-store'});
                    if (response.ok) local = validateResource(kind,await response.json());
                  } catch { /* Keep the illustrative profiles and load sandbox API data. */ }
                }
              }
            }
          }
          cache = {version:1,base:{revision:0,data:emptyResource(kind)},data:validateResource(kind,local)};
        }
        if (generation !== epoch.current) return;
        working.current={key,raw,cache};storeCopy(cache);setReady(true);void synchronize();
      } catch {if (generation === epoch.current) {setStatus('locked');setMessage('Không đọc được bản đã lưu. Đã khóa ghi để giữ nguyên dữ liệu cũ.');}}
    }
    void initialize();
    // Poll 60 giây/lần khi đang hiện trên màn hình (server trả gọn vài
    // byte nếu revision không đổi); quay lại app vẫn đồng bộ ngay qua wake.
    const interval = window.setInterval(()=>{if (document.visibilityState==='visible') void synchronize();},60000);
    const wake = () => {void synchronize();};
    const visible = () => {if (document.visibilityState==='visible') wake();};
    document.addEventListener('visibilitychange',visible);
    window.addEventListener('pageshow',wake);
    window.addEventListener('focus',wake);window.addEventListener('online',wake);
    return ()=>{epoch.current++;window.clearInterval(interval);document.removeEventListener('visibilitychange',visible);window.removeEventListener('pageshow',wake);window.removeEventListener('focus',wake);window.removeEventListener('online',wake);};
  },[enabled,family,kind,storeCopy,synchronize]);
  function persist(next:ResourceData) {
    if (!ready || !working.current || status==='conflict') return false;
    try {
      storeCopy({...working.current.cache,data:validateResource(kind,next)});
      setStatus('pending');setMessage('Đã lưu trên thiết bị, đang chờ đồng bộ.');void synchronize();return true;
    } catch {setMessage('Chưa lưu được. Có thể tab khác vừa thay đổi bản lưu; xuất JSON bản này và tải lại.');return false;}
  }
  function stageRestore(next:ResourceData, notice = 'Đã khôi phục dữ liệu cũ trên thiết bị, đang chờ đồng bộ.') {
    const previous = working.current;
    if (!ready || !previous || status==='conflict') throw Error('Dữ liệu cũ chưa sẵn sàng để khôi phục.');
    const data = validateResource(kind,next);
    localStorage.setItem(previous.key+':backup:'+Date.now(),JSON.stringify(previous.cache));
    storeCopy({...previous.cache,data});
    return {
      rollback: () => storeCopy(previous.cache),
      commit: () => {
        setStatus('pending');setMessage(notice);
        void synchronize();
      },
    };
  }
  async function takeCloud() {
    const generation = epoch.current;
    if (!window.confirm('Đã xuất JSON bản thiết bị chưa? Lấy bản cloud sẽ thay bản đang xem; bản thiết bị được giữ thêm trong sao lưu cục bộ.')) return;
    try {
      const response = await fetch(endpoint,{cache:'no-store',credentials:'same-origin'});
      if (generation!==epoch.current) return;
      if (response.status===401) {window.dispatchEvent(new Event('supernabo:session-expired'));return;}
      if (!response.ok) throw Error();const remote = readSnapshot(kind,await response.json());
      if (generation!==epoch.current) return;
      const current = working.current!;
      localStorage.setItem(current.key+':backup:'+Date.now(),JSON.stringify(current.cache));
      storeCopy({version:1,base:remote,data:remote.data});setStatus('synced');setMessage('Đã lấy bản cloud; bản trước được giữ trong sao lưu thiết bị.');
    } catch {setMessage('Chưa lấy được cloud; không thay đổi bản thiết bị.');}
  }
  return {data,persist,stageRestore,pause,loaded:ready,ready:ready&&status!=='conflict',status,message,retry:synchronize,takeCloud,sandbox,family};
}

