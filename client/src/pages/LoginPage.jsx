import { useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const DEMO_ACCOUNTS = [
  {
    label: 'Super Admin (Upload & Users)',
    email: 'superadmin@loanaward.dev',
    password: 'password123',
  },
  {
    label: 'Data Entry Clerk (Step 1)',
    email: 'clerk@loanaward.dev',
    password: 'password123',
  },
  {
    label: 'Validator (Step 2 Match)',
    email: 'validator@loanaward.dev',
    password: 'password123',
  },
  {
    label: '3rd & Final Validator (Step 3)',
    email: 'finalvalidator@loanaward.dev',
    password: 'password123',
  },
];

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const emailRef = useRef(null);
  const passwordRef = useRef(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!email.trim()) {
      setError('Please enter your account email.');
      emailRef.current?.focus();
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      passwordRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      await login(email, password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message || 'Sign in failed. Check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const applyDemo = (acct) => {
    setEmail(acct.email);
    setPassword(acct.password);
    setError('');
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-header">
          <span className="brand-icon brand-icon--lg" aria-hidden="true">
            ✓
          </span>
          <h1>LoanAward Verify</h1>
          <p className="auth-subtitle">
            Admin uploads scanned loan award letters. Clerks capture fields, Validators verify blindly, and mismatches escalate to the 3rd Validator.
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate aria-labelledby="login-heading">
          <h2 id="login-heading" className="visually-hidden">
            Sign in
          </h2>

          {error ? (
            <div className="alert alert--error" role="alert">
              {error}
            </div>
          ) : null}

          <div className="form-group">
            <label htmlFor="login-email" className="field-label">
              Email address <span className="required-mark" aria-hidden="true">*</span>
            </label>
            <input
              ref={emailRef}
              id="login-email"
              name="email"
              type="email"
              autoComplete="username"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@loanaward.dev"
              className="standalone-input"
            />
          </div>

          <div className="form-group">
            <div className="label-row">
              <label htmlFor="login-password" className="field-label">
                Password <span className="required-mark" aria-hidden="true">*</span>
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
              ref={passwordRef}
              id="login-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="standalone-input"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn btn--primary btn--block"
          >
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <section className="demo-box" aria-label="Quick demo accounts">
          <p className="demo-title">Demo accounts (password: password123)</p>
          <div className="demo-grid">
            {DEMO_ACCOUNTS.map((acct) => (
              <button
                key={acct.email}
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => applyDemo(acct)}
              >
                {acct.label}
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
