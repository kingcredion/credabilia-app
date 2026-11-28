import React from 'react';
import { ShieldCheck } from 'lucide-react';

// What a buyer can count on, right under the buy button. Every sentence has to stay true to the Terms of Service:
// section 3 (King's Collection items are in Credabilia's custody and Credabilia ships them), section 8 (the payment hold, which is not escrow)
// and section 10 (refunds: a 30-day window to REQUEST one is promised for King's Collection items only). No "guarantee", no "escrow".
export function BuyAssurance({ item }) {
  const kings = !!item?.king_collection;
  return <div className="buy-assurance">
    <ShieldCheck size={18} aria-hidden="true"/>
    <div>
      <strong>{kings ? "King's Collection: Credabilia has this item and ships it." : "Your payment isn't sent straight to the seller. It's held through delivery or the pickup handoff and a short inspection period."}</strong>
      <p>{kings ? 'You can request a refund within 30 days of delivery.' : 'You can request a refund from your purchase.'} <a href="/terms#refunds">How refunds work</a></p>
    </div>
  </div>;
}
