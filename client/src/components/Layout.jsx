import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { RoleBadge } from './StatusBadge';

export function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const navItems = [
    {
      to: '/',
      abbr: 'RI',
      label: 'All Records',
      show: true,
      end: true,
    },
    {
      to: '/data-entry',
      abbr: 'Da',
      label: 'Data Entry',
      show: user?.role === 'DATA_ENTRY_CLERK' || user?.role === 'SUPER_ADMIN',
    },
    {
      to: '/validation',
      abbr: 'Va',
      label: 'Validation',
      show: user?.role === 'VALIDATOR' || user?.role === 'SUPER_ADMIN',
    },
    {
      to: '/final-validation',
      abbr: 'FV',
      label: '3rd Validator',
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
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={Boolean(item.end)}
              title={item.label}
              className={({ isActive }) =>
                isActive ? 'ap-nav-link ap-nav-link--active' : 'ap-nav-link'
              }
            >
              <span className="ap-nav-label">{item.label}</span>
              <span className="ap-nav-badge" aria-hidden="true">
                {item.abbr}
              </span>
            </NavLink>
          ))}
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
