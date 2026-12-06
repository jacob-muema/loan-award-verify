import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiClient from '../api/client';
import { DocumentWorkbenchViewer } from '../components/DocumentWorkbenchViewer';
import { Layout } from '../components/Layout';
import * as authContext from '../context/AuthContext';

vi.mock('../api/client', async () => {
  const actual = await vi.importActual('../api/client');
  return {
    ...actual,
    fetchQueueCounts: vi.fn(),
    fetchDocumentBlobUrl: vi.fn(),
  };
});

vi.mock('../context/AuthContext', () => ({
  useAuth: vi.fn(),
}));

describe('Live Pending Queue Badges & Keyboard Shortcuts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (!URL.revokeObjectURL) {
      URL.revokeObjectURL = vi.fn();
    }
  });

  it('displays live queue badges in the sidebar and refreshes on queue-updated events', async () => {
    authContext.useAuth.mockReturnValue({
      user: { id: 1, name: 'Super Admin', role: 'SUPER_ADMIN' },
      logout: vi.fn(),
    });

    apiClient.fetchQueueCounts
      .mockResolvedValueOnce({
        pendingDataEntry: 4,
        pendingValidation: 2,
        pendingFinalValidation: 1,
        validated: 5,
        rejected: 0,
        total: 12,
      })
      .mockResolvedValueOnce({
        pendingDataEntry: 3,
        pendingValidation: 3,
        pendingFinalValidation: 1,
        validated: 5,
        rejected: 0,
        total: 12,
      });

    render(
      <MemoryRouter>
        <Layout>
          <div>Workspace</div>
        </Layout>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('nav-count-pendingDataEntry')).toHaveTextContent('4');
    });

    expect(screen.getByTestId('nav-count-pendingValidation')).toHaveTextContent('2');
    expect(screen.getByTestId('nav-count-pendingFinalValidation')).toHaveTextContent('1');
    expect(screen.getByTestId('nav-count-total')).toHaveTextContent('12');

    act(() => {
      apiClient.notifyQueueUpdated();
    });

    await waitFor(() => {
      expect(screen.getByTestId('nav-count-pendingDataEntry')).toHaveTextContent('3');
    });
    expect(screen.getByTestId('nav-count-pendingValidation')).toHaveTextContent('3');
  });

  it('supports viewer keyboard shortcuts (+, -, R, 0, Alt+ArrowRight) while ignoring editable inputs', async () => {
    apiClient.fetchDocumentBlobUrl.mockResolvedValue('blob:mock-scan');
    const onSelectLetter = vi.fn();

    const letters = [
      {
        id: 1,
        trackingCode: 'LAL-20261206-0001',
        status: 'PENDING_DATA_ENTRY',
        hasDocument: true,
        documentName: 'scan1.png',
        documentMimeType: 'image/png',
      },
      {
        id: 2,
        trackingCode: 'LAL-20261206-0002',
        status: 'PENDING_DATA_ENTRY',
        hasDocument: true,
        documentName: 'scan2.png',
        documentMimeType: 'image/png',
      },
    ];

    render(
      <div>
        <input aria-label="Borrower input" />
        <DocumentWorkbenchViewer
          letters={letters}
          selectedLetter={letters[0]}
          onSelectLetter={onSelectLetter}
        />
      </div>,
    );

    await waitFor(() => {
      expect(screen.getByAltText(/LAL-20261206-0001/i)).toBeInTheDocument();
    });

    const scanImg = screen.getByAltText(/LAL-20261206-0001/i);
    expect(scanImg.style.transform).toContain('scale(1)');
    expect(scanImg.style.transform).toContain('rotate(0deg)');

    // Zoom in (+) and rotate right (r)
    fireEvent.keyDown(window, { key: '+' });
    expect(screen.getByText('115%')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'r' });
    expect(scanImg.style.transform).toContain('rotate(90deg)');

    // Typing inside an input must NOT zoom or rotate the scan
    const input = screen.getByLabelText('Borrower input');
    fireEvent.keyDown(input, { key: '+' });
    fireEvent.keyDown(input, { key: 'r' });
    expect(screen.getByText('115%')).toBeInTheDocument();
    expect(scanImg.style.transform).toContain('rotate(90deg)');

    // Reset (0)
    fireEvent.keyDown(window, { key: '0' });
    expect(scanImg.style.transform).toContain('scale(1)');
    expect(scanImg.style.transform).toContain('rotate(0deg)');

    // Next letter (Alt+ArrowRight) works globally
    fireEvent.keyDown(input, { key: 'ArrowRight', altKey: true });
    expect(onSelectLetter).toHaveBeenCalledWith(2);
  });
});
