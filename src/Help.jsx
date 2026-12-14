import React, { useEffect } from 'react';
import { Brand } from './Brand.jsx';
import { LegalNav } from './Legal.jsx';
import { MEMORABILIA_FAQ, GENERAL_FAQ } from './faq.js';

// An answer whose `link` names some of its own words shows those words as a link.
function withLink({ a, link }) {
  const at = link ? a.indexOf(link.text) : -1;
  if (at < 0) return a;
  return <>{a.slice(0, at)}<a href={link.href}>{link.text}</a>{a.slice(at + link.text.length)}</>;
}

export function HelpPage() {
  // The page loads after the browser has already looked for a #section, so a link like /help#faq is scrolled to here (same as Terms and Privacy).
  useEffect(() => { const id = window.location.hash.slice(1); if (id) document.getElementById(id)?.scrollIntoView(); }, []);
  return <div className="legal-page">
    <LegalNav current="help"/>
    <a className="legal-back brand" href="/"><Brand/></a>
    <h1>Help &amp; Contact</h1>
    <p className="legal-updated">We're here to help, day or night.</p>

    <section>
      <p>Credabilia is a marketplace and community for collectors — a place to buy and sell memorabilia with more context than a typical listing: certificate details, community assessments, and a credibility score to help you judge the evidence for yourself. Every purchase is protected: your payment is held until delivery is confirmed, and sellers must confirm an item is still available before you pay.</p>
    </section>

    <h2>Talk to King Credion</h2>
    <p>Our AI assistant, King Credion, can answer questions about fees, shipping, payment protection, and more — anytime, day or night.</p>
    <ul>
      <li><strong>Call:</strong> <a href="tel:+18667500255">1 (866) 750-0255</a></li>
      <li><strong>Email:</strong> <a href="mailto:support@credabilia.com">support@credabilia.com</a></li>
      <li><strong>Chat:</strong> use the chat icon in the header after signing in</li>
    </ul>

    <h2 id="delete-account">Delete your Credabilia account and data</h2>
    <p>You can delete your account yourself at any time, in the website or the Credabilia app:</p>
    <ol>
      <li>Sign in, then tap your profile picture at the top (or <strong>Hub</strong> at the bottom of the phone app, called <strong>Profile</strong> in older app versions) to open <strong>Your hub</strong>.</li>
      <li>Choose <strong>Privacy and account</strong>, find <strong>Delete account</strong> and tap <strong>Delete my account</strong>, then confirm with <strong>Yes, delete my account</strong>.</li>
    </ol>
    <p>Before you delete, remove or sell any active listings and finish any open refund requests; we can't close an account while those are open.</p>
    <p><strong>What is deleted:</strong> your display name (replaced with "Deleted user"), your saved shipping address, and your sign-in, which stops working. <strong>What we keep:</strong> records of orders, payments, refunds, disputes, messages and reports that we are required to keep for tax, legal and fraud-prevention reasons, for up to 7 years, with your name removed from your profile.</p>
    <p>You can also ask us to delete your account and personal data by emailing <a href="mailto:support@credabilia.com">support@credabilia.com</a> from the email address on your account. Please put "Delete my account" in the subject line.</p>

    <h2 id="faq">Frequently asked questions</h2>

    {GENERAL_FAQ.map(item => <React.Fragment key={item.q}>
      <h3>{item.q}</h3>
      {item.image
        ? <div className="coin-faq">
          <img src={item.image.src} alt={item.image.alt} className="coin-detailed"/>
          <p>{item.a}</p>
        </div>
        : <p>{withLink(item)}</p>}
    </React.Fragment>)}

    <h2 id="memorabilia-faq">Buying and selling signed memorabilia</h2>
    {MEMORABILIA_FAQ.map(item => <React.Fragment key={item.q}>
      <h3>{item.q}</h3>
      <p>{withLink(item)}</p>
    </React.Fragment>)}

    <p className="field-note">Didn't find your answer? Call, email, or ask King Credion above — a real question always gets a real answer.</p>
    <LegalNav current="help" footer/>
  </div>;
}
