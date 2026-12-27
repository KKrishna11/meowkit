(() => {
  const { $, $$, meta, loadPage } = MK;

  const supportUrl = (window.MEOWKIT && window.MEOWKIT.support && window.MEOWKIT.support.url) || '';
  $$('[data-support]').forEach((el) => {
    el.hidden = false;
    if (!supportUrl) { el.href = 'support.html'; el.title = 'Support link coming soon'; }
    else { el.href = supportUrl; el.target = '_blank'; el.rel = 'noopener'; }
  });

  const hdr = $('#hdr');
  let tick = false;
  addEventListener('scroll', () => {
    if (tick) return;
    tick = true;
    requestAnimationFrame(() => { hdr.classList.toggle('scrolled', scrollY > 6); tick = false; });
  }, { passive: true });

  const pick = (items, n, filter) => {
    const pool = (filter ? items.filter(filter) : items.slice()).slice(0, 500);
    const out = [];
    for (let i = 0; i < n && pool.length; i++) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    return out;
  };
  const tag = (it, lazy = true) => `<img src="${it.s}" alt="" ${lazy ? 'loading="lazy" decoding="async"' : 'loading="eager"'} referrerpolicy="no-referrer">`;

  (async () => {
    const m = await meta();
    const items = await loadPage(0);
    const nf = (n) => Number(n).toLocaleString('en-IN');

    const hero = pick(items, 5);
    $$('#collage .tile').forEach((el, i) => {
      const it = hero[i];
      if (!it) return;
      const im = el.querySelector('img');
      im.src = it.s; im.alt = it.t; im.referrerPolicy = 'no-referrer';
      el.href = 'app.html?id=' + encodeURIComponent(it.id);
      el.setAttribute('aria-label', it.t + ' - open it');
    });

    const strip = $('#heroStrip');
    pick(items, 4).forEach((it, i) => {
      const im = document.createElement('img');
      im.src = it.s; im.alt = ''; im.loading = 'eager'; im.referrerPolicy = 'no-referrer';
      im.style.transform = `rotate(${[-6, 4, -3, 7][i]}deg)`;
      strip.append(im);
    });

    const fill = (el, n) => {
      const chosen = pick(items, n);
      el.querySelector('.strip-track').innerHTML = [...chosen, ...chosen]
        .map((it) => `<span class="strip-cell"><a href="app.html?id=${encodeURIComponent(it.id)}" aria-label="${it.t.replace(/"/g, '')} - open it">${tag(it)}</a></span>`).join('');
    };
    fill($('#stripA'), 14);
    fill($('#stripB'), 14);

    $('#countNote').textContent = `${nf(m.total)} cats, collected`;
    $('#badge').textContent = 'tap a cat, copy it';

    const quickWords = ['sleepy', 'angry', 'love', 'hype', 'confused', 'good morning'];
    $('#quick').innerHTML = '<span>Try</span>' + quickWords
      .map((w) => `<a class="qchip" href="app.html?q=${encodeURIComponent(w)}">${w}</a>`).join('');

    const grid = $('#moodsGrid');
    grid.innerHTML = (m.collections || []).map((c) => {
      const four = pick(items, 4, (i) => i.c === c.id);
      const cells = four.length ? four.map((it) => tag(it)).join('') : '';
      return `<a class="mood" href="app.html?c=${c.id}">
        <div class="thumbs">${cells}</div>
        <span class="nm">${c.name}<span class="ct">${nf(c.count)}</span></span>
      </a>`;
    }).join('');
    const nc = (m.collections || []).length;
    $('#moodNote').textContent = `${nc} moods, ${nf(m.total)} stickers and memes, sorted so you don't have to.`;

    const v = pick(items, 3);
    if (v[0]) $('[data-vis="search"]').innerHTML = tag(v[0]);
    if (v[1]) $('[data-vis="copy"]').innerHTML = tag(v[1]);
    if (v[2]) $('[data-vis="pack"]').innerHTML = tag(v[2]);
    if (v[0]) $('#peek').src = v[0].s;

    Counts.init();
    Counts.onChange((doc) => {
      const likes = Object.values(doc).reduce((s, x) => s + (x.l || 0), 0);
      if (likes > 0) $('#badge').textContent = `${nf(likes)} ♥ from cat people`;
    });
  })().catch(() => {});
})();
