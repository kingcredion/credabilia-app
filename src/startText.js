// What /sell/start says about scores: an example signed item with a PSA certificate. Each number is what credibilityScore() gives for that mix of proof (tests/startPage.test.js holds them to it).
// They are written out here because the real formula brings the whole issuer list with it, and this page has to open fast from an ad.
export const PROOF = [
  ['certificate', 'A PSA certificate'], ['checked', 'Its number checked with PSA'], ['signature', 'A clear signature close-up'], ['reviews', 'Five good collector reviews'],
];
const SCORES = { '00': [30, 67, 86], '10': [34, 71, 90], '01': [35, 72, 91], '11': [39, 76, 95] }; // key: signature, reviews. In each: no certificate, certificate, certificate checked
export const proofScore = has => SCORES[`${has.signature ? 1 : 0}${has.reviews ? 1 : 0}`][has.certificate ? (has.checked ? 2 : 1) : 0];
// A number can only be checked if there is a certificate, so the two move together.
export function toggleProof(has, name) {
  const next = { ...has, [name]: !has[name] };
  if (name === 'checked' && next.checked) next.certificate = true;
  if (name === 'certificate' && !next.certificate) next.checked = false;
  return next;
}
// The member line. The number is always the real one from start_page_members(); without it the page says nothing about numbers.
export function memberLine(members) {
  if (!Number.isInteger(members) || members < 1) return 'Be one of our first members';
  return members < 100 ? `${members} of our first 100 members have joined` : `${members.toLocaleString('en-US')} members have joined`;
}
