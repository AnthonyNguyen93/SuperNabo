'use client';

import React, { useState } from 'react';
import { cashbackTagLabel, cashbackTags, creditCapacity, validCashbackRule } from '@/lib/utils/creditInsights';
import { CreditProgressView } from './CreditProgressView';
import { CashbackRule, Wallet } from '@/types';
import { useFinanceStore } from '@/store/useFinanceStore';
import { formatDisplayDate, formatVND } from '@/lib/utils/formatters';
import { remainingStatement } from '@/lib/utils/cardManagement';
import { parseWholeVnd } from '@/lib/utils/vndInput';
import { nextScheduledDueDate, validateStatementDate } from '@/lib/utils/cardReminders';

export function CardManagementPanel({ wallet }: { wallet: Wallet }) {
  const wallets = useFinanceStore(s => s.wallets);
  const updateWallet = useFinanceStore(s => s.updateWallet);
  const updateCreditDetails = useFinanceStore(s => s.updateCreditDetails);
  const [tab, setTab] = useState<'overview' | 'statement' | 'cashback'>('overview');
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const [rules, setRules] = useState(wallet.creditDetails?.cashbackRules || []);
  const details = wallet.creditDetails;
  const capacity = creditCapacity(wallet, wallets);
  const nextDue = nextScheduledDueDate(wallet.dueDay);
  let remaining: number | undefined;
  try { remaining = remainingStatement(details?.statement); } catch { /* Invalid imported metadata is never treated as zero. */ }
  const missing = 'Chưa cập nhật';
  const debitLabel = details?.autoDebitMode ?
    { FULL:'Toàn bộ sao kê', MINIMUM:'Tối thiểu', NONE:'Tắt' }[details.autoDebitMode] : details?.autopayNote;
  const field = 'w-full min-h-11 p-2 rounded-lg border border-slate-300 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white';

  function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    try {
      if (tab === 'overview') {
        const day = (name: string) => {
          const value = String(data.get(name) || '');
          if (!value) return undefined;
          const number = Number(value);
          if (!Number.isInteger(number) || number < 1 || number > 31) throw Error('Ngày phải nằm trong khoảng 1 đến 31.');
          return number;
        };
        const value = String(data.get('limit') || '').trim();
        const limit = value ? parseWholeVnd(value) : undefined;
        if (limit !== undefined && (!Number.isSafeInteger(limit) || limit <= 0)) throw Error('Nhập hạn mức là số nguyên dương.');
        updateWallet(wallet.id, { creditLimit: limit, statementDay: day('statementDay'), dueDay: day('dueDay'),
          creditDetails: {...details, reviewScheduleEnabled: data.get('reviewScheduleEnabled') === 'on'} });
      } else if (tab === 'statement') {
        const statement = {period: String(data.get('period')), dueDate: String(data.get('dueDate')), amount: parseWholeVnd(String(data.get('amount'))), paid: parseWholeVnd(String(data.get('paid')))};
        remainingStatement(statement);
        validateStatementDate(statement);
        updateCreditDetails(wallet.id, {...details, statement, remindersEnabled: data.get('remindersEnabled') === 'on'});
      } else {
        const text = (name: string) => String(data.get(name) ?? '').trim();
        const money = (name: string) => {
          const input = text(name);
          if (!input) return undefined;
          const number = Number(input);
          if (!Number.isSafeInteger(number) || number < 0) throw Error('Số tiền phải là số nguyên dương hoặc 0.');
          return number;
        };
        const sharedLimitGroupId = text('group') || undefined;
        const sharedLimitAmount = money('groupLimit');
        if (Boolean(sharedLimitGroupId) !== Boolean(sharedLimitAmount)) throw Error('Nhập cả mã nhóm và hạn mức chung lớn hơn 0.');
        if (!rules.every(validCashbackRule)) throw Error('Kiểm tra tỷ lệ, trần hoàn, ngưỡng chi tiêu và nhóm chi tiêu của từng quy tắc.');
        updateCreditDetails(wallet.id, {...details, sharedLimitGroupId, sharedLimitAmount,
          autoDebitMode: (text('debitMode') || undefined) as NonNullable<Wallet['creditDetails']>['autoDebitMode'],
          annualFeeWaiverTarget: money('annualTarget'), annualFeeMilestoneDate: text('annualDate') || undefined,
          statementBalance: money('statementBalance'), unbilledBalance: money('unbilledBalance'),
          annualFeeNote: text('annualFeeNote'), cashbackRules: rules, cashbackTerms: String(data.get('terms')).trim(), sharedLimitNote: String(data.get('shared')).trim(), autopayNote: String(data.get('autopay')).trim()});
      }
      setEditing(false); setError('');
    } catch (err) { setError(err instanceof Error ? err.message : 'Dữ liệu không hợp lệ'); }
  }

  return <section className="p-4 border-b border-slate-200 dark:border-slate-700 space-y-3 text-sm">
    <nav aria-label="Thông tin thẻ" className="flex flex-wrap gap-2">
      {([['overview', 'Tổng quan'], ['statement', 'Sao kê & nhắc hạn'], ['cashback', 'Cashback & thể lệ']] as const).map(([id, label]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => {setTab(id); setEditing(false); setError('');}} className={`min-h-11 px-3 py-2 rounded-lg border ${tab === id ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'border-slate-300 dark:border-slate-700'}`}>{label}</button>)}
    </nav>
    {tab === 'overview' && <CreditProgressView wallet={wallet} details/>}
    {tab === 'overview' && !editing && <dl className="grid grid-cols-2 gap-3">
      <dt>Dư nợ theo app</dt><dd className="font-bold">{formatVND(Math.max(0, -wallet.balance))}</dd>
      <dt>Còn phải trả sao kê</dt><dd className="font-bold">{remaining === undefined ? missing : formatVND(remaining)}</dd>
      <dt>Ngày chốt / hạn trả cấu hình</dt><dd>{wallet.statementDay ?? '—'} / {wallet.dueDay ?? '—'}</dd>
      <dt>Hạn mức</dt><dd>{capacity.limit ? formatVND(capacity.limit) : missing}</dd>
      <dt>Hạn mức dùng chung</dt><dd className="break-words">{capacity.group
        ? `${capacity.group} · ${capacity.limit ? formatVND(capacity.limit) : missing}`
        : details?.sharedLimitNote || 'Thẻ dùng hạn mức riêng'}</dd>
      <dt>Trích nợ tự động</dt><dd>{debitLabel || missing}</dd>
    </dl>}
    {tab === 'statement' && !editing && <>
      <dl className="grid grid-cols-2 gap-2"><dt>Kỳ sao kê</dt><dd>{details?.statement?.period || missing}</dd><dt>Dư nợ sao kê</dt><dd>{details?.statement ? formatVND(details.statement.amount) : missing}</dd><dt>Đã trả cho kỳ này</dt><dd>{details?.statement ? formatVND(details.statement.paid) : missing}</dd><dt>Còn phải thanh toán</dt><dd className="font-bold">{remaining === undefined ? missing : formatVND(remaining)}</dd><dt>Hạn trả thực tế</dt><dd>{details?.statement?.dueDate ? formatDisplayDate(details.statement.dueDate) : missing}</dd></dl>
      {nextDue && (Math.max(0, -wallet.balance) > 0 || (remaining ?? 0) > 0) && <p className="text-xs">Hạn dự kiến theo cấu hình {formatDisplayDate(nextDue)}. {details?.reviewScheduleEnabled && 'Đã bật nhắc kiểm tra theo lịch dự kiến.'}</p>}
      <p className="text-xs text-slate-500">{details?.remindersEnabled ? 'Đã chọn nhắc trước 5, 3, 1 ngày và đúng hạn.' : 'Nhắc hạn đang tắt cho thẻ này.'} Lịch gửi cần máy chủ được kích hoạt và thiết bị đăng ký thông báo; bản xem thử không gửi.</p>
    </>}
    {tab === 'cashback' && !editing && <>
      {details?.cashbackTerms && <p className="whitespace-pre-wrap break-words">{details.cashbackTerms}</p>}
      <CreditProgressView wallet={wallet}/>
      {!details?.cashbackRules?.some(validCashbackRule) && <p>Thêm quy tắc theo thể lệ đã xác nhận để theo dõi tiến độ hoàn tiền.</p>}
    </>}
    {!editing && <button type="button" className="min-h-11 px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg" onClick={() => {setRules(details?.cashbackRules || []);setEditing(true);}}>Cập nhật thông tin</button>}
    {editing && <form onSubmit={save} className="space-y-3">
      {tab === 'overview' ? <>
        <label className="block">Hạn mức riêng (đ)<input name="limit" inputMode="numeric" defaultValue={wallet.creditLimit} className={field}/></label>
        <label className="block">Ngày chốt sao kê<input name="statementDay" type="number" min="1" max="31" step="1" defaultValue={wallet.statementDay} className={field}/></label>
        <label className="block">Ngày đến hạn<input name="dueDay" type="number" min="1" max="31" step="1" defaultValue={wallet.dueDay} className={field}/></label>
        <label className="flex items-start gap-2"><input name="reviewScheduleEnabled" type="checkbox" defaultChecked={details?.reviewScheduleEnabled === true}/>
          Nhắc kiểm tra sao kê theo ngày dự kiến, kể cả khi chưa có số tiền phải trả.</label>
      </> : tab === 'statement' ? <>
        <label className="block">Kỳ sao kê<input name="period" type="month" required defaultValue={details?.statement?.period} className={field}/></label>
        <label className="block">Hạn trả thực tế {details?.statement?.dueDate ? <span className="text-xs text-slate-500">({formatDisplayDate(details.statement.dueDate)})</span> : null}<input name="dueDate" type="date" required defaultValue={details?.statement?.dueDate} className={field}/></label>
        <label className="block">Dư nợ sao kê (đ)<input name="amount" inputMode="numeric" required defaultValue={details?.statement?.amount} className={field}/></label>
        <label className="block">Đã trả cho kỳ này (đ)<input name="paid" inputMode="numeric" required defaultValue={details?.statement?.paid ?? 0} className={field}/></label>
        <label className="flex items-start gap-2"><input name="remindersEnabled" type="checkbox" defaultChecked={details?.remindersEnabled === true}/>Nhắc trước 5, 3, 1 ngày và đúng hạn nếu kỳ này còn phải trả.</label>
        <p className="text-xs text-slate-500">Gửi tới các thiết bị đã bật thông báo trong nhóm gia đình. Màn hình khóa không hiện tên thẻ hay số tiền. Khoảng 9–10 giờ sáng Việt Nam; hệ điều hành có thể trì hoãn. Nhập kỳ mới mỗi tháng, cập nhật đã trả để dừng nhắc.</p>
        <p className="text-xs text-slate-500">Chỉ lưu thông tin theo dõi. Không ghi giao dịch trả nợ, không thay đổi số dư. Nếu đã nhập tay khoản trả thẻ và Gmail cũng báo giao dịch đó, hãy đối chiếu số đã trả với ngân hàng để tránh tính trùng.</p>
      </> : <>
        <label className="block">Mã nhóm hạn mức<input name="group" maxLength={100} defaultValue={details?.sharedLimitGroupId} className={field}/></label>
        <label className="block">Hạn mức chung (đ)<input name="groupLimit" type="number" min="1" step="1" defaultValue={details?.sharedLimitAmount} className={field}/></label>
        <label className="block">Chế độ trích nợ<select name="debitMode" className={field} defaultValue={details?.autoDebitMode ?? ''}>
          <option value="">Chưa xác nhận</option><option value="NONE">Tắt</option><option value="MINIMUM">Tối thiểu</option><option value="FULL">Toàn bộ sao kê</option>
        </select></label>
        <label className="block">Dư nợ đã chốt theo ngân hàng (đ)<input name="statementBalance" type="number" min="0" defaultValue={details?.statementBalance} className={field}/></label>
        <label className="block">Dư nợ chưa lên sao kê theo ngân hàng (đ)<input name="unbilledBalance" type="number" min="0" defaultValue={details?.unbilledBalance} className={field}/></label>
        <label className="block">Doanh số miễn phí thường niên (đ)<input name="annualTarget" type="number" min="0" defaultValue={details?.annualFeeWaiverTarget} className={field}/></label>
        <label className="block">Ngày xét miễn phí thường niên {details?.annualFeeMilestoneDate ? <span className="text-xs text-slate-500">({formatDisplayDate(details.annualFeeMilestoneDate)})</span> : null}<input name="annualDate" type="date" defaultValue={details?.annualFeeMilestoneDate} className={field}/></label>
        <label className="block">Thông tin phí thường niên<textarea name="annualFeeNote" defaultValue={details?.annualFeeNote} className={field}/></label>
        {rules.map((rule, index) => <CashbackRuleFields key={index} rule={rule} index={index} field={field}
          onChange={next => setRules(list => list.map((value, at) => at === index ? next : value))}
          onRemove={() => setRules(list => list.filter((_value, at) => at !== index))}/>)}
        <button type="button" disabled={rules.length >= 12}
          onClick={() => setRules([...rules, { rewardUnit: 'VND', capPeriod: 'STATEMENT_CYCLE', minCycleSpend: 0,
            ratePercent: 1, capAmount: 0, applicableTags: ['all'] }])} className="block min-h-11 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2">Thêm quy tắc cashback</button>
        <label className="block">Cashback & thể lệ<textarea name="terms" rows={6} defaultValue={details?.cashbackTerms} className={field}/></label>
        <label className="block">Hạn mức dùng chung<input name="shared" defaultValue={details?.sharedLimitNote} className={field}/></label>
        <label className="block">Trích nợ tự động<input name="autopay" defaultValue={details?.autopayNote} className={field}/></label>
        <p className="text-xs text-slate-500">Ghi rõ tiền mặt hay điểm/xu, tỷ lệ, trần thưởng, điều kiện chi tiêu và chu kỳ. Không dùng cashback dự kiến để thay đổi dư nợ.</p>
      </>}
      {error && <p role="alert" className="text-rose-600">{error}</p>}
      <div className="flex gap-2">
        <button className="min-h-11 px-4 py-2 bg-slate-900 text-white rounded-lg dark:bg-primary-600">Lưu thông tin</button>
        <button type="button" className="min-h-11 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700" onClick={() => setEditing(false)}>Hủy</button>
      </div>
    </form>}
  </section>;
}

function CashbackRuleFields({ rule, index, field, onChange, onRemove }: {
  rule: CashbackRule; index: number; field: string; onChange: (rule: CashbackRule) => void; onRemove: () => void;
}) {
  return <fieldset className="min-w-0 space-y-2 rounded-xl border border-slate-300 dark:border-slate-700 p-3">
    <legend className="font-semibold">Quy tắc cashback {index + 1}</legend>
    <label className="block">Đơn vị hoàn<select value={rule.rewardUnit} className={field}
      onChange={event => onChange({...rule, rewardUnit: event.target.value as CashbackRule['rewardUnit']})}>
      <option value="VND">VND</option><option value="SHOPEE_XU">Shopee Xu</option>
    </select></label>
    <label className="block">Chu kỳ trần hoàn<select value={rule.capPeriod} className={field}
      onChange={event => onChange({...rule, capPeriod: event.target.value as CashbackRule['capPeriod']})}>
      <option value="STATEMENT_CYCLE">Kỳ sao kê</option><option value="CALENDAR_MONTH">Tháng dương lịch</option>
    </select></label>
    <label className="block">Doanh số tối thiểu (đ)<input type="number" min="0" value={rule.minCycleSpend} className={field}
      onChange={event => onChange({...rule,minCycleSpend:Number(event.target.value)})}/></label>
    <label className="block">Tỷ lệ (%)<input type="number" min="0.01" max="100" step="any" value={rule.ratePercent} className={field}
      onChange={event => onChange({...rule,ratePercent:Number(event.target.value)})}/></label>
    <label className="block">Trần hoàn<input type="number" min="1" value={rule.capAmount || ''} required className={field}
      onChange={event => onChange({...rule,capAmount:Number(event.target.value)})}/></label>
    <div className="flex flex-wrap gap-2" role="group" aria-label="Nhóm chi tiêu">
      {cashbackTags.map(tag => <label key={tag} className="inline-flex min-h-9 items-center gap-1.5"><input type="checkbox" checked={rule.applicableTags.includes(tag)}
        onChange={event => onChange({...rule,applicableTags:event.target.checked ? [...rule.applicableTags,tag] : rule.applicableTags.filter(value => value !== tag)})}/>{cashbackTagLabel(tag)}</label>)}
    </div>
    <button type="button" onClick={onRemove} className="min-h-10 text-rose-700 dark:text-rose-300">Xóa quy tắc</button>
  </fieldset>;
}
