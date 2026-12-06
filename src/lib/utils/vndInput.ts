export const maxManualTransactionVnd = 500_000_000;

// Accept ungrouped digits and complete thousands groups. A decimal is invalid for VND.
export function parseWholeVnd(value: string): number {
  const text = value.trim().replace(/[\u00a0\u202f]/g, ' ');
  if (!/^-?(?:\d+|\d{1,3}([., ])\d{3}(?:\1\d{3})*)$/.test(text)) return NaN;
  const amount = Number(text.replace(/[., ]/g, ''));
  return Number.isSafeInteger(amount) ? amount : NaN;
}

export function validVndExpression(value: string): boolean {
  return value.split(/[+×÷*/-]/).every(part => !part.trim() || Number.isFinite(parseWholeVnd(part)));
}
