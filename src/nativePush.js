// Push notifications in the iPhone and Android apps (the website uses push.js). The phone gets a token from Apple or Firebase, the server keeps it
// against the signed-in member, and send-push delivers to it.
//
// Rules: the phone only asks for permission when the member presses a button; signing out removes this phone from that member (so the next person to
// use it never gets their alerts); and the same member signing back in is reconnected without being asked again.

const STORE = 'credabilia-push-device';
const BLOCKED_MESSAGE = 'Notifications are turned off for Credabilia on this phone. Turn them on in your phone’s Settings, then try again.';

// 'ios', 'android' or null. Android needs Google's Firebase file inside the build (android/app/google-services.json); registering without it crashes
// the app, so an Android build made without it hides notifications completely.
export function nativePushPlatform({ capacitor = globalThis.Capacitor, androidReady = typeof __ANDROID_PUSH__ !== 'undefined' && __ANDROID_PUSH__ } = {}) {
  try {
    if (!capacitor?.isNativePlatform?.() || !capacitor.isPluginAvailable?.('PushNotifications')) return null;
    const platform = capacitor.getPlatform();
    if (platform === 'ios') return 'ios';
    return platform === 'android' && androidReady ? 'android' : null;
  } catch { return null; }
}

// Where a tapped notification goes. Only Credabilia's own two links are followed; anything else just opens the app.
const ID = '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';
export function pushLinkTarget(url) {
  const match = typeof url === 'string' && (new RegExp(`^/\\?(item|conversation)=(${ID})$`).exec(url) || new RegExp(`^/(item)/(${ID})$`).exec(url));
  return match ? { kind: match[1], id: match[2] } : null;
}

// `loadPlugin` resolves to { plugin }: the Capacitor plugin is wrapped because handing it straight out of a promise would call it as if it were one.
export function createNativePush({ platform, loadPlugin, storage, saveDevice, removeDevice, timeoutMs = 15000 }) {
  const read = () => { try { return JSON.parse(storage.getItem(STORE)) || null; } catch { return null; } };
  const write = value => { try { if (value) storage.setItem(STORE, JSON.stringify(value)); else storage.removeItem(STORE); } catch { /* private storage */ } };

  async function permission(plugin) { return (await plugin.checkPermissions()).receive; }

  // Asks Apple or Firebase for this phone's token. The answer arrives as an event, so the listeners go on before register() is called.
  async function requestToken(plugin) {
    const handles = [];
    let timer;
    try {
      return await new Promise((resolve, reject) => {
        const failed = () => reject(new Error('This phone could not connect to notifications. Check your connection and try again.'));
        timer = setTimeout(failed, timeoutMs);
        Promise.resolve()
          .then(async () => {
            handles.push(await plugin.addListener('registration', token => resolve(token.value)));
            handles.push(await plugin.addListener('registrationError', failed));
            await plugin.register();
          })
          .catch(failed);
      });
    } finally {
      clearTimeout(timer);
      for (const handle of handles) { try { await handle.remove(); } catch { /* already removed */ } }
    }
  }

  async function connect(plugin, userId) {
    const token = await requestToken(plugin);
    const before = read();
    await saveDevice(platform, token);
    if (before?.userId === userId && before.token && before.token !== token) { try { await removeDevice(before.token); } catch { /* send-push clears dead tokens too */ } }
    write({ userId, token });
  }

  // Unhooks the phone itself, so nothing more arrives on it even if the server could not be told.
  async function release() { try { const { plugin } = await loadPlugin(); await plugin.unregister(); } catch { /* nothing registered */ } }

  return {
    async status(userId) {
      const { plugin } = await loadPlugin();
      const allowed = await permission(plugin), stored = read();
      return { supported: true, native: true, blocked: allowed === 'denied', subscribed: allowed === 'granted' && !!userId && stored?.userId === userId && !!stored.token };
    },
    async enable(userId) {
      if (!userId) throw new Error('Sign in to turn on notifications.');
      const { plugin } = await loadPlugin();
      let allowed = await permission(plugin);
      if (allowed !== 'granted' && allowed !== 'denied') allowed = (await plugin.requestPermissions()).receive;
      if (allowed !== 'granted') throw new Error(BLOCKED_MESSAGE);
      await connect(plugin, userId);
    },
    // The member turned notifications off: forget the choice as well as the phone.
    async disable() {
      const stored = read();
      if (stored?.token) await removeDevice(stored.token);
      await release();
      write(null);
    },
    // Each time the app opens signed in: tokens change now and then, so a member who has notifications on is saved again. Never prompts.
    async refresh(userId) {
      const stored = read();
      if (!userId || stored?.userId !== userId) return false;
      const { plugin } = await loadPlugin();
      if (await permission(plugin) !== 'granted') return false;
      await connect(plugin, userId);
      return true;
    },
    // Called while still signed in, so the server can be told. The choice is remembered for this member's next sign-in.
    async signedOut() {
      const stored = read();
      if (!stored?.token) return;
      try { await removeDevice(stored.token); } catch { /* release() below stops delivery, and send-push then clears the token */ }
      await release();
      write({ userId: stored.userId, token: null });
    },
    // The session ended some other way (expired, or signed out from elsewhere): the server cannot be asked any more, so only the phone is unhooked.
    async forget() {
      const stored = read();
      if (!stored?.token) return;
      await release();
      write({ userId: stored.userId, token: null });
    },
    // Runs `handler(url)` when a notification is tapped, including the tap that opened the app. Returns a function that stops listening.
    onTap(handler) {
      let handle, stopped = false;
      loadPlugin()
        .then(({ plugin }) => plugin.addListener('pushNotificationActionPerformed', action => handler(action?.notification?.data?.url || '')))
        .then(added => { handle = added; if (stopped) handle.remove(); })
        .catch(() => {});
      return () => { stopped = true; handle?.remove(); };
    },
  };
}
