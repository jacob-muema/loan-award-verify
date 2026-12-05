import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { DocumentPreview } from '../components/DocumentPreview';
import { FieldValidationInput } from '../components/FieldValidationBadge';
import { StatusBadge } from '../components/StatusBadge';
import { EMPTY_ENTRY_FIELDS, validateEntryFields } from '../utils/entryValidation';

export function DataEntryPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const formRef = useRef(null);

  const [letter, setLetter] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [values, setValues] = useState(EMPTY_ENTRY_FIELDS);
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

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
      const updated = await apiRequest(`/letters/${id}/data-entry`, {
        method: 'POST',
        body: JSON.stringify({
          borrowerFullName: values.borrowerFullName.trim(),
          vendor: values.vendor.trim(),
          awardDate: values.awardDate,
          totalAmount: Number(values.totalAmount),
        }),
      });
      navigate(`/letters/${updated.id}`, {
        state: {
          banner: `Data entry saved for ${updated.trackingCode}. Sent to Validator for matching.`,
        },
      });
    } catch (err) {
      setSubmitError(err.message || 'Could not submit data entry.');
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

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <div className="title-with-badge">
            <h1>Data Entry — {letter.trackingCode}</h1>
            <StatusBadge status={letter.status} />
          </div>
          <p className="page-subtitle">
            Read the scanned award letter on the right and key the 4 fields into the placeholders on the left.
          </p>
        </div>
        <Link to="/" className="btn btn--secondary">
          Back to Queue
        </Link>
      </div>

      {/* LEFT: Placeholders to key data | RIGHT: Scanned Award Letter image */}
      <div className="split-workspace">
        <section className="card-surface">
          <form
            ref={formRef}
            onSubmit={handleSubmit}
            noValidate
            aria-labelledby="data-entry-title"
          >
            <h2 id="data-entry-title">Key In Loan Award Fields</h2>

            {submitError ? (
              <div className="alert alert--error" role="alert">
                {submitError}
              </div>
            ) : null}

            <FieldValidationInput
              id="entry-borrower"
              name="borrowerFullName"
              label="Borrower Full Name"
              value={values.borrowerFullName}
              onChange={handleFieldChange('borrowerFullName')}
              onBlur={handleFieldBlur('borrowerFullName')}
              placeholder="Enter borrower full name from image"
              error={touched.borrowerFullName ? errors.borrowerFullName : ''}
            />

            <FieldValidationInput
              id="entry-vendor"
              name="vendor"
              label="Vendor"
              value={values.vendor}
              onChange={handleFieldChange('vendor')}
              onBlur={handleFieldBlur('vendor')}
              placeholder="Enter vendor / institution from image"
              error={touched.vendor ? errors.vendor : ''}
            />

            <FieldValidationInput
              id="entry-date"
              name="awardDate"
              label="Award Date"
              type="date"
              value={values.awardDate}
              onChange={handleFieldChange('awardDate')}
              onBlur={handleFieldBlur('awardDate')}
              error={touched.awardDate ? errors.awardDate : ''}
            />

            <FieldValidationInput
              id="entry-total"
              name="totalAmount"
              label="Total Amount"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              value={values.totalAmount}
              onChange={handleFieldChange('totalAmount')}
              onBlur={handleFieldBlur('totalAmount')}
              placeholder="Enter total amount from image"
              error={touched.totalAmount ? errors.totalAmount : ''}
            />

            <div className="form-actions">
              <button type="submit" disabled={submitting} className="btn btn--primary">
                {submitting ? 'Submitting...' : 'Submit Data Entry'}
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
    </div>
  );
}
