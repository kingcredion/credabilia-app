// Where the Credabilia apps are. The Play link says which page the visitor came from, so the Play Console can tell the pages apart.
export const APP_STORE_URL = 'https://apps.apple.com/us/app/credabilia/id6819971664';
export const playStoreUrl = medium => `https://play.google.com/store/apps/details?id=com.credabilia.app&referrer=${encodeURIComponent(`utm_source=credabilia_web&utm_medium=${medium}`)}`;
