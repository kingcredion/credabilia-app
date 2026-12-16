// Photos picked on the "Two ways to sell" page (/sell/start) before the person has an account. They stay in this browser (IndexedDB, so they survive a Google
// sign-in that leaves the page) until the listing form or the Managed uploader collects them. Nothing is sent anywhere from here. Kept for a day, then forgotten.
const DB = 'credabilia-start', STORE = 'waiting';
export const WAITING_MAX_AGE_MS = 24 * 60 * 60 * 1000;
export const MAX_MANAGED_FILES = 60;

function open(idb) {
  return new Promise((resolve, reject) => {
    const request = idb.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function run(mode, action, idb = globalThis.indexedDB) {
  const db = await open(idb);
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode), request = action(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request?.result);
      tx.onerror = tx.onabort = () => reject(tx.error || new Error('Could not keep the photos.'));
    });
  } finally { db.close(); }
}

// kind: 'list' (one photo for the listing form) or 'managed' (everything for the Managed uploader).
export const isFresh = (entry, now = Date.now()) => !!entry?.files?.length && now - entry.savedAt <= WAITING_MAX_AGE_MS;
export async function saveWaiting(kind, { files, note = '', count = '' }) {
  await run('readwrite', store => store.put({ files: files.map(file => ({ blob: file, name: file.name || 'photo.jpg', type: file.type || '' })), note, count, savedAt: Date.now() }, kind));
}
export async function readWaiting(kind) {
  try {
    const entry = await run('readonly', store => store.get(kind));
    if (!isFresh(entry)) { if (entry) await clearWaiting(kind); return null; }
    return { note: entry.note || '', count: entry.count || '', files: entry.files.map(f => new File([f.blob], f.name, { type: f.type })) };
  } catch { return null; } // a private window can refuse to keep anything: the person simply picks the photo again
}
export async function clearWaiting(kind) { try { await run('readwrite', store => store.delete(kind)); } catch { /* nothing kept */ } }
