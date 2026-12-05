export type CapturedFieldKey =
  | 'borrowerFullName'
  | 'vendor'
  | 'awardDate'
  | 'totalAmount';

export interface CapturedLetterInput {
  borrowerFullName: string;
  vendor: string;
  awardDate: Date | string;
  totalAmount: number | string | { toString(): string };
}

export interface FieldComparisonResult {
  field: CapturedFieldKey;
  label: string;
  matched: boolean;
  status: 'MATCH' | 'MISMATCH';
  pass1Value: string;
  pass2Value: string;
}

export interface LetterComparisonResult {
  allMatched: boolean;
  mismatchedFields: CapturedFieldKey[];
  fieldResults: Record<CapturedFieldKey, FieldComparisonResult>;
}

export function normalizeTextExactCaseInsensitive(value: string): string {
  return String(value).trim().toLowerCase();
}

export function normalizeDateIso(value: Date | string): string {
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  return String(value).trim().slice(0, 10);
}

export function normalizeAmountFixed(
  value: number | string | { toString(): string },
): string {
  const numeric =
    typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(numeric)) {
    return String(value).trim();
  }
  return numeric.toFixed(2);
}

const FIELD_METADATA: Array<{
  field: CapturedFieldKey;
  label: string;
  format: (input: CapturedLetterInput) => string;
  compare: (a: string, b: string) => boolean;
}> = [
  {
    field: 'borrowerFullName',
    label: 'Borrower Full Name',
    format: (input) => String(input.borrowerFullName).trim(),
    compare: (a, b) =>
      normalizeTextExactCaseInsensitive(a) ===
      normalizeTextExactCaseInsensitive(b),
  },
  {
    field: 'vendor',
    label: 'Vendor',
    format: (input) => String(input.vendor).trim(),
    compare: (a, b) =>
      normalizeTextExactCaseInsensitive(a) ===
      normalizeTextExactCaseInsensitive(b),
  },
  {
    field: 'awardDate',
    label: 'Award Date',
    format: (input) => normalizeDateIso(input.awardDate),
    compare: (a, b) => a === b,
  },
  {
    field: 'totalAmount',
    label: 'Total Amount',
    format: (input) => normalizeAmountFixed(input.totalAmount),
    compare: (a, b) => a === b,
  },
];

/**
 * Compares Pass 1 and Pass 2 entries across all 4 fields.
 * Text fields use case-insensitive exact comparison; dates and amounts compare normalized exact values.
 */
export function compareLetterEntries(
  pass1: CapturedLetterInput,
  pass2: CapturedLetterInput,
): LetterComparisonResult {
  const fieldResults = {} as Record<CapturedFieldKey, FieldComparisonResult>;
  const mismatchedFields: CapturedFieldKey[] = [];

  for (const meta of FIELD_METADATA) {
    const pass1Value = meta.format(pass1);
    const pass2Value = meta.format(pass2);
    const matched = meta.compare(pass1Value, pass2Value);

    fieldResults[meta.field] = {
      field: meta.field,
      label: meta.label,
      matched,
      status: matched ? 'MATCH' : 'MISMATCH',
      pass1Value,
      pass2Value,
    };

    if (!matched) {
      mismatchedFields.push(meta.field);
    }
  }

  return {
    allMatched: mismatchedFields.length === 0,
    mismatchedFields,
    fieldResults,
  };
}
