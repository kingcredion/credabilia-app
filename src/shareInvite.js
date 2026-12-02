// Sharing a link: the phone's own share sheet in the apps, the browser's share sheet where it has one, otherwise the link is copied.
// Resolves to 'shared', 'copied', 'cancelled' (the person closed the sheet: not an error) or 'failed'.
export async function shareInvite({ title, text, url }, { native = false, nav = typeof navigator === 'undefined' ? {} : navigator, loadSharePlugin = () => import('@capacitor/share') } = {}) {
  try {
    if (native) {
      const { Share } = await loadSharePlugin();
      await Share.share({ title, text, url, dialogTitle: title });
      return 'shared';
    }
    if (typeof nav.share === 'function') { await nav.share({ title, text, url }); return 'shared'; }
    await nav.clipboard.writeText(`${text} ${url}`);
    return 'copied';
  } catch (err) {
    if (/cancel|abort/i.test(String(err?.name || '') + ' ' + String(err?.message || ''))) return 'cancelled';
    try { await nav.clipboard.writeText(`${text} ${url}`); return 'copied'; } catch { return 'failed'; }
  }
}
