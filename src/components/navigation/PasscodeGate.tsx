'use client';

import { FormEvent, ReactNode, useEffect, useState } from 'react';
import { useFinanceStore } from '@/store/useFinanceStore';
import { matchesStoredFamily } from '@/lib/utils/familyStorage';

export function PasscodeGate({ children }: { children: (openAccess: boolean) => ReactNode }) {
  const [ready, setReady] = useState(false);
  const [pinRequired, setPinRequired] = useState(false);
  const [pending, setPending] = useState(true);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  async function check(passcode?: string) {
    setPending(true);
    setError('');
    try {
      const response = await fetch('/api/auth/session', {
        cache: 'no-store',
        ...(passcode !== undefined ? {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: passcode }),
        } : {}),
      });
      const data = await response.json();
      if (response.ok) setPinRequired(!data.openAccess && process.env.NEXT_PUBLIC_DATA_SANDBOX !== 'true');
      else if (passcode === undefined) setPinRequired(response.status === 401);
      if (response.ok && typeof data.familyId === 'string') {
        const current = useFinanceStore.getState().familySyncCode;
        if (process.env.NEXT_PUBLIC_DATA_SANDBOX !== 'true' && current && !await matchesStoredFamily(current, data.familyId)) {
          setError('Mã gia đình trên thiết bị khác cấu hình máy chủ. Hãy kiểm tra APP_FAMILY_CODE để mở đúng dữ liệu.');
          return;
        }
        useFinanceStore.setState({ familySyncCode: data.familyId });
        setReady(true);
      } else if (passcode !== undefined || response.status !== 401) {
        setError(data.error || 'Không thể mở khóa.');
      }
    } catch { setError('Không kết nối được máy chủ để mở khóa.'); }
    finally {
      setPending(false);
      if (passcode !== undefined) setPin('');
    }
  }

  useEffect(() => { void check(); }, []);
  useEffect(() => {
    const lock = () => { setReady(false); setError(pinRequired ? 'Phiên đã hết hạn. Vui lòng nhập lại mã PIN.' : 'Không thể kết nối với sổ gia đình.'); };
    const manualLock = () => { setReady(false); setError('Ứng dụng đã khóa.'); };
    window.addEventListener('supernabo:session-expired', lock);
    window.addEventListener('supernabo:session-locked', manualLock);
    return () => {
      window.removeEventListener('supernabo:session-expired', lock);
      window.removeEventListener('supernabo:session-locked', manualLock);
    };
  }, [pinRequired]);

  if (ready) return children(!pinRequired);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!pending && /^\d{4,6}$/.test(pin)) void check(pin);
  };

  return <main className="min-h-dvh grid place-items-center bg-slate-950 p-4 text-white">
    <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-3xl bg-slate-900 p-6">
      <img src="/logo.svg?v=neon2" alt="SuperNaBo glass neon piggy bank logo" className="h-14 w-14 rounded-xl object-cover" />
      <h1 className="text-2xl font-bold">SuperNaBo</h1>
      {pinRequired && <label className="block space-y-2">
        <span>Mã PIN</span>
        <input type="password" inputMode="numeric" autoComplete="current-password" required pattern="[0-9]{4,6}"
          maxLength={6} value={pin} onChange={event => setPin(event.target.value.replace(/\D/g, ''))}
          className="block w-full rounded-xl bg-slate-800 p-3" />
      </label>}
      {error && <p role="alert" className="text-rose-300">{error}</p>}
      {pending ? <p role="status">Đang kiểm tra…</p> : pinRequired ?
        <button className="w-full rounded-xl bg-primary-600 p-3 font-bold">Mở khóa</button> :
        <button type="button" onClick={() => void check()} className="w-full rounded-xl bg-primary-600 p-3 font-bold">Thử lại</button>}
    </form>
  </main>;
}
