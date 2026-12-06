import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiClient from '../api/client';
import { AnalyticsPage } from '../pages/AnalyticsPage';

vi.mock('../api/client', async () => {
  const actual = await vi.importActual('../api/client');
  return {
    ...actual,
    fetchAnalytics: vi.fn(),
    downloadLettersCsv: vi.fn(),
  };
});

const MOCK_ANALYTICS = {
  filters: { vendor: null, dateFrom: null, dateTo: null },
  summary: {
    totalLetters: 10,
    pendingDataEntry: 2,
    pendingValidation: 1,
    pendingFinalValidation: 1,
    validated: 5,
    rejected: 1,
    dualPassCompleted: 7,
    autoMatchedCount: 5,
    escalatedCount: 2,
    autoMatchRatePct: 71.4,
    thirdValidatorResolvedCount: 1,
    totalValidatedAmount: '250000.00',
    avgTurnaroundHours: 4.5,
  },
  fieldMismatchBreakdown: [
    {
      field: 'borrowerFullName',
      label: 'Borrower Full Name',
      comparisons: 7,
      mismatches: 0,
      mismatchRatePct: 0,
    },
    {
      field: 'vendor',
      label: 'Vendor',
      comparisons: 7,
      mismatches: 1,
      mismatchRatePct: 14.3,
    },
    {
      field: 'awardDate',
      label: 'Award Date',
      comparisons: 7,
      mismatches: 0,
      mismatchRatePct: 0,
    },
    {
      field: 'totalAmount',
      label: 'Total Amount',
      comparisons: 7,
      mismatches: 2,
      mismatchRatePct: 28.6,
    },
  ],
  vendorTotals: [
    {
      vendor: 'Equity Bank Foundation',
      validatedCount: 3,
      totalAmount: '150000.00',
    },
  ],
  operatorActivity: [
    {
      userId: 2,
      name: 'Data Clerk',
      role: 'DATA_ENTRY_CLERK',
      pass1Count: 8,
      pass2Count: 0,
      finalDecisionCount: 0,
      totalActions: 8,
    },
  ],
};

describe('AnalyticsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiClient.fetchAnalytics.mockResolvedValue(MOCK_ANALYTICS);
    apiClient.downloadLettersCsv.mockResolvedValue('loan-awards-validated-2026-12-06.csv');
  });

  it('renders KPI metrics, field mismatch hotspots, vendor totals, and triggers CSV export', async () => {
    render(
      <MemoryRouter>
        <AnalyticsPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('71.4%')).toBeInTheDocument();
    });

    expect(screen.getByText('10')).toBeInTheDocument();
    expect(screen.getByText('Equity Bank Foundation')).toBeInTheDocument();
    expect(screen.getByText('Data Clerk')).toBeInTheDocument();
    expect(screen.getByText(/2 mismatches \/ 7 checks \(28.6%\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Export Validated CSV' }));

    await waitFor(() => {
      expect(apiClient.downloadLettersCsv).toHaveBeenCalledWith({
        vendor: '',
        dateFrom: '',
        dateTo: '',
        status: 'VALIDATED',
      });
    });

    expect(
      screen.getByText('Downloaded loan-awards-validated-2026-12-06.csv.'),
    ).toBeInTheDocument();
  });

  it('applies vendor and date filters when submitted', async () => {
    render(
      <MemoryRouter>
        <AnalyticsPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(apiClient.fetchAnalytics).toHaveBeenCalledTimes(1);
    });

    fireEvent.change(screen.getByLabelText('Vendor'), {
      target: { value: 'Equity' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply Filters' }));

    await waitFor(() => {
      expect(apiClient.fetchAnalytics).toHaveBeenLastCalledWith({
        vendor: 'Equity',
        dateFrom: '',
        dateTo: '',
      });
    });
  });
});
