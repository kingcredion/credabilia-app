import React, { useEffect, useRef, useState } from 'react';
import { Play, ShieldCheck, Trash2, Video } from 'lucide-react';
import './listingVideo.css';
import { MAX_VIDEO_SECONDS, needsShorterVideo, playsStreamsNatively, posterUrl, readVideoDuration, startVideoUpload, streamUrl, subscribeVideoUploads, videoFileProblem, videoUploadFor } from './listingVideo.js';

// A listing's video is evidence: one continuous take of the item, the signature and the certificate, so buyers can see what photos can hide.
// The pop-up right after publishing: King Credion filming, why it helps, Yes or No. "Yes" opens the phone's record-or-choose screen;
// the upload then runs in the background and the item page shows its progress.
export function EvidenceVideoPrompt({ listingId, service, onDone }) {
  const [problem, setProblem] = useState(''), [checking, setChecking] = useState(false), [shorter, setShorter] = useState(false);
  const input = useRef(null);
  async function pick(event) {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    setChecking(true); setProblem(''); setShorter(false);
    const duration = await readVideoDuration(file), why = videoFileProblem(file, duration);
    setChecking(false);
    if (why) { setProblem(why); setShorter(needsShorterVideo(file, duration)); return; }
    startVideoUpload(service, listingId, file);
    onDone();
  }
  return <div className="evidence-prompt">
    <img src="/brand/king-credion-filming-baseball-pov-v1-480.webp" srcSet="/brand/king-credion-filming-baseball-pov-v1-240.webp 240w, /brand/king-credion-filming-baseball-pov-v1-480.webp 480w" sizes="220px" width="220" height="220" alt="King Credion filming a signed baseball on his phone"/>
    <p className="evidence-prompt-lead">Your listing is live! A short video helps buyers trust what they see. <span className="optional">optional</span></p>
    <p className="evidence-prompt-tips">One take, up to {MAX_VIDEO_SECONDS} seconds, no edits. Show the whole item, the signature up close, any hologram or serial number, and the certificate.</p>
    {problem && <p role="alert" className="error">{problem}</p>}
    {shorter && <TrimHint/>}
    <div className="evidence-prompt-actions">
      <button type="button" className="primary" onClick={() => input.current?.click()} disabled={checking}><Video size={17}/>{checking ? 'Checking video…' : shorter ? 'Record a shorter video' : 'Yes, add video evidence'}</button>
      <button type="button" className="secondary-action" onClick={onDone} disabled={checking}>No thanks</button>
    </div>
    <input ref={input} type="file" accept="video/*" hidden onChange={pick}/>
  </div>;
}

// Shown when a video is over the limit. We never trim inside Credabilia (the video is one unedited take); a seller can trim in their own Photos app.
function TrimHint() {
  return <p className="evidence-trim-hint">Already have a longer video? Trim it in your phone's Photos app, then choose it here.</p>;
}

// Tap to play. Nothing is downloaded until the tap: the page shows Mux's still frame, then the stream starts (Safari and the iPhone play it natively;
// other browsers load the hls.js player only at that moment).
export function VideoPlayer({ playbackId, title, own = false }) {
  const [playing, setPlaying] = useState(false), [failed, setFailed] = useState(false);
  const video = useRef(null);
  useEffect(() => {
    if (!playing || !video.current) return undefined;
    const el = video.current, src = streamUrl(playbackId); let hls;
    (async () => {
      const canPlay = el.canPlayType('application/vnd.apple.mpegurl');
      if (playsStreamsNatively(navigator.userAgent, canPlay)) el.src = src;
      else {
        const { default: Hls } = await import('hls.js');
        if (Hls.isSupported()) { hls = new Hls({ capLevelToPlayerSize: true }); hls.loadSource(src); hls.attachMedia(el); }
        else if (canPlay) el.src = src;
        else { setFailed(true); return; }
      }
      el.play().catch(() => { /* the controls are there to start it */ });
    })().catch(() => setFailed(true));
    return () => hls?.destroy();
  }, [playing, playbackId]);
  if (failed) return <p className="field-note">This evidence video can't play in this browser.</p>;
  return <figure className="evidence-video">
    <figcaption><strong><ShieldCheck size={16}/>Evidence video</strong><span>{own ? 'Buyers see this to check the item, signature and certificate.' : 'Filmed by the seller to show the item, signature and certificate.'}</span></figcaption>
    <div className="listing-video">
    {playing ? <video ref={video} controls playsInline poster={posterUrl(playbackId)} aria-label={`Evidence video of ${title}`}/>
      : <button type="button" className="listing-video-poster" onClick={() => setPlaying(true)} aria-label={`Play the evidence video of ${title}`}>
        <img src={posterUrl(playbackId)} alt="" loading="lazy"/>
        <span className="video-play-button" aria-hidden="true"><Play size={26} fill="currentColor"/></span>
      </button>}
    </div>
  </figure>;
}

// On the item page. Buyers see the video when there is one. The seller also sees an upload in progress and can add, replace or remove it.
export function ListingVideo({ item, service, isOwner, onChanged }) {
  const [upload, setUpload] = useState(() => videoUploadFor(item.id));
  const [own, setOwn] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState(''), [checking, setChecking] = useState(false), [shorter, setShorter] = useState(false);
  const input = useRef(null);
  useEffect(() => subscribeVideoUploads((id, state) => { if (id === item.id) { setUpload(state); if (state.phase === 'ready') { setOwn(state.video); onChanged?.(); } } }), [item.id]);
  useEffect(() => {
    let alive = true; setOwn(null);
    if (isOwner && service.videoSupported) service.videoStatus(item.id).then(r => { if (alive) setOwn(r.video); }).catch(() => {});
    return () => { alive = false; };
  }, [item.id, isOwner]);
  const playbackId = (isOwner ? (own?.status === 'ready' ? own.playback_id : null) : null) || item.video?.playback_id;
  if (!isOwner) return playbackId ? <VideoPlayer playbackId={playbackId} title={item.title}/> : null;
  if (!service.videoSupported) return null;

  async function pick(event) {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    setError(''); setShorter(false); setChecking(true);
    const duration = await readVideoDuration(file), why = videoFileProblem(file, duration);
    setChecking(false);
    if (why) { setError(why); setShorter(needsShorterVideo(file, duration)); return; }
    startVideoUpload(service, item.id, file);
  }
  async function remove() {
    if (busy || !window.confirm('Remove the evidence video from this listing?')) return;
    setBusy(true); setError('');
    try { await service.removeVideo(item.id); setOwn(null); setUpload(null); onChanged?.(); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  const working = upload && (upload.phase === 'uploading' || upload.phase === 'processing');
  const failed = upload?.phase === 'errored' ? upload.error : (!working && (own?.status === 'errored' || own?.status === 'rejected') ? own.error : '');
  const pending = !working && !failed && own && own.status !== 'ready';
  // Mux measured it over the limit (the phone could not tell us the length first): same fix, a shorter take.
  const askShorter = shorter || (!working && !error && own?.status === 'rejected');
  return <div className="listing-video-owner">
    {playbackId && !working && <VideoPlayer playbackId={playbackId} title={item.title} own/>}
    {working && <div className="video-status" role="status">
      <Video size={18}/><span>{upload.phase === 'uploading' ? `Uploading your evidence video… ${Math.round((upload.progress || 0) * 100)}%` : upload.slow ? 'Still processing your evidence video. It will appear here when it is ready.' : 'Processing your evidence video… this takes about a minute.'}</span>
      {upload.phase === 'uploading' && <progress max="1" value={upload.progress || 0}/>}
    </div>}
    {pending && <p className="field-note" role="status">Your evidence video is still processing. Check back in a minute.</p>}
    {failed && <p role="alert" className="error">{failed}</p>}
    {error && <p role="alert" className="error">{error}</p>}
    {askShorter && <TrimHint/>}
    {!working && <div className="video-owner-actions">
      <button type="button" className="text-button" onClick={() => input.current?.click()} disabled={busy}><Video size={15}/>{checking ? 'Checking video…' : askShorter ? 'Record a shorter video' : playbackId || pending ? 'Replace evidence video' : 'Add an evidence video'}</button>
      {(playbackId || pending || own) && <button type="button" className="text-button" onClick={remove} disabled={busy}><Trash2 size={15}/>{busy ? 'Removing…' : 'Remove evidence video'}</button>}
    </div>}
    <input ref={input} type="file" accept="video/*" hidden onChange={pick}/>
  </div>;
}

// The small "Evidence video" badge on marketplace and profile cards. The card itself never loads the video.
export function VideoBadge({ item }) {
  if (!item?.video?.playback_id) return null;
  return <span className="card-video-badge"><Play fill="currentColor"/>Evidence video</span>;
}
