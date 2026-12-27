(() => {
  const { $, $$, meta, loadPage, loadAll, toast, copyItem, downloadItem, shareItem, buildPack, state } = MK;
  const S = { filter: 'all', q: '', current: null, collections: [], total: 0, loadingAll: false };
  const params = new URLSearchParams(location.search);
  if (params.get('q')) S.q = params.get('q');
  if (params.get('c')) S.filter = params.get('c');

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function score(it, q) {
    const t = it.t.toLowerCase();
    const tags = (it.tags || []).join(' ');
    let s = 0;
    if (t === q) s += 100;
    if (t.startsWith(q)) s += 40;
    if (t.includes(q)) s += 25;
    if (tags.includes(q)) s += 18;
    if (it.c === q) s += 22;
    for (const w of q.split(/\s+/).filter(Boolean)) {
      if (t.includes(w)) s += 8;
      else if (tags.includes(w)) s += 5;
      else if (it.c.includes(w)) s += 4;
      else return 0;
    }
    return s;
  }

  function pool() {
    let list = state.items;
    if (S.filter !== 'all') list = list.filter((i) => i.c === S.filter);
    return list;
  }

  function visible() {
    const q = S.q.trim().toLowerCase();
    const list = pool();
    if (!q) return list;
    return list.map((it) => [score(it, q), it]).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0]).map(([, it]) => it);
  }

  const tile = (it) => `<button class="tile-btn" data-id="${it.id}" aria-label="${esc(it.t)}">
      <img src="${it.s}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">
      <span class="tlike" data-l="${it.id}"></span></button>`;

  function render() {
    const list = visible();
    const shown = list.slice(0, 400);
    $('#grid').innerHTML = shown.map(tile).join('');
    $('#empty').hidden = list.length > 0;
    const label = S.q ? `“${esc(S.q)}”` : (S.filter === 'all' ? 'All cats' : (S.collections.find((c) => c.id === S.filter) || {}).name || '');
    const n = S.q || S.filter !== 'all' ? list.length : S.total;
    $('#count').innerHTML = `<b>${n.toLocaleString('en-IN')}</b> ${n === 1 ? 'cat' : 'cats'} · ${esc(label)}` +
      (list.length > shown.length ? `<span class="more">showing the first ${shown.length}</span>` : '');
    paintCounts();
  }

  function paintCounts() {
    $$('.tlike').forEach((el) => {
      const c = Counts.get(el.dataset.l);
      el.textContent = c.l > 0 ? `♥ ${c.l}` : '';
      el.classList.toggle('on', c.l > 0);
    });
  }

  function chips() {
    const mk = (id, label, n) => `<button class="chip" data-f="${id}" aria-pressed="${S.filter === id}">${label}${n != null ? ` <span class="n">${n.toLocaleString('en-IN')}</span>` : ''}</button>`;
    $('#chips').innerHTML = mk('all', 'All', S.total) + S.collections.map((c) => mk(c.id, c.name, c.count)).join('');
  }

  function openSheet(id) {
    const it = state.items.find((i) => i.id === id);
    if (!it) return;
    S.current = it;
    const img = $('#pvImg');
    img.src = it.f; img.alt = it.t; img.referrerPolicy = 'no-referrer';
    $('#pvTitle').textContent = it.t;
    const mood = S.collections.find((c) => c.id === it.c);
    $('#pvSub').textContent = `${mood ? mood.name : 'Cat'} · tap copy, then paste anywhere`;
    $('#pvTags').innerHTML = (it.tags || []).slice(0, 6).map((t) => `<span class="pill">${esc(t)}</span>`).join('');
    $('#pvCredit').innerHTML = `Found on GIPHY${it.by && it.by !== 'GIPHY' ? ' · ' + esc(it.by) : ''} — <a href="${it.u}" target="_blank" rel="noopener">original</a>`;
    $('#pvMood').textContent = `More ${mood ? mood.name.toLowerCase() : ''} cats →`;
    $('#pvMood').href = `?c=${it.c}`;
    paintSheetCounts();
    show('#sheet');
    history.replaceState(null, '', `?id=${it.id}${S.q ? '&q=' + encodeURIComponent(S.q) : ''}`);
  }

  function paintSheetCounts() {
    const it = S.current; if (!it) return;
    const c = Counts.get(it.id);
    $('#likeN').textContent = c.l;
    $('#dlN').textContent = c.d;
    $('#likeBtn').classList.toggle('liked', localStorage.getItem('mk.liked.' + it.id) === '1');
  }

  const show = (sel) => { $(sel).classList.add('on'); $('#scrim').classList.add('on'); document.body.style.overflow = 'hidden'; };
  const hideAll = () => { $$('.sheet').forEach((s) => s.classList.remove('on')); $('#scrim').classList.remove('on'); document.body.style.overflow = ''; };

  function packPages(c) { return Math.max(1, Math.ceil(c.count / 30)); }

  function renderPacks() {
    S.packPage = S.packPage || {};
    $('#packList').innerHTML = S.collections.map((c) => {
      const pages = packPages(c);
      const page = Math.min(S.packPage[c.id] || 0, pages - 1);
      S.packPage[c.id] = page;
      return `<div class="packrow">
        <span class="nm">${esc(c.name)}<br><span class="ct">${c.count.toLocaleString('en-IN')} cats · 30 per pack</span></span>
        ${pages > 1 ? `<span class="pager"><button data-page="-1" data-for="${c.id}" aria-label="Previous pack">‹</button><b>${page + 1}/${pages}</b><button data-page="1" data-for="${c.id}" aria-label="Next pack">›</button></span>` : ''}
        <button class="go" data-pack="${c.id}">Download</button>
      </div>`;
    }).join('');
    const sup = (window.MEOWKIT && window.MEOWKIT.support) || {};
    const href = sup.url || 'support.html';
    $('#supportStrip').innerHTML = `<a class="sup-link" href="${href}" ${sup.url ? 'target="_blank" rel="noopener"' : ''}>♡ ${esc(sup.label || 'Buy me a coffee')}${sup.url ? '' : ' (link coming soon)'}</a>
      <span>Cat stickers are free, always. The tip jar just buys the cat treats.</span>`;
  }

  async function downloadPack(id) {
    const col = S.collections.find((c) => c.id === id);
    const go = $(`[data-pack="${id}"]`);
    if (!col || !go) return;
    const page = (S.packPage && S.packPage[id]) || 0;
    const label = go.textContent;
    const m = await meta();
    if (state.pages.filter(Boolean).length < m.pages.length) {
      go.textContent = 'Loading…';
      await loadAll();
    }
    const mine = state.items.filter((i) => i.c === id);
    const slice = mine.slice(page * 30, page * 30 + 30);
    if (slice.length < 3) { go.textContent = label; toast('That pack page has too few cats. Try an earlier page.'); return; }
    go.textContent = 'Packing 0/30…';
    const out = await buildPack(id, slice, `${col.name} ${page + 1} · Meowkit`, (n, t) => { go.textContent = `Packing ${n}/${t}…`; });
    go.textContent = label;
    if (!out || !out.blob) { toast('Could not build that pack. Try another mood.'); return; }
    MK.saveBlob(out.blob, `meowkit-${id}-${page + 1}.wastickers`);
    Counts.pack(id);
    toast(`${col.name} pack ${page + 1} saved: ${out.count} stickers${out.skipped ? `, ${out.skipped} skipped` : ''}. Open it with a sticker app.`, 4200);
  }

  document.addEventListener('click', (e) => {
    const tileEl = e.target.closest('.tile-btn');
    if (tileEl) { openSheet(tileEl.dataset.id); return; }
    const chip = e.target.closest('.chip');
    if (chip) {
      S.filter = chip.dataset.f;
      history.replaceState(null, '', S.q ? `?q=${encodeURIComponent(S.q)}` : (S.filter !== 'all' ? `?c=${S.filter}` : location.pathname));
      chips(); render(); return;
    }
    const packRow = e.target.closest('[data-pack]');
    if (packRow) { downloadPack(packRow.dataset.pack); return; }
    const pageBtn = e.target.closest('[data-page]');
    if (pageBtn) {
      const id = pageBtn.dataset.for;
      const col = S.collections.find((c) => c.id === id);
      S.packPage = S.packPage || {};
      const max = Math.max(0, packPages(col) - 1);
      S.packPage[id] = Math.min(max, Math.max(0, (S.packPage[id] || 0) + Number(pageBtn.dataset.page)));
      renderPacks();
      return;
    }
    if (e.target.id === 'scrim') hideAll();
  });

  $('#packBtn').addEventListener('click', () => { renderPacks(); show('#packSheet'); });
  $('#packBtn2').addEventListener('click', (e) => { e.preventDefault(); renderPacks(); show('#packSheet'); });

  const q = $('#q');
  q.value = S.q;
  let qt;
  q.addEventListener('input', () => {
    $('#searchWrap').classList.toggle('has', !!q.value);
    clearTimeout(qt);
    qt = setTimeout(async () => {
      S.q = q.value;
      if (S.q.trim()) await ensureAll();
      render();
      history.replaceState(null, '', S.q ? `?q=${encodeURIComponent(S.q)}` : location.pathname);
    }, 150);
  });
  $('#clr').addEventListener('click', () => { q.value = ''; S.q = ''; $('#searchWrap').classList.remove('has'); render(); });

  async function ensureAll() {
    if (S.loadingAll) return;
    const m = await meta();
    if (state.pages.filter(Boolean).length >= m.pages.length) return;
    S.loadingAll = true;
    $('#count').innerHTML = `<b>searching</b> all ${m.total.toLocaleString('en-IN')} cats…`;
    await loadAll(() => { if (S.q.trim()) render(); });
    S.loadingAll = false;
  }

  function sentinel() {
    const el = document.createElement('div');
    el.id = 'sentinel'; el.style.height = '1px';
    $('#grid').after(el);
    const io = new IntersectionObserver(async (ents) => {
      if (!ents[0].isIntersecting) return;
      const m = await meta();
      const next = state.pages.filter(Boolean).length;
      if (next >= m.pages.length) { io.disconnect(); return; }
      await loadPage(next);
      chips(); render();
    }, { rootMargin: '800px' });
    io.observe(el);
  }

  $('#actCopy').addEventListener('click', () => S.current && copyItem(S.current));
  $('#actShare').addEventListener('click', () => S.current && shareItem(S.current));
  $('#actDl').addEventListener('click', () => { if (S.current) { downloadItem(S.current); Counts.download(S.current.id); } });
  $('#likeBtn').addEventListener('click', () => {
    const it = S.current; if (!it) return;
    if (localStorage.getItem('mk.liked.' + it.id) === '1') { toast('Already appreciated. The cat knows.'); return; }
    localStorage.setItem('mk.liked.' + it.id, '1');
    Counts.like(it.id);
    $('#likeBtn').classList.add('liked', 'pop');
    setTimeout(() => $('#likeBtn').classList.remove('pop'), 400);
    toast('Appreciated ♥');
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') hideAll(); });

  (async () => {
    try {
      const m = await meta();
      S.collections = m.collections || [];
      S.total = m.total || 0;
      await loadPage(0);
      loadPage(1).catch(() => {});
      chips(); render(); Counts.init();
      Counts.onChange(() => { paintCounts(); paintSheetCounts(); });
      sentinel();
      if (params.get('id')) openSheet(params.get('id'));
      if (location.hash === '#pack') { renderPacks(); show('#packSheet'); }
    } catch (e) {
      $('#count').textContent = 'Could not load the cats. Reload?';
    }
  })();
})();
