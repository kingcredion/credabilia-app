// The floating "Sell mine" card on the autograph and certificate guides (markup in src/guideShell.js). It waits until the reader has scrolled about a screen, stays
// away while any other sell button or the footer is on screen, so there is never more than one ask at a time, and stays closed for two weeks once someone closes it.
(function () {
  try {
    var card = document.getElementById('sell-card');
    var KEY = 'credabilia-guide-card-closed', TWO_WEEKS = 14 * 24 * 60 * 60 * 1000;
    // Counted only when page-analytics.js has started Google Analytics, which follows the same privacy rules.
    var count = function (name, place) { try { if (typeof window.gtag === 'function') window.gtag('event', name, { placement: place }); } catch (e) { /* counting must never break the page */ } };
    document.addEventListener('click', function (event) {
      var link = event.target.closest && event.target.closest('[data-sell]');
      if (link) count('guide_sell_click', link.getAttribute('data-sell'));
    });
    if (!card || typeof IntersectionObserver !== 'function') return;
    try { if (Date.now() - Number(localStorage.getItem(KEY) || 0) < TWO_WEEKS) return; } catch (e) { /* storage blocked: the card still works, it just cannot remember */ }
    var nearby = new Set(), closed = false, seen = false;
    var update = function () {
      var show = !closed && window.scrollY > window.innerHeight * 0.8 && nearby.size === 0;
      card.classList.toggle('is-on', show);
      card.inert = !show;
      if (show && !seen) { seen = true; count('guide_sell_card_view', 'card'); }
    };
    var watch = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) { if (entry.isIntersecting) nearby.add(entry.target); else nearby.delete(entry.target); });
      update();
    });
    document.querySelectorAll('main .sell-box, main .cta, footer').forEach(function (el) { watch.observe(el); });
    card.hidden = false;
    card.inert = true;
    addEventListener('scroll', update, { passive: true });
    card.querySelector('button').addEventListener('click', function () {
      closed = true;
      try { localStorage.setItem(KEY, String(Date.now())); } catch (e) { /* storage blocked */ }
      count('guide_sell_card_close', 'card');
      update();
    });
  } catch (e) { /* the guide must always stay readable */ }
})();
