/* Support page: one tip button, one slot in config.js. With no link set the page
   says so in words instead of showing a control that does nothing. Kept as a
   file rather than an inline script so the site can run a content security
   policy without 'unsafe-inline'. */
(() => {
  const sup = (window.MEOWKIT && window.MEOWKIT.support) || {};
  const safe = (u) => {
    const s = String(u == null ? '' : u).trim();
    if (!s) return '';
    try {
      const x = new URL(s, location.href);
      return (x.protocol === 'https:' || x.protocol === 'http:' || x.protocol === 'upi:') ? x.href : '';
    } catch { return ''; }
  };
  const cta = document.querySelector('.sup-cta');
  const note = document.getElementById('supNote');
  const link = safe(sup.upi || '');
  if (!cta) return;
  if (link) {
    cta.href = link;
    cta.target = '_blank';
    cta.rel = 'noopener noreferrer';
    if (note) note.textContent = 'Tips go straight to the person who keeps this collection going. Thank you, genuinely.';
  } else {
    const soon = document.createElement('span');
    soon.className = 'sup-soon';
    soon.textContent = 'Coming soon';
    cta.replaceWith(soon);
  }
})();
