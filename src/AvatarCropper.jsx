import React, { useEffect, useRef, useState } from 'react';
import { MAX_ZOOM, clampCenter, cropRect, dragCenter, readAvatarBitmap, renderAvatarBlob, startingView } from './avatarImage.js';

// "Adjust your photo": drag the picture and zoom until the face sits inside the circle, then use it. The circle is how the photo is shown around the site;
// the saved photo is the square behind it.
export function AvatarCropper({ file, onCancel, onSave, busy = false }) {
  const [bitmap, setBitmap] = useState(null), [error, setError] = useState('');
  const [view, setView] = useState({ zoom: 1, cx: 0, cy: 0 });
  const frame = useRef(null), canvas = useRef(null), drag = useRef(null);

  useEffect(() => {
    let alive = true, opened = null;
    setBitmap(null); setError('');
    readAvatarBitmap(file).then(next => { if (!alive) { next.close?.(); return; } opened = next; setBitmap(next); setView(startingView({ imageW: next.width, imageH: next.height })); })
      .catch(err => { if (alive) setError(err.message); });
    return () => { alive = false; opened?.close?.(); };
  }, [file]);

  const geometry = state => ({ imageW: bitmap.width, imageH: bitmap.height, ...state });
  useEffect(() => { // draw exactly what will be saved
    if (!bitmap || !canvas.current) return;
    const rect = cropRect(geometry(view)), context = canvas.current.getContext('2d');
    context.clearRect(0, 0, canvas.current.width, canvas.current.height);
    context.drawImage(bitmap, rect.sx, rect.sy, rect.side, rect.side, 0, 0, canvas.current.width, canvas.current.height);
  }, [bitmap, view]);

  const frameSize = () => frame.current?.clientWidth || 280;
  function moveBy(dx, dy) { setView(state => ({ ...state, ...dragCenter({ ...geometry(state), dx, dy, viewport: frameSize() }) })); }
  function onPointerDown(event) { frame.current?.setPointerCapture?.(event.pointerId); drag.current = { x: event.clientX, y: event.clientY }; }
  function onPointerMove(event) { if (!drag.current) return; const dx = event.clientX - drag.current.x, dy = event.clientY - drag.current.y; drag.current = { x: event.clientX, y: event.clientY }; moveBy(dx, dy); }
  function onPointerUp() { drag.current = null; }
  function onKeyDown(event) { const step = 12, move = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[event.key]; if (move) { event.preventDefault(); moveBy(...move); } }
  function zoomTo(zoom) { setView(state => ({ zoom, ...clampCenter({ ...geometry(state), zoom, cx: state.cx, cy: state.cy }) })); }

  async function use() {
    if (!bitmap || busy) return;
    try { onSave(await renderAvatarBlob(bitmap, cropRect(geometry(view)))); }
    catch (err) { setError(err.message); }
  }

  return <div className="avatar-cropper" role="group" aria-label="Adjust your photo">
    {error ? <p role="alert" className="error">{error}</p> : !bitmap ? <p role="status" className="field-note">Opening your photo…</p> : <>
      <div ref={frame} className="avatar-cropper-frame" tabIndex={0} role="img" aria-label="Your photo. Drag it, or use the arrow keys, to move it inside the circle."
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onKeyDown={onKeyDown}>
        <canvas ref={canvas} width={560} height={560}/>
        <span className="avatar-cropper-ring" aria-hidden="true"/>
      </div>
      <label className="avatar-cropper-zoom">Zoom<input type="range" min="1" max={MAX_ZOOM} step="0.01" value={view.zoom} onChange={event => zoomTo(Number(event.target.value))} aria-label="Zoom"/></label>
      <p className="field-note">Drag the photo to move it. Slide to zoom. The circle is how it shows on your profile.</p>
    </>}
    <div className="avatar-cropper-actions">
      <button type="button" className="primary compact" onClick={use} disabled={!bitmap || busy}>{busy ? 'Saving photo…' : 'Use this photo'}</button>
      <button type="button" className="text-button" onClick={onCancel} disabled={busy}>Cancel</button>
    </div>
  </div>;
}
