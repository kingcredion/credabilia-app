// The order of the autograph guides list: by last name, the way collectors and auction houses file people. A band, or anyone known by one name, goes under that name.
const SUFFIX = /^(?:Jr|Sr|II|III|IV)\.?$/, PARTICLE = /^(?:De|Di|Du|La|Le|Van|Von|St\.?)$/;
const plain = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// The name in two parts: what comes before the part it is filed under, and that part on ("Tom " + "Hanks", "Robert " + "De Niro", "Ken " + "Griffey Jr.").
export function fileUnder({ name, band }) {
  if (band) { const rest = name.replace(/^The /, ''); return { before: name.slice(0, name.length - rest.length), last: rest }; }
  const words = name.split(' ');
  let at = words.length - 1;
  while (at > 0 && SUFFIX.test(words[at])) at--;
  if (at > 0 && PARTICLE.test(words[at - 1])) at--;
  const last = words.slice(at).join(' ');
  return { before: name.slice(0, name.length - last.length), last };
}

// [{ letter: 'A', signers: [{ signer, before, last }] }], letters and names in order. A name starting with a digit or sign is filed under #.
export function byLastName(signers) {
  const letters = new Map();
  const entries = signers.map(signer => ({ signer, ...fileUnder(signer) })).sort((a, b) => plain(a.last).localeCompare(plain(b.last), 'en') || plain(a.before).localeCompare(plain(b.before), 'en'));
  for (const entry of entries) {
    const first = plain(entry.last)[0].toUpperCase(), letter = /[A-Z]/.test(first) ? first : '#';
    if (!letters.has(letter)) letters.set(letter, []);
    letters.get(letter).push(entry);
  }
  return [...letters].map(([letter, list]) => ({ letter, signers: list }));
}
