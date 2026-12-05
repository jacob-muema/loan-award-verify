import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { DocumentPreview } from '../components/DocumentPreview';
import { FieldValidationInput } from '../components/FieldValidationBadge';
import { StatusBadge } from '../components/StatusBadge';
import { validateEntryFields } from '../utils/entryValidation';

export function FinalValidationPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const rejectDialogRef = useRef(null);
  const formRef = useRef(null);

  const [letter, setLetter] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [values, setValues] = useState({
    borrowerFullName: '',
    vendor: '',
    awardDate: '',
    totalAmount: '',
  });
  const [comment, setComment] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState('');
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setLoading(true);
    apiRequest(`/letters/${id}`)
      .then((data) => {
        setLetter(data);
        const fr = data.comparison?.fieldResults;
        if (fr) {
          setValues({
            borrowerFullName: fr.borrowerFullName.matched
              ? fr.borrowerFullName.pass1Value
              : '',
            vendor: fr.vendor.matched ? fr.vendor.pass1Value : '',
            awardDate: fr.awardDate.matched ? fr.awardDate.pass1Value : '',
            totalAmount: fr.totalAmount.matched ? fr.totalAmount.pass1Value : '',
          });
        }
      })
      .catch((err) => setLoadError(err.message || 'Failed to load letter'))
      .finally(() => setLoading(false));
  }, [id]);

  const handleFieldChange = (field) => (e) => {
    const next = { ...values, [field]: e.target.value };
    setValues(next);
    if (errors[field]) {
      const nextErrors = validateEntryFields(next);
      setErrors((prev) => ({ ...prev, [field]: nextErrors[field] }));
    }
  };

  const handlePickValue = (field) => (val) => {
    const next = { ...values, [field]: val };
    setValues(next);
    setErrors((prev) => ({ ...prev, [field]: '' }));
  };

  const handleApprove = async (e) => {
    e.preventDefault();
    setSubmitError('');

    const validationErrors = validateEntryFields(values);
    setErrors(validationErrors);
    const firstInvalid = Object.keys(validationErrors)[0];
    if (firstInvalid) {
      formRef.current?.querySelector(`[name="${firstInvalid}"]`)?.focus();
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest(`/letters/${id}/final-validate`, {
        method: 'POST',
        body: JSON.stringify({
          decision: 'APPROVE',
          borrowerFullName: values.borrowerFullName.trim(),
          vendor: values.vendor.trim(),
          awardDate: values.awardDate,
          totalAmount: Number(values.totalAmount),
          comment: comment.trim() || undefined,
        }),
      });
      navigate(`/letters/${id}`, {
        state: { banner: '3rd & Final Validation approved and locked.' },
      });
    } catch (err) {
      setSubmitError(err.message || 'Could not finalize validation.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    if (!rejectReason.trim()) {
      setRejectError('Please provide a reason for rejecting this letter.');
      return;
    }

    setSubmitting(true);
    setRejectError('');
    try {
      await apiRequest(`/letters/${id}/final-validate`, {
        method: 'POST',
        body: JSON.stringify({
          decision: 'REJECT',
          comment: rejectReason.trim(),
        }),
      });
      rejectDialogRef.current?.close();
      navigate(`/letters/${id}`, {
        state: { banner: 'Loan award letter rejected by 3rd & Final Validator.' },
      });
    } catch (err) {
      setRejectError(err.message || 'Rejection failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="card-surface">
        <div className="skeleton-row" />
        <div className="skeleton-row" />
      </div>
    );
  }

  if (loadError || !letter) {
    return (
      <div className="alert alert--error" role="alert">
        {loadError || 'Letter not found'}
      </div>
    );
  }

  const fr = letter.comparison?.fieldResults;

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <div className="title-with-badge">
            <h1>3rd &amp; Final Validator ({letter.trackingCode})</h1>
            <StatusBadge status={letter.status} />
          </div>
          <p className="page-subtitle">
            Matched fields show a blue tick (✓). Mismatched fields show a red X (✗) on the left—compare against the scanned letter on the right and confirm the final value.
          </p>
        </div>
        <Link to="/" className="btn btn--secondary">
          Back to Queue
        </Link>
      </div>

      {/* LEFT: Fields with Blue Tick / Red X | RIGHT: Scanned Award Letter */}
      <div className="split-workspace">
        <section className="card-surface">
          <form
            ref={formRef}
            onSubmit={handleApprove}
            noValidate
            aria-labelledby="final-val-title"
          >
            <h2 id="final-val-title">Resolve &amp; Confirm Final Fields</h2>

            {submitError ? (
              <div className="alert alert--error" role="alert">
                {submitError}
              </div>
            ) : null}

            <FieldValidationInput
              id="final-borrower"
              name="borrowerFullName"
              label="Borrower Full Name"
              value={values.borrowerFullName}
              onChange={handleFieldChange('borrowerFullName')}
              placeholder="Select Entry 1 / Entry 2 or type corrected name"
              error={errors.borrowerFullName}
              validationState={fr?.borrowerFullName?.status}
              comparison={fr?.borrowerFullName}
              onPickValue={handlePickValue('borrowerFullName')}
            />

            <FieldValidationInput
              id="final-vendor"
              name="vendor"
              label="Vendor"
              value={values.vendor}
              onChange={handleFieldChange('vendor')}
              placeholder="Select Entry 1 / Entry 2 or type corrected vendor"
              error={errors.vendor}
              validationState={fr?.vendor?.status}
              comparison={fr?.vendor}
              onPickValue={handlePickValue('vendor')}
            />

            <FieldValidationInput
              id="final-date"
              name="awardDate"
              label="Award Date"
              type="date"
              value={values.awardDate}
              onChange={handleFieldChange('awardDate')}
              error={errors.awardDate}
              validationState={fr?.awardDate?.status}
              comparison={fr?.awardDate}
              onPickValue={handlePickValue('awardDate')}
            />

            <FieldValidationInput
              id="final-total"
              name="totalAmount"
              label="Total Amount"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              value={values.totalAmount}
              onChange={handleFieldChange('totalAmount')}
              placeholder="Select Entry 1 / Entry 2 or type corrected total"
              error={errors.totalAmount}
              validationState={fr?.totalAmount?.status}
              comparison={fr?.totalAmount}
              onPickValue={handlePickValue('totalAmount')}
            />

            <div className="form-group">
              <label htmlFor="final-comment" className="field-label">
                Validator Resolution Note (optional)
              </label>
              <textarea
                id="final-comment"
                name="comment"
                rows={2}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="e.g. Confirmed total against scanned letter"
                className="standalone-input"
              />
            </div>

            <div className="form-actions">
              <button type="submit" disabled={submitting} className="btn btn--primary">
                {submitting ? 'Finalizing...' : 'Approve & Lock Validation'}
              </button>
              <button
                type="button"
                disabled={submitting}
                className="btn btn--danger"
                onClick={() => rejectDialogRef.current?.showModal()}
              >
                Reject Letter
              </button>
            </div>
          </form>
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

      <dialog ref={rejectDialogRef} className="modal-dialog" aria-labelledby="reject-title">
        <form onSubmit={handleRejectSubmit} noValidate>
          <h2 id="reject-title">Reject Loan Award Letter</h2>
          <p className="page-subtitle">
            Rejection is final and locks {letter.trackingCode}. Enter the reason below.
          </p>

          {rejectError ? (
            <div className="alert alert--error" role="alert">
              {rejectError}
            </div>
          ) : null}

          <div className="form-group">
            <label htmlFor="reject-reason" className="field-label">
              Rejection Reason <span className="required-mark" aria-hidden="true">*</span>
            </label>
            <textarea
              id="reject-reason"
              name="rejectReason"
              rows={3}
              required
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Scan illegible / amount mismatch"
              className="standalone-input"
            />
          </div>

          <div className="form-actions">
            <button type="submit" disabled={submitting} className="btn btn--danger">
              Confirm Reject
            </button>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => rejectDialogRef.current?.close()}
            >
              Cancel
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
