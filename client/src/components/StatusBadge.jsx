const STATUS_CONFIG = {
  PENDING_DATA_ENTRY: {
    label: 'Awaiting Data Entry',
    className: 'status-pill status-pill--pending1',
  },
  PENDING_VALIDATION: {
    label: 'Awaiting Validator',
    className: 'status-pill status-pill--pending2',
  },
  PENDING_FINAL_VALIDATION: {
    label: 'Mismatch · 3rd Validator',
    className: 'status-pill status-pill--mismatch',
  },
  VALIDATED: {
    label: 'Validated',
    className: 'status-pill status-pill--validated',
  },
  REJECTED: {
    label: 'Rejected',
    className: 'status-pill status-pill--rejected',
  },
};

export function StatusBadge({ status }) {
  const cfg = STATUS_CONFIG[status] || {
    label: status,
    className: 'status-pill',
  };
  return <span className={cfg.className}>{cfg.label}</span>;
}

const ROLE_LABELS = {
  SUPER_ADMIN: 'Super Admin',
  DATA_ENTRY_CLERK: 'Data Entry Clerk',
  VALIDATOR: 'Validator',
  FINAL_VALIDATOR: '3rd & Final Validator',
};

export function RoleBadge({ role }) {
  return (
    <span className={`role-pill role-pill--${String(role).toLowerCase()}`}>
      {ROLE_LABELS[role] || role}
    </span>
  );
}
