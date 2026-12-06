import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiClient from '../api/client';
import * as authContext from '../context/AuthContext';
import { WorkbenchPage } from '../pages/WorkbenchPage';

vi.mock('../api/client', async () => {
  const actual = await vi.importActual('../api/client');
  return {
    ...actual,
    apiRequest: vi.fn(),
    fetchDocumentBlobUrl: vi.fn(),
  };
});

vi.mock('../context/AuthContext', () => ({
  useAuth: vi.fn(),
}));

const LETTER_LIST_ITEM = {
  id: 15,
  trackingCode: 'LAL-20261206-WB01',
  status: 'PENDING_DATA_ENTRY',
  hasDocument: true,
  documentName: 'scan.png',
  documentMimeType: 'image/png',
  dataEntryById: null,
  validatedPass2ById: null,
};

describe('WorkbenchPage Keyboard Shortcuts & Role Controls', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (!URL.revokeObjectURL) {
      URL.revokeObjectURL = vi.fn();
    }
    apiClient.fetchDocumentBlobUrl.mockResolvedValue('blob:wb-scan');
  });

  it('toggles the shortcuts legend with ? and submits Data Entry on Ctrl+Enter', async () => {
    authContext.useAuth.mockReturnValue({
      user: { id: 10, name: 'Clerk One', role: 'DATA_ENTRY_CLERK' },
    });

    apiClient.apiRequest.mockImplementation(async (path, options) => {
      if (path.startsWith('/letters?')) {
        return { counts: { total: 1 }, items: [LETTER_LIST_ITEM] };
      }
      if (path === '/letters/15') {
        return { ...LETTER_LIST_ITEM, entries: [], logs: [] };
      }
      if (path === '/letters/15/data-entry' && options?.method === 'POST') {
        return { ...LETTER_LIST_ITEM, status: 'PENDING_VALIDATION' };
      }
      return { counts: { total: 0 }, items: [] };
    });

    render(
      <MemoryRouter>
        <WorkbenchPage mode="DATA_ENTRY" />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByLabelText(/BORROWER FULL NAME/i)).toBeInTheDocument();
    });

    expect(screen.queryByRole('button', { name: 'Export CSV' })).not.toBeInTheDocument();

    // Toggle shortcuts bar via ? key
    fireEvent.keyDown(window, { key: '?' });
    expect(screen.getByRole('region', { name: 'Keyboard shortcuts' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/BORROWER FULL NAME/i), {
      target: { value: 'Grace Njeri' },
    });
    fireEvent.change(screen.getByLabelText(/TOTAL AMOUNT/i), {
      target: { value: '65000' },
    });
    fireEvent.change(screen.getByLabelText(/AWARD DATE/i), {
      target: { value: '2026-12-06' },
    });
    fireEvent.change(screen.getByPlaceholderText('Enter vendor / institution'), {
      target: { value: 'Equity Bank Foundation' },
    });

    fireEvent.keyDown(window, { key: 'Enter', ctrlKey: true });

    await waitFor(() => {
      expect(apiClient.apiRequest).toHaveBeenCalledWith(
        '/letters/15/data-entry',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            borrowerFullName: 'Grace Njeri',
            vendor: 'Equity Bank Foundation',
            awardDate: '2026-12-06',
            totalAmount: 65000,
          }),
        }),
      );
    });
  });

  it('displays Match and Mismatch feedback badges on Step 2 validation', async () => {
    authContext.useAuth.mockReturnValue({
      user: { id: 20, name: 'Validator Two', role: 'VALIDATOR' },
    });

    const pendingValItem = {
      ...LETTER_LIST_ITEM,
      id: 16,
      trackingCode: 'LAL-20261206-VAL1',
      status: 'PENDING_VALIDATION',
      dataEntryById: 10,
    };

    apiClient.apiRequest.mockImplementation(async (path, options) => {
      if (path.startsWith('/letters?')) {
        return { counts: { total: 1 }, items: [pendingValItem] };
      }
      if (path === '/letters/16') {
        return { ...pendingValItem, blindMode: true, entries: [], logs: [] };
      }
      if (path === '/letters/16/validate' && options?.method === 'POST') {
        return {
          letter: {
            ...pendingValItem,
            status: 'PENDING_FINAL_VALIDATION',
          },
          comparison: {
            allMatched: false,
            mismatchedFields: ['totalAmount'],
            fieldResults: {
              borrowerFullName: { status: 'MATCH', matched: true },
              vendor: { status: 'MATCH', matched: true },
              awardDate: { status: 'MATCH', matched: true },
              totalAmount: { status: 'MISMATCH', matched: false },
            },
          },
        };
      }
      return { counts: { total: 0 }, items: [] };
    });

    render(
      <MemoryRouter>
        <WorkbenchPage mode="VALIDATION" />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /✓ Validate/i })).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/BORROWER FULL NAME/i), {
      target: { value: 'Grace Njeri' },
    });
    fireEvent.change(screen.getByLabelText(/TOTAL AMOUNT/i), {
      target: { value: '6500' },
    });
    fireEvent.change(screen.getByLabelText(/AWARD DATE/i), {
      target: { value: '2026-12-06' },
    });
    fireEvent.change(screen.getByPlaceholderText('Enter vendor / institution'), {
      target: { value: 'Equity Bank Foundation' },
    });

    fireEvent.click(screen.getByRole('button', { name: /✓ Validate/i }));

    await waitFor(() => {
      expect(screen.getByText(/Mismatch on totalAmount/i)).toBeInTheDocument();
    });
    expect(screen.getAllByText('Match')).toHaveLength(3);
    expect(screen.getByText('Mismatch')).toBeInTheDocument();
  });
});
