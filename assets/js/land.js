(() => {
  const { $, $$, data, src, toast } = MK;

  // support button: visible only when a link exists, but never broken when empty
  const supportUrl = (window.MEOWKIT && window.MEOWKIT.support && window.MEOWKIT.support.url) || '';
  $$('[data-support]').forEach((el) => {
    el.hidden = false;
    if (!supportUrl) { el.href = 'support.html'; el.title = 'Support link coming soon'; }
    else { el.href = supportUrl; el.target = '_blank'; el.rel = 'noopener'; }
  });

  // one scroll handler, passive, rAF-throttled
  const hdr = $('#hdr');
  let tick = false;
  addEventListener('scroll', () => {
    if (tick) return;
    tick = true;
    requestAnimationFrame(() => { hdr.classList.toggle('scrolled', scrollY > 6); tick = false; });
  }, { passive: true });

  const pick = (items, n, filter) => {
    const pool = filter ? items.filter(filter) : items.slice();
    const out = [];
    for (let i = 0; i < n && pool.length; i++) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    return out;
  };

  data().then((d) => {
    const items = d.items || [];
    const byId = Object.fromEntries(items.map((i) => [i.id, i]));

    // hero collage — stickers first, they show best on transparent
    const stickers = items.filter((i) => i.k === 's');
    const hero = pick(stickers.length > 5 ? stickers : items, 5);
    $$('#collage .tile img').forEach((img, i) => {
      const it = hero[i];
      if (!it) return;
      img.src = src(it, 's');
      img.alt = it.t;
      img.dataset.id = it.id;
    });

    // mobile hero strip
    const strip = $('#heroStrip');
    pick(items, 4).forEach((it, i) => {
      const im = document.createElement('img');
      im.src = src(it, 't'); im.alt = ''; im.loading = 'eager';
      im.style.transform = `rotate(${[-6, 4, -3, 7][i]}deg)`;
      strip.append(im);
    });

    // two marquee rows
    const fill = (el, n) => {
      const track = el.querySelector('.strip-track');
      const chosen = pick(items, n);
      const row = [...chosen, ...chosen];
      track.innerHTML = row.map((it) => `<span class="strip-cell"><img src="${src(it, 't')}" alt="" loading="lazy" decoding="async"></span>`).join('');
    };
    fill($('#stripA'), 14);
    fill($('#stripB'), 14);

    // counts note
    $('#countNote').textContent = `${d.total} cats, collected`;
    $('#badge').textContent = `${d.total} cats, all sorted`;
    const setBadge = (t) => { $('#badge').textContent = t; };

    // quick searches
    const quickWords = ['sleepy', 'angry', 'love', 'hype', 'confused', 'good morning'];
    $('#quick').innerHTML = '<span>Try</span>' + quickWords
      .map((w) => `<a class="qchip" href="app.html?q=${encodeURIComponent(w)}">${w}</a>`).join('');

    // mood cards
    const grid = $('#moodsGrid');
    grid.innerHTML = (d.collections || []).map((c) => {
      const four = pick(items.filter((i) => i.c === c.id), 4);
      return `<a class="mood" href="app.html?c=${c.id}">
        <div class="thumbs">${four.map((it) => `<img src="${src(it, 't')}" alt="" loading="lazy" decoding="async">`).join('')}</div>
        <span class="nm">${c.name}<span class="ct">${c.count}</span></span>
      </a>`;
    }).join('');
    const nc = (d.collections || []).length;
    $('#moodNote').textContent = `${nc} ${nc === 1 ? 'mood' : 'moods'}, ${d.total} stickers and memes, sorted so you don't have to.`;

    // step visuals
    const v = (n) => pick(items, n);
    const [a] = v(1), [b] = v(1), [c] = v(1);
    if (a) $('[data-vis="search"]').innerHTML = `<img src="${src(a, 's')}" alt="">`;
    if (b) $('[data-vis="copy"]').innerHTML = `<img src="${src(b, 's')}" alt="">`;
    if (c) $('[data-vis="pack"]').innerHTML = `<img src="${src(c, 's')}" alt="">`;

    // band peek
    const [p] = pick(stickers.length ? stickers : items, 1);
    if (p) $('#peek').src = src(p, 's');

    // live total
    Counts.init();
    Counts.onChange((doc) => {
      const likes = Object.values(doc).reduce((s, v) => s + (v.l || 0), 0);
      if (likes > 0) setBadge(`${likes} ♥ from cat people`);
    });
  }).catch(() => {});
})();
