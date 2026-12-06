import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import * as apiClient from '../api/client';
import * as authContext from '../context/AuthContext';
import { LoginPage } from '../pages/LoginPage';

vi.mock('../api/client', async () => {
  const actual = await vi.importActual('../api/client');
  return {
    ...actual,
    apiRequest: vi.fn(),
    fetchAnalytics: vi.fn(),
    fetchQueueCounts: vi.fn(),
    fetchDocumentBlobUrl: vi.fn(),
  };
});

vi.mock('../context/AuthContext', () => ({
  AuthProvider: ({ children }) => children,
  useAuth: vi.fn(),
}));

describe('Authentication UI & Role-Based Routing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (!URL.revokeObjectURL) {
      URL.revokeObjectURL = vi.fn();
    }
    apiClient.fetchQueueCounts.mockResolvedValue({
      pendingDataEntry: 0,
      pendingValidation: 0,
      pendingFinalValidation: 0,
      validated: 0,
      rejected: 0,
      total: 0,
    });
  });

  it('validates login fields, supports demo quick-fill, and displays API errors', async () => {
    const loginMock = vi.fn().mockRejectedValueOnce(new Error('Invalid email or password'));

    authContext.useAuth.mockReturnValue({
      user: null,
      loading: false,
      login: loginMock,
      logout: vi.fn(),
    });

    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<div>Dashboard</div>} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Please enter your account email.');
    expect(loginMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Data Entry Clerk/i }));
    expect(screen.getByLabelText(/Email address/i)).toHaveValue('clerk@loanaward.dev');
    expect(screen.getByLabelText(/Password/i)).toHaveValue('password123');

    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(loginMock).toHaveBeenCalledWith('clerk@loanaward.dev', 'password123');
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Invalid email or password');
  });

  it('redirects unauthenticated users to /login and blocks DATA_ENTRY_CLERK from /analytics', async () => {
    authContext.useAuth.mockReturnValue({
      user: null,
      loading: false,
      login: vi.fn(),
      logout: vi.fn(),
    });

    window.history.pushState({}, '', '/analytics');
    const { unmount } = render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'LoanAward Verify' })).toBeInTheDocument();
    });
    unmount();

    // Now simulate logged-in DATA_ENTRY_CLERK trying to visit /analytics
    authContext.useAuth.mockReturnValue({
      user: { id: 2, name: 'Clerk One', role: 'DATA_ENTRY_CLERK' },
      loading: false,
      login: vi.fn(),
      logout: vi.fn(),
    });
    apiClient.apiRequest.mockResolvedValue({ counts: { total: 0 }, items: [] });

    window.history.pushState({}, '', '/analytics');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/SEARCH · DATA ENTRY/i)).toBeInTheDocument();
    });
    expect(screen.queryByRole('heading', { name: /Operations Analytics/i })).not.toBeInTheDocument();
  });

  it('allows SUPER_ADMIN to access /analytics', async () => {
    authContext.useAuth.mockReturnValue({
      user: { id: 1, name: 'Super Admin', role: 'SUPER_ADMIN' },
      loading: false,
      login: vi.fn(),
      logout: vi.fn(),
    });
    apiClient.fetchAnalytics.mockResolvedValue({
      filters: { vendor: null, dateFrom: null, dateTo: null },
      summary: {
        totalLetters: 2,
        pendingDataEntry: 0,
        pendingValidation: 0,
        pendingFinalValidation: 0,
        validated: 2,
        rejected: 0,
        dualPassCompleted: 2,
        autoMatchedCount: 2,
        escalatedCount: 0,
        autoMatchRatePct: 100,
        thirdValidatorResolvedCount: 0,
        totalValidatedAmount: '100000.00',
        avgTurnaroundHours: 1.5,
      },
      fieldMismatchBreakdown: [],
      vendorTotals: [],
      operatorActivity: [],
    });

    window.history.pushState({}, '', '/analytics');
    render(<App />);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Operations Analytics/i }),
      ).toBeInTheDocument();
    });
  });
});
