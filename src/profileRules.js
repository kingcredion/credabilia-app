// Rules for the public profile: the short bio, the photo and the page's address. The bio check is the same one the database makes (profile_bio_problem in
// supabase/migrations/202612020184_profiles_for_everyone.sql), so a member is told before saving instead of after.
export const BIO_MAX = 300;
export const BIO_PLACEHOLDER = 'What do you do? What do you love about collecting?';
export const BIO_RULES_NOTE = 'Keep links, emails, phone numbers and social handles out. Credabilia keeps deals and payments inside the app.';
export const AVATAR_SIZE = 512; // the photo is cropped square and saved at this many pixels across
export const AVATAR_MAX_BYTES = 1048576; // the bucket's limit

const BIO_BLOCKED = [
  /(https?:\/\/|www\.)/i,
  /[a-z0-9-]+\.(com|net|org|io|co|app|me|ly|gg|tv|us|info|biz|xyz|shop|store)([^a-z0-9]|$)/i,
  /[a-z0-9._%+-]+@[a-z0-9.-]+/i,
  /(^|[^a-z0-9])@[a-z0-9_.]{2,}/i,
  /([0-9][ .()-]*){10,}/,
  /(whatsapp|telegram|venmo|zelle|cash ?app|paypal|instagram|facebook|snapchat|tiktok|discord)/i,
];

// Contact details, social handles, links and payment apps: never in a bio or a message (Credabilia keeps deals and payments inside the app).
export const hasContactInfo = text => BIO_BLOCKED.some(pattern => pattern.test(String(text ?? '')));

// What is wrong with a bio, or null when it is fine (an empty bio is fine).
export function bioProblem(text) {
  const t = String(text ?? '');
  if (t.length > BIO_MAX) return `Keep your bio to ${BIO_MAX} characters or fewer.`;
  if (hasContactInfo(t)) return 'Keep links, emails, phone numbers, social handles and payment apps out of your bio. Credabilia keeps deals and payments inside the app.';
  return null;
}

// Where a member's photo lives (the public `avatars` bucket).
export function avatarPublicUrl(supabaseUrl, path) {
  if (!path || !supabaseUrl) return null;
  return `${String(supabaseUrl).replace(/\/+$/, '')}/storage/v1/object/public/avatars/${path}`;
}

// Where a collection photo lives (the public `collection-photos` bucket).
export function collectionPhotoUrl(supabaseUrl, path) {
  if (!path || !supabaseUrl) return null;
  return `${String(supabaseUrl).replace(/\/+$/, '')}/storage/v1/object/public/collection-photos/${path}`;
}

// Every account is given a link like member-a1b2c3. A seller can choose a store name instead; the automatic link is not a chosen name.
export const hasChosenStoreName = slug => !!slug && !/^member-[0-9a-f]{6}$/.test(slug);
export const chosenStoreName = slug => (hasChosenStoreName(slug) ? slug : '');

// The first letter shown when there is no photo.
export const avatarInitial = name => (String(name || '').trim().slice(0, 1) || 'C').toUpperCase();

// Pages: which address belongs to which part of the app. A single word that is not one of the pages below is somebody's profile link.
export const ACCOUNT_PAGES = [
  { key: 'dashboard', path: '/account', label: 'Overview' },
  { key: 'orders', path: '/account/orders', label: 'Orders' },
  { key: 'profile', path: '/account/profile', label: 'Edit profile' },
  { key: 'payouts', path: '/account/payouts', label: 'Payouts and shipping' },
  { key: 'notifications', path: '/account/notifications', label: 'Notifications' },
  { key: 'privacy', path: '/account/privacy', label: 'Privacy and account' },
  { key: 'admin', path: '/account/admin', label: 'Admin', operatorOnly: true },
];
// Single-word addresses that belong to the site itself, never to a member (the database reserves the same names).
export const NON_PROFILE_PATHS = new Set(['auth', 'terms', 'privacy', 'help', 'certificate', 'giveaway-rules', 'podcast', 'sell', 'sell-for-me', 'founding', 'kingdom', 'account', 'category', 'item']);

export function routeFromPath(pathname) {
  const segments = String(pathname || '/').split('/').filter(Boolean);
  if (segments[0] === 'account' && segments.length <= 2) {
    const page = ACCOUNT_PAGES.find(entry => entry.path === '/' + segments.join('/'));
    return page ? { kind: 'account', page: page.key } : null;
  }
  if (segments.length === 1 && !NON_PROFILE_PATHS.has(segments[0])) return { kind: 'profile', slug: segments[0].toLowerCase() };
  return null;
}

export const accountPath = key => ACCOUNT_PAGES.find(page => page.key === key)?.path || '/account';
export const profilePath = slug => '/' + String(slug || '').toLowerCase();

// Direct messages: the same rule as the database's message_contact_problem, and the limits the database enforces.
export const MESSAGE_RULES_NOTE = 'For your safety, keep links, emails, phone numbers, social handles and payment apps out of messages. Credabilia keeps deals and payments inside the app.';
export const FIRST_MESSAGE_MAX = 500;
export const messageProblem = text => (hasContactInfo(text) ? MESSAGE_RULES_NOTE : null);
export const DM_SETTINGS = [
  { value: 'everyone', label: 'Everyone', note: 'Anyone can send you one message request. You choose whether to accept.' },
  { value: 'traded', label: 'People I have traded with', note: 'Only people you have bought from, sold to, or messaged about an item.' },
  { value: 'nobody', label: 'No one', note: 'No new conversations. Conversations you already have carry on.' },
];
