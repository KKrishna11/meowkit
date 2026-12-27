/* Meowkit counts — one data layer, swappable backend.
   UI only ever calls: init(), get(id), like(id), download(id), pack(id), onChange(fn), total().
   Adapters below are the only place a vendor is named. */
const Counts = (() => {
  const cfg = (window.MEOWKIT && window.MEOWKIT.counts) || { mode: 'kvdb', base: '', pollSeconds: 12 };
  const KEY = 'meowkit.counts.v2';
  const listeners = new Set();
  let doc = {};            // {id: {l: likes, d: downloads}}
  let pending = {};        // deltas waiting to be written
  let flushing = null;

  try { doc = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { doc = {}; }

  const zero = (id) => doc[id] || { l: 0, d: 0 };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(doc)); } catch {} };
  const notify = () => listeners.forEach((fn) => fn(doc));

  /* ---------- adapters ---------- */
  const kvdb = {
    async read() {
      const r = await fetch(`${cfg.base}/counts?t=${Date.now()}`, { cache: 'no-store' });
      if (!r.ok) throw new Error('read ' + r.status);
      const t = await r.text();
      return t ? JSON.parse(t) : {};
    },
    async write(next) {
      const r = await fetch(`${cfg.base}/counts`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(next)
      });
      if (!r.ok) throw new Error('write ' + r.status);
    }
  };

  const rest = {
    async read() {
      const r = await fetch(`${cfg.base}/counts`, { cache: 'no-store' });
      if (!r.ok) throw new Error('read ' + r.status);
      return await r.json();
    },
    async hit(id, kind) {
      await fetch(`${cfg.base}/counts/${encodeURIComponent(id)}/${kind}`, { method: 'POST' });
    }
  };

  const api = cfg.mode === 'rest' ? rest : kvdb;

  /* ---------- sync ---------- */
  function merge(remote) {
    if (!remote || typeof remote !== 'object') return;
    for (const [id, v] of Object.entries(remote)) {
      if (!v || typeof v !== 'object') continue;
      const cur = doc[id] || { l: 0, d: 0 };
      // never move a count backwards on screen
      doc[id] = { l: Math.max(cur.l || 0, v.l || 0), d: Math.max(cur.d || 0, v.d || 0) };
    }
    save();
  }

  async function pull() {
    try { merge(await api.read()); notify(); } catch {}
  }

  async function flush() {
    if (flushing) return flushing;
    if (!Object.keys(pending).length) return;
    if (cfg.mode === 'rest') {
      const jobs = Object.entries(pending);
      pending = {};
      for (const [id, d] of jobs) {
        if (d.l) api.hit(id, 'like').catch(() => {});
        if (d.d) api.hit(id, 'download').catch(() => {});
        if (d.p) api.hit(id, 'pack').catch(() => {});
      }
      return;
    }
    flushing = (async () => {
      const batch = pending;
      pending = {};
      try {
        const remote = await api.read();
        const next = { ...remote };
        for (const [id, d] of Object.entries(batch)) {
          const cur = next[id] || { l: 0, d: 0 };
          next[id] = { l: (cur.l || 0) + (d.l || 0), d: (cur.d || 0) + (d.d || 0) };
        }
        await api.write(next);
        merge(next);
        notify();
      } catch {
        // put the deltas back so the next flush retries them
        for (const [id, d] of Object.entries(batch)) {
          pending[id] = pending[id] || { l: 0, d: 0 };
          pending[id].l += d.l || 0; pending[id].d += d.d || 0;
        }
      } finally { flushing = null; }
    })();
    return flushing;
  }

  function bump(id, field) {
    doc[id] = doc[id] || { l: 0, d: 0 };
    doc[id][field] = (doc[id][field] || 0) + 1;
    pending[id] = pending[id] || { l: 0, d: 0 };
    pending[id][field] = (pending[id][field] || 0) + 1;
    save(); notify();
    clearTimeout(bump._t);
    bump._t = setTimeout(flush, 700);
  }

  let timer = null;
  function init() {
    pull();
    if (timer) clearInterval(timer);
    timer = setInterval(() => { if (!document.hidden) { flush(); pull(); } }, Math.max(6, cfg.pollSeconds || 12) * 1000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(); });
  }

  return {
    init,
    get: (id) => zero(id),
    like: (id) => bump(id, 'l'),
    download: (id) => bump(id, 'd'),
    pack: (id) => bump(id, 'p'),
    onChange: (fn) => { listeners.add(fn); fn(doc); },
    total: () => Object.values(doc).reduce((a, v) => a + (v.l || 0) + (v.d || 0), 0),
    flush
  };
})();
