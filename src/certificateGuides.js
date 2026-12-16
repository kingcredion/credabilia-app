// The certificate guide pages (api/certificate-guide.js): each issuer's address under /certificate/ and the short name people search for.
// Shared by the guide pages, the sitemap (middleware.js) and the app's links, so an address is written in one place.
export const GUIDE_LIST = [
  ['psa', 'psa-dna', 'PSA/DNA'], ['jsa', 'jsa', 'JSA'], ['bas', 'beckett', 'Beckett (BAS)'], ['sgc', 'sgc', 'SGC'], ['cgc', 'cgc', 'CGC'],
  ['uda', 'upper-deck', 'Upper Deck Authenticated'], ['fanatics', 'fanatics', 'Fanatics Authentic'], ['mlb', 'mlb', 'MLB Authenticated'],
  ['steiner', 'steiner', 'Steiner Sports'], ['tristar', 'tristar', 'TRISTAR'], ['tag', 'tag-grading', 'TAG Grading'], ['mears', 'mears', 'MEARS'],
  ['resolution', 'resolution-photomatching', 'Resolution Photomatching'], ['meigray', 'meigray', 'MeiGray'], ['sia', 'sia', 'SIA'],
  ['frameworth', 'frameworth', 'Frameworth'], ['fiterman', 'fiterman', 'Fiterman Sports'],
].map(([id, slug, short]) => ({ id, slug, short }));
// Said on the lookup page and in the copy search engines read.
export const LOOKUP_NOTE = "This tool confirms whether a number appears in Credabilia's own records. It does not mean the issuer has verified the certificate, and Credabilia does not authenticate items. Where the issuer has its own lookup, use it too. Some issuers, such as Fiterman Sports, do not use certificate numbers at all.";
export const LOOKUP_GUIDES_HEADING = 'How to check each company\'s certificate';
export const guidePath = slug => `/certificate/${slug}`;
// The guide address for an issuer id ('psa' -> '/certificate/psa-dna'), or null when it has none.
export const guideFor = issuerId => { const g = GUIDE_LIST.find(entry => entry.id === issuerId); return g ? guidePath(g.slug) : null; };
