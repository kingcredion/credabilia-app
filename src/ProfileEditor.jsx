import React, { useEffect, useRef, useState } from 'react';
import { Camera, Trash2 } from 'lucide-react';
import { Avatar } from './Avatar.jsx';
import { SaveButton, useSavedFlash } from './SaveButton.jsx';
import { AvatarCropper } from './AvatarCropper.jsx';
import { bioProblem, BIO_MAX, BIO_PLACEHOLDER, BIO_RULES_NOTE } from './profileRules.js';

// Edit the public profile: photo, name and a short bio. Choosing a photo opens the adjust screen (drag and zoom); "Use this photo" saves it. The name and bio save with the button.
export function ProfileEditor({ service, profile, onChanged }) {
  const [name, setName] = useState(profile?.display_name || ''), [bio, setBio] = useState(profile?.bio || '');
  const [photoUrl, setPhotoUrl] = useState(() => service.avatarUrl(profile?.avatar_path) || null);
  const [photoBusy, setPhotoBusy] = useState(false), [photoError, setPhotoError] = useState(''), [pendingPhoto, setPendingPhoto] = useState(null);
  const [saving, setSaving] = useState(false), [error, setError] = useState(''), [saved, flashSaved] = useSavedFlash();
  const fileInput = useRef(null);
  const [hidden, setHidden] = useState(!!profile?.hide_from_search), [hideError, setHideError] = useState('');
  async function toggleHidden(event) { const next = event.target.checked; setHidden(next); setHideError(''); try { await service.setHideFromSearch(next); } catch (err) { setHidden(!next); setHideError(err.message || 'Could not save that.'); } }
  // A new photo or bio is checked by the server a few seconds after it is saved; look again then, so a removal shows up here.
  const recheck = () => setTimeout(() => onChanged?.(), 7000);
  useEffect(() => { setPhotoUrl(service.avatarUrl(profile?.avatar_path) || null); }, [profile?.avatar_path]);
  useEffect(() => { if (profile?.moderation_note && !profile.bio) setBio(''); }, [profile?.moderation_note]);
  const problem = bio.trim() ? bioProblem(bio.trim()) : null;
  const unchanged = name.trim() === (profile?.display_name || '') && bio.trim() === (profile?.bio || '');

  function choosePhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = ''; // choosing the same picture again must still fire
    if (!file) return;
    setPhotoError(''); setPendingPhoto(file); // the adjust screen opens
  }
  async function savePhoto(blob) {
    setPhotoBusy(true); setPhotoError('');
    try {
      const result = await service.uploadAvatar(blob);
      setPhotoUrl(result.url); setPendingPhoto(null); onChanged?.(); recheck();
    } catch (err) { setPhotoError(err.message || 'That photo could not be saved.'); }
    finally { setPhotoBusy(false); }
  }
  async function removePhoto() {
    setPhotoBusy(true); setPhotoError('');
    try { await service.removeAvatar(); setPhotoUrl(null); onChanged?.(); }
    catch (err) { setPhotoError(err.message); }
    finally { setPhotoBusy(false); }
  }
  async function submit(event) {
    event.preventDefault(); if (saving || problem || !name.trim()) return;
    setSaving(true); setError('');
    try { await service.updateProfileDetails(name.trim(), bio.trim()); flashSaved(); onChanged?.(); if (bio.trim()) recheck(); }
    catch (err) { setError(err.message); }
    finally { setSaving(false); }
  }
  return <div className="profile-editor">
    {profile?.moderation_note && <p role="alert" className="error">{profile.moderation_note}</p>}
    {pendingPhoto && <AvatarCropper file={pendingPhoto} busy={photoBusy} onSave={savePhoto} onCancel={() => setPendingPhoto(null)}/>}
    {pendingPhoto && photoError && <p role="alert" className="error">{photoError}</p>}
    {!pendingPhoto && <div className="profile-editor-photo">
      <Avatar name={name || profile?.display_name} url={photoUrl} size={96}/>
      <div className="profile-editor-photo-actions">
        <input ref={fileInput} type="file" accept="image/*" hidden onChange={choosePhoto} aria-label="Choose a profile photo"/>
        <button type="button" className="text-button" onClick={() => fileInput.current?.click()} disabled={photoBusy}><Camera size={16}/>{photoBusy ? 'Saving photo…' : photoUrl ? 'Change photo' : 'Add a photo'}</button>
        {photoUrl && <button type="button" className="text-button" onClick={removePhoto} disabled={photoBusy}><Trash2 size={16}/>Remove photo</button>}
        <p className="field-note">Shown on your profile and next to your name. You choose which part of the picture shows.</p>
        {photoError && <p role="alert" className="error">{photoError}</p>}
      </div>
    </div>}
    <form className="form-stack" onSubmit={submit}>
      <label>Display name<input value={name} onChange={event => setName(event.target.value)} maxLength={100} required/></label>
      <label>About you
        <textarea value={bio} onChange={event => setBio(event.target.value)} rows={4} maxLength={BIO_MAX} placeholder={BIO_PLACEHOLDER} aria-describedby="bio-help"/>
      </label>
      <p id="bio-help" className="field-note">{bio.length}/{BIO_MAX} · Tell collectors what you do and what you love about collecting. {BIO_RULES_NOTE}</p>
      {problem && <p role="alert" className="error">{problem}</p>}
      {error && <p role="alert" className="error">{error}</p>}
      <p className="field-note">Your name, photo and bio are public on your profile page{profile?.slug ? ` (credabilia.com/${profile.slug})` : ''}. Your email, address and phone are never shown.</p>
      <SaveButton saving={saving} saved={saved} disabled={!!problem || !name.trim() || (unchanged && !saved)}>Save profile</SaveButton>
    </form>
    <label className="checkbox-row hide-from-search"><input type="checkbox" checked={hidden} onChange={toggleHidden}/> <span><strong>Don't show me in search.</strong> Other members won't see you on the Collectors page or find your profile by searching for your name. Anyone with your profile link can still open it.</span></label>
    {hideError && <p role="alert" className="error">{hideError}</p>}
  </div>;
}
