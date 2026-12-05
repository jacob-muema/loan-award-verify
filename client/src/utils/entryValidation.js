export function validateEntryFields(values) {
  const errors = {};

  if (!values.borrowerFullName || !values.borrowerFullName.trim()) {
    errors.borrowerFullName = 'Borrower full name is required.';
  } else if (values.borrowerFullName.trim().length > 200) {
    errors.borrowerFullName = 'Borrower full name must be 200 characters or fewer.';
  }

  if (!values.vendor || !values.vendor.trim()) {
    errors.vendor = 'Vendor is required.';
  } else if (values.vendor.trim().length > 200) {
    errors.vendor = 'Vendor must be 200 characters or fewer.';
  }

  if (!values.awardDate || !/^\d{4}-\d{2}-\d{2}$/.test(values.awardDate)) {
    errors.awardDate = 'Please select a valid award date (YYYY-MM-DD).';
  }

  const amountStr = String(values.totalAmount ?? '').trim();
  const amountNum = Number(amountStr);
  if (!amountStr || !Number.isFinite(amountNum) || amountNum <= 0) {
    errors.totalAmount = 'Total amount must be greater than 0.';
  } else if (!/^\d+(\.\d{1,2})?$/.test(amountStr)) {
    errors.totalAmount = 'Total amount can have at most 2 decimal places.';
  }

  return errors;
}

export const EMPTY_ENTRY_FIELDS = {
  borrowerFullName: '',
  vendor: '',
  awardDate: '',
  totalAmount: '',
};
