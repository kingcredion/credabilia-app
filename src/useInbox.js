import { useCallback, useEffect, useRef, useState } from 'react';

const empty = { rows: [], ready: false, error: false };

// Keep conversation failures separate from the marketplace and account loads.
// A late request must never restore a cleared thread or the previous account.
export function useInbox(service, userId, active, revision) {
  const [snapshot, setSnapshot] = useState(empty);
  const sequence = useRef(0);
  const owner = useRef(userId);
  const current = userId && snapshot.owner === userId ? snapshot : empty;

  useEffect(() => {
    owner.current = userId;
    setSnapshot(empty);
    return () => { ++sequence.current; owner.current = null; };
  }, [userId]);

  const reload = useCallback(async () => {
    if (!userId || owner.current !== userId) return;
    const request = ++sequence.current;
    try {
      const rows = await service.listConversations();
      if (sequence.current === request) setSnapshot({ owner: userId, rows, ready: true, error: false });
    } catch {
      if (sequence.current === request) setSnapshot(previous => ({
        ...(previous.owner === userId ? previous : empty), owner: userId, error: true
      }));
    }
  }, [service, userId]);

  useEffect(() => {
    if (!userId) return;
    reload();
    if (!active || service.mode !== 'live') return;
    // Request status can change without a new message or bell event.
    const check = () => { if (document.visibilityState === 'visible') reload(); };
    const timer = setInterval(check, 30000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('online', check);
    window.addEventListener('focus', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('online', check);
      window.removeEventListener('focus', check);
    };
  }, [reload, userId, active, revision]);

  // Reflect the acknowledged action immediately, then reconcile with the server.
  const update = useCallback(change => {
    if (!userId || owner.current !== userId) return;
    setSnapshot(previous => previous.owner === userId ? { ...previous, rows: change(previous.rows) } : previous);
    reload();
  }, [reload, userId]);

  return { ...current, reload, update };
}
