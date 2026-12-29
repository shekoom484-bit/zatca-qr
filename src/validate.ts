export type Issue = { field: string; message: string };

/** A Saudi VAT registration number: 15 digits, starting and ending with 3. */
export function isValidVatNumber(value: string): boolean {
  return /^3\d{13}3$/.test(value.trim());
}

export function isValidTimestamp(value: string): boolean {
  const text = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/.test(text)) return false;
  return !Number.isNaN(Date.parse(text));
}

/** Money as a plain decimal string with at most two decimals, never a float. */
export function formatAmount(value: string | number): string {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new RangeError('amount must be a finite number');
    return value.toFixed(2);
  }
  const text = value.trim();
  if (!/^-?\d+(\.\d{1,2})?$/.test(text)) throw new RangeError(`amount is not a decimal with at most 2 places: ${value}`);
  const [whole, fraction = ''] = text.split('.');
  return `${whole}.${fraction.padEnd(2, '0')}`;
}

export function collectIssues(fields: {
  sellerName?: string;
  vatNumber?: string;
  timestamp?: string;
  total?: string;
  vatTotal?: string;
}): Issue[] {
  const issues: Issue[] = [];
  if (!fields.sellerName || fields.sellerName.trim().length === 0) {
    issues.push({ field: 'sellerName', message: 'اسم البائع مطلوب' });
  }
  if (!fields.vatNumber || !isValidVatNumber(fields.vatNumber)) {
    issues.push({ field: 'vatNumber', message: 'الرقم الضريبي ١٥ رقم ويبدأ وينتهي بـ 3' });
  }
  if (!fields.timestamp || !isValidTimestamp(fields.timestamp)) {
    issues.push({ field: 'timestamp', message: 'الوقت لازم يكون ISO 8601 مع المنطقة، مثال 2026-12-29T21:30:00Z' });
  }
  for (const key of ['total', 'vatTotal'] as const) {
    const value = fields[key];
    if (!value) {
      issues.push({ field: key, message: 'المبلغ مطلوب' });
      continue;
    }
    try {
      formatAmount(value);
    } catch {
      issues.push({ field: key, message: 'المبلغ رقم عشري بحد أقصى منزلتين' });
    }
  }
  return issues;
}
