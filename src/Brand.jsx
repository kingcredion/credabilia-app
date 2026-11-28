// `plain` is the top bar: the logo on its own. The Memorabilia Kingdom lockup stays in the other places.
export function Brand({ plain = false }) {
  return <span className="brand-lockup"><img className="brand-logo" src="/brand/credabilia-logo-crown-preview-v1-optimized.webp" alt="Credabilia" width="1774" height="887"/>{!plain && <img className="brand-tagline" src="/brand/the-memorabilia-kingdom-gold-quill-v1-optimized.webp" alt="" width="2172" height="724"/>}</span>;
}
