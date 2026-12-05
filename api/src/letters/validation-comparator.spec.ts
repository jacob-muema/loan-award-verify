import { compareLetterEntries } from './validation-comparator';

describe('compareLetterEntries', () => {
  const basePass1 = {
    borrowerFullName: 'Jane Wanjiku',
    vendor: 'University of Nairobi',
    awardDate: new Date('2026-12-01T00:00:00.000Z'),
    totalAmount: '85000.00',
  };

  it('matches when text fields differ only in upper/lowercase and whitespace padding', () => {
    const result = compareLetterEntries(basePass1, {
      borrowerFullName: '  JANE WANJIKU ',
      vendor: 'university of nairobi',
      awardDate: '2026-12-01',
      totalAmount: 85000,
    });

    expect(result.allMatched).toBe(true);
    expect(result.mismatchedFields).toEqual([]);
    expect(result.fieldResults.borrowerFullName.matched).toBe(true);
    expect(result.fieldResults.vendor.matched).toBe(true);
    expect(result.fieldResults.awardDate.matched).toBe(true);
    expect(result.fieldResults.totalAmount.matched).toBe(true);
  });

  it('flags mismatch when spelling or internal spacing differs', () => {
    const result = compareLetterEntries(basePass1, {
      borrowerFullName: 'Jane Wanjku',
      vendor: 'University  of Nairobi',
      awardDate: '2026-12-01',
      totalAmount: 85000,
    });

    expect(result.allMatched).toBe(false);
    expect(result.mismatchedFields).toEqual(['borrowerFullName', 'vendor']);
    expect(result.fieldResults.borrowerFullName.status).toBe('MISMATCH');
    expect(result.fieldResults.vendor.status).toBe('MISMATCH');
    expect(result.fieldResults.awardDate.status).toBe('MATCH');
    expect(result.fieldResults.totalAmount.status).toBe('MATCH');
  });

  it('flags mismatch on date or total amount differences', () => {
    const result = compareLetterEntries(basePass1, {
      borrowerFullName: 'jane wanjiku',
      vendor: 'UNIVERSITY OF NAIROBI',
      awardDate: '2026-12-02',
      totalAmount: 85000.5,
    });

    expect(result.allMatched).toBe(false);
    expect(result.mismatchedFields).toEqual(['awardDate', 'totalAmount']);
    expect(result.fieldResults.awardDate.pass1Value).toBe('2026-12-01');
    expect(result.fieldResults.awardDate.pass2Value).toBe('2026-12-02');
    expect(result.fieldResults.totalAmount.pass1Value).toBe('85000.00');
    expect(result.fieldResults.totalAmount.pass2Value).toBe('85000.50');
  });
});
