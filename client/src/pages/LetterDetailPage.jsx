import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { DocumentPreview } from '../components/DocumentPreview';
import { FieldValidationInput } from '../components/FieldValidationBadge';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';

export function LetterDetailPage() {
  const { id } = useParams();
  const location = useLocation();
  const { user } = useAuth();
  const [letter, setLetter] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    apiRequest(`/letters/${id}`)
      .then((data) => setLetter(data))
      .catch((err) => setError(err.message || 'Could not load letter'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="card-surface">
        <div className="skeleton-row" />
        <div className="skeleton-row" />
      </div>
    );
  }

  if (error || !letter) {
    return (
      <div className="alert alert--error" role="alert">
        {error || 'Letter not found'}
      </div>
    );
  }

  const entry1 = letter.entries?.find((e) => e.passNumber === 1);
  const fr = letter.comparison?.fieldResults;

  const canEnterData =
    user?.role === 'DATA_ENTRY_CLERK' &&
    letter.status === 'PENDING_DATA_ENTRY';

  const canValidate =
    user?.role === 'VALIDATOR' &&
    letter.status === 'PENDING_VALIDATION' &&
    letter.dataEntryById !== user.id;

  const canRunFinal =
    (user?.role === 'FINAL_VALIDATOR' || user?.role === 'VALIDATOR') &&
    letter.status === 'PENDING_FINAL_VALIDATION' &&
    letter.dataEntryById !== user.id &&
    letter.validatedPass2ById !== user.id;

  const displayValue = (field, finalKey) => {
    if (letter.blindMode) return 'Hidden until Validator completes check';
    return letter[finalKey] ?? entry1?.[field] ?? '';
  };

  const markerForField = (field) => {
    if (letter.status === 'VALIDATED' && !fr) return 'MATCH';
    return fr?.[field]?.status;
  };

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <div className="title-with-badge">
            <h1>{letter.trackingCode}</h1>
            <StatusBadge status={letter.status} />
          </div>
          <p className="page-subtitle">
            {letter.validationMode === 'DUAL_ENTRY_AUTO_MATCH'
              ? 'Validated directly at Step 2 (all 4 fields matched case-insensitively — no 3rd validator needed)'
              : letter.validationMode === 'THIRD_VALIDATOR_RESOLVED'
                ? 'Resolved and locked by 3rd & Final Validator'
                : letter.title || 'Loan Award Letter tracking & audit trail'}
          </p>
        </div>

        <div className="header-actions">
          {canEnterData ? (
            <Link to={`/letters/${letter.id}/data-entry`} className="btn btn--primary">
              Enter Data From Scan
            </Link>
          ) : null}
          {canValidate ? (
            <Link to={`/letters/${letter.id}/validate`} className="btn btn--primary">
              Validate &amp; Match
            </Link>
          ) : null}
          {canRunFinal ? (
            <Link
              to={`/letters/${letter.id}/final-validate`}
              className="btn btn--primary"
            >
              Open 3rd Final Validation
            </Link>
          ) : null}
          <Link to="/" className="btn btn--secondary">
            Back to Queue
          </Link>
        </div>
      </div>

      {location.state?.banner ? (
        <div className="alert alert--info" role="status">
          {location.state.banner}
        </div>
      ) : null}

      {letter.status === 'REJECTED' && letter.finalValidatorNotes ? (
        <div className="alert alert--error" role="alert">
          <strong>Rejection Reason:</strong> {letter.finalValidatorNotes}
        </div>
      ) : null}

      {/* LEFT: Captured Fields & Markers | RIGHT: Scanned Award Letter */}
      <div className="split-workspace">
        <section className="card-surface">
          <h2>Captured Fields &amp; Validation Markers</h2>

          {letter.blindMode ? (
            <div className="alert alert--info">
              Data Entry values are hidden for blind validation. Click{' '}
              <strong>Validate &amp; Match</strong> to type from the scanned letter.
            </div>
          ) : null}

          <FieldValidationInput
            id="detail-borrower"
            name="borrowerFullName"
            label="Borrower Full Name"
            value={displayValue('borrowerFullName', 'finalBorrowerName')}
            readOnly
            required={false}
            placeholder="Awaiting Data Entry Clerk"
            validationState={markerForField('borrowerFullName')}
            comparison={fr?.borrowerFullName}
          />

          <FieldValidationInput
            id="detail-vendor"
            name="vendor"
            label="Vendor"
            value={displayValue('vendor', 'finalVendor')}
            readOnly
            required={false}
            placeholder="Awaiting Data Entry Clerk"
            validationState={markerForField('vendor')}
            comparison={fr?.vendor}
          />

          <FieldValidationInput
            id="detail-date"
            name="awardDate"
            label="Award Date"
            value={displayValue('awardDate', 'finalAwardDate')}
            readOnly
            required={false}
            placeholder="Awaiting Data Entry Clerk"
            validationState={markerForField('awardDate')}
            comparison={fr?.awardDate}
          />

          <FieldValidationInput
            id="detail-total"
            name="totalAmount"
            label="Total Amount"
            value={displayValue('totalAmount', 'finalTotalAmount')}
            readOnly
            required={false}
            placeholder="Awaiting Data Entry Clerk"
            validationState={markerForField('totalAmount')}
            comparison={fr?.totalAmount}
          />

          {letter.finalValidator ? (
            <p className="field-hint">
              Final Validator: <strong>{letter.finalValidator.name}</strong>
              {letter.finalValidatorNotes ? ` — "${letter.finalValidatorNotes}"` : ''}
            </p>
          ) : null}
        </section>

        <section className="card-surface" aria-label="Scanned Loan Award Letter">
          <h2>Scanned Loan Award Letter</h2>
          <DocumentPreview
            letterId={letter.id}
            hasDocument={letter.hasDocument}
            documentName={letter.documentName}
            documentMimeType={letter.documentMimeType}
          />
        </section>
      </div>

      <section className="card-surface">
        <h2>Audit Trail</h2>
        {letter.logs?.length ? (
          <ul className="audit-list">
            {letter.logs.map((log) => (
              <li key={log.id} className="audit-item">
                <div>
                  <strong>{log.action.replace(/_/g, ' ')}</strong>
                  <span className="audit-actor">
                    {' '}
                    by {log.actor?.name || 'System'} ({log.actor?.role})
                  </span>
                </div>
                <time className="audit-time">
                  {new Date(log.createdAt).toLocaleString()}
                </time>
              </li>
            ))}
          </ul>
        ) : (
          <p className="field-hint">No audit entries yet.</p>
        )}
      </section>
    </div>
  );
}
