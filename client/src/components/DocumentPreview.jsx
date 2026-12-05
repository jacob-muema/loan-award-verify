import { useEffect, useState } from 'react';
import { fetchDocumentBlobUrl } from '../api/client';

export function DocumentPreview({
  letterId,
  hasDocument,
  documentName,
  documentMimeType,
  localFile,
}) {
  const [blobUrl, setBlobUrl] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let activeUrl = null;
    let cancelled = false;

    if (localFile) {
      activeUrl = URL.createObjectURL(localFile);
      setBlobUrl(activeUrl);
      setError(null);
      setLoading(false);
      return () => {
        if (activeUrl) URL.revokeObjectURL(activeUrl);
      };
    }

    if (!hasDocument || !letterId) {
      setBlobUrl(null);
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    fetchDocumentBlobUrl(letterId)
      .then((url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        activeUrl = url;
        setBlobUrl(url);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (activeUrl) URL.revokeObjectURL(activeUrl);
    };
  }, [letterId, hasDocument, localFile]);

  const mime = localFile?.type || documentMimeType || '';
  const displayName = localFile?.name || documentName || 'Loan Award Letter';

  if (!localFile && !hasDocument) {
    return (
      <div className="doc-preview-empty">
        <p className="doc-preview-empty-title">No scan file attached</p>
        <p className="doc-preview-empty-copy">
          This record was captured directly from a physical/external loan award letter without an uploaded PDF or image.
        </p>
      </div>
    );
  }

  return (
    <div className="doc-preview-card">
      <div className="doc-preview-header">
        <span className="doc-preview-filename">{displayName}</span>
        {blobUrl ? (
          <a
            href={blobUrl}
            target="_blank"
            rel="noreferrer"
            className="btn-link"
          >
            Open in tab
          </a>
        ) : null}
      </div>

      {loading ? <div className="skeleton-box" aria-label="Loading document preview" /> : null}
      {error ? <p className="alert alert--error">{error}</p> : null}

      {!loading && !error && blobUrl ? (
        mime === 'application/pdf' ? (
          <iframe
            src={blobUrl}
            title={`Document preview for ${displayName}`}
            className="doc-preview-frame"
          />
        ) : (
          <img
            src={blobUrl}
            alt={`Scanned loan award letter: ${displayName}`}
            className="doc-preview-image"
          />
        )
      ) : null}
    </div>
  );
}
