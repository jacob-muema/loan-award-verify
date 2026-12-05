import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { DocumentPreview } from '../components/DocumentPreview';
import { FieldValidationInput } from '../components/FieldValidationBadge';
import { StatusBadge } from '../components/StatusBadge';
import { EMPTY_ENTRY_FIELDS, validateEntryFields } from '../utils/entryValidation';

export function ValidateEntryPage() {
  const { id } = useParams();
  const [letter, setLetter] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [values, setValues] = useState(EMPTY_ENTRY_FIELDS);
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const formRef = useRef(null);

  useEffect(() => {
    setLoading(true);
    apiRequest(`/letters/${id}`)
      .then((data) => setLetter(data))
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

  const handleFieldBlur = (field) => () => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const nextErrors = validateEntryFields(values);
    setErrors((prev) => ({ ...prev, [field]: nextErrors[field] }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');

    const validationErrors = validateEntryFields(values);
    setErrors(validationErrors);
    setTouched({
      borrowerFullName: true,
      vendor: true,
      awardDate: true,
      totalAmount: true,
    });

    const firstInvalid = Object.keys(validationErrors)[0];
    if (firstInvalid) {
      formRef.current?.querySelector(`[name="${firstInvalid}"]`)?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest(`/letters/${id}/validate`, {
        method: 'POST',
        body: JSON.stringify({
          borrowerFullName: values.borrowerFullName.trim(),
          vendor: values.vendor.trim(),
          awardDate: values.awardDate,
          totalAmount: Number(values.totalAmount),
        }),
      });
      setResult(res);
      setLetter(res.letter);
    } catch (err) {
      setSubmitError(err.message || 'Could not validate entry.');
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

  const fieldResults = result?.comparison?.fieldResults;

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <div className="title-with-badge">
            <h1>Validate &amp; Match — {letter.trackingCode}</h1>
            <StatusBadge status={letter.status} />
          </div>
          <p className="page-subtitle">
            Type what appears on the image (left placeholders) and match against Data Entry. Upper/lowercase matches automatically; if all 4 match, it validates immediately without going to the 3rd validator.
          </p>
        </div>
        <Link to="/" className="btn btn--secondary">
          Back to Queue
        </Link>
      </div>

      {result ? (
        <div
          className={
            result.comparison.allMatched
              ? 'alert alert--info'
              : 'alert alert--error'
          }
          role="status"
          aria-live="polite"
        >
          {result.comparison.allMatched
            ? 'All 4 fields matched (✓)! Validated directly — no 3rd validator needed.'
            : `Mismatch detected on ${result.comparison.mismatchedFields.join(', ')}. Sent to the 3rd & Final Validator.`}
        </div>
      ) : null}

      {/* LEFT: Placeholders with Blue Tick / Red X markers | RIGHT: Scanned Letter */}
      <div className="split-workspace">
        <section className="card-surface">
          <form
            ref={formRef}
            onSubmit={handleSubmit}
            noValidate
            aria-labelledby="validate-form-title"
          >
            <h2 id="validate-form-title">
              {result ? 'Validation Match Result' : 'Type From Image & Match'}
            </h2>

            {submitError ? (
              <div className="alert alert--error" role="alert">
                {submitError}
              </div>
            ) : null}

            <FieldValidationInput
              id="val-borrower"
              name="borrowerFullName"
              label="Borrower Full Name"
              value={values.borrowerFullName}
              onChange={handleFieldChange('borrowerFullName')}
              onBlur={handleFieldBlur('borrowerFullName')}
              placeholder="Type borrower full name from image"
              readOnly={Boolean(result)}
              error={!result && touched.borrowerFullName ? errors.borrowerFullName : ''}
              validationState={fieldResults?.borrowerFullName?.status}
              comparison={fieldResults?.borrowerFullName}
            />

            <FieldValidationInput
              id="val-vendor"
              name="vendor"
              label="Vendor"
              value={values.vendor}
              onChange={handleFieldChange('vendor')}
              onBlur={handleFieldBlur('vendor')}
              placeholder="Type vendor from image"
              readOnly={Boolean(result)}
              error={!result && touched.vendor ? errors.vendor : ''}
              validationState={fieldResults?.vendor?.status}
              comparison={fieldResults?.vendor}
            />

            <FieldValidationInput
              id="val-date"
              name="awardDate"
              label="Award Date"
              type="date"
              value={values.awardDate}
              onChange={handleFieldChange('awardDate')}
              onBlur={handleFieldBlur('awardDate')}
              readOnly={Boolean(result)}
              error={!result && touched.awardDate ? errors.awardDate : ''}
              validationState={fieldResults?.awardDate?.status}
              comparison={fieldResults?.awardDate}
            />

            <FieldValidationInput
              id="val-total"
              name="totalAmount"
              label="Total Amount"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              value={values.totalAmount}
              onChange={handleFieldChange('totalAmount')}
              onBlur={handleFieldBlur('totalAmount')}
              placeholder="Type total amount from image"
              readOnly={Boolean(result)}
              error={!result && touched.totalAmount ? errors.totalAmount : ''}
              validationState={fieldResults?.totalAmount?.status}
              comparison={fieldResults?.totalAmount}
            />

            <div className="form-actions">
              {!result ? (
                <button type="submit" disabled={submitting} className="btn btn--primary">
                  {submitting ? 'Matching...' : 'Validate & Match'}
                </button>
              ) : (
                <Link to={`/letters/${letter.id}`} className="btn btn--primary">
                  View Full Audit Record
                </Link>
              )}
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
    </div>
  );
}
