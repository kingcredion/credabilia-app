// Google Analytics for the pages the server writes (autograph and certificate guides, Kingdom stories), which do not load the app. Same rules as src/ga4.js and
// src/ownTraffic.js: real sites only, off for visitors in European time zones and for Global Privacy Control, and never on our own devices.
(function () {
  try {
    if (!/^(www\.)?credabilia\.(com|app)$/.test(location.hostname) || navigator.globalPrivacyControl === true) return;
    try { if (localStorage.getItem('credabilia-staff-device') === '1') return; } catch (e) { /* storage blocked: counted */ }
    var zone = '';
    try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { /* unknown zone: treated as not Europe */ }
    if (/^(Europe\/|Atlantic\/(Azores|Canary|Faroe|Madeira|Reykjavik)$|Africa\/Ceuta$)/.test(zone)) return;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied',
      region: ['AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IE','IT','LV','LT','LU','MT','NL','PL','PT','RO','SK','SI','ES','SE','IS','LI','NO','GB','CH'] });
    gtag('js', new Date());
    gtag('config', 'G-3C0ZC2GYKZ');
    var s = document.createElement('script');
    s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=G-3C0ZC2GYKZ';
    document.head.appendChild(s);
  } catch (e) { /* counting a visit must never break the page */ }
})();
