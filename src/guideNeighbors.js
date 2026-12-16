// Which guides a guide links to at the bottom ("More autograph guides"). Each group is one ring, and a guide links to the ones on either side of it, so every guide is
// linked from as many pages as it links to: none is left with only the index pointing at it. Sports signers are kept next to others from the same sport.
const SPORTS = [
  ['babe-ruth', 'lou-gehrig', 'joe-dimaggio', 'ted-williams', 'mickey-mantle', 'willie-mays', 'hank-aaron', 'jackie-robinson', 'derek-jeter', 'shohei-ohtani'],
  ['michael-jordan', 'kobe-bryant', 'lebron-james', 'magic-johnson', 'larry-bird', 'wilt-chamberlain', 'shaquille-oneal', 'stephen-curry'],
  ['tom-brady', 'joe-montana', 'aaron-rodgers', 'josh-allen', 'oj-simpson'],
  ['muhammad-ali', 'mike-tyson'],
  ['lionel-messi', 'cristiano-ronaldo'],
].flat();
const place = slug => { const i = SPORTS.indexOf(slug); return i < 0 ? SPORTS.length : i; };

export function neighbors(entry, list, each = 3) {
  const i = list.findIndex(x => x.slug === entry.slug), n = list.length;
  if (i < 0) return [];
  const found = [];
  for (let step = 1; step <= each; step++) for (const j of [(i + step) % n, (i - step + n) % n]) if (j !== i && !found.includes(list[j])) found.push(list[j]);
  return found;
}
export const guideRing = (signer, signers) => {
  const group = s => s.group || 'Sports';
  const ring = signers.filter(s => group(s) === group(signer));
  return neighbors(signer, group(signer) === 'Sports' ? [...ring].sort((a, b) => place(a.slug) - place(b.slug)) : ring);
};
