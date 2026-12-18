import { mediaInput } from './media.js';
import { editableFields } from './listingEdits.js';
import { createClient } from '@supabase/supabase-js';
import { createDemoService } from './demo.js';
import { listingInput, auditInput } from './domain.js';
import { pushSupported, currentPushSubscription, enablePush, disablePush } from './push.js';
import { createNativePush, nativePushPlatform } from './nativePush.js';
import { handleNativeBack } from './nativeBack.js';
import { avatarPublicUrl, collectionPhotoUrl } from './profileRules.js';
import { trackEvent } from './events.js';
import { NATIVE_REDIRECT, isNativeApp, parseAuthRedirect, cleanEmailCode, EMAIL_CODE_MIN, EMAIL_CODE_MAX, externalLinkUrl, APP_REVIEW_EMAIL, usesNativeAppleSignIn, usesNativeWebAuthSession, randomNonce, isAppleSignInCancelled } from './nativeAuth.js';

// Opens an outside page (Stripe's payout setup). On the website it is an ordinary redirect. In the phone app it opens in the in-app browser so the member can
// never get stuck outside the app, and onClosed runs when they tap Done.
export async function openExternal(url, { onClosed } = {}) {
  if (!isNativeApp()) { window.location.href = url; return; }
  const { Browser } = await import('@capacitor/browser');
  if (onClosed) { const handle = await Browser.addListener('browserFinished', () => { handle.remove(); onClosed(); }); }
  await Browser.open({ url });
}

// In the phone app, every link to an outside page (shipment tracking, shipping labels, certificate lookups, directions...) opens in the in-app browser, so the
// member always has a Done button and never lands in Safari with no way back. Returns a function that stops listening.
export function listenForExternalLinks() {
  if (!isNativeApp()) return () => {};
  const handler = event => {
    const link = event.target?.closest?.('a[href]');
    if (!link) return;
    const url = externalLinkUrl(link.getAttribute('href'), { origin: window.location.origin, target: link.target });
    if (!url) return;
    event.preventDefault();
    openExternal(url).catch(() => {});
  };
  document.addEventListener('click', handler, true);
  return () => document.removeEventListener('click', handler, true);
}

// Opens the provider's sign-in page. On the phone it opens in the system browser (Google refuses embedded web views) and returns through NATIVE_REDIRECT,
// which listenForNativeSignIn() finishes; on the web it is an ordinary redirect.
export async function oauthSignIn(client, provider) {
  if (!isNativeApp()) { unwrap(await client.auth.signInWithOAuth({ provider, options: { redirectTo: `${window.location.origin}/auth/callback` } })); return; }
  const data = unwrap(await client.auth.signInWithOAuth({ provider, options: { redirectTo: NATIVE_REDIRECT, skipBrowserRedirect: true } }));
  // iPhone and iPad: Apple's own web-sign-in window returns the finished sign-in directly (see usesNativeWebAuthSession).
  if (usesNativeWebAuthSession()) {
    const { registerPlugin } = await import('@capacitor/core');
    webAuthSession = webAuthSession || registerPlugin('WebAuthSession');
    let result;
    try { result = await webAuthSession.start({ url: data.url, callbackScheme: new URL(NATIVE_REDIRECT).protocol.replace(':', '') }); }
    catch (err) { if (isAppleSignInCancelled(err)) return; throw new Error('Sign-in did not finish. Please try again, or sign in with the code we email you.'); }
    await finishNativeSignIn(client, result?.url);
    return;
  }
  const { Browser } = await import('@capacitor/browser');
  await Browser.open({ url: data.url });
}
let webAuthSession = null;

// Completes a sign-in from the link the provider sent back (code or error). Shared by the browser route (appUrlOpen) and the iPhone window above.
export async function finishNativeSignIn(client, link) {
  const result = parseAuthRedirect(link);
  if (!result) throw new Error('Sign-in did not come back to the app. Please try again.');
  if (result.code) { const { error } = await client.auth.exchangeCodeForSession(result.code); if (error) throw error; }
  else throw new Error(result.error || 'Sign-in did not finish. Please try again.');
}


const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
const demo = import.meta.env.VITE_DEMO_MODE === 'true' || (import.meta.env.DEV && !url && !key);
function unwrap({ data, error }) { if (error) throw error; return data; }

export function makeService() {
  if (demo) return createDemoService();
  if (!url || !key) return { mode: 'unconfigured' };
  const directIds = new Set();
  const client = createClient(url, key, { auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true } });
  // In the apps, the system browser hands the finished Google sign-in (or an emailed link) back through NATIVE_REDIRECT.
  if (isNativeApp()) {
    import('@capacitor/app').then(({ App }) => { App.addListener('backButton', event => handleNativeBack(event, { exitApp: () => App.exitApp() })); return App; }).then(App => App.addListener('appUrlOpen', async ({ url: link }) => {
      const result = parseAuthRedirect(link);
      if (!result) return;
      try { const { Browser } = await import('@capacitor/browser'); await Browser.close(); } catch { /* nothing open */ }
      try {
        if (result.code) { const { error } = await client.auth.exchangeCodeForSession(result.code); if (error) throw error; }
        else if (result.error) throw new Error(result.error);
      } catch (err) { window.dispatchEvent(new CustomEvent('credabilia:auth-error', { detail: err.message })); }
    })).catch(() => {});
  }
  // Photo links used to last one hour, so a phone app left open (or backgrounded) longer than that showed broken photos. Six hours, plus the
  // app now re-signs when it comes back to the foreground (see App.jsx).
  const MEDIA_LINK_SECONDS=21600;
  async function signMedia(items) {
    const paths=items.flatMap(item=>(item.media || []).map(asset=>asset.path));
    if(!paths.length) return items;
    const {data}=await client.storage.from('listing-media').createSignedUrls(paths,MEDIA_LINK_SECONDS);
    const urls=new Map((data || []).map(asset=>[asset.path,asset.signedUrl]));
    return items.map(item=>({...item,media:(item.media || []).map(asset=>({...asset,url:urls.get(asset.path)||null}))}));
  }
  // A signed-in request that comes back 401 means the server no longer recognises this session (the member signed out somewhere else, or it
  // expired). Drop the stale local session so the page shows the sign-in screen, instead of a signed-in page where nothing works.
  // Listing videos (see 202612080191_listing_videos.sql): the ready video for each listing, attached as item.video. A failure here never hides listings.
  async function withVideos(items) {
    const ids=(items || []).map(item=>item.id).filter(Boolean);
    if(!ids.length) return items || [];
    try {
      const {data,error}=await client.rpc('listing_videos',{p_ids:ids});
      if(error || !Array.isArray(data) || !data.length) return items;
      const byId=new Map(data.map(video=>[video.listing_id,video]));
      return items.map(item=>byId.has(item.id) ? {...item,video:byId.get(item.id)} : item);
    } catch { return items; }
  }
  async function videoFn(body, fallback) {
    const {data,error}=await invokeFn('listing-video',{body});
    if(error) { let detail; try {detail=await error.context?.json();} catch {} throw new Error(detail?.error || fallback); }
    return data;
  }
  async function invokeFn(name, options) {
    const result = await client.functions.invoke(name, options);
    if (result.error?.context?.status === 401) { try { await client.auth.signOut({ scope: 'local' }); } catch { /* already gone */ } }
    return result;
  }
  // Push notifications in the phone apps (the website uses push.js). null on the website, and on an Android build without Google's Firebase file.
  const phonePlatform=nativePushPlatform();
  const phonePush=phonePlatform ? createNativePush({
    platform: phonePlatform, storage: window.localStorage,
    loadPlugin: () => import('@capacitor/push-notifications').then(module => ({ plugin: module.PushNotifications })),
    saveDevice: async (platform, token) => { unwrap(await client.rpc('save_push_device',{p_platform:platform,p_token:token})); },
    removeDevice: async token => { unwrap(await client.rpc('remove_push_device',{p_token:token})); },
  }) : null;
  const signedInUserId=async () => (await client.auth.getSession()).data.session?.user?.id || null;
  // Before signing out, this phone or browser stops being the member's, so the next person to use it never gets their alerts.
  // It never holds up signing out for more than a few seconds, or stops it.
  async function leaveThisDevice() {
    const cleanup=async () => {
      if(isNativeApp()) { await phonePush?.signedOut(); return; }
      const registration=await globalThis.navigator?.serviceWorker?.getRegistration?.();
      const subscription=await registration?.pushManager?.getSubscription();
      if(subscription) { await client.rpc('remove_push_subscription',{p_endpoint:subscription.endpoint}); await subscription.unsubscribe(); }
    };
    let timer;
    try { await Promise.race([cleanup(), new Promise(done => { timer=setTimeout(done,4000); })]); } catch { /* sign out anyway */ }
    finally { clearTimeout(timer); }
  }
  return {
    mode: 'live', detailsEnabled: import.meta.env.VITE_LISTING_DETAILS_ENABLED === 'true',
    async getSession() {
      const session = unwrap(await client.auth.getSession()).session;
      // SDK exchanges a PKCE callback during initialization; remove the spent code from the address bar.
      if (session && window.location.search.includes('code=')) window.history.replaceState({}, '', window.location.pathname);
      return session;
    },
    onAuthChange(fn) {
      const { data } = client.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_OUT') directIds.clear();
        fn(session);
      });
      return () => data.subscription.unsubscribe();
    },
    // On the phone, Google's page opens in the system browser (it refuses embedded web views) and returns through NATIVE_REDIRECT, which
    // listenForNativeSignIn() finishes below.
    async signIn() { await oauthSignIn(client, 'google'); },
    // Sign in with Apple (App Store rule 4.8: required in the iPhone app because Google sign-in is offered). Same route as Google; it only works once the
    // Apple provider is switched on in Supabase, which is why the button is hidden until VITE_APPLE_SIGNIN_ENABLED is set.
    // In the iPhone and iPad app the system's own Sign in with Apple sheet is used (no browser, nothing to come back from); elsewhere it is the web route above.
    async signInWithApple() {
      if (!usesNativeAppleSignIn()) { await oauthSignIn(client, 'apple'); return; }
      const { registerPlugin } = await import('@capacitor/core');
      const nonce = randomNonce();
      let apple;
      try { apple = (await registerPlugin('AppleSignIn').authorize({ nonce })); }
      catch (err) { if (isAppleSignInCancelled(err)) return; throw new Error('Apple sign-in did not finish. Please try again, or use another sign-in option.'); }
      if (!apple?.identityToken) throw new Error('Apple did not return a sign-in. Please try again.');
      unwrap(await client.auth.signInWithIdToken({ provider: 'apple', token: apple.identityToken, nonce }));
      // Apple only shares the name the first time, and only with the app: keep it so the member is not left as "Royal Member".
      const name = [apple.givenName, apple.familyName].filter(Boolean).join(' ').trim();
      if (name) { try { await client.auth.updateUser({ data: { full_name: name, name } }); await client.rpc('update_profile', { p_display_name: name }); } catch { /* the name is a nicety, never a reason to fail the sign-in */ } }
    },
    // The email carries both a link and a 6-digit code. The code works everywhere, including the apps, where a link opens the browser instead.
    async signInWithEmail(email) {
      // App Review's test account: while the review switch is on, this address signs straight in. When it is off (or for anyone else) this falls through to the normal emailed code.
      // Only inside the phone apps: on the website the review address gets the normal emailed code like anyone else's.
      if (email.trim().toLowerCase() === APP_REVIEW_EMAIL && isNativeApp()) {
        const { data, error } = await invokeFn('review-sign-in', { body: { email: email.trim() } });
        if (!error && data?.token_hash) { unwrap(await client.auth.verifyOtp({ token_hash: data.token_hash, type: data.type || 'magiclink' })); return { signedIn: true }; }
      }
      unwrap(await client.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: isNativeApp() ? NATIVE_REDIRECT : `${window.location.origin}/auth/callback` } }));
      return { signedIn: false };
    },
    // True only while App Review's test sign-in is switched on (the Review Team button is hidden otherwise).
    async reviewSignInAvailable() {
      try { const { data, error } = await invokeFn('review-sign-in', { body: { probe: true } }); return !error && data?.enabled === true; } catch { return false; }
    },
    async signInAsReviewTeam() {
      const result = await this.signInWithEmail(APP_REVIEW_EMAIL);
      if (!result?.signedIn) throw new Error('Review sign-in is not available right now.');
    },
    // The dealer payout link's page hands over a one-time sign-in token for that dealer's own account.
    async signInWithTokenHash(tokenHash) { unwrap(await client.auth.verifyOtp({ token_hash: tokenHash, type: 'magiclink' })); },
    async verifyEmailCode(email, code) {
      const token = cleanEmailCode(code);
      if (token.length < EMAIL_CODE_MIN || token.length > EMAIL_CODE_MAX) throw new Error('Enter the 6-digit code from your email.');
      unwrap(await client.auth.verifyOtp({ email: email.trim(), token, type: 'email' }));
    },
    // Signing out here ends this browser's session only; the member's other devices stay signed in.
    async signOut() { await leaveThisDevice(); const { error } = await client.auth.signOut({ scope: 'local' }); if (error) throw error; },
    async profile(userId) {
      const [profile, permission, progress, stripeAccount] = await Promise.all([
        client.from('profiles').select('id,display_name,slug,bio,avatar_path,moderation_note,dm_setting,shipping_address,phone_number,sms_opt_in,hide_from_search').eq('id', userId).single(),
        client.from('account_permissions').select('can_sell,can_audit').eq('user_id', userId).single(),
        client.from('user_progress').select('xp,learning_xp').eq('user_id', userId).single(),
        client.from('stripe_accounts').select('charges_enabled,details_submitted').eq('user_id', userId).maybeSingle(),
      ]);
      const stripe = unwrap(stripeAccount);
      return { ...unwrap(profile), ...unwrap(permission), ...unwrap(progress),
        stripe_charges_enabled: stripe?.charges_enabled || false, stripe_details_submitted: stripe?.details_submitted || false };
    },
    async listings(after) { return withVideos((await signMedia(unwrap(await client.rpc('browse_listings_with_certificates', after ? { p_after_created_at: after.created_at, p_after_id: after.id } : {})))).map(item => ({ ...item, seller_avatar_url: avatarPublicUrl(url, item.seller_avatar_path) }))); },
    // A sold listing's minimal public view (null if it isn't sold) -- see get_sold_listing().
    async soldListing(id) {
      const sold = unwrap(await client.rpc('get_sold_listing', { p_id: id }));
      if (!sold) return null;
      const [item] = await signMedia([{ ...sold, media: sold.photo_path ? [{ path: sold.photo_path }] : [] }]);
      return item;
    },
    async uploadImage(blob,kind) {
      const user=unwrap(await client.auth.getUser()).user;
      if(!user) throw new Error('Sign in to add photos.');
      const path=user.id+'/'+crypto.randomUUID()+'.jpg';
      unwrap(await client.storage.from('listing-media').upload(path,blob,{contentType:'image/jpeg',upsert:false}));
      const signed=unwrap(await client.storage.from('listing-media').createSignedUrl(path,MEDIA_LINK_SECONDS));
      return {path,kind,url:signed.signedUrl};
    },
    async removeImage(path) {
      // Best-effort: an already-published photo can't be deleted from storage (immutable evidence policy);
      // edit_listing() still detaches it from the listing server-side when the seller updates their photos.
      await client.storage.from('listing-media').remove([path]);
    },
    async signMediaUrls(media) {
      if(!media.length) return [];
      const {data}=await client.storage.from('listing-media').createSignedUrls(media.map(a=>a.path),MEDIA_LINK_SECONDS);
      const urls=new Map((data||[]).map(a=>[a.path,a.signedUrl]));
      return media.map(asset=>({...asset,url:urls.get(asset.path)||null}));
    },
    async removeBackground(path) {
      const {data,error}=await invokeFn('remove-background',{body:{path,trim:true}});
      if(error) { let detail; try {detail=await error.context?.json();} catch {} throw new Error(detail?.error || 'Could not remove the background right now.'); }
      const user=unwrap(await client.auth.getUser()).user;
      if(!user) throw new Error('Sign in to add photos.');
      const newPath=user.id+'/'+crypto.randomUUID()+'.png';
      // storage-js reads the upload body's own Blob.type when the body is already a Blob, ignoring
      // the contentType option below -- data's type is application/octet-stream (from the edge
      // function response), so it must be re-wrapped with the real type before uploading.
      const png=new Blob([data],{type:'image/png'});
      unwrap(await client.storage.from('listing-media').upload(newPath,png,{contentType:'image/png',upsert:false}));
      const signed=unwrap(await client.storage.from('listing-media').createSignedUrl(newPath,MEDIA_LINK_SECONDS));
      await client.storage.from('listing-media').remove([path]).catch(()=>{});
      return {path:newPath,kind:'item',url:signed.signedUrl};
    },
    async extractCertificate(path) {
      const {data,error}=await invokeFn('extract-certificate',{body:{path}});
      if(error) { let detail; try {detail=await error.context?.json();} catch {} throw new Error(detail?.error || 'Certificate reading is not available yet. Enter the details manually.'); }
      return data;
    },
    async draftListing({notes,photoPath,evidencePhotos=[],sectionKind,itemContext}) {
      const {data,error}=await invokeFn('draft-listing',{body:{notes,photo_path:photoPath,section_kind:sectionKind,item_context:itemContext,evidence_photos:evidencePhotos.map(({path,kind})=>({path,kind}))}});
      if(error) { let detail; try {detail=await error.context?.json();} catch {} throw new Error(detail?.error || 'AI listing drafts are not available yet. Fill in the details manually.'); }
      return data;
    },
    async pushSubscriptionStatus() {
      if(phonePush) return phonePush.status(await signedInUserId());
      if(isNativeApp()) return {supported:false,subscribed:false};
      const subscription=await currentPushSubscription();
      return {supported:pushSupported(),subscribed:!!subscription};
    },
    async enableNotifications() {
      if(phonePush) { await phonePush.enable(await signedInUserId()); return; }
      const vapidKey=import.meta.env.VITE_VAPID_PUBLIC_KEY;
      if(!vapidKey) throw new Error('Push notifications are not connected yet.');
      const subscription=await enablePush(vapidKey);
      const json=subscription.toJSON();
      unwrap(await client.rpc('save_push_subscription',{p_endpoint:json.endpoint,p_p256dh:json.keys.p256dh,p_auth:json.keys.auth}));
    },
    async disableNotifications() {
      if(phonePush) { await phonePush.disable(); return; }
      const subscription=await disablePush();
      // The browser has already stopped listening; if the server can't be told now, send-push clears the dead entry on its next try.
      if(subscription) { try { await client.rpc('remove_push_subscription',{p_endpoint:subscription.endpoint}); } catch { /* see above */ } }
    },
    // The phone apps only: reconnect on opening the app, unhook if the session ended by itself, and open the right screen when an alert is tapped.
    async refreshPushDevice() { if(phonePush) await phonePush.refresh(await signedInUserId()); },
    async forgetPushDevice() { await phonePush?.forget(); },
    onPushTap(handler) { return phonePush ? phonePush.onTap(handler) : () => {}; },
    async updateSmsPreferences(phone,optIn) { unwrap(await client.rpc('update_sms_preferences',{p_phone:phone,p_opt_in:optIn})); },
    async myAudits() { return unwrap(await client.from('audits').select('id,listing_id,verdict,explanation,created_at,listing_version').order('created_at', { ascending: false })); },
    async getTrivia(listingId) { return unwrap(await client.rpc('get_listing_trivia', { p_listing_id: listingId })); },
    async generateTrivia(listingId) {
      const {data,error}=await invokeFn('generate-trivia',{body:{listing_id:listingId}});
      if(error) { let detail; try {detail=await error.context?.json();} catch {} throw new Error(detail?.error || 'AI trivia is not available yet.'); }
      return data;
    },
    async submitTriviaResponse(listingId, selectedIndex) {
      return unwrap(await client.rpc('submit_trivia_response', { p_listing_id: listingId, p_selected_index: selectedIndex }));
    },
    async createListing(input) {
      const value = listingInput(input);
      const detailsEnabled = import.meta.env.VITE_LISTING_DETAILS_ENABLED === 'true';
      return unwrap(await client.rpc(detailsEnabled ? 'create_listing_with_details' : 'create_listing_with_media', { ...(detailsEnabled ? {p_attributes:value.attributes,p_tags:value.tags,p_weight_oz:value.weight_oz,p_length_in:value.length_in,p_width_in:value.width_in,p_height_in:value.height_in,p_free_shipping:value.free_shipping,p_listing_type:input.listing_type==='auction'?'auction':'fixed',p_auction_days:input.listing_type==='auction'?Number(input.auction_days):null,p_signature_ai_label:input.signature_ai_label||null,p_signature_ai_note:input.signature_ai_note||null,p_pickup_enabled:value.pickup_enabled,p_pickup_station_id:value.pickup_station_id} : {}), p_title: value.title, p_description: value.description, p_category: value.category, p_price_cents: value.price_cents, p_evidence: value.evidence, p_issuer: value.certificate_issuer, p_number: value.certificate_number, p_company: value.certificate_company, p_media: mediaInput(input.media), p_needs_review: !!input.needs_review, p_needs_review_reason: input.needs_review_reason || null }));
    },
    async pickupStations() { return unwrap(await client.from('pickup_stations').select('*').order('country').order('state')); },
    async myPayoutStatus() { return unwrap(await client.rpc('my_payout_status')); },
    async completePickup(purchaseId, code) { return unwrap(await client.rpc('complete_pickup', { p_purchase_id: purchaseId, p_code: code })); },
    async acceptDelivery(purchaseId, checks) { return unwrap(await client.rpc('accept_delivery', { p_purchase_id: purchaseId, p_checks: checks })); },
    async acceptPickupInspection(purchaseId, checks) { return unwrap(await client.rpc('accept_pickup_inspection', { p_purchase_id: purchaseId, p_checks: checks })); },
    async rejectPickupInspection(purchaseId, reason) { return unwrap(await client.rpc('reject_pickup_inspection', { p_purchase_id: purchaseId, p_reason: reason })); },
    async analyzeSignature(path,subject,listingId) {
      const {data,error}=await invokeFn('analyze-signature',{body:{path,subject:subject||undefined,listing_id:listingId||undefined}});
      if(error) { let detail; try {detail=await error.context?.json();} catch {} throw new Error(detail?.error || 'AI signature review is not available yet.'); }
      return data;
    },
    // amountCents is the bidder's MAXIMUM: the system bids for them, only as high as needed, up to that amount.
    async placeBid(listingId, amountCents) { return unwrap(await client.rpc('place_bid', { p_listing_id: listingId, p_amount_cents: amountCents })); },
    async myBidStatus(listingId) { return unwrap(await client.rpc('my_bid_status', { p_listing_id: listingId })); },
    async setupBiddingCard() {
      const {data,error}=await invokeFn('setup-bidding-card',{body:{}});
      if(error) { let detail; try {detail=await error.context?.json();} catch {} throw new Error(detail?.error || 'Could not start card setup right now.'); }
      return data;
    },
    async editListing(item,input,mediaTouched,fit) {
      const v=listingInput(input,{requirePackage:false});
      unwrap(await client.rpc('edit_listing',{p_id:item.id,p_title:v.title,p_description:v.description,p_category:v.category,p_price_cents:v.price_cents,p_evidence:v.evidence,
        p_issuer:v.certificate_issuer,p_number:v.certificate_number,p_company:v.certificate_company,
        p_media:mediaTouched?mediaInput(input.media):null,p_expected:editableFields(item),
        p_needs_review:fit?fit.needs_review:null,p_needs_review_reason:fit?(fit.needs_review_reason||null):null,
        p_subject:v.attributes.subject||''}));
    },
    async myEndedListings() { return signMedia(unwrap(await client.rpc('my_ended_listings'))); },
    async relistEndedListing(id, type, priceCents, auctionDays) { return unwrap(await client.rpc('relist_ended_listing', { p_id: id, p_type: type, p_price_cents: priceCents, p_auction_days: auctionDays || null })); },
    async changeListingType(id, type, auctionDays) { unwrap(await client.rpc('change_listing_type', { p_id: id, p_type: type, p_auction_days: auctionDays || null })); },
    async deleteListing(id) { unwrap(await client.rpc('delete_listing',{p_id:id})); },
    async getListingHistory(listingId) { return signMedia((unwrap(await client.rpc('get_listing_history',{p_listing_id:listingId}))).map(v=>({...v,media:v.media||[]}))); },
    async submitAudit(listingId, input) {
      const value = auditInput(input);
      return unwrap(await client.rpc('submit_audit', { p_listing_id: listingId, p_verdict: value.verdict, p_explanation: value.explanation }));
    },
    async updateProfile(displayName) { unwrap(await client.rpc('update_profile', { p_display_name: displayName })); },
    // The public profile: name and short bio together (the database refuses links, emails, phone numbers and payment apps in the bio), and the photo.
    async updateProfileDetails(displayName, bio) { unwrap(await client.rpc('update_profile_details', { p_display_name: displayName, p_bio: bio || '' })); },
    avatarUrl(path) { return avatarPublicUrl(url, path); },
    async uploadAvatar(blob) {
      const user = unwrap(await client.auth.getUser()).user;
      if (!user) throw new Error('Sign in to add a photo.');
      const path = user.id + '/' + crypto.randomUUID() + '.jpg';
      unwrap(await client.storage.from('avatars').upload(path, blob, { contentType: 'image/jpeg', upsert: false }));
      let old = null;
      try { const before = unwrap(await client.from('profiles').select('avatar_path').eq('id', user.id).single()); old = before?.avatar_path || null; } catch { /* the old file just stays */ }
      try { unwrap(await client.rpc('set_profile_avatar', { p_path: path })); }
      catch (err) { await client.storage.from('avatars').remove([path]).catch(() => {}); throw err; }
      if (old) await client.storage.from('avatars').remove([old]).catch(() => {}); // best effort: the previous photo is not kept
      return { path, url: avatarPublicUrl(url, path) };
    },
    async removeAvatar() {
      const old = unwrap(await client.rpc('clear_profile_avatar'));
      if (old) await client.storage.from('avatars').remove([old]).catch(() => {});
    },
    // Looking members up, and the private shelf on a profile (see 202612100210_collector_search_and_collection.sql).
    async browseCollectors() { const list = unwrap(await client.rpc('browse_collectors')); return (list || []).map(person => ({ ...person, avatar_url: avatarPublicUrl(url, person.avatar_path) })); },
    async searchCollectors(query) { const list = unwrap(await client.rpc('search_collectors', { p_query: query })); return (list || []).map(person => ({ ...person, avatar_url: avatarPublicUrl(url, person.avatar_path) })); },
    async setHideFromSearch(hide) { unwrap(await client.rpc('set_hide_from_search', { p_hide: !!hide })); },
    async myCollection() { return (unwrap(await client.rpc('my_collection_items')) || []).map(item => ({ ...item, photo_url: collectionPhotoUrl(url, item.photo_path) })); },
    async addCollectionItem({ title, note, blob, purchaseId }) {
      const user = unwrap(await client.auth.getUser()).user;
      if (!user) throw new Error('Sign in to add to your collection.');
      const path = user.id + '/' + crypto.randomUUID() + '.jpg';
      unwrap(await client.storage.from('collection-photos').upload(path, blob, { contentType: 'image/jpeg', upsert: false }));
      try { return unwrap(await client.rpc('add_collection_item', { p_title: title, p_note: note || null, p_photo_path: path, p_purchase_id: purchaseId || null })); }
      catch (err) { await client.storage.from('collection-photos').remove([path]).catch(() => {}); throw err; }
    },
    async updateCollectionItem(id, { title, note, show }) { unwrap(await client.rpc('update_collection_item', { p_id: id, p_title: title, p_note: note || null, p_show: !!show })); },
    async removeCollectionItem(id) {
      const old = unwrap(await client.rpc('remove_collection_item', { p_id: id }));
      if (old) await client.storage.from('collection-photos').remove([old]).catch(() => {}); // best effort: the photo file is not kept
    },
    async adminClearProfileContent(userId) { unwrap(await client.rpc('admin_clear_profile_content', { p_user_id: userId })); },
    async toggleFavorite(listingId) { return unwrap(await client.rpc('toggle_favorite', { p_listing_id: listingId })); },
    async myFavoriteIds() { return unwrap(await client.rpc('my_favorite_ids')); },
    async myPurchases() { return signMedia(unwrap(await client.rpc('my_purchases'))); },
    async rateSeller(purchaseId, rating, comment) { return unwrap(await client.rpc('rate_seller', { p_purchase_id: purchaseId, p_rating: rating, p_comment: comment || null })); },
    async startStripeOnboarding() {
      const {data,error}=await invokeFn('stripe-connect-onboarding',{body:{}});
      if(error) { let detail; try {detail=await error.context?.json();} catch {} throw new Error(detail?.error || 'Stripe onboarding is not available right now.'); }
      trackEvent('payout_setup_started');
      return data;
    },
    async refreshStripeOnboardingStatus() {
      const {data,error}=await invokeFn('stripe-connect-status',{body:{}});
      if(error) { let detail; try {detail=await error.context?.json();} catch {} throw new Error(detail?.error || 'Could not check payout status.'); }
      return data;
    },
    async openStripeDashboard() {
      const {data,error}=await invokeFn('stripe-connect-dashboard-link',{body:{}});
      if(error) { let detail; try {detail=await error.context?.json();} catch {} throw new Error(detail?.error || 'Could not open your Stripe dashboard.'); }
      return data;
    },
    async requestToBuy(listingId) { return unwrap(await client.rpc('request_to_buy', { p_listing_id: listingId })); },
    async respondToBuyRequest(requestId, available) { return unwrap(await client.rpc('respond_to_buy_request', { p_request_id: requestId, p_available: available })); },
    async myOpenBuyRequests() { return signMedia(unwrap(await client.rpc('my_open_buy_requests'))); },
    async myBuyRequests() { return signMedia(unwrap(await client.rpc('my_buy_requests'))); },
    async shippingOptions(listingId, shippingAddress, wantInsurance) {
      const {data,error}=await invokeFn('checkout-shipping-options',{body:{listing_id:listingId,shipping_address:shippingAddress,want_insurance:wantInsurance!==false}});
      if(error) { let detail; try {detail=await error.context?.json();} catch {} throw new Error(detail?.error || 'Could not load shipping options.'); }
      return data;
    },
    async startCheckout(listingId, shippingAddress, applyCreditCents, wantInsurance, fulfillmentMethod, shippingChoice, disclosureAck) {
      const {data,error}=await invokeFn('create-checkout-session',{body:{listing_id:listingId,shipping_address:shippingAddress,apply_credit_cents:applyCreditCents||0,want_insurance:wantInsurance!==false,fulfillment_method:fulfillmentMethod==='pickup'?'pickup':'ship',shipping_choice:shippingChoice||undefined,disclosure_ack:disclosureAck===true?true:undefined}});
      if(error) { let detail; try {detail=await error.context?.json();} catch {} throw new Error(detail?.error || 'This item could not be purchased right now.'); }
      return data;
    },
    // The notice a buyer must confirm before paying for an item whose certificate has not been checked (wording comes from the database).
    // Public: is this certificate number recorded on a Credabilia listing (and how many)? Works without signing in.
    async lookupCertificate(issuer, number) { return unwrap(await client.rpc('lookup_certificate', { p_issuer: issuer, p_number: number })); },
    async checkoutDisclosure(listingId) { return unwrap(await client.rpc('checkout_disclosure', { p_listing_id: listingId })); },
    // The seller's statement that the item is authentic and any certificate they attached is genuine.
    async attestAuthenticity(listingId) { unwrap(await client.rpc('attest_listing_authenticity', { p_listing_id: listingId })); },
    async myCreditBalance() { return unwrap(await client.rpc('my_credit_balance')); },
    // Rewards tab (supabase/migrations/202612060187_rewards_center.sql): claimRewards() pays whatever the member has earned and not yet been paid and
    // returns what it just paid; myRewards() returns the facts the page shows (balance, monthly cap, payout / first-listing / sales progress, history).
    async claimRewards() { return unwrap(await client.rpc('claim_rewards')); },
    async myRewards() { return unwrap(await client.rpc('my_rewards')); },
    // Weekly audit challenge (202612060189_rewards_growth.sql): pays a fixed 10 XP once a week for 5 audits; returns { xp_earned }.
    async claimWeeklyChallenge() { return unwrap(await client.rpc('claim_weekly_challenge')); },
    // The monthly auditor pool while the month is still running (supabase/migrations/202612060188_reward_pool_status.sql): totals and the caller's own standing only.
    async rewardPoolStatus() { return unwrap(await client.rpc('reward_pool_status')); },
    async confirmCheckout(stripeSessionId) {
      const {data,error}=await invokeFn('confirm-checkout',{body:{stripe_session_id:stripeSessionId}});
      if(error) { let detail; try {detail=await error.context?.json();} catch {} throw new Error(detail?.error || 'Could not confirm your purchase.'); }
      return data;
    },
    async cancelCheckout(stripeSessionId) { return unwrap(await client.rpc('cancel_checkout_session', { p_stripe_session_id: stripeSessionId })); },
    async markListingRelisted(listingId, purchaseId) { unwrap(await client.rpc('mark_listing_relisted', { p_listing_id: listingId, p_purchase_id: purchaseId })); },
    async getStorefront(slug) {
      const storefront = unwrap(await client.rpc('get_storefront', { p_slug: slug }));
      if (!storefront) return null;
      return { ...storefront, avatar_url: avatarPublicUrl(url, storefront.avatar_path), collection: (storefront.collection || []).map(item => ({ ...item, photo_url: collectionPhotoUrl(url, item.photo_path) })), listings: await withVideos(await signMedia(storefront.listings)) };
    },
    // Listing videos: the phone sends the file straight to Mux on a one-time link from the listing-video function (see listingVideo.js).
    videoSupported: true,
    async createVideoUpload(listingId) { return videoFn({ action: 'create', listing_id: listingId }, 'Could not start the video upload.'); },
    async videoStatus(listingId) { return videoFn({ action: 'status', listing_id: listingId }, 'Could not check the video.'); },
    async removeVideo(listingId) { return videoFn({ action: 'remove', listing_id: listingId }, 'Could not remove the video.'); },
    // Following (see 202612080190_follows.sql): counts for anyone; follow, unfollow and the profile bell for a signed-in member.
    async getFollowInfo(memberId) { return unwrap(await client.rpc('get_follow_info', { p_member: memberId })); },
    async followMember(memberId) { return unwrap(await client.rpc('follow_member', { p_member: memberId })); },
    async unfollowMember(memberId) { return unwrap(await client.rpc('unfollow_member', { p_member: memberId })); },
    async setFollowPush(memberId, on) { return unwrap(await client.rpc('set_follow_push', { p_member: memberId, p_on: on })); },
    async markFollowAlertsSeen(memberId) { unwrap(await client.rpc('mark_follow_alerts_seen', { p_member: memberId })); },
    // "Show more" on a storefront, and the item page's peek at the seller's latest reviews.
    async getSellerReviews(slug, limit = 20, offset = 0) { return unwrap(await client.rpc('get_seller_reviews', { p_slug: slug, p_limit: limit, p_offset: offset })); },
    async getListingSellerReviews(listingId, limit = 5, offset = 0) { return unwrap(await client.rpc('get_listing_seller_reviews', { p_listing_id: listingId, p_limit: limit, p_offset: offset })); },
    async updateStoreSlug(slug) { unwrap(await client.rpc('update_store_slug', { p_slug: slug })); },
    async myDashboardStats() { return unwrap(await client.rpc('my_dashboard_stats')); },
    async saveShippingAddress(address) { unwrap(await client.rpc('save_shipping_address', { p_address: address })); },
    async validateAddress(address) {
      const {data,error}=await invokeFn('validate-address',{body:{address}});
      if(error) { let detail; try {detail=await error.context?.json();} catch {} throw new Error(detail?.error || 'Could not verify this address right now.'); }
      return data;
    },
    async mySales() { return signMedia(unwrap(await client.rpc('my_sales'))); },
    async getShippingRates(purchaseId, parcel) {
      const {data,error}=await invokeFn('shippo-get-rates',{body:{purchase_id:purchaseId,parcel}});
      if(error) { let detail; try {detail=await error.context?.json();} catch {} throw new Error(detail?.error || 'Could not get shipping rates right now.'); }
      return data.rates;
    },
    async buyShippingLabel(purchaseId, rateId) {
      const {data,error}=await invokeFn('shippo-buy-label',{body:{purchase_id:purchaseId,rate_id:rateId}});
      if(error) { let detail; try {detail=await error.context?.json();} catch {} throw new Error(detail?.error || 'Could not buy this label right now.'); }
      return data;
    },
    // Direct messages (no item) are separate in the database; the app sees them as more conversations. directIds remembers which ones they are.
    async getMessages(conversationId) { return directIds.has(conversationId) ? unwrap(await client.rpc('get_direct_messages', { p_thread: conversationId })) : unwrap(await client.rpc('get_messages', { p_conversation_id: conversationId })); },
    async sendMessage(conversationId, body) { return directIds.has(conversationId) ? unwrap(await client.rpc('send_direct_message', { p_thread: conversationId, p_body: body })).message : unwrap(await client.rpc('send_message', { p_conversation_id: conversationId, p_body: body })); },
    async markMessagesRead(conversationId) { return directIds.has(conversationId) ? unwrap(await client.rpc('mark_direct_read', { p_thread: conversationId })) : unwrap(await client.rpc('mark_messages_read', { p_conversation_id: conversationId })); },
    async startDirectThread(recipientId, body) { const result = unwrap(await client.rpc('start_direct_thread', { p_recipient: recipientId, p_body: body })); directIds.add(result.thread_id); return result; },
    async respondDirectRequest(threadId, accept) { return unwrap(await client.rpc('respond_direct_request', { p_thread: threadId, p_accept: accept })); },
    async setDmSetting(setting) { unwrap(await client.rpc('set_dm_setting', { p_setting: setting })); },
    async getOrCreateConversation(listingId) { return (await signMedia([unwrap(await client.rpc('get_or_create_conversation', { p_listing_id: listingId }))]))[0]; },
    async listConversations() {
      const [itemRows, directRows] = await Promise.all([client.rpc('list_conversations'), client.rpc('list_direct_threads')]);
      // Only a missing RPC on an older database should produce an item-only inbox.
      // A failed refresh must leave the previous conversation list in place.
      const missing = !directIds.size && directRows.error?.code === 'PGRST202';
      if (!missing && (directRows.error || !Array.isArray(directRows.data))) {
        throw new Error('Could not load direct messages. Please try again.', { cause: directRows.error });
      }
      const items = (await signMedia(unwrap(itemRows))).map(c => ({ ...c, counterparty_avatar_url: avatarPublicUrl(url, c.counterparty_avatar_path) }));
      const direct = (missing ? [] : directRows.data).map(c => ({ ...c, counterparty_avatar_url: avatarPublicUrl(url, c.counterparty_avatar_path) }));
      // An earlier snapshot can finish after a direct thread is created. Its ID still routes to direct RPCs.
      for (const row of direct) directIds.add(row.id);
      return [...direct, ...items].sort((a, b) => String(b.last_message_at || '').localeCompare(String(a.last_message_at || '')));
    },
    async clearConversation(conversationId) { if (directIds.has(conversationId)) unwrap(await client.rpc('clear_direct_thread', { p_thread: conversationId })); else unwrap(await client.rpc('clear_conversation', { p_conversation_id: conversationId })); },
    // The bell: order, payment and message alerts, plus "new from people you follow" (kept in its own function; an older database without it just adds none).
    async myNotifications() {
      const [main, follows, dealers] = await Promise.all([client.rpc('my_notifications'), client.rpc('my_follow_alerts'), client.rpc('my_dealer_alerts')]);
      return [...unwrap(main), ...(follows.error ? [] : (follows.data || [])), ...(dealers.error ? [] : (dealers.data || []))];
    },
    async getSupportMessages() { return unwrap(await client.rpc('get_support_messages')); },
    async sendSupportMessage(body) {
      const {data,error}=await invokeFn('support-chat',{body:{body}});
      if(error) { let detail; try {detail=await error.context?.json();} catch {} throw new Error(detail?.error || 'King Credion is unavailable right now.'); }
      return data;
    },
    // The page address is recorded to help find the problem; Stripe's session id in a checkout return link is dropped.
    async reportBug(what, steps) {
      const url = new URL(window.location.href); url.searchParams.delete('session'); url.hash = '';
      return unwrap(await client.rpc('report_bug', { p_what: what, p_steps: steps || null, p_page: url.toString(), p_agent: navigator.userAgent }));
    },
    async requestHumanCallback(phone, reason) { unwrap(await client.rpc('request_human_callback', { p_phone: phone, p_reason: reason || null })); },
    async requestRefund(purchaseId, reason) { return unwrap(await client.rpc('request_refund', { p_purchase_id: purchaseId, p_reason: reason })); },
    async contestRefundRequest(requestId, response) { return unwrap(await client.rpc('respond_to_refund_request', { p_request_id: requestId, p_accept: false, p_response: response })); },
    async acceptRefundRequest(requestId) {
      await client.rpc('respond_to_refund_request', { p_request_id: requestId, p_accept: true }).then(unwrap);
      const {data,error}=await invokeFn('process-refund',{body:{refund_request_id:requestId}});
      if(error) { let detail; try {detail=await error.context?.json();} catch {} throw new Error(detail?.error || 'The refund could not be processed right now.'); }
      return data;
    },
    async offerPartialRefund(requestId, amountCents, response) { return unwrap(await client.rpc('offer_partial_refund', { p_request_id: requestId, p_amount_cents: amountCents, p_response: response })); },
    async requireReturn(requestId, response) { return unwrap(await client.rpc('require_return', { p_request_id: requestId, p_response: response })); },
    async respondToPartialOffer(requestId, accept) {
      await client.rpc('respond_to_partial_offer', { p_request_id: requestId, p_accept: accept }).then(unwrap);
      if (!accept) return;
      const {data,error}=await invokeFn('process-refund',{body:{refund_request_id:requestId}});
      if(error) { let detail; try {detail=await error.context?.json();} catch {} throw new Error(detail?.error || 'The refund could not be processed right now.'); }
      return data;
    },
    async getReturnLabelRates(refundRequestId) {
      const {data,error}=await invokeFn('refund-return-rates',{body:{refund_request_id:refundRequestId}});
      if(error) { let detail; try {detail=await error.context?.json();} catch {} throw new Error(detail?.error || 'Could not get return shipping rates right now.'); }
      return data.rates;
    },
    async buyReturnLabel(refundRequestId, rateId) {
      const {data,error}=await invokeFn('refund-buy-return-label',{body:{refund_request_id:refundRequestId,rate_id:rateId}});
      if(error) { let detail; try {detail=await error.context?.json();} catch {} throw new Error(detail?.error || 'Could not buy this return label right now.'); }
      return data;
    },
    async operatorOpenDisputeCount() { return unwrap(await client.rpc('operator_open_dispute_count')); },
    async isOperator() { return unwrap(await client.rpc('is_operator')); },
    async adminListRefundRequests(status) { return unwrap(await client.rpc('admin_list_refund_requests', { p_status: status || null })); },
    async adminResolveRefundRequest(requestId, action, amountCents, note) { return unwrap(await client.rpc('admin_resolve_refund_request', { p_request_id: requestId, p_action: action, p_amount_cents: amountCents || null, p_note: note || null })); },
    // Giveaway + referrals (supabase/migrations/202610140142_giveaways.sql). currentGiveaway() is public; the rest need sign-in, and admin* are operator-only.
    async currentGiveaway() { return unwrap(await client.rpc('current_giveaway')); },
    async enterGiveaway(state) { return unwrap(await client.rpc('enter_giveaway', { p_state: state || null })); },
    async myGiveawayWin() { return unwrap(await client.rpc('my_giveaway_win')); },
    async claimGiveawayPrize(address) { unwrap(await client.rpc('claim_giveaway_prize', { p_address: address })); },
    async claimReferral(ref) { return unwrap(await client.rpc('claim_referral', { p_slug: ref?.slug || null, p_code: ref?.code || null })); },
    async myReferralInfo() { return unwrap(await client.rpc('my_referral_info')); },
    async adminGiveawayOverview() { return unwrap(await client.rpc('admin_giveaway_overview')); },
    async adminStartGiveaway(listingId, endsAt) { return unwrap(await client.rpc('admin_start_giveaway', { p_listing_id: listingId, p_ends_at: endsAt || null })); },
    async adminAddMailinEntry(name, email, state) { unwrap(await client.rpc('admin_add_mailin_entry', { p_name: name, p_email: email, p_state: state })); },
    async adminRecordMailinClaim(winnerId, address) { unwrap(await client.rpc('admin_record_mailin_claim', { p_winner_id: winnerId, p_address: address })); },
    async adminCancelGiveaway(id) { unwrap(await client.rpc('admin_cancel_giveaway', { p_id: id })); },
    async adminListReports(status) { return unwrap(await client.rpc('admin_list_reports', { p_status: status || null })); },
    async adminSeoReport() { return unwrap(await client.rpc('admin_seo_report')); },
    async adminSeoBrief() { return unwrap(await client.rpc('admin_seo_brief')); },
    async trackSeoEdit(day, page) { unwrap(await client.rpc('admin_track_seo_edit', { p_day: day, p_page: page })); },
    async closeSeoSuggestion(day, kind, target, status) { unwrap(await client.rpc('admin_close_seo_suggestion', { p_day: day, p_kind: kind, p_target: target, p_status: status })); },
    async refreshSeo(step) { return unwrap(await client.rpc('admin_seo_refresh', { p_step: step })); },
    async adminSeoAutopilot() { return unwrap(await client.rpc('admin_seo_autopilot')); },
    async setSeoAutopilot(on) { return unwrap(await client.rpc('admin_seo_autopilot_switch', { p_on: on })); },
    async undoSeoAutopilot(id) { unwrap(await client.rpc('admin_seo_autopilot_undo', { p_id: id })); },
    // Podcast episode pages: anyone can read them; only staff can open an episode to search engines, close it, or hide it (the feed sync saves the episodes themselves).
    async podcastEpisodes() { return unwrap(await client.rpc('podcast_episodes_list')); },
    async podcastEpisode(slug) { return unwrap(await client.rpc('podcast_episode', { p_slug: slug })); },
    async adminPodcastOverview() { return unwrap(await client.rpc('admin_podcast_overview')); },
    async adminPodcastSetIndex(guid, state) { return unwrap(await client.rpc('admin_podcast_set_index', { p_guid: guid, p_state: state || null })); },
    async adminPodcastSetHidden(guid, hidden) { return unwrap(await client.rpc('admin_podcast_set_hidden', { p_guid: guid, p_hidden: !!hidden })); },
    async requestHandled(form) { unwrap(await client.rpc('submit_handled_request', { p_name: form.name, p_phone: form.phone, p_business_name: form.business_name, p_items: form.items, p_item_count: form.item_count })); },
    // "Manage my items", upload first: the file goes into the member's own intake folder of the private dealer bucket, then the database records it
    // (the first file opens the request). The ending decides the type, as the dealer upload page does, because phones often send an empty one.
    async handledUpload(file, itemCount) {
      const user=unwrap(await client.auth.getUser()).user;
      if(!user) throw new Error('Sign in to send photos.');
      const types={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',heic:'image/heic',heif:'image/heif',pdf:'application/pdf',csv:'text/csv',txt:'text/plain',xls:'application/vnd.ms-excel',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'};
      const type=types[String(file.name||'').toLowerCase().split('.').pop()];
      if(!type) throw new Error('Photos, PDFs and spreadsheets only.');
      if(file.size>25*1024*1024) throw new Error('Each file must be under 25 MB.');
      const safe=String(file.name||'file').normalize('NFKD').replace(/[^A-Za-z0-9._-]+/g,'-').replace(/^[-.]+/,'').slice(-80)||'file';
      const path=`intake/${user.id}/${crypto.randomUUID()}-${safe}`;
      unwrap(await client.storage.from('dealer-uploads').upload(path,new Blob([file],{type}),{contentType:type,upsert:false}));
      return unwrap(await client.rpc('record_handled_intake_file',{p_path:path,p_name:file.name||safe,p_mime:type,p_size:file.size,p_item_count:itemCount||null}));
    },
    async myHandledRequest() { const { data, error } = await client.rpc('my_handled_request'); if (error) return null; return data; },
    // Operator: a dealer's uploads sorted into items (photos + certificate), edits to a group, and turning a group into a draft listing (photos as shrunk JPEGs).
    async adminDealerItems(dealerId) { return unwrap(await client.rpc('admin_dealer_items', { p_dealer: dealerId })); },
    async adminUpdateDealerItem(itemId, patch) { unwrap(await client.rpc('admin_update_dealer_item', { p_item: itemId, p_patch: patch })); },
    async adminAddDealerItem(dealerId, photoIds) { return unwrap(await client.rpc('admin_add_dealer_item', { p_dealer: dealerId, p_photo_ids: photoIds })); },
    async adminDraftDealerItem(fields, photoBlobs, certificateBlob) {
      const form = new FormData(); form.append('action', 'draft_item');
      for (const [key, value] of Object.entries(fields)) if (value !== undefined && value !== null) form.append(key, String(value));
      photoBlobs.forEach((blob, i) => form.append('photo', blob, `photo-${i}.jpg`));
      if (certificateBlob) form.append('certificate', certificateBlob, 'certificate.jpg');
      const {data,error}=await invokeFn('dealer-admin',{body:form});
      if(error) { let detail; try {detail=await error.context?.json();} catch {} throw new Error(detail?.error || 'Could not make the draft. Try again.'); }
      return data;
    },
    async adminHandledRequests() { return unwrap(await client.rpc('admin_handled_requests')); },
    async adminCloseHandledRequest(id, status) { unwrap(await client.rpc('admin_close_handled_request', { p_id: id, p_status: status })); },
    async adminDealers() { return unwrap(await client.rpc('admin_dealers')); },
    async adminDealerSales() { return unwrap(await client.rpc('admin_dealer_sales')); },
    async adminSetDealerShipFrom(dealerId, address) { return unwrap(await client.rpc('admin_set_dealer_ship_from', { p_dealer: dealerId, p_address: address })); },
    async adminDealerRequests() { return unwrap(await client.rpc('admin_dealer_requests')); },
    // The signed-in dealer's own view (null for anyone who is not a Trusted dealer).
    async myDealerHome() { const { data, error } = await client.rpc('my_dealer_home'); if (error) return null; return data; },
    async acceptDealerAgreement() { return unwrap(await client.rpc('my_accept_dealer_agreement')); },
    async dealerLeave() { return unwrap(await client.rpc('my_dealer_leave')); },
    async myDealerPriceLink() {
      const bytes = crypto.getRandomValues(new Uint8Array(32));
      const token = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)))].map(b => b.toString(16).padStart(2, '0')).join('');
      unwrap(await client.rpc('my_dealer_price_link', { p_token_hash: hash }));
      return `${window.location.origin}/dealer/prices/${token}`;
    },
    async adminDealerMessages() { return unwrap(await client.rpc('admin_dealer_messages')); },
    async adminDealerReply(conversationId, body) { return unwrap(await client.rpc('admin_dealer_reply', { p_conversation: conversationId, p_body: body })); },
    async adminAnswerDealerRequest(requestId, available) { return unwrap(await client.rpc('admin_answer_dealer_request', { p_request: requestId, p_available: available })); },
    async adminDealerUploads(dealerId) { return unwrap(await client.rpc('admin_dealer_uploads', { p_dealer: dealerId })); },
    async adminUpdateDealer(dealerId, d) { return unwrap(await client.rpc('admin_update_dealer', { p_user: dealerId, p_business_name: d.business_name, p_phone: d.phone || null, p_notes: d.notes || '', p_active: !!d.active, p_fee_bps: d.fee_bps, p_agreement_accepted: !!d.agreement_accepted })); },
    async adminMarkDealerUploads(ids, status) { return unwrap(await client.rpc('admin_mark_dealer_uploads', { p_ids: ids, p_status: status })); },
    // Sends one dealer photo (already resized to a JPEG) to have its background removed; the cleaned picture is kept with the dealer's upload.
    async adminDealerCutout(uploadId, blob) {
      const form = new FormData(); form.append('action', 'cutout'); form.append('upload_id', uploadId); form.append('image', blob, 'photo.jpg');
      const {data,error}=await invokeFn('dealer-admin',{body:form});
      if(error) { let detail; try {detail=await error.context?.json();} catch {} throw new Error(detail?.error || 'Could not remove the background. Try again.'); }
      return data;
    },
    async adminDealerAction(body) {
      const {data,error}=await invokeFn(body?.action==='text_label'?'dealer-text':'dealer-admin',{body});
      if(error) { let detail; try {detail=await error.context?.json();} catch {} throw new Error(detail?.error || 'Could not do that. Try again.'); }
      return data;
    },
    async adminResolveReport(reportId, status, note, removeListing) { return unwrap(await client.rpc('admin_resolve_report', { p_report_id: reportId, p_status: status, p_note: note || null, p_remove_listing: !!removeListing })); },
    async adminListSupportConversations() { return unwrap(await client.rpc('admin_list_support_conversations')); },
    async adminGetSupportThread(userId) { return unwrap(await client.rpc('admin_get_support_thread', { p_user_id: userId })); },
    async adminReplyToSupport(userId, body) { return unwrap(await client.rpc('admin_reply_to_support', { p_user_id: userId, p_body: body })); },
    async adminListUsers(search) { return unwrap(await client.rpc('admin_list_users', { p_search: search || null })); },
    async adminPurchaseEvidence(purchaseId) { return unwrap(await client.rpc('admin_purchase_evidence', { p_purchase_id: purchaseId })); },
    // Operator: take a seller's payout back (reverse the Stripe transfer) after a card chargeback on an order they were already paid for.
    async adminReverseTransfer(purchaseId) {
      const {data,error}=await invokeFn('reverse-transfer',{body:{purchase_id:purchaseId}});
      if(error) { let detail; try {detail=await error.context?.json();} catch {} throw new Error(detail?.error || 'Could not reverse the transfer.'); }
      return data;
    },
    // Operator: read (or with fix=true, turn on) the 'debit negative balances' setting on every seller's connected Stripe account.
    async adminSellerAccountSettings(fix) {
      const {data,error}=await invokeFn('seller-account-settings',{body:{fix:!!fix}});
      if(error) { let detail; try {detail=await error.context?.json();} catch {} throw new Error(detail?.error || 'Could not read the seller accounts.'); }
      return data;
    },
    async adminListCertificatesToCheck() { return unwrap(await client.rpc('admin_list_certificates_to_check')); },
    async adminSetCertificateChecked(listingId, checked) { unwrap(await client.rpc('admin_set_certificate_checked', { p_listing_id: listingId, p_checked: !!checked })); },
    async adminOrderRiskQueue() { return unwrap(await client.rpc('admin_order_risk_queue')); },
    async adminAddOrderNote(purchaseId, note) { unwrap(await client.rpc('admin_add_order_note', { p_purchase_id: purchaseId, p_note: note })); },
    async adminClearReviewHold(purchaseId) { unwrap(await client.rpc('admin_clear_review_hold', { p_purchase_id: purchaseId })); },
    async adminMemberFlags() { return unwrap(await client.rpc('admin_member_flags')); },
    async adminBanUser(userId, reason) { unwrap(await client.rpc('admin_ban_user', { p_user_id: userId, p_reason: reason })); },
    async adminUnbanUser(userId) { unwrap(await client.rpc('admin_unban_user', { p_user_id: userId })); },
    async adminSetPayoutReview(userId, review) { unwrap(await client.rpc('admin_set_payout_review', { p_user_id: userId, p_review: review })); },
    async adminListSignatureReferences(provenance) {
      const items = unwrap(await client.rpc('admin_list_signature_references', { p_provenance: provenance || 'self_reported' }));
      if(!items.length) return items;
      const {data}=await client.storage.from('listing-media').createSignedUrls(items.map(i=>i.path),MEDIA_LINK_SECONDS);
      const urls=new Map((data||[]).map(a=>[a.path,a.signedUrl]));
      return items.map(item=>({...item,url:urls.get(item.path)||null}));
    },
    // subjectId files it under an existing profile; otherwise the typed name finds or starts one. certificateBacked marks it as backed by a third-party certificate.
    async adminPromoteSignatureReference(id, subjectName, subjectId, certificateBacked) { return unwrap(await client.rpc('admin_promote_signature_reference', { p_id: id, p_subject_name: subjectName || null, p_subject_id: subjectId || null, p_certificate_backed: !!certificateBacked })); },
    async adminRenameSignatureReference(id, subjectName) { return unwrap(await client.rpc('admin_rename_signature_reference', { p_id: id, p_subject_name: subjectName })); },
    async adminAssignSignatureReference(id, subjectId) { return unwrap(await client.rpc('admin_assign_signature_reference', { p_id: id, p_subject_id: subjectId })); },
    async adminListSignatureSubjects() { return unwrap(await client.rpc('admin_list_signature_subjects')); },
    async adminRenameSignatureSubject(id, name) { return unwrap(await client.rpc('admin_rename_signature_subject', { p_id: id, p_name: name })); },
    async adminMergeSignatureSubjects(fromId, intoId) { return unwrap(await client.rpc('admin_merge_signature_subjects', { p_from: fromId, p_into: intoId })); },
    async adminRemoveSignatureAlias(id, alias) { unwrap(await client.rpc('admin_remove_signature_alias', { p_id: id, p_alias: alias })); },
    // "Signed by" suggestions for sellers: existing profile names matching what they have typed so far.
    async searchSignatureSubjects(query) { const q = String(query || '').trim(); if (q.length < 2) return []; const { data, error } = await client.rpc('search_signature_subjects', { p_query: q }); return error ? [] : (data || []); },
    async adminDiscardSignatureReference(id) { return unwrap(await client.rpc('admin_discard_signature_reference', { p_id: id })); },
    // Admin review: extra trust beside the score. It never blocks listing, buying or payouts.
    async listingReview(id) { return unwrap(await client.rpc('get_listing_review', { p_id: id })); },
    async adminListingReviewQueue() { return signMedia(unwrap(await client.rpc('admin_listing_review_queue'))); },
    async adminMarkListingReviewed(id, checks, seenAt) { unwrap(await client.rpc('admin_mark_listing_reviewed', { p_id: id, p_checks: checks, p_seen: seenAt })); },
    async adminRequestListingChanges(id, note, seenAt) { unwrap(await client.rpc('admin_request_listing_changes', { p_id: id, p_note: note, p_seen: seenAt })); },
    async adminClearListingReview(id) { unwrap(await client.rpc('admin_clear_listing_review', { p_id: id })); },
    async adminListNeedsReviewListings() { return signMedia(unwrap(await client.rpc('admin_list_needs_review_listings'))); },
    async adminApproveListing(id) { unwrap(await client.rpc('admin_approve_listing', { p_id: id })); },
    async adminRejectListing(id, reason) { unwrap(await client.rpc('admin_reject_listing', { p_id: id, p_reason: reason || null })); },
    async reportContent(targetType, targetId, reason, details) { return unwrap(await client.rpc('report_content', { p_target_type: targetType, p_target_id: targetId, p_reason: reason, p_details: details || null })); },
    async blockUser(userId) { return unwrap(await client.rpc('block_user', { p_user_id: userId })); },
    async unblockUser(userId) { return unwrap(await client.rpc('unblock_user', { p_user_id: userId })); },
    async myBlockedUsers() { return unwrap(await client.rpc('my_blocked_users')); },
    async deleteMyAccount() {
      const {data,error}=await invokeFn('delete-account',{body:{}});
      if(error) { let detail; try {detail=await error.context?.json();} catch {} throw new Error(detail?.error || 'Could not delete your account right now.'); }
      return data;
    },
  };
}
