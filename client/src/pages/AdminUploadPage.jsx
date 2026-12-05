import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { DocumentPreview } from '../components/DocumentPreview';

export function AdminUploadPage() {
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!file) {
      setError('Please select a scanned Loan Award Letter image or PDF to upload.');
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      if (title.trim()) {
        formData.append('title', title.trim());
      }
      formData.append('document', file);

      const created = await apiRequest('/letters', {
        method: 'POST',
        body: formData,
      });

      navigate(`/letters/${created.id}`, {
        state: {
          banner: `Uploaded ${created.trackingCode}. It now appears in the Data Entry Clerk queue.`,
        },
      });
    } catch (err) {
      setError(err.message || 'Upload failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1>Admin — Upload Scanned Loan Award Letter</h1>
          <p className="page-subtitle">
            Upload a scanned letter (image or PDF). Once uploaded, it appears immediately for a Data Entry Clerk to key in the 4 fields.
          </p>
        </div>
        <Link to="/" className="btn btn--secondary">
          Back to Queue
        </Link>
      </div>

      <div className="split-workspace">
        <section className="card-surface">
          <form onSubmit={handleSubmit} noValidate aria-labelledby="upload-title">
            <h2 id="upload-title">Letter Upload Details</h2>

            {error ? (
              <div className="alert alert--error" role="alert">
                {error}
              </div>
            ) : null}

            <div className="form-group">
              <label htmlFor="letter-title" className="field-label">
                Document Label (optional)
              </label>
              <input
                id="letter-title"
                name="title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Batch 12 — UoN Award Letter"
                className="standalone-input"
              />
            </div>

            <div className="form-group">
              <label htmlFor="letter-file" className="field-label">
                Scanned Award Letter (PDF, PNG, JPG, WEBP, SVG){' '}
                <span className="required-mark" aria-hidden="true">
                  *
                </span>
              </label>
              <input
                id="letter-file"
                name="document"
                type="file"
                required
                accept=".pdf,.png,.jpg,.jpeg,.webp,.svg,application/pdf,image/*"
                onChange={(e) => {
                  setFile(e.target.files?.[0] || null);
                  setError('');
                }}
                className="file-input"
              />
            </div>

            <div className="form-actions">
              <button type="submit" disabled={submitting} className="btn btn--primary">
                {submitting ? 'Uploading...' : 'Upload & Send to Data Entry'}
              </button>
            </div>
          </form>
        </section>

        <section className="card-surface">
          <h2>Scanned Document Preview</h2>
          <DocumentPreview localFile={file} />
        </section>
      </div>
    </div>
  );
}
