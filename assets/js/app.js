(() => {
  const { $, $$, data, src, toast, copyItem, downloadItem, shareItem, buildPack, slug } = MK;
  const state = { items: [], collections: [], filter: 'all', q: '', current: null };

  const params = new URLSearchParams(location.search);
  if (params.get('q')) state.q = params.get('q');
  if (params.get('c')) state.filter = params.get('c');

  /* ---------- rendering ---------- */
  function score(it, q) {
    if (!q) return 1;
    const t = it.t.toLowerCase();
    const tags = it.tags.join(' ');
    const col = it.c;
    let s = 0;
    if (t === q) s += 100;
    if (t.startsWith(q)) s += 40;
    if (t.includes(q)) s += 25;
    if (tags.includes(q)) s += 18;
    if (col === q) s += 22;
    // every word must hit something
    const words = q.split(/\s+/).filter(Boolean);
    for (const w of words) {
      if (t.includes(w)) s += 8;
      else if (tags.includes(w)) s += 5;
      else if (col.includes(w)) s += 4;
      else return 0;
    }
    return s;
  }

  function visible() {
    const q = state.q.trim().toLowerCase();
    let list = state.items;
    if (state.filter === 's' || state.filter === 'm') list = list.filter((i) => i.k === state.filter);
    else if (state.filter !== 'all') list = list.filter((i) => i.c === state.filter);
    if (!q) return list;
    return list.map((it) => [score(it, q), it]).filter(([s]) => s > 0)
      .sort((a, b) => b[0] - a[0]).map(([, it]) => it);
  }

  function tile(it) {
    const badge = it.a ? '<span class="an">GIF</span>' : (it.k === 'm' ? '' : '');
    return `<button class="tile-btn" data-id="${it.id}" aria-label="${escapeHtml(it.t)}">
      <img src="${src(it, 't')}" alt="" loading="lazy" decoding="async">${badge}
      <span class="tlike" data-l="${it.id}"></span>
    </button>`;
  }

  function escapeHtml(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  function render() {
    const list = visible();
    $('#grid').innerHTML = list.map(tile).join('');
    $('#empty').hidden = list.length > 0;
    const label = state.q ? `“${state.q}”` : (state.filter === 'all' ? 'All cats' : (state.filter === 's' ? 'Stickers' : state.filter === 'm' ? 'Memes' : (state.collections.find((c) => c.id === state.filter) || {}).name));
    $('#count').innerHTML = `<b>${list.length}</b> ${list.length === 1 ? 'cat' : 'cats'} · ${escapeHtml(label)}`;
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
    const mk = (id, label, n) => `<button class="chip" data-f="${id}" aria-pressed="${state.filter === id}">${label}${n != null ? ` <span class="n">${n}</span>` : ''}</button>`;
    const stickers = state.items.filter((i) => i.k === 's').length;
    const memes = state.items.filter((i) => i.k === 'm').length;
    $('#chips').innerHTML = mk('all', 'All', state.items.length) + mk('s', 'Stickers', stickers) + mk('m', 'Memes', memes) +
      state.collections.map((c) => mk(c.id, c.name, c.count)).join('');
  }

  /* ---------- sheet ---------- */
  function openSheet(id) {
    const it = state.items.find((i) => i.id === id);
    if (!it) return;
    state.current = it;
    $('#pvImg').src = src(it, 's');
    $('#pvImg').alt = it.t;
    $('#pvTitle').textContent = it.t;
    $('#pvSub').textContent = it.a ? 'Animated · 512×512' : 'Sticker · 512×512';
    $('#pvTags').innerHTML = it.tags.slice(0, 6).map((t) => `<span class="pill">${escapeHtml(t)}</span>`).join('');
    $('#pvCredit').innerHTML = `Found on GIPHY${it.by ? ' · ' + escapeHtml(it.by) : ''} — <a href="${it.u}" target="_blank" rel="noopener">original</a>`;
    const mood = state.collections.find((c) => c.id === it.c);
    $('#pvMood').textContent = `More ${mood ? mood.name.toLowerCase() : ''} cats →`;
    $('#pvMood').href = `?c=${it.c}`;
    paintSheetCounts();
    show('#sheet');
    history.replaceState(null, '', `?id=${it.id}${state.q ? '&q=' + encodeURIComponent(state.q) : ''}`);
  }

  function paintSheetCounts() {
    const it = state.current; if (!it) return;
    const c = Counts.get(it.id);
    $('#likeN').textContent = c.l;
    $('#dlN').textContent = c.d;
    $('#likeBtn').classList.toggle('liked', c.l > 0 && localStorage.getItem('mk.liked.' + it.id) === '1');
  }

  function show(sel) { $(sel).classList.add('on'); $('#scrim').classList.add('on'); document.body.style.overflow = 'hidden'; }
  function hideAll() { $$('.sheet').forEach((s) => s.classList.remove('on')); $('#scrim').classList.remove('on'); document.body.style.overflow = ''; }

  /* ---------- packs ---------- */
  function renderPacks() {
    $('#packList').innerHTML = state.collections.map((c) => `
      <button class="packrow" data-pack="${c.id}">
        <span class="nm">${c.name}<br><span class="ct">${c.count} stickers · .wastickers</span></span>
        <span class="go">Download</span>
      </button>`).join('');
    const sup = (window.MEOWKIT && window.MEOWKIT.support) || {};
    const href = sup.url || 'support.html';
    $('#supportStrip').innerHTML = `<a class="sup-link" href="${href}" ${sup.url ? 'target="_blank" rel="noopener"' : ''}>♡ ${sup.label || 'Buy me a coffee'}${sup.url ? '' : ' (link coming soon)'}</a>
      <span>Cat stickers are free, always. The tip jar just buys the cat treats.</span>`;
  }

  async function downloadPack(id) {
    const col = state.collections.find((c) => c.id === id);
    const items = state.items.filter((i) => i.c === id);
    const row = $(`[data-pack="${id}"]`);
    if (!col || !items.length) return;
    const old = row.querySelector('.go').textContent;
    row.querySelector('.go').textContent = 'Packing…';
    try {
      const blob = await buildPack(id, items, col.name + ' · Meowkit');
      MK.saveBlob(blob, `meowkit-${id}.wastickers`);
      Counts.pack(id);
      toast(`${col.name} pack saved — open it with a sticker app.`, 3200);
    } catch (e) {
      toast('Could not build the pack. Try again.');
    }
    row.querySelector('.go').textContent = old;
  }

  /* ---------- events ---------- */
  document.addEventListener('click', (e) => {
    const tileEl = e.target.closest('.tile-btn');
    if (tileEl) { openSheet(tileEl.dataset.id); return; }
    const chip = e.target.closest('.chip');
    if (chip) { state.filter = chip.dataset.f; history.replaceState(null, '', state.q ? `?q=${encodeURIComponent(state.q)}` : (state.filter !== 'all' ? `?c=${state.filter}` : location.pathname)); chips(); render(); return; }
    const packRow = e.target.closest('[data-pack]');
    if (packRow) { downloadPack(packRow.dataset.pack); return; }
    if (e.target.id === 'scrim') hideAll();
    if (e.target.closest('[data-close]')) hideAll();
  });

  $('#scrim').addEventListener('click', hideAll);
  $('#packBtn').addEventListener('click', () => { renderPacks(); show('#packSheet'); });
  $('#packBtn2').addEventListener('click', (e) => { e.preventDefault(); renderPacks(); show('#packSheet'); });

  const q = $('#q');
  q.value = state.q;
  let qt;
  q.addEventListener('input', () => {
    $('#searchWrap').classList.toggle('has', !!q.value);
    clearTimeout(qt);
    qt = setTimeout(() => {
      state.q = q.value;
      render();
      history.replaceState(null, '', state.q ? `?q=${encodeURIComponent(state.q)}` : location.pathname);
    }, 90);
  });
  $('#clr').addEventListener('click', () => { q.value = ''; state.q = ''; $('#searchWrap').classList.remove('has'); render(); });

  $('#actCopy').addEventListener('click', () => state.current && copyItem(state.current));
  $('#actShare').addEventListener('click', () => state.current && shareItem(state.current));
  $('#actDl').addEventListener('click', () => { if (state.current) { downloadItem(state.current); Counts.download(state.current.id); } });
  $('#likeBtn').addEventListener('click', () => {
    const it = state.current; if (!it) return;
    if (localStorage.getItem('mk.liked.' + it.id) === '1') { toast('Already appreciated. The cat knows.'); return; }
    localStorage.setItem('mk.liked.' + it.id, '1');
    Counts.like(it.id);
    $('#likeBtn').classList.add('liked', 'pop');
    setTimeout(() => $('#likeBtn').classList.remove('pop'), 400);
    toast('Appreciated ♥');
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') hideAll(); });

  /* ---------- boot ---------- */
  data().then((d) => {
    state.items = d.items || [];
    state.collections = d.collections || [];
    chips(); render(); Counts.init();
    Counts.onChange(() => { paintCounts(); paintSheetCounts(); });
    if (params.get('id')) openSheet(params.get('id'));
    if (location.hash === '#pack') { renderPacks(); show('#packSheet'); }
  }).catch(() => { $('#count').textContent = 'Could not load the cats. Reload?'; });
})();
