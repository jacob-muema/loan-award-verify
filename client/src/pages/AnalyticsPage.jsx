import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { downloadLettersCsv, fetchAnalytics } from '../api/client';
import { RoleBadge } from '../components/StatusBadge';

function formatCurrencyAmount(value) {
  const numeric = Number(value ?? 0);
  if (!Number.isFinite(numeric)) return '0.00';
  return numeric.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function AnalyticsPage() {
  const [vendor, setVendor] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [appliedFilters, setAppliedFilters] = useState({
    vendor: '',
    dateFrom: '',
    dateTo: '',
  });

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exportStatus, setExportStatus] = useState(null);
  const [exportingScope, setExportingScope] = useState(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await fetchAnalytics(appliedFilters);
      setData(result);
    } catch (err) {
      setError(err.message || 'Failed to load analytics.');
    } finally {
      setLoading(false);
    }
  }, [appliedFilters]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const handleApplyFilters = (e) => {
    e.preventDefault();
    setExportStatus(null);
    setAppliedFilters({
      vendor: vendor.trim(),
      dateFrom,
      dateTo,
    });
  };

  const handleResetFilters = () => {
    setVendor('');
    setDateFrom('');
    setDateTo('');
    setExportStatus(null);
    setAppliedFilters({ vendor: '', dateFrom: '', dateTo: '' });
  };

  const handleExport = async (statusScope) => {
    setExportingScope(statusScope);
    setExportStatus(null);
    try {
      const fileName = await downloadLettersCsv({
        ...appliedFilters,
        status: statusScope,
      });
      setExportStatus({
        type: 'info',
        text: `Downloaded ${fileName}.`,
      });
    } catch (err) {
      setExportStatus({
        type: 'error',
        text: err.message || 'CSV export failed.',
      });
    } finally {
      setExportingScope(null);
    }
  };

  const summary = data?.summary;
  const fields = data?.fieldMismatchBreakdown || [];
  const vendors = data?.vendorTotals || [];
  const operators = data?.operatorActivity || [];

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1>Operations Analytics &amp; Export</h1>
          <p className="page-subtitle">
            Monitor dual-validation auto-match rates, field mismatch hotspots, vendor totals, and export verified loan award records.
          </p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="btn btn--primary btn--sm"
            disabled={loading || exportingScope !== null}
            onClick={() => handleExport('VALIDATED')}
          >
            {exportingScope === 'VALIDATED'
              ? 'Exporting...'
              : 'Export Validated CSV'}
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            disabled={loading || exportingScope !== null}
            onClick={() => handleExport('ALL')}
          >
            {exportingScope === 'ALL' ? 'Exporting...' : 'Export All Filtered CSV'}
          </button>
          <Link to="/" className="btn btn--secondary btn--sm">
            Back to Queue
          </Link>
        </div>
      </div>

      <section className="card-surface" aria-label="Analytics filters">
        <form onSubmit={handleApplyFilters} className="analytics-filter-bar">
          <div className="analytics-filter-field">
            <label htmlFor="an-vendor" className="field-label">
              Vendor
            </label>
            <input
              id="an-vendor"
              type="text"
              value={vendor}
              onChange={(e) => setVendor(e.target.value)}
              placeholder="Filter by vendor name..."
              className="standalone-input"
            />
          </div>

          <div className="analytics-filter-field">
            <label htmlFor="an-date-from" className="field-label">
              Uploaded From
            </label>
            <input
              id="an-date-from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="standalone-input"
            />
          </div>

          <div className="analytics-filter-field">
            <label htmlFor="an-date-to" className="field-label">
              Uploaded To
            </label>
            <input
              id="an-date-to"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="standalone-input"
            />
          </div>

          <div className="analytics-filter-actions">
            <button type="submit" className="btn btn--primary btn--sm">
              Apply Filters
            </button>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={handleResetFilters}
            >
              Reset
            </button>
          </div>
        </form>
      </section>

      {exportStatus ? (
        <div
          className={`alert ${exportStatus.type === 'error' ? 'alert--error' : 'alert--info'}`}
          role={exportStatus.type === 'error' ? 'alert' : 'status'}
        >
          {exportStatus.text}
        </div>
      ) : null}

      {error ? (
        <div className="alert alert--error" role="alert">
          {error}
        </div>
      ) : null}

      {loading && !data ? (
        <section className="card-surface" aria-busy="true">
          <div className="skeleton-row" />
          <div className="skeleton-row" />
          <div className="skeleton-row" />
        </section>
      ) : summary ? (
        <>
          <section className="analytics-kpi-grid" aria-label="Key metrics">
            <article className="card-surface analytics-kpi-card">
              <span className="analytics-kpi-label">Total Letters</span>
              <strong className="analytics-kpi-value">{summary.totalLetters}</strong>
              <span className="analytics-kpi-sub">
                {summary.pendingDataEntry} entry · {summary.pendingValidation} pass 2 · {summary.pendingFinalValidation} 3rd check
              </span>
            </article>

            <article className="card-surface analytics-kpi-card">
              <span className="analytics-kpi-label">Validated Awards</span>
              <strong className="analytics-kpi-value analytics-kpi-value--blue">
                {summary.validated}
              </strong>
              <span className="analytics-kpi-sub">
                Total value: {formatCurrencyAmount(summary.totalValidatedAmount)}
              </span>
            </article>

            <article className="card-surface analytics-kpi-card">
              <span className="analytics-kpi-label">First-Pass Auto-Match</span>
              <strong className="analytics-kpi-value analytics-kpi-value--green">
                {summary.autoMatchRatePct}%
              </strong>
              <span className="analytics-kpi-sub">
                {summary.autoMatchedCount} of {summary.dualPassCompleted} dual-pass checks matched
              </span>
            </article>

            <article className="card-surface analytics-kpi-card">
              <span className="analytics-kpi-label">Escalated / Rejected</span>
              <strong className="analytics-kpi-value analytics-kpi-value--red">
                {summary.escalatedCount} / {summary.rejected}
              </strong>
              <span className="analytics-kpi-sub">
                {summary.thirdValidatorResolvedCount} resolved by 3rd validator ·{' '}
                {summary.avgTurnaroundHours !== null
                  ? `${summary.avgTurnaroundHours}h avg turnaround`
                  : 'No turnaround data yet'}
              </span>
            </article>
          </section>

          <section className="card-surface" aria-labelledby="mismatch-heading">
            <h2 id="mismatch-heading">Field-Level Mismatch Hotspots (Pass 1 vs Pass 2)</h2>
            {summary.dualPassCompleted === 0 ? (
              <p className="field-hint">
                No dual-pass comparisons recorded for the selected filters yet.
              </p>
            ) : (
              <div className="analytics-bars">
                {fields.map((item) => (
                  <div key={item.field} className="analytics-bar-row">
                    <div className="analytics-bar-meta">
                      <strong>{item.label}</strong>
                      <span>
                        {item.mismatches} mismatch{item.mismatches === 1 ? '' : 'es'} /{' '}
                        {item.comparisons} checks ({item.mismatchRatePct}%)
                      </span>
                    </div>
                    <div
                      className="analytics-bar-track"
                      role="progressbar"
                      aria-valuenow={item.mismatchRatePct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`${item.label} mismatch rate`}
                    >
                      <div
                        className={`analytics-bar-fill ${
                          item.mismatches > 0
                            ? 'analytics-bar-fill--mismatch'
                            : 'analytics-bar-fill--clean'
                        }`}
                        style={{ width: `${Math.min(100, item.mismatchRatePct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="split-workspace">
            <section className="card-surface" aria-labelledby="vendor-totals-heading">
              <h2 id="vendor-totals-heading">Validated Totals by Vendor</h2>
              {vendors.length === 0 ? (
                <p className="field-hint">No validated awards match the selected filters.</p>
              ) : (
                <div className="table-wrapper">
                  <table className="responsive-table">
                    <thead>
                      <tr>
                        <th>Vendor</th>
                        <th>Validated</th>
                        <th>Total Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {vendors.map((v) => (
                        <tr key={v.vendor}>
                          <td>
                            <strong>{v.vendor}</strong>
                          </td>
                          <td>{v.validatedCount}</td>
                          <td>{formatCurrencyAmount(v.totalAmount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="card-surface" aria-labelledby="staff-activity-heading">
              <h2 id="staff-activity-heading">Staff Verification Activity</h2>
              {operators.length === 0 ? (
                <p className="field-hint">No staff verification activity recorded yet.</p>
              ) : (
                <div className="table-wrapper">
                  <table className="responsive-table">
                    <thead>
                      <tr>
                        <th>Staff Member</th>
                        <th>Role</th>
                        <th>Pass 1</th>
                        <th>Pass 2</th>
                        <th>3rd Check</th>
                      </tr>
                    </thead>
                    <tbody>
                      {operators.map((op) => (
                        <tr key={op.userId}>
                          <td>
                            <strong>{op.name}</strong>
                          </td>
                          <td>
                            <RoleBadge role={op.role} />
                          </td>
                          <td>{op.pass1Count}</td>
                          <td>{op.pass2Count}</td>
                          <td>{op.finalDecisionCount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}
