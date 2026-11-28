// Admin review: the checks an admin ticks, in the words buyers see. The same four keys are enforced by the database (202611280183_admin_listing_review.sql).
// A review says what an admin looked at. It is not authentication, adds no points to the score, and never decides whether a listing can be bought.
export const REVIEW_CHECKS = [
  { key: 'photos_match', label: 'Photos match the title and description' },
  { key: 'photos_clear', label: 'Photos are clear and are not stock pictures' },
  { key: 'certificate_matches', label: 'Certificate details match the certificate photo' },
  { key: 'signature_matches', label: 'Signature close-up matches the signature on the item' },
];

// Which checks can apply to this listing: the certificate one needs certificate details, the signature one needs a signature close-up.
export function applicableChecks({ hasCertificate, hasSignature }) {
  return REVIEW_CHECKS.filter(check => (check.key !== 'certificate_matches' || hasCertificate) && (check.key !== 'signature_matches' || hasSignature));
}

// What the database expects: every check that applies passed, the others marked as not applying.
export function reviewPayload(listing, ticked) {
  const applies = new Set(applicableChecks(listing).map(check => check.key));
  return Object.fromEntries(REVIEW_CHECKS.map(check => [check.key, applies.has(check.key) ? (ticked[check.key] ? 'pass' : 'missing') : 'na']));
}

export const passedChecks = checks => REVIEW_CHECKS.filter(check => checks?.[check.key] === 'pass');
export const reviewDate = value => new Date(value).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
