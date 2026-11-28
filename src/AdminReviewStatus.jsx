import React, { useEffect, useState } from 'react';
import { Check, ShieldCheck } from 'lucide-react';
import { passedChecks, reviewDate } from './listingReview.js';

// The "Admin review" line of an item's score: not reviewed yet, reviewed (with what was checked), or, for the seller only, a change an admin asked for.
// It is shown as checks, never as a number, so it cannot be read as "Credabilia says this is real".
export function useListingReview(service, item) {
  const [review, setReview] = useState(undefined);
  // The version and the photos change when the listing does, which removes a review; reload it then.
  const stamp = [item.id, item.version, item.title, item.description, item.certificate_issuer, item.certificate_number, item.media?.length].join('|');
  useEffect(() => {
    let alive = true; setReview(undefined);
    Promise.resolve(service.listingReview?.(item.id)).then(value => { if (alive) setReview(value || null); }).catch(() => { if (alive) setReview(null); });
    return () => { alive = false; };
  }, [stamp]);
  return review;
}

export function AdminReviewStatus({ review, own }) {
  if (review === undefined) return <div className="admin-review"><p className="admin-review-line"><ShieldCheck size={16} aria-hidden="true"/><span><strong>Admin review:</strong> checking…</span></p></div>;
  // If it could not be loaded, say so rather than claim the item was not reviewed.
  if (review === null) return <div className="admin-review"><p className="admin-review-line"><ShieldCheck size={16} aria-hidden="true"/><span><strong>Admin review:</strong> status not available right now</span></p></div>;
  if (review.status === 'reviewed') {
    const passed = passedChecks(review.checks);
    return <div className="admin-review is-reviewed">
      <p className="admin-review-line"><ShieldCheck size={16} aria-hidden="true"/><span><strong>Admin review:</strong> Reviewed by Credabilia on {reviewDate(review.reviewed_at)} · {passed.length} of {passed.length} checks passed</span></p>
      <ul>{passed.map(check => <li key={check.key}><Check size={13} aria-hidden="true"/>{check.label}</li>)}</ul>
      <p className="field-note">{review.own_item ? 'This is Credabilia’s own item. ' : ''}An admin review checks the listing’s photos and details. It is not authentication and adds no points to the score.</p>
    </div>;
  }
  if (review.status === 'changes' && own) return <div className="admin-review needs-changes">
    <p className="admin-review-line"><ShieldCheck size={16} aria-hidden="true"/><span><strong>Admin review:</strong> Credabilia asked for a change</span></p>
    <p className="admin-review-note">{review.note}</p>
    <p className="field-note">Your listing is still live. Edit the details or photos and it goes back to be reviewed. Only you can see this note.</p>
  </div>;
  return <div className="admin-review"><p className="admin-review-line"><ShieldCheck size={16} aria-hidden="true"/><span><strong>Admin review:</strong> Not reviewed yet</span></p></div>;
}
