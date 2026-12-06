import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { fetchQueueCounts, QUEUE_UPDATED_EVENT } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { RoleBadge } from './StatusBadge';

function formatBadgeCount(count) {
  if (!Number.isFinite(count) || count <= 0) return null;
  return count > 99 ? '99+' : String(count);
}

export function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [queueCounts, setQueueCounts] = useState(null);

  const loadQueueCounts = useCallback(async () => {
    if (!user) return;
    try {
      const counts = await fetchQueueCounts();
      setQueueCounts(counts);
    } catch {
      // Keep existing badge counts if a transient refresh fails
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setQueueCounts(null);
      return undefined;
    }

    loadQueueCounts();

    const handleQueueUpdated = () => {
      loadQueueCounts();
    };

    const handleWindowFocus = () => {
      loadQueueCounts();
    };

    window.addEventListener(QUEUE_UPDATED_EVENT, handleQueueUpdated);
    window.addEventListener('focus', handleWindowFocus);
    const timer = window.setInterval(loadQueueCounts, 30000);

    return () => {
      window.removeEventListener(QUEUE_UPDATED_EVENT, handleQueueUpdated);
      window.removeEventListener('focus', handleWindowFocus);
      window.clearInterval(timer);
    };
  }, [user, location.pathname, loadQueueCounts]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const navItems = [
    {
      to: '/',
      abbr: 'RI',
      label: 'All Records',
      countKey: 'total',
      countTone: 'muted',
      show: true,
      end: true,
    },
    {
      to: '/data-entry',
      abbr: 'Da',
      label: 'Data Entry',
      countKey: 'pendingDataEntry',
      countTone: 'amber',
      show: user?.role === 'DATA_ENTRY_CLERK' || user?.role === 'SUPER_ADMIN',
    },
    {
      to: '/validation',
      abbr: 'Va',
      label: 'Validation',
      countKey: 'pendingValidation',
      countTone: 'amber',
      show: user?.role === 'VALIDATOR' || user?.role === 'SUPER_ADMIN',
    },
    {
      to: '/final-validation',
      abbr: 'FV',
      label: '3rd Validator',
      countKey: 'pendingFinalValidation',
      countTone: 'red',
      show:
        user?.role === 'FINAL_VALIDATOR' ||
        user?.role === 'VALIDATOR' ||
        user?.role === 'SUPER_ADMIN',
    },
    {
      to: '/letters/upload',
      abbr: 'Up',
      label: 'Upload Scan',
      show: user?.role === 'SUPER_ADMIN',
    },
    {
      to: '/analytics',
      abbr: 'An',
      label: 'Analytics',
      show: user?.role === 'SUPER_ADMIN' || user?.role === 'FINAL_VALIDATOR',
    },
    {
      to: '/admin/users',
      abbr: 'Us',
      label: 'Staff Users',
      show: user?.role === 'SUPER_ADMIN',
    },
  ].filter((item) => item.show);

  return (
    <div className="ap-shell">
      <aside
        className={`ap-sidebar ${sidebarOpen ? 'ap-sidebar--expanded' : ''}`}
        aria-label="Workspace roles and sections"
      >
        <div className="ap-sidebar-top">
          <button
            type="button"
            className="ap-sidebar-toggle"
            aria-expanded={sidebarOpen}
            aria-label={sidebarOpen ? 'Collapse navigation sidebar' : 'Expand navigation sidebar'}
            onClick={() => setSidebarOpen((prev) => !prev)}
          >
            {sidebarOpen ? '‹' : '›'}
          </button>
        </div>

        <nav className="ap-sidebar-nav">
          {navItems.map((item) => {
            const rawCount = item.countKey ? queueCounts?.[item.countKey] : null;
            const badgeText = formatBadgeCount(rawCount);
            const ariaLabel = badgeText
              ? `${item.label} (${rawCount} ${item.countKey === 'total' ? 'total' : 'pending'})`
              : item.label;

            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={Boolean(item.end)}
                title={ariaLabel}
                aria-label={ariaLabel}
                className={({ isActive }) =>
                  isActive ? 'ap-nav-link ap-nav-link--active' : 'ap-nav-link'
                }
              >
                <span className="ap-nav-label">{item.label}</span>
                {badgeText ? (
                  <span
                    className={`ap-nav-count ap-nav-count--${item.countTone || 'amber'}`}
                    data-testid={`nav-count-${item.countKey}`}
                  >
                    {badgeText}
                  </span>
                ) : null}
                <span className="ap-nav-badge-wrap" aria-hidden="true">
                  <span className="ap-nav-badge">{item.abbr}</span>
                  {badgeText ? (
                    <span
                      className={`ap-nav-mini-count ap-nav-count--${item.countTone || 'amber'}`}
                    >
                      {badgeText}
                    </span>
                  ) : null}
                </span>
              </NavLink>
            );
          })}
        </nav>

        <div className="ap-sidebar-bottom">
          <button
            type="button"
            onClick={handleLogout}
            className="ap-signout-btn"
            title="Sign out"
          >
            <span className="ap-nav-label">Sign out</span>
            <span className="ap-nav-badge" aria-hidden="true">
              ⎋
            </span>
          </button>
        </div>
      </aside>

      <div className="ap-main-column">
        <header className="ap-topbar">
          <Link to="/" className="ap-brand">
            <span className="ap-brand-main">LOAN</span>
            <span className="ap-brand-accent">AWARD</span>
          </Link>

          {user ? (
            <div className="ap-user-bar">
              <span className="ap-welcome">
                Welcome <strong>{user.name}</strong>
              </span>
              <RoleBadge role={user.role} />
              <button
                type="button"
                onClick={handleLogout}
                className="btn btn--secondary btn--xs"
              >
                Sign out
              </button>
            </div>
          ) : null}
        </header>

        <main className="ap-workspace-body">{children}</main>
      </div>
    </div>
  );
}
