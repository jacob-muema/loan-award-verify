import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../api/client';
import { RoleBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState('DATA_ENTRY_CLERK');
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const nameRef = useRef(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const list = await apiRequest('/users');
      setUsers(list);
    } catch (err) {
      setLoadError(err.message || 'Failed to load staff users');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    if (!name.trim()) {
      setFormError('Full name is required.');
      nameRef.current?.focus();
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setFormError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setFormError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await apiRequest('/users', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
          role,
        }),
      });
      setUsers((prev) => [created, ...prev]);
      setFormSuccess(`Created ${created.role} account for ${created.email}.`);
      setName('');
      setEmail('');
      setPassword('');
    } catch (err) {
      setFormError(err.message || 'Failed to create user account.');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleStatus = async (targetUser) => {
    try {
      const updated = await apiRequest(`/users/${targetUser.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !targetUser.isActive }),
      });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
    } catch (err) {
      setLoadError(err.message || 'Could not update account status');
    }
  };

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1>Super Admin — Staff Accounts</h1>
          <p className="page-subtitle">
            Provision accounts for Data Entry Clerks, Step 2 Validators, and 3rd &amp; Final Validators.
          </p>
        </div>
      </div>

      <div className="admin-grid">
        <section className="card-surface">
          <form onSubmit={handleCreateUser} noValidate aria-labelledby="create-user-title">
            <h2 id="create-user-title">Create Clerk or Validator Account</h2>

            {formError ? (
              <div className="alert alert--error" role="alert">
                {formError}
              </div>
            ) : null}

            {formSuccess ? (
              <div className="alert alert--info" role="status" aria-live="polite">
                {formSuccess}
              </div>
            ) : null}

            <div className="form-group">
              <label htmlFor="staff-name" className="field-label">
                Full Name <span className="required-mark" aria-hidden="true">*</span>
              </label>
              <input
                ref={nameRef}
                id="staff-name"
                name="name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Kevin Mutua"
                className="standalone-input"
              />
            </div>

            <div className="form-group">
              <label htmlFor="staff-email" className="field-label">
                Email Address <span className="required-mark" aria-hidden="true">*</span>
              </label>
              <input
                id="staff-email"
                name="email"
                type="email"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="kevin@loanaward.dev"
                className="standalone-input"
              />
            </div>

            <div className="form-group">
              <div className="label-row">
                <label htmlFor="staff-password" className="field-label">
                  Temporary Password <span className="required-mark" aria-hidden="true">*</span>
                </label>
                <button
                  type="button"
                  className="btn-inline-toggle"
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
              <input
                id="staff-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                minLength={6}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="standalone-input"
              />
            </div>

            <fieldset className="role-fieldset">
              <legend className="field-label">Assign Role</legend>
              <label className="radio-option">
                <input
                  type="radio"
                  name="role"
                  value="DATA_ENTRY_CLERK"
                  checked={role === 'DATA_ENTRY_CLERK'}
                  onChange={() => setRole('DATA_ENTRY_CLERK')}
                />
                <span>
                  <strong>Data Entry Clerk</strong> — Step 1: keys fields from scan
                </span>
              </label>
              <label className="radio-option">
                <input
                  type="radio"
                  name="role"
                  value="VALIDATOR"
                  checked={role === 'VALIDATOR'}
                  onChange={() => setRole('VALIDATOR')}
                />
                <span>
                  <strong>Validator</strong> — Step 2: types from scan &amp; matches
                </span>
              </label>
              <label className="radio-option">
                <input
                  type="radio"
                  name="role"
                  value="FINAL_VALIDATOR"
                  checked={role === 'FINAL_VALIDATOR'}
                  onChange={() => setRole('FINAL_VALIDATOR')}
                />
                <span>
                  <strong>3rd &amp; Final Validator</strong> — Step 3: resolves mismatches
                </span>
              </label>
            </fieldset>

            <div className="form-actions">
              <button type="submit" disabled={submitting} className="btn btn--primary">
                {submitting ? 'Creating Account...' : 'Create Account'}
              </button>
            </div>
          </form>
        </section>

        <section className="card-surface">
          <h2>Provisioned Accounts</h2>
          {loadError ? (
            <div className="alert alert--error" role="alert">
              {loadError}
            </div>
          ) : null}

          {loading ? (
            <div className="skeleton-row" />
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-labelledby="staff-table-caption"
              className="table-wrapper"
            >
              <table className="responsive-table users-table">
                <caption id="staff-table-caption" className="visually-hidden">
                  Provisioned staff accounts
                </caption>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Activity</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id}>
                      <th>{u.name}</th>
                      <td>{u.email}</td>
                      <td>
                        <RoleBadge role={u.role} />
                      </td>
                      <td>
                        {u.role === 'FINAL_VALIDATOR'
                          ? `${u._count?.finalValidations ?? 0} final reviews`
                          : `${u._count?.entries ?? 0} entries`}
                      </td>
                      <td>
                        <span
                          className={
                            u.isActive
                              ? 'status-pill status-pill--validated'
                              : 'status-pill status-pill--rejected'
                          }
                        >
                          {u.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          disabled={u.id === currentUser?.id}
                          onClick={() => toggleStatus(u)}
                          className="btn btn--secondary btn--sm"
                        >
                          {u.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
