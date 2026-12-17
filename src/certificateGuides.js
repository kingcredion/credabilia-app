// The certificate guide pages (api/certificate-guide.js): each issuer's address under /certificate/ and the short name people search for.
// Shared by the guide pages, the sitemap (middleware.js) and the app's links, so an address is written in one place.
// A page title written for what people actually type, where the plain pattern misses it ("fanatics coa lookup").
const TITLES = {
  mounted: { title: 'Mounted Memories Authentication Lookup: How to Check a Hologram', description: 'How to check a Mounted Memories hologram and certificate now that the company is part of Fanatics, what it proves, and what to ask before you buy.' },
  nflauction: { title: 'NFL Auction Authentication: How to Check a Letter or Hologram', description: 'How items sold on NFL Auction are authenticated, how to check the letter or PSA/DNA label that came with yours, and what it does and does not prove.' },
  fanatics: { title: 'Fanatics COA Lookup: How to Verify a Fanatics Authentic Hologram', description: 'Fanatics COA lookup, step by step: where to enter a Fanatics Authentic hologram number, what the record should match, and the warning signs before you buy.' },
};
export const GUIDE_LIST = [
  ['psa', 'psa-dna', 'PSA/DNA'], ['jsa', 'jsa', 'JSA'], ['bas', 'beckett', 'Beckett (BAS)'], ['sgc', 'sgc', 'SGC'], ['cgc', 'cgc', 'CGC'],
  ['uda', 'upper-deck', 'Upper Deck Authenticated'], ['fanatics', 'fanatics', 'Fanatics Authentic'], ['mlb', 'mlb', 'MLB Authenticated'],
  ['steiner', 'steiner', 'Steiner Sports'], ['tristar', 'tristar', 'TRISTAR'], ['tag', 'tag-grading', 'TAG Grading'], ['mears', 'mears', 'MEARS'],
  ['resolution', 'resolution-photomatching', 'Resolution Photomatching'], ['meigray', 'meigray', 'MeiGray'], ['sia', 'sia', 'SIA'],
  ['frameworth', 'frameworth', 'Frameworth'], ['fiterman', 'fiterman', 'Fiterman Sports'],
  ['mounted', 'mounted-memories', 'Mounted Memories'], ['global', 'global-authentics', 'Global Authentics'], ['nflauction', 'nfl-auction', 'NFL Auction'],
].map(([id, slug, short]) => ({ id, slug, short, ...TITLES[id] }));
// Said on the lookup page and in the copy search engines read.
export const LOOKUP_NOTE = "This tool confirms whether a number appears in Credabilia's own records. It does not mean the issuer has verified the certificate, and Credabilia does not authenticate items. Where the issuer has its own lookup, use it too. Some issuers, such as Fiterman Sports, do not use certificate numbers at all.";
export const LOOKUP_GUIDES_HEADING = 'How to check each company\'s certificate';
export const guidePath = slug => `/certificate/${slug}`;
// The guide address for an issuer id ('psa' -> '/certificate/psa-dna'), or null when it has none.
export const guideFor = issuerId => { const g = GUIDE_LIST.find(entry => entry.id === issuerId); return g ? guidePath(g.slug) : null; };
