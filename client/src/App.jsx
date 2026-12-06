import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AdminUploadPage } from './pages/AdminUploadPage';
import { AdminUsersPage } from './pages/AdminUsersPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { DataEntryPage } from './pages/DataEntryPage';
import { FinalValidationPage } from './pages/FinalValidationPage';
import { LetterDetailPage } from './pages/LetterDetailPage';
import { LoginPage } from './pages/LoginPage';
import { ValidateEntryPage } from './pages/ValidateEntryPage';
import { WorkbenchPage } from './pages/WorkbenchPage';

function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="main-container">
        <div className="card-surface">
          <div className="skeleton-row" />
          <div className="skeleton-row" />
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (roles && !roles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  return <Layout>{children}</Layout>;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <WorkbenchPage mode="AUTO" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/data-entry"
            element={
              <ProtectedRoute roles={['DATA_ENTRY_CLERK', 'SUPER_ADMIN']}>
                <WorkbenchPage mode="DATA_ENTRY" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/validation"
            element={
              <ProtectedRoute roles={['VALIDATOR', 'SUPER_ADMIN']}>
                <WorkbenchPage mode="VALIDATION" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/final-validation"
            element={
              <ProtectedRoute roles={['FINAL_VALIDATOR', 'VALIDATOR', 'SUPER_ADMIN']}>
                <WorkbenchPage mode="FINAL_VALIDATION" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/letters/upload"
            element={
              <ProtectedRoute roles={['SUPER_ADMIN']}>
                <AdminUploadPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/letters/:id/data-entry"
            element={
              <ProtectedRoute roles={['DATA_ENTRY_CLERK']}>
                <DataEntryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/letters/:id/validate"
            element={
              <ProtectedRoute roles={['VALIDATOR']}>
                <ValidateEntryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/letters/:id/final-validate"
            element={
              <ProtectedRoute roles={['FINAL_VALIDATOR', 'VALIDATOR']}>
                <FinalValidationPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/letters/:id"
            element={
              <ProtectedRoute>
                <LetterDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/analytics"
            element={
              <ProtectedRoute roles={['SUPER_ADMIN', 'FINAL_VALIDATOR']}>
                <AnalyticsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/users"
            element={
              <ProtectedRoute roles={['SUPER_ADMIN']}>
                <AdminUsersPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
