import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { DocumentWorkbenchViewer } from '../components/DocumentWorkbenchViewer';
import { FieldValidationInput } from '../components/FieldValidationBadge';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { EMPTY_ENTRY_FIELDS, validateEntryFields } from '../utils/entryValidation';
import { hasOpenModalDialog, isEditableTarget } from '../utils/keyboardShortcuts';

const STATUS_OPTIONS = [
  { value: '', label: '- All -' },
  { value: 'PENDING_DATA_ENTRY', label: 'Awaiting Data Entry' },
  { value: 'PENDING_VALIDATION', label: 'Awaiting Validator' },
  { value: 'PENDING_FINAL_VALIDATION', label: 'Mismatch · 3rd Validator' },
  { value: 'VALIDATED', label: 'Validated' },
  { value: 'REJECTED', label: 'Rejected' },
];

export function WorkbenchPage({ mode = 'AUTO' }) {
  const { user } = useAuth();
  const formRef = useRef(null);
  const rejectDialogRef = useRef(null);

  // Resolve active mode based on route prop or logged-in user's primary role
  const effectiveMode =
    mode !== 'AUTO'
      ? mode
      : user?.role === 'DATA_ENTRY_CLERK'
        ? 'DATA_ENTRY'
        : user?.role === 'VALIDATOR'
          ? 'VALIDATION'
          : user?.role === 'FINAL_VALIDATOR'
            ? 'FINAL_VALIDATION'
            : 'ALL';

  const lockedStatusForMode =
    effectiveMode === 'DATA_ENTRY'
      ? 'PENDING_DATA_ENTRY'
      : effectiveMode === 'VALIDATION'
        ? 'PENDING_VALIDATION'
        : effectiveMode === 'FINAL_VALIDATION'
          ? 'PENDING_FINAL_VALIDATION'
          : null;

  const [statusFilter, setStatusFilter] = useState(lockedStatusForMode ?? '');
  const [searchText, setSearchText] = useState('');
  const [vendorFilter, setVendorFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [appliedFilters, setAppliedFilters] = useState({
    status: lockedStatusForMode ?? '',
    search: '',
    vendor: '',
    dateFrom: '',
    dateTo: '',
  });

  useEffect(() => {
    const nextStatus = lockedStatusForMode ?? '';
    setStatusFilter(nextStatus);
    setAppliedFilters({
      status: nextStatus,
      search: '',
      vendor: '',
      dateFrom: '',
      dateTo: '',
    });
    setSearchText('');
    setVendorFilter('');
    setDateFrom('');
    setDateTo('');
  }, [lockedStatusForMode]);

  const [letters, setLetters] = useState([]);
  const [counts, setCounts] = useState({ total: 0 });
  const [selectedId, setSelectedId] = useState(null);
  const [selectedDetail, setSelectedDetail] = useState(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [values, setValues] = useState(EMPTY_ENTRY_FIELDS);
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [banner, setBanner] = useState(null);
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [validationResult, setValidationResult] = useState(null);
  const [finalNote, setFinalNote] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState('');
  const [showShortcuts, setShowShortcuts] = useState(false);

  const loadQueue = useCallback(
    async (preferId = null) => {
      setLoadingList(true);
      try {
        const params = new URLSearchParams();
        if (appliedFilters.status) params.set('status', appliedFilters.status);
        if (appliedFilters.search) params.set('search', appliedFilters.search);
        if (appliedFilters.vendor) params.set('vendor', appliedFilters.vendor);
        if (appliedFilters.dateFrom) params.set('dateFrom', appliedFilters.dateFrom);
        if (appliedFilters.dateTo) params.set('dateTo', appliedFilters.dateTo);

        const qs = params.toString() ? `?${params.toString()}` : '';
        const res = await apiRequest(`/letters${qs}`);
        let items = res.items || [];

        // Keep queues strictly focused on actionable records for the current operator
        if (effectiveMode === 'VALIDATION' && user) {
          items = items.filter((l) => l.dataEntryById !== user.id);
        }
        if (effectiveMode === 'FINAL_VALIDATION' && user) {
          items = items.filter(
            (l) => l.dataEntryById !== user.id && l.validatedPass2ById !== user.id,
          );
        }

        setLetters(items);
        setCounts(res.counts || { total: items.length });

        setSelectedId((prev) => {
          if (preferId && items.some((i) => i.id === preferId)) return preferId;
          if (prev && items.some((i) => i.id === prev)) return prev;
          return items[0]?.id ?? null;
        });
      } catch (err) {
        setSubmitError(err.message || 'Could not load letters');
      } finally {
        setLoadingList(false);
      }
    },
    [appliedFilters, effectiveMode, user],
  );

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  useEffect(() => {
    if (!selectedId) {
      setSelectedDetail(null);
      setValues(EMPTY_ENTRY_FIELDS);
      setValidationResult(null);
      setErrors({});
      setTouched({});
      return;
    }

    setLoadingDetail(true);
    setSubmitError('');
    setValidationResult(null);
    setBanner(null);
    setFinalNote('');
    setErrors({});
    setTouched({});

    apiRequest(`/letters/${selectedId}`)
      .then((detail) => {
        setSelectedDetail(detail);

        if (effectiveMode === 'DATA_ENTRY') {
          setValues(EMPTY_ENTRY_FIELDS);
        } else if (effectiveMode === 'VALIDATION') {
          // Strictly blind until Validate is clicked
          setValues(EMPTY_ENTRY_FIELDS);
        } else if (effectiveMode === 'FINAL_VALIDATION') {
          const fr = detail.comparison?.fieldResults;
          setValues({
            borrowerFullName: fr?.borrowerFullName?.matched
              ? fr.borrowerFullName.pass1Value
              : '',
            vendor: fr?.vendor?.matched ? fr.vendor.pass1Value : '',
            awardDate: fr?.awardDate?.matched ? fr.awardDate.pass1Value : '',
            totalAmount: fr?.totalAmount?.matched ? fr.totalAmount.pass1Value : '',
          });
        } else {
          // Registry / All view
          const entry1 = detail.entries?.find((e) => e.passNumber === 1);
          setValues({
            borrowerFullName:
              detail.finalBorrowerName ?? entry1?.borrowerFullName ?? '',
            vendor: detail.finalVendor ?? entry1?.vendor ?? '',
            awardDate: detail.finalAwardDate ?? entry1?.awardDate ?? '',
            totalAmount: detail.finalTotalAmount ?? entry1?.totalAmount ?? '',
          });
        }
      })
      .catch((err) => setSubmitError(err.message || 'Could not load letter'))
      .finally(() => setLoadingDetail(false));
  }, [selectedId, effectiveMode]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setAppliedFilters({
      status: lockedStatusForMode ?? statusFilter,
      search: searchText.trim(),
      vendor: vendorFilter.trim(),
      dateFrom,
      dateTo,
    });
  };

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

  const handlePickValue = (field) => (val) => {
    const next = { ...values, [field]: val };
    setValues(next);
    setErrors((prev) => ({ ...prev, [field]: '' }));
  };

  const advanceToNextLetter = useCallback(
    async (completedId) => {
      const remaining = letters.filter((l) => l.id !== completedId);
      const nextId = remaining[0]?.id ?? null;
      await loadQueue(nextId);
    },
    [letters, loadQueue],
  );

  const handleDataEntrySubmit = async (e) => {
    e.preventDefault();
    if (!selectedDetail) return;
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
      await apiRequest(`/letters/${selectedDetail.id}/data-entry`, {
        method: 'POST',
        body: JSON.stringify({
          borrowerFullName: values.borrowerFullName.trim(),
          vendor: values.vendor.trim(),
          awardDate: values.awardDate,
          totalAmount: Number(values.totalAmount),
        }),
      });
      await advanceToNextLetter(selectedDetail.id);
      setBanner({
        type: 'info',
        text: `Data entry saved for ${selectedDetail.trackingCode} and queued for Validator.`,
      });
    } catch (err) {
      setSubmitError(err.message || 'Failed to save data entry.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleValidateMatch = async (e) => {
    e.preventDefault();
    if (!selectedDetail) return;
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
      const res = await apiRequest(`/letters/${selectedDetail.id}/validate`, {
        method: 'POST',
        body: JSON.stringify({
          borrowerFullName: values.borrowerFullName.trim(),
          vendor: values.vendor.trim(),
          awardDate: values.awardDate,
          totalAmount: Number(values.totalAmount),
        }),
      });
      setValidationResult(res);
      setSelectedDetail(res.letter);
      setBanner({
        type: res.comparison.allMatched ? 'info' : 'error',
        text: res.comparison.allMatched
          ? `All 4 fields matched (✓)! ${res.letter.trackingCode} is VALIDATED — no 3rd validator needed.`
          : `Mismatch on ${res.comparison.mismatchedFields.join(', ')} (✗). Routed to 3rd & Final Validator.`,
      });
    } catch (err) {
      setSubmitError(err.message || 'Validation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinalApprove = async (e) => {
    e.preventDefault();
    if (!selectedDetail) return;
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
      await apiRequest(`/letters/${selectedDetail.id}/final-validate`, {
        method: 'POST',
        body: JSON.stringify({
          decision: 'APPROVE',
          borrowerFullName: values.borrowerFullName.trim(),
          vendor: values.vendor.trim(),
          awardDate: values.awardDate,
          totalAmount: Number(values.totalAmount),
          comment: finalNote.trim() || undefined,
        }),
      });
      await advanceToNextLetter(selectedDetail.id);
      setBanner({
        type: 'info',
        text: `${selectedDetail.trackingCode} resolved & locked by 3rd Validator.`,
      });
    } catch (err) {
      setSubmitError(err.message || 'Final validation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinalReject = async (e) => {
    e.preventDefault();
    if (!selectedDetail) return;
    if (!rejectReason.trim()) {
      setRejectError('Please enter a rejection reason.');
      return;
    }

    setSubmitting(true);
    setRejectError('');
    try {
      await apiRequest(`/letters/${selectedDetail.id}/final-validate`, {
        method: 'POST',
        body: JSON.stringify({
          decision: 'REJECT',
          comment: rejectReason.trim(),
        }),
      });
      rejectDialogRef.current?.close();
      setRejectReason('');
      await advanceToNextLetter(selectedDetail.id);
      setBanner({
        type: 'error',
        text: `${selectedDetail.trackingCode} rejected by 3rd Validator.`,
      });
    } catch (err) {
      setRejectError(err.message || 'Could not reject letter.');
    } finally {
      setSubmitting(false);
    }
  };

  const exportValidatedCsv = () => {
    const rows = letters.filter((l) => l.status === 'VALIDATED');
    const headers = [
      'Tracking Code',
      'Borrower Full Name',
      'Vendor',
      'Award Date',
      'Total Amount',
      'Validation Mode',
      'Validated At',
    ];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [
      headers.join(','),
      ...rows.map((r) =>
        [
          r.trackingCode,
          r.finalBorrowerName,
          r.finalVendor,
          r.finalAwardDate,
          r.finalTotalAmount,
          r.validationMode,
          r.validatedAt,
        ]
          .map(esc)
          .join(','),
      ),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'validated-loan-award-letters.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const fr =
    validationResult?.comparison?.fieldResults ||
    selectedDetail?.comparison?.fieldResults;

  const markerForField = (field) => {
    if (effectiveMode === 'DATA_ENTRY') return undefined;
    if (effectiveMode === 'VALIDATION' && !validationResult) return undefined;
    if (selectedDetail?.status === 'VALIDATED' && !fr) return 'MATCH';
    return fr?.[field]?.status;
  };

  const isReadOnlyForm =
    effectiveMode === 'ALL' ||
    (effectiveMode === 'VALIDATION' && Boolean(validationResult)) ||
    (effectiveMode === 'DATA_ENTRY' && user?.role !== 'DATA_ENTRY_CLERK') ||
    (effectiveMode === 'VALIDATION' && user?.role !== 'VALIDATOR') ||
    (effectiveMode === 'FINAL_VALIDATION' &&
      user?.role !== 'FINAL_VALIDATOR' &&
      user?.role !== 'VALIDATOR');

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (rejectDialogRef.current?.open || hasOpenModalDialog()) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        if (!selectedDetail || submitting) return;

        if (effectiveMode === 'VALIDATION' && validationResult) {
          e.preventDefault();
          advanceToNextLetter(selectedDetail.id);
          return;
        }

        if (
          !isReadOnlyForm &&
          (effectiveMode === 'DATA_ENTRY' ||
            effectiveMode === 'VALIDATION' ||
            effectiveMode === 'FINAL_VALIDATION')
        ) {
          e.preventDefault();
          formRef.current?.requestSubmit();
        }
        return;
      }

      if (
        e.key === '?' &&
        !isEditableTarget(e.target) &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey
      ) {
        e.preventDefault();
        setShowShortcuts((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    selectedDetail,
    submitting,
    effectiveMode,
    validationResult,
    isReadOnlyForm,
    advanceToNextLetter,
  ]);

  const modeHeading =
    effectiveMode === 'DATA_ENTRY'
      ? 'Data Entry'
      : effectiveMode === 'VALIDATION'
        ? 'Validation'
        : effectiveMode === 'FINAL_VALIDATION'
          ? '3rd & Final Validation'
          : 'All Loan Award Letters';

  return (
    <div className="ap-split-screen">
      {/* LEFT PANE: SEARCH + CAPTURED 2-COLUMN FIELDS + ACTION BUTTONS */}
      <section className="ap-left-pane" aria-label={`${modeHeading} workspace`}>
        <div className="ap-search-card">
          <div className="ap-search-header">
            <h1 className="ap-section-kicker">SEARCH · {modeHeading.toUpperCase()}</h1>
            {user?.role === 'SUPER_ADMIN' ? (
              <div className="ap-header-mini-actions">
                <Link to="/letters/upload" className="btn btn--primary btn--xs">
                  + Upload Scan
                </Link>
                {letters.some((l) => l.status === 'VALIDATED') ? (
                  <button
                    type="button"
                    onClick={exportValidatedCsv}
                    className="btn btn--secondary btn--xs"
                  >
                    Export CSV
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          <search>
            <form onSubmit={handleSearchSubmit} className="ap-search-form">
              <div className="ap-search-grid">
                <div className="ap-search-field">
                  <label htmlFor="wb-search">SEARCH CODE / BORROWER</label>
                  <input
                    id="wb-search"
                    type="search"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="Tracking code or borrower..."
                  />
                </div>

                {!lockedStatusForMode ? (
                  <div className="ap-search-field">
                    <label htmlFor="wb-status">LETTER STATUS</label>
                    <select
                      id="wb-status"
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                    >
                      {STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value || 'ALL'} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="ap-search-field">
                    <label htmlFor="wb-vendor-filter">VENDOR</label>
                    <input
                      id="wb-vendor-filter"
                      type="text"
                      value={vendorFilter}
                      onChange={(e) => setVendorFilter(e.target.value)}
                      placeholder={
                        effectiveMode === 'VALIDATION'
                          ? 'Hidden during blind check'
                          : 'Filter by vendor...'
                      }
                      disabled={effectiveMode === 'VALIDATION'}
                    />
                  </div>
                )}

                <div className="ap-search-field">
                  <label htmlFor="wb-date-from">UPLOADED DATE FROM</label>
                  <input
                    id="wb-date-from"
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                  />
                </div>

                <div className="ap-search-field">
                  <label htmlFor="wb-date-to">UPLOADED DATE TO</label>
                  <input
                    id="wb-date-to"
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                  />
                </div>
              </div>

              <div className="ap-search-footer">
                <button type="submit" className="btn btn--secondary btn--xs">
                  Search
                </button>
                <span className="ap-letter-count">
                  NO. OF LETTER(S): <strong>{letters.length}</strong>
                  {counts.total > letters.length ? ` (of ${counts.total})` : ''}
                </span>
              </div>
            </form>
          </search>
        </div>

        <div className="ap-captured-bar">
          <span>Captured</span>
          <div className="ap-captured-meta">
            {selectedDetail ? (
              <>
                <span>{selectedDetail.trackingCode}</span>
                <StatusBadge status={selectedDetail.status} />
              </>
            ) : null}
            <button
              type="button"
              className="ap-shortcuts-toggle"
              aria-expanded={showShortcuts}
              onClick={() => setShowShortcuts((prev) => !prev)}
              title="Toggle keyboard shortcuts (?)"
            >
              Shortcuts (?)
            </button>
          </div>
        </div>

        {showShortcuts ? (
          <div className="ap-shortcuts-strip" role="region" aria-label="Keyboard shortcuts">
            <span>
              <kbd>Ctrl</kbd>+<kbd>Enter</kbd> Submit / Advance
            </span>
            <span>
              <kbd>Alt</kbd>+<kbd>←</kbd>/<kbd>→</kbd> Prev / Next letter
            </span>
            <span>
              <kbd>+</kbd>/<kbd>−</kbd>/<kbd>0</kbd> Zoom &amp; Reset
            </span>
            <span>
              <kbd>R</kbd> / <kbd>Shift</kbd>+<kbd>R</kbd> Rotate scan
            </span>
          </div>
        ) : null}

        <div className="ap-form-panel">
          {banner ? (
            <div
              className={`alert ${banner.type === 'error' ? 'alert--error' : 'alert--info'}`}
              role="status"
              aria-live="polite"
            >
              {banner.text}
            </div>
          ) : null}

          {submitError ? (
            <div className="alert alert--error" role="alert">
              {submitError}
            </div>
          ) : null}

          {loadingList || loadingDetail ? (
            <div>
              <div className="skeleton-row" />
              <div className="skeleton-row" />
            </div>
          ) : !selectedDetail ? (
            <div className="empty-state">
              <h2>Queue is clear</h2>
              <p>
                {effectiveMode === 'DATA_ENTRY'
                  ? 'No uploaded Loan Award Letters are waiting for data entry.'
                  : effectiveMode === 'VALIDATION'
                    ? 'No letters are waiting for Step 2 validation.'
                    : effectiveMode === 'FINAL_VALIDATION'
                      ? 'No mismatches are waiting for the 3rd & Final Validator.'
                      : 'No letters match your search filters.'}
              </p>
            </div>
          ) : (
            <form
              ref={formRef}
              onSubmit={
                effectiveMode === 'DATA_ENTRY'
                  ? handleDataEntrySubmit
                  : effectiveMode === 'VALIDATION'
                    ? handleValidateMatch
                    : effectiveMode === 'FINAL_VALIDATION'
                      ? handleFinalApprove
                      : (e) => e.preventDefault()
              }
              noValidate
            >
              <div className="ap-fields-grid">
                <FieldValidationInput
                  id="wb-borrower"
                  name="borrowerFullName"
                  label="BORROWER FULL NAME"
                  value={values.borrowerFullName}
                  onChange={handleFieldChange('borrowerFullName')}
                  onBlur={handleFieldBlur('borrowerFullName')}
                  readOnly={isReadOnlyForm}
                  placeholder="Enter borrower full name"
                  error={
                    !isReadOnlyForm && touched.borrowerFullName
                      ? errors.borrowerFullName
                      : ''
                  }
                  validationState={markerForField('borrowerFullName')}
                  comparison={
                    effectiveMode === 'FINAL_VALIDATION' ||
                    (effectiveMode === 'VALIDATION' && validationResult) ||
                    effectiveMode === 'ALL'
                      ? fr?.borrowerFullName
                      : undefined
                  }
                  onPickValue={
                    effectiveMode === 'FINAL_VALIDATION' && !isReadOnlyForm
                      ? handlePickValue('borrowerFullName')
                      : undefined
                  }
                />

                <FieldValidationInput
                  id="wb-total"
                  name="totalAmount"
                  label="TOTAL AMOUNT"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0.01"
                  value={values.totalAmount}
                  onChange={handleFieldChange('totalAmount')}
                  onBlur={handleFieldBlur('totalAmount')}
                  readOnly={isReadOnlyForm}
                  placeholder="0.00"
                  error={
                    !isReadOnlyForm && touched.totalAmount
                      ? errors.totalAmount
                      : ''
                  }
                  validationState={markerForField('totalAmount')}
                  comparison={
                    effectiveMode === 'FINAL_VALIDATION' ||
                    (effectiveMode === 'VALIDATION' && validationResult) ||
                    effectiveMode === 'ALL'
                      ? fr?.totalAmount
                      : undefined
                  }
                  onPickValue={
                    effectiveMode === 'FINAL_VALIDATION' && !isReadOnlyForm
                      ? handlePickValue('totalAmount')
                      : undefined
                  }
                />

                <FieldValidationInput
                  id="wb-date"
                  name="awardDate"
                  label="AWARD DATE"
                  type="date"
                  value={values.awardDate}
                  onChange={handleFieldChange('awardDate')}
                  onBlur={handleFieldBlur('awardDate')}
                  readOnly={isReadOnlyForm}
                  error={
                    !isReadOnlyForm && touched.awardDate ? errors.awardDate : ''
                  }
                  validationState={markerForField('awardDate')}
                  comparison={
                    effectiveMode === 'FINAL_VALIDATION' ||
                    (effectiveMode === 'VALIDATION' && validationResult) ||
                    effectiveMode === 'ALL'
                      ? fr?.awardDate
                      : undefined
                  }
                  onPickValue={
                    effectiveMode === 'FINAL_VALIDATION' && !isReadOnlyForm
                      ? handlePickValue('awardDate')
                      : undefined
                  }
                />

                <FieldValidationInput
                  id="wb-vendor"
                  name="vendor"
                  label="VENDOR"
                  value={values.vendor}
                  onChange={handleFieldChange('vendor')}
                  onBlur={handleFieldBlur('vendor')}
                  readOnly={isReadOnlyForm}
                  placeholder="Enter vendor / institution"
                  error={!isReadOnlyForm && touched.vendor ? errors.vendor : ''}
                  validationState={markerForField('vendor')}
                  comparison={
                    effectiveMode === 'FINAL_VALIDATION' ||
                    (effectiveMode === 'VALIDATION' && validationResult) ||
                    effectiveMode === 'ALL'
                      ? fr?.vendor
                      : undefined
                  }
                  onPickValue={
                    effectiveMode === 'FINAL_VALIDATION' && !isReadOnlyForm
                      ? handlePickValue('vendor')
                      : undefined
                  }
                />
              </div>

              {effectiveMode === 'FINAL_VALIDATION' && !isReadOnlyForm ? (
                <div className="form-group">
                  <label htmlFor="wb-final-note" className="ap-field-label">
                    VALIDATOR NOTE (OPTIONAL)
                  </label>
                  <input
                    id="wb-final-note"
                    type="text"
                    value={finalNote}
                    onChange={(e) => setFinalNote(e.target.value)}
                    placeholder="Reason or verification note"
                    className="standalone-input"
                  />
                </div>
              ) : null}

              <div className="ap-action-bar">
                {effectiveMode === 'DATA_ENTRY' && !isReadOnlyForm ? (
                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn btn--green"
                  >
                    {submitting ? 'Saving...' : 'Save & Continue'}
                  </button>
                ) : null}

                {effectiveMode === 'VALIDATION' && !isReadOnlyForm && !validationResult ? (
                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn btn--primary"
                  >
                    {submitting ? 'Matching...' : '✓ Validate'}
                  </button>
                ) : null}

                {effectiveMode === 'VALIDATION' && validationResult ? (
                  <button
                    type="button"
                    className="btn btn--green"
                    onClick={() => advanceToNextLetter(selectedDetail.id)}
                  >
                    Save &amp; Continue →
                  </button>
                ) : null}

                {effectiveMode === 'FINAL_VALIDATION' && !isReadOnlyForm ? (
                  <>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="btn btn--primary"
                    >
                      {submitting ? 'Approving...' : '✓ Approve & Continue'}
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      className="btn btn--danger"
                      onClick={() => rejectDialogRef.current?.showModal()}
                    >
                      ✗ Reject
                    </button>
                  </>
                ) : null}

                <Link
                  to={`/letters/${selectedDetail.id}`}
                  className="btn btn--sky"
                >
                  Open Audit Log
                </Link>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* RIGHT PANE: THUMBNAIL STRIP + ZOOM/ROTATE DOCUMENT VIEWER */}
      <DocumentWorkbenchViewer
        letters={letters}
        selectedLetter={selectedDetail}
        onSelectLetter={(id) => setSelectedId(id)}
      />

      <dialog ref={rejectDialogRef} className="modal-dialog" aria-labelledby="wb-reject-title">
        <form onSubmit={handleFinalReject} noValidate>
          <h2 id="wb-reject-title">Reject Loan Award Letter</h2>
          <p className="page-subtitle">
            Enter the rejection reason for {selectedDetail?.trackingCode}.
          </p>

          {rejectError ? (
            <div className="alert alert--error" role="alert">
              {rejectError}
            </div>
          ) : null}

          <div className="form-group">
            <label htmlFor="wb-reject-reason" className="field-label">
              Rejection Reason <span className="required-mark">*</span>
            </label>
            <textarea
              id="wb-reject-reason"
              rows={3}
              required
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Unreadable scan / mismatched amount"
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
