import type { Category, MemberProfile } from '@/types';
import { normalizeVi } from '@/lib/utils/autoCategorize';

function nameKey(value?: string) {
  return normalizeVi(value || '').trim().replace(/\s+/g, ' ');
}

export const DEVICE_MEMBER_KEY = 'familyfin_device_member';

export function findMember(members: MemberProfile[], value?: string): MemberProfile | undefined {
  if (!value) return undefined;
  return members.find(member => member.id === value) ||
    members.find(member => nameKey(member.name) === nameKey(value));
}

export function memberDisplayName(members: MemberProfile[], value?: string) {
  const member = findMember(members, value);
  if (member) return member.name;
  if (value === 'FAMILY') return 'Cả nhà (Chung)';
  if (value === 'HUSBAND' || value === 'WIFE' || !value || /^mem-\d+(?:-[a-z0-9]+)?$/.test(value)) return 'Thành viên';
  return value;
}

export function resolveDeviceMember(members: MemberProfile[], saved?: string | null) {
  return members.find(member => member.id === saved) || members.find(member => member.id === 'FAMILY') ||
    members.find(member => member.isDefault) || members[0];
}

export function categoryDisplayName(category: Category | undefined, members: MemberProfile[]) {
  const owner = category?.id === 'cat-sal-hus' ? 'HUSBAND' : category?.id === 'cat-sal-wife' ? 'WIFE' : undefined;
  const legacyLabel = /^(luong chong|luong vo(?: yeu)?)$/.test(nameKey(category?.name));
  return owner && (category?.isDefault || legacyLabel) ? `Lương ${memberDisplayName(members, owner)}` : category?.name;
}

export function walletHolderName(cardHolder: string | undefined, owner: string | undefined, members: MemberProfile[]) {
  const member = findMember(members, owner);
  const record = cardHolder?.trim().replace(/\s+/g, ' ') || '';
  if (!record || (member && nameKey(record) === nameKey(member.name))) return memberDisplayName(members, owner);
  return record.toLocaleUpperCase('vi-VN');
}
