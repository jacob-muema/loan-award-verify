import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FieldValidationInput } from '../components/FieldValidationBadge';
import { validateEntryFields } from '../utils/entryValidation';

describe('FieldValidationInput placeholders & markers', () => {
  it('renders a Blue Tick Match badge inside matched field placeholders', () => {
    render(
      <FieldValidationInput
        id="borrower"
        name="borrowerFullName"
        label="Borrower Full Name"
        value="Jane Wanjiku"
        readOnly
        validationState="MATCH"
      />,
    );

    expect(screen.getByText('Match')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /matched/i })).toBeInTheDocument();
  });

  it('renders a Red X Mismatch badge and Pass 1 / Pass 2 quick-pick buttons on mismatch', () => {
    const onPickValue = vi.fn();

    render(
      <FieldValidationInput
        id="total"
        name="totalAmount"
        label="Total Amount"
        value=""
        onChange={() => {}}
        validationState="MISMATCH"
        comparison={{
          matched: false,
          pass1Value: '120000.00',
          pass2Value: '12000.00',
        }}
        onPickValue={onPickValue}
      />,
    );

    expect(screen.getByText('Mismatch')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /mismatched/i })).toBeInTheDocument();
    expect(screen.getByText('120000.00')).toBeInTheDocument();
    expect(screen.getByText('12000.00')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Use Data Entry' }));
    expect(onPickValue).toHaveBeenCalledWith('120000.00');
  });

  it('validates the 4 loan award fields cleanly', () => {
    const invalid = validateEntryFields({
      borrowerFullName: '',
      vendor: '   ',
      awardDate: 'bad-date',
      totalAmount: '0',
    });

    expect(invalid.borrowerFullName).toBeDefined();
    expect(invalid.vendor).toBeDefined();
    expect(invalid.awardDate).toBeDefined();
    expect(invalid.totalAmount).toBeDefined();

    const valid = validateEntryFields({
      borrowerFullName: 'Alice Wanjiru',
      vendor: 'University of Nairobi',
      awardDate: '2026-12-05',
      totalAmount: '85000.50',
    });
    expect(valid).toEqual({});
  });
});
