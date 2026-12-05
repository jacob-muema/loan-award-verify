export function ValidationMarkBadge({ status, label }) {
  if (status === 'MATCH') {
    return (
      <span
        className="validation-badge validation-badge--match"
        role="img"
        aria-label={label || 'Matched'}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 20 20"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="10" cy="10" r="9" fill="#2563eb" />
          <path
            d="M6 10.2L8.7 12.9L14.2 7.4"
            stroke="#ffffff"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span>Match</span>
      </span>
    );
  }

  if (status === 'MISMATCH') {
    return (
      <span
        className="validation-badge validation-badge--mismatch"
        role="img"
        aria-label={label || 'Mismatch'}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 20 20"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="10" cy="10" r="9" fill="#dc2626" />
          <path
            d="M6.8 6.8L13.2 13.2M13.2 6.8L6.8 13.2"
            stroke="#ffffff"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
        </svg>
        <span>Mismatch</span>
      </span>
    );
  }

  return null;
}

/**
 * Compact APSMART-style boxed placeholder field with inline Blue Tick (✓)
 * for matched values and Red X (✗) for mismatches.
 */
export function FieldValidationInput({
  id,
  name,
  label,
  type = 'text',
  value,
  onChange,
  onBlur,
  placeholder,
  required = true,
  readOnly = false,
  disabled = false,
  error,
  hint,
  inputMode,
  step,
  min,
  validationState, // 'MATCH' | 'MISMATCH' | undefined
  comparison,
  onPickValue,
}) {
  const errorId = `${id}-error`;
  const hintId = hint ? `${id}-hint` : undefined;
  const describedBy = [hintId, error ? errorId : null].filter(Boolean).join(' ') || undefined;

  const boxClass = [
    'ap-field-box',
    validationState === 'MATCH' ? 'ap-field-box--match' : '',
    validationState === 'MISMATCH' ? 'ap-field-box--mismatch' : '',
    error ? 'ap-field-box--error' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="ap-field-wrap">
      <div className={boxClass}>
        <div className="ap-field-top">
          <label htmlFor={id} className="ap-field-label">
            {label}
            {required ? (
              <span className="required-mark" aria-hidden="true">
                *
              </span>
            ) : null}
          </label>
          {validationState ? (
            <ValidationMarkBadge
              status={validationState}
              label={`${label}: ${
                validationState === 'MATCH' ? 'Matched' : 'Mismatched'
              }`}
            />
          ) : null}
        </div>

        <input
          id={id}
          name={name}
          type={type}
          value={value}
          onChange={onChange}
          onBlur={onBlur}
          placeholder={placeholder}
          required={required}
          readOnly={readOnly}
          disabled={disabled}
          inputMode={inputMode}
          step={step}
          min={min}
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={describedBy}
          className="ap-field-input"
        />
      </div>

      {hint ? (
        <p id={hintId} className="field-hint">
          {hint}
        </p>
      ) : null}

      {comparison && !comparison.matched ? (
        <div className="mismatch-compare-box" role="group" aria-label={`${label} mismatch options`}>
          <div className="mismatch-values-row">
            <div className="mismatch-chip">
              <span className="mismatch-chip-label">Data Entry:</span>
              <code>{comparison.pass1Value}</code>
              {onPickValue ? (
                <button
                  type="button"
                  className="btn-chip"
                  onClick={() => onPickValue(comparison.pass1Value)}
                >
                  Use Data Entry
                </button>
              ) : null}
            </div>

            <div className="mismatch-chip">
              <span className="mismatch-chip-label">Validator:</span>
              <code>{comparison.pass2Value}</code>
              {onPickValue ? (
                <button
                  type="button"
                  className="btn-chip"
                  onClick={() => onPickValue(comparison.pass2Value)}
                >
                  Use Validator
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {error ? (
        <p id={errorId} className="field-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
