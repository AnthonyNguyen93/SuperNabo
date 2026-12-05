export const PREVIEW_FAMILY_ID = 'PREVIEW-NOTEBOOK';

// Stable browser namespace only. Access to the ledger always requires server authentication.
export async function familyStorageId(code: string) {
  const bytes = new TextEncoder().encode('supernabo:family-storage:v1:' + code);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return 'scope-v1-' + Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function matchesStoredFamily(stored: string, familyId: string) {
  return stored === familyId ||
    (familyId.startsWith('scope-v1-') && !stored.startsWith('scope-v1-') && await familyStorageId(stored) === familyId);
}
