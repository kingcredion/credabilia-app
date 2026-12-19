// The A to Z list on /autograph (markup in api/autograph.js): lights up the letter you have scrolled to, and filters by name and by kind. Without this script the
// whole list and its letter links still work.
(function () {
  try {
    var az = document.getElementById('people-list'), tools = document.getElementById('people-tools');
    if (!az || !tools) return;
    var sections = [].slice.call(az.querySelectorAll('section')), links = [].slice.call(az.querySelectorAll('nav a'));
    var search = tools.querySelector('input'), buttons = [].slice.call(tools.querySelectorAll('button')), status = document.getElementById('people-count');
    var group = '', waiting = false, picked = '';
    var plain = function (text) { return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['\u2019]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); };
    var mark = function () {
      waiting = false;
      var open = sections.filter(function (s) { return !s.hidden; }), now = open[0];
      open.forEach(function (s) { if (s.getBoundingClientRect().top <= 80) now = s; });
      // The page can end before the last letters reach the top: there, light the letter that was tapped, or the last one.
      if (open.length && scrollY + innerHeight >= document.documentElement.scrollHeight - 2) {
        now = open.filter(function (s) { var top = s.getBoundingClientRect().top; return s.id === picked && top >= 0 && top < innerHeight; })[0] || open[open.length - 1];
      }
      links.forEach(function (a) { if (now && a.hash === '#' + now.id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    };
    var later = function () { if (!waiting) { waiting = true; requestAnimationFrame(mark); } };
    var filter = function () {
      var words = plain(search.value), total = 0;
      sections.forEach(function (s, i) {
        var some = 0;
        [].forEach.call(s.querySelectorAll('li'), function (li) {
          var name = ' ' + plain(li.querySelector('a').textContent);
          var show = (!group || li.getAttribute('data-group') === group) && (!words || words.split(' ').every(function (w) { return name.indexOf(' ' + w) >= 0; }));
          li.hidden = !show;
          if (show) some++;
        });
        s.hidden = !some;
        links[i].classList.toggle('is-empty', !some);
        total += some;
      });
      status.textContent = total ? total + (total === 1 ? ' guide' : ' guides') : 'No guide for that name yet. We add new ones often.';
      mark();
    };
    links.forEach(function (a) { a.addEventListener('click', function () { picked = a.hash.slice(1); later(); }); });
    search.addEventListener('input', filter);
    buttons.forEach(function (b) {
      b.addEventListener('click', function () {
        group = b.getAttribute('data-group');
        buttons.forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        filter();
      });
    });
    addEventListener('scroll', later, { passive: true });
    addEventListener('resize', later);
    tools.hidden = false;
    filter();
  } catch (e) { /* the plain list still works */ }
})();
