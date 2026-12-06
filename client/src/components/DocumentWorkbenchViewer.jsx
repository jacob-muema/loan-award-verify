import { useCallback, useEffect, useState } from 'react';
import { fetchDocumentBlobUrl } from '../api/client';
import { hasOpenModalDialog, isEditableTarget } from '../utils/keyboardShortcuts';

function ThumbnailItem({ letter, index, active, onSelect }) {
  const [thumbUrl, setThumbUrl] = useState(null);
  const isImage =
    letter.documentMimeType && letter.documentMimeType.startsWith('image/');

  useEffect(() => {
    let activeUrl = null;
    let cancelled = false;

    if (!letter.hasDocument || !isImage) {
      return;
    }

    fetchDocumentBlobUrl(letter.id)
      .then((url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        activeUrl = url;
        setThumbUrl(url);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (activeUrl) URL.revokeObjectURL(activeUrl);
    };
  }, [letter.id, letter.hasDocument, isImage]);

  return (
    <button
      type="button"
      onClick={() => onSelect(letter.id)}
      className={`ap-thumb-card ${active ? 'ap-thumb-card--active' : ''}`}
      title={`${letter.trackingCode} (${letter.status})`}
      aria-current={active ? 'true' : undefined}
    >
      {thumbUrl ? (
        <img src={thumbUrl} alt="" className="ap-thumb-img" />
      ) : (
        <span className="ap-thumb-fallback">PDF</span>
      )}
      <span className="ap-thumb-index">{index + 1}</span>
    </button>
  );
}

export function DocumentWorkbenchViewer({
  letters,
  selectedLetter,
  onSelectLetter,
}) {
  const [showThumbs, setShowThumbs] = useState(true);
  const [zoomPct, setZoomPct] = useState(100);
  const [rotation, setRotation] = useState(0);
  const [blobUrl, setBlobUrl] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setZoomPct(100);
    setRotation(0);
  }, [selectedLetter?.id]);

  useEffect(() => {
    let activeUrl = null;
    let cancelled = false;

    if (!selectedLetter?.hasDocument || !selectedLetter?.id) {
      setBlobUrl(null);
      setError('');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    fetchDocumentBlobUrl(selectedLetter.id)
      .then((url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        activeUrl = url;
        setBlobUrl(url);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Could not load document');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (activeUrl) URL.revokeObjectURL(activeUrl);
    };
  }, [selectedLetter?.id, selectedLetter?.hasDocument]);

  const currentIdx = letters.findIndex((l) => l.id === selectedLetter?.id);
  const goPrev = useCallback(() => {
    if (currentIdx > 0) onSelectLetter(letters[currentIdx - 1].id);
  }, [currentIdx, letters, onSelectLetter]);
  const goNext = useCallback(() => {
    if (currentIdx >= 0 && currentIdx < letters.length - 1) {
      onSelectLetter(letters[currentIdx + 1].id);
    }
  }, [currentIdx, letters, onSelectLetter]);

  const isPdf = selectedLetter?.documentMimeType === 'application/pdf';

  useEffect(() => {
    if (!selectedLetter) return undefined;

    const handleKeyDown = (e) => {
      if (hasOpenModalDialog()) return;

      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          goPrev();
          return;
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          goNext();
          return;
        }
      }

      if (isEditableTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }

      if (isPdf) return;

      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setZoomPct((z) => Math.min(200, z + 15));
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        setZoomPct((z) => Math.max(60, z - 15));
      } else if (e.key === '0') {
        e.preventDefault();
        setZoomPct(100);
        setRotation(0);
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        setRotation((r) => (e.shiftKey ? r - 90 : r + 90));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedLetter, isPdf, goPrev, goNext]);

  return (
    <section className="ap-viewer-pane" aria-label="Scanned Award Letter Viewer">
      <div className="ap-thumb-bar">
        {showThumbs ? (
          <div className="ap-thumb-strip" role="list" aria-label="Queued award letters">
            {letters.map((letter, idx) => (
              <ThumbnailItem
                key={letter.id}
                letter={letter}
                index={idx}
                active={letter.id === selectedLetter?.id}
                onSelect={onSelectLetter}
              />
            ))}
          </div>
        ) : (
          <span className="ap-thumb-collapsed-note">
            {letters.length} letter(s) in queue
          </span>
        )}

        <button
          type="button"
          className="ap-hide-thumbs-btn"
          onClick={() => setShowThumbs((prev) => !prev)}
        >
          {showThumbs ? '^ Hide' : 'v Show'}
        </button>
      </div>

      <div className="ap-canvas-frame">
        {!selectedLetter ? (
          <div className="ap-viewer-empty">
            <p>Select a loan award letter from the queue or thumbnail bar to preview.</p>
          </div>
        ) : !selectedLetter.hasDocument ? (
          <div className="ap-viewer-empty">
            <p>No scanned file attached for {selectedLetter.trackingCode}.</p>
          </div>
        ) : (
          <>
            <div className="ap-canvas-top-tools">
              <span className="ap-doc-badge">
                {selectedLetter.trackingCode} · {selectedLetter.documentName}
              </span>
              {blobUrl ? (
                <a
                  href={blobUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="ap-tool-btn ap-tool-btn--yellow"
                  title="Open scan in new tab"
                >
                  ↗
                </a>
              ) : null}
            </div>

            <div className="ap-canvas-scroll">
              {loading ? (
                <div className="skeleton-box" aria-label="Loading award letter scan" />
              ) : error ? (
                <div className="alert alert--error">{error}</div>
              ) : blobUrl ? (
                isPdf ? (
                  <iframe
                    src={blobUrl}
                    title={`Scan for ${selectedLetter.trackingCode}`}
                    className="ap-pdf-frame"
                  />
                ) : (
                  <img
                    src={blobUrl}
                    alt={`Scanned loan award letter ${selectedLetter.trackingCode}`}
                    className="ap-scan-img"
                    style={{
                      transform: `scale(${zoomPct / 100}) rotate(${rotation}deg)`,
                      transformOrigin: 'top center',
                    }}
                  />
                )
              ) : null}
            </div>

            <div className="ap-canvas-bottom-tools" role="toolbar" aria-label="Document controls">
              <button
                type="button"
                className="ap-tool-btn ap-tool-btn--yellow"
                onClick={goPrev}
                disabled={currentIdx <= 0}
                title="Previous letter (Alt+←)"
              >
                ◀
              </button>
              <button
                type="button"
                className="ap-tool-btn ap-tool-btn--yellow"
                onClick={goNext}
                disabled={currentIdx < 0 || currentIdx >= letters.length - 1}
                title="Next letter (Alt+→)"
              >
                ▶
              </button>
              <button
                type="button"
                className="ap-tool-btn ap-tool-btn--yellow"
                onClick={() => setZoomPct((z) => Math.max(60, z - 15))}
                disabled={isPdf}
                title="Zoom out (−)"
              >
                −
              </button>
              <button
                type="button"
                className="ap-tool-btn ap-tool-btn--yellow"
                onClick={() => setZoomPct((z) => Math.min(200, z + 15))}
                disabled={isPdf}
                title="Zoom in (+)"
              >
                +
              </button>
              <span className="ap-zoom-readout">{zoomPct}%</span>
              <button
                type="button"
                className="ap-tool-btn ap-tool-btn--yellow"
                onClick={() => {
                  setZoomPct(100);
                  setRotation(0);
                }}
                title="Reset zoom and rotation (0)"
              >
                100%
              </button>
              <button
                type="button"
                className="ap-tool-btn ap-tool-btn--yellow"
                onClick={() => setRotation((r) => r - 90)}
                disabled={isPdf}
                title="Rotate left (Shift+R)"
              >
                ↺
              </button>
              <button
                type="button"
                className="ap-tool-btn ap-tool-btn--yellow"
                onClick={() => setRotation((r) => r + 90)}
                disabled={isPdf}
                title="Rotate right (R)"
              >
                ↻
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
