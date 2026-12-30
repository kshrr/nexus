import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button } from '@/components/ui';
import { useScholarships } from '@/hooks/useScholarships';
import { useScholarshipMatches } from '@/hooks/useScholarshipMatches';
import '@/styles/portfolio-dialog.css';

// The crop frame is 3:4, the ratio of a passport photo (35 x 45 mm).
const FRAME = { width: 240, height: 320 };
const OUTPUT = { width: 420, height: 560 };
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 8 * 1024 * 1024;

/** Picture position that always keeps the frame covered by the photo. */
function clampOffset(offset, image, zoom) {
  const cover = Math.max(FRAME.width / image.width, FRAME.height / image.height);
  const w = image.width * cover * zoom;
  const h = image.height * cover * zoom;
  const maxX = Math.max(0, (w - FRAME.width) / 2);
  const maxY = Math.max(0, (h - FRAME.height) / 2);
  return {
    x: Math.max(-maxX, Math.min(maxX, offset.x)),
    y: Math.max(-maxY, Math.min(maxY, offset.y)),
  };
}

function cropToJpeg(element, image, zoom, offset) {
  const canvas = document.createElement('canvas');
  canvas.width = OUTPUT.width;
  canvas.height = OUTPUT.height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, OUTPUT.width, OUTPUT.height);
  const ratio = OUTPUT.width / FRAME.width;
  const cover = Math.max(FRAME.width / image.width, FRAME.height / image.height);
  const w = image.width * cover * zoom * ratio;
  const h = image.height * cover * zoom * ratio;
  ctx.drawImage(
    element,
    (OUTPUT.width - w) / 2 + offset.x * ratio,
    (OUTPUT.height - h) / 2 + offset.y * ratio,
    w,
    h
  );
  return canvas.toDataURL('image/jpeg', 0.85);
}

/** Reads the eligible scholarships the same way the Scholarships tab does, only when needed. */
function ScholarshipSnapshot({ onChange }) {
  const catalog = useScholarships({});
  const matches = useScholarshipMatches({ enabled: catalog.items.length > 0 });
  const busy = catalog.loading || catalog.loadingMore || matches.loading;
  const failed = Boolean(catalog.error || matches.error);
  const items = catalog.items
    .map((scholarship) => ({ scholarship, match: matches.byId(scholarship.id) }))
    .filter(({ match }) => match && match.checkable_count > 0 && match.eligibility_score >= 50)
    .sort((a, b) => b.match.eligibility_score - a.match.eligibility_score)
    .slice(0, 3)
    .map(({ scholarship, match }) => ({
      name: scholarship.name,
      provider: scholarship.provider,
      deadline: scholarship.deadline,
      checkable: match.checkable_count,
      satisfied: match.satisfied_count,
      met: (match.checklist ?? [])
        .filter((entry) => entry.status === 'satisfied')
        .map((entry) => entry.label),
    }));
  // The hooks hand back new objects on every render, so report only when the result changes.
  const result = JSON.stringify({ ready: !busy || failed, items: failed ? [] : items });
  useEffect(() => {
    onChange(JSON.parse(result));
  }, [result, onChange]);
  return null;
}

/**
 * Asks for an optional passport photo before the portfolio is made.
 * The photo is cropped in the browser, put into the PDF and forgotten: it is never
 * uploaded or stored.
 */
export function PortfolioDialog({ open, onClose, onGenerate }) {
  const dialogRef = useRef(null);
  const fileRef = useRef(null);
  const elementRef = useRef(null);
  const drag = useRef(null);
  const [photo, setPhoto] = useState(null); // { url, width, height }
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [problem, setProblem] = useState('');
  const [working, setWorking] = useState(false);
  const [failed, setFailed] = useState(false);
  const [snapshot, setSnapshot] = useState({ ready: false, items: [] });
  const handleSnapshot = useCallback((next) => setSnapshot(next), []);

  const reset = useCallback(() => {
    setPhoto((current) => {
      if (current?.url) URL.revokeObjectURL(current.url);
      return null;
    });
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setProblem('');
    setFailed(false);
    setWorking(false);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.querySelector('button, input')?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.();
      reset();
    };
  }, [open, reset]);

  if (!open) return null;

  function chooseFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!ACCEPTED.includes(file.type)) {
      setProblem('Please choose a JPG, PNG or WebP photo.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setProblem('That photo is larger than 8 MB. Please choose a smaller one.');
      return;
    }
    const url = URL.createObjectURL(file);
    const probe = new Image();
    probe.onload = () => {
      setProblem('');
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setPhoto((current) => {
        if (current?.url) URL.revokeObjectURL(current.url);
        return { url, width: probe.naturalWidth, height: probe.naturalHeight };
      });
    };
    probe.onerror = () => {
      URL.revokeObjectURL(url);
      setProblem('We could not read that photo. Please try another one.');
    };
    probe.src = url;
  }

  function move(next, nextZoom = zoom) {
    setOffset(clampOffset(next, photo, nextZoom));
  }
  function changeZoom(value) {
    const nextZoom = Number(value);
    setZoom(nextZoom);
    setOffset((current) => clampOffset(current, photo, nextZoom));
  }

  async function generate(withPhoto) {
    setWorking(true);
    setFailed(false);
    try {
      const picture =
        withPhoto && photo && elementRef.current
          ? {
              dataUrl: cropToJpeg(elementRef.current, photo, zoom, offset),
              width: OUTPUT.width,
              height: OUTPUT.height,
            }
          : null;
      await onGenerate({ photo: picture, scholarships: snapshot.items });
      onClose();
    } catch {
      setFailed(true);
      setWorking(false);
    }
  }

  function keys(event) {
    if (event.key === 'Escape' && !working) {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    const controls = dialogRef.current?.querySelectorAll(
      'button:not(:disabled), input:not(:disabled), [tabindex="0"]'
    );
    if (!controls?.length) return;
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  const cover = photo ? Math.max(FRAME.width / photo.width, FRAME.height / photo.height) * zoom : 1;

  return (
    <div className="portfolio-dialog-backdrop" onKeyDown={keys}>
      <ScholarshipSnapshot onChange={handleSnapshot} />
      <div
        className="portfolio-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="portfolio-dialog-title"
        ref={dialogRef}
      >
        <h2 id="portfolio-dialog-title">Add your passport photo</h2>
        <p className="portfolio-dialog-lead">
          Your portfolio has a place for a passport-style photo next to your name. The photo stays
          on this device: it goes into the PDF and is never uploaded or saved.
        </p>

        <div className="portfolio-photo-row">
          <div
            className={`portfolio-frame${photo ? ' has-photo' : ''}`}
            style={{ width: FRAME.width / 1.6, height: FRAME.height / 1.6 }}
            tabIndex={photo ? 0 : undefined}
            role={photo ? 'group' : undefined}
            aria-label={photo ? 'Photo position. Use the arrow keys to move it.' : undefined}
            onPointerDown={(event) => {
              if (!photo) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = { x: event.clientX, y: event.clientY, start: offset };
            }}
            onPointerMove={(event) => {
              if (!drag.current || !photo) return;
              const scale = FRAME.width / event.currentTarget.getBoundingClientRect().width;
              move({
                x: drag.current.start.x + (event.clientX - drag.current.x) * scale,
                y: drag.current.start.y + (event.clientY - drag.current.y) * scale,
              });
            }}
            onPointerUp={() => {
              drag.current = null;
            }}
            onKeyDown={(event) => {
              const step = 12;
              const delta = {
                ArrowLeft: [-step, 0],
                ArrowRight: [step, 0],
                ArrowUp: [0, -step],
                ArrowDown: [0, step],
              }[event.key];
              if (!delta || !photo) return;
              event.preventDefault();
              event.stopPropagation();
              move({ x: offset.x + delta[0], y: offset.y + delta[1] });
            }}
          >
            {photo ? (
              <img
                ref={elementRef}
                src={photo.url}
                alt="Your photo, cropped to passport size"
                draggable="false"
                style={{
                  width: photo.width * cover * (1 / 1.6),
                  height: photo.height * cover * (1 / 1.6),
                  transform: `translate(calc(-50% + ${offset.x / 1.6}px), calc(-50% + ${offset.y / 1.6}px))`,
                }}
              />
            ) : (
              <span>
                3:4
                <small>passport size</small>
              </span>
            )}
          </div>

          <div className="portfolio-photo-controls">
            <input
              ref={fileRef}
              type="file"
              accept={ACCEPTED.join(',')}
              className="sr-only"
              onChange={chooseFile}
              aria-label="Choose a photo"
              tabIndex={-1}
            />
            <Button variant="secondary" onClick={() => fileRef.current?.click()} disabled={working}>
              {photo ? 'Choose a different photo' : 'Choose a photo'}
            </Button>
            {photo ? (
              <>
                <label className="portfolio-zoom">
                  <span>Zoom</span>
                  <input
                    type="range"
                    min="1"
                    max="3"
                    step="0.05"
                    value={zoom}
                    onChange={(event) => changeZoom(event.target.value)}
                    disabled={working}
                  />
                </label>
                <p className="portfolio-hint">
                  Drag the photo, or use the arrow keys, to centre your face.
                </p>
              </>
            ) : (
              <p className="portfolio-hint">
                A clear, front-facing photo with a plain background works best. JPG, PNG or WebP, up
                to 8 MB.
              </p>
            )}
            {problem && (
              <p className="portfolio-problem" role="alert">
                {problem}
              </p>
            )}
          </div>
        </div>

        {failed && (
          <Alert variant="error" title="We couldn’t make your portfolio">
            Please try again. If it keeps happening, continue without the photo.
          </Alert>
        )}

        <p className="portfolio-status" role="status">
          {working
            ? 'Making your portfolio…'
            : snapshot.ready
              ? ''
              : 'Checking which scholarships you match…'}
        </p>

        <div className="portfolio-dialog-actions">
          <Button
            onClick={() => generate(true)}
            disabled={!photo || !snapshot.ready || working}
            loading={working}
          >
            Generate portfolio
          </Button>
          <Button
            variant="secondary"
            onClick={() => generate(false)}
            disabled={!snapshot.ready || working}
          >
            Continue without photo
          </Button>
          <Button variant="tertiary" onClick={onClose} disabled={working}>
            Cancel
          </Button>
        </div>
      </div>
    </div>
  );
}

export default PortfolioDialog;
