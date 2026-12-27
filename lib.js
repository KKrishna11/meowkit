/* Meowkit shared helpers: paged index, CDN images, share/copy, .wastickers packing */
const MK = (() => {
  const state = { meta: null, pages: [], items: [] };
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  async function meta() {
    if (!state.meta) state.meta = await fetch('meta.json', { cache: 'force-cache' }).then((r) => r.json());
    return state.meta;
  }

  async function loadPage(i) {
    if (state.pages[i]) return state.pages[i];
    const m = await meta();
    if (!m.pages[i]) return [];
    const arr = await fetch(m.pages[i], { cache: 'force-cache' }).then((r) => r.json());
    state.pages[i] = arr;
    for (const it of arr) if (!state.items.some((x) => x.id === it.id)) state.items.push(it);
    return arr;
  }

  async function loadAll(onPage) {
    const m = await meta();
    for (let i = 0; i < m.pages.length; i++) {
      if (state.pages[i]) continue;
      await loadPage(i);
      if (onPage) onPage(state.items, i);
    }
    return state.items;
  }

  const src = (it, size = 's') => (size === 'f' ? it.f : it.s);
  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

  function toast(msg, ms = 2400) {
    let t = $('#toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; document.body.append(t); }
    t.textContent = msg;
    requestAnimationFrame(() => t.classList.add('on'));
    clearTimeout(t._h);
    t._h = setTimeout(() => t.classList.remove('on'), ms);
  }

  async function toPngBlob(url, size = 512) {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) throw new Error('image ' + res.status);
    const blob = await res.blob();
    const bmp = await createImageBitmap(blob);
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, size, size);
    const scale = Math.min(size / bmp.width, size / bmp.height);
    const w = bmp.width * scale, h = bmp.height * scale;
    ctx.drawImage(bmp, (size - w) / 2, (size - h) / 2, w, h);
    return await new Promise((r) => c.toBlob(r, 'image/png'));
  }

  async function copyItem(it) {
    try {
      const png = toPngBlob(it.f);
      if (navigator.clipboard && window.ClipboardItem) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
        toast('Copied. Paste it anywhere.');
        return;
      }
      throw new Error('no clipboard');
    } catch (e) {
      try {
        const blob = await toPngBlob(it.f);
        saveBlob(blob, `${slug(it.t) || 'cat'}-meowkit.png`);
        toast('Saved. Long-press the image to copy.');
      } catch { toast('Could not fetch that image. Try another.'); }
    }
  }

  function saveBlob(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 6000);
  }

  async function downloadItem(it) {
    try {
      const blob = await toPngBlob(it.f);
      saveBlob(blob, `${slug(it.t) || 'cat'}-meowkit.png`);
      toast('Saved to your downloads.');
    } catch {
      window.open(it.f, '_blank');
      toast('Opened the image. Long-press to save.');
    }
  }

  async function shareItem(it) {
    const name = `${slug(it.t) || 'cat'}-meowkit`;
    try {
      const blob = await toPngBlob(it.f);
      const file = new File([blob], name + '.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Meowkit', text: it.t });
        return;
      }
      throw new Error('no share');
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      try { saveBlob(await toPngBlob(it.f), name + '.png'); toast('Saved. Open WhatsApp or Instagram and attach it.'); }
      catch { toast('Could not fetch that image. Try another.'); }
    }
  }

  /* ---------- store-only zip writer ---------- */
  const CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  function zipStore(files) {
    const enc = new TextEncoder();
    const chunks = [], central = [];
    let offset = 0;
    const now = new Date();
    const time = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() / 2)) & 0xffff;
    const date = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xffff;
    for (const f of files) {
      const name = enc.encode(f.name);
      const data = f.data instanceof Uint8Array ? f.data : new Uint8Array(f.data);
      const crc = crc32(data);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
      lh.setUint16(8, 0, true); lh.setUint16(10, time, true); lh.setUint16(12, date, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true);
      lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
      chunks.push(new Uint8Array(lh.buffer), name, data);
      const cd = new DataView(new ArrayBuffer(46));
      cd.setUint32(0, 0x02014b50, true); cd.setUint16(4, 20, true); cd.setUint16(6, 20, true);
      cd.setUint16(8, 0x0800, true); cd.setUint16(10, 0, true); cd.setUint16(12, time, true); cd.setUint16(14, date, true);
      cd.setUint32(16, crc, true); cd.setUint32(20, data.length, true); cd.setUint32(24, data.length, true);
      cd.setUint16(28, name.length, true); cd.setUint16(30, 0, true); cd.setUint16(32, 0, true);
      cd.setUint16(34, 0, true); cd.setUint16(36, 0, true); cd.setUint32(38, 0, true); cd.setUint32(42, offset, true);
      central.push(new Uint8Array(cd.buffer), name);
      offset += 30 + name.length + data.length;
    }
    const cdSize = central.reduce((a, b) => a + b.length, 0);
    const eocd = new DataView(new ArrayBuffer(22));
    eocd.setUint32(0, 0x06054b50, true);
    eocd.setUint16(8, files.length, true); eocd.setUint16(10, files.length, true);
    eocd.setUint32(12, cdSize, true); eocd.setUint32(16, offset, true);
    return new Blob([...chunks, ...central, new Uint8Array(eocd.buffer)], { type: 'application/octet-stream' });
  }

  /* Packs are built from the source CDN on demand: fetch the webp, keep it if it
     fits WhatsApp's per-sticker budget, skip it if it does not. */
  async function buildPack(collectionId, items, collectionName, onProgress) {
    const files = [];
    const enc = new TextEncoder();
    let tried = 0;
    for (const it of items) {
      if (files.length >= 40) break;
      tried++;
      if (onProgress) onProgress(files.length, Math.min(items.length, 40));
      try {
        const res = await fetch(it.f, { mode: 'cors' });
        if (!res.ok) continue;
        const buf = new Uint8Array(await res.arrayBuffer());
        if (buf.length > 480_000) continue;             // too big for a WhatsApp sticker
        const type = res.headers.get('content-type') || '';
        if (!type.includes('webp')) continue;
        files.push({ name: `${it.id}.webp`, data: buf });
      } catch {}
    }
    if (!files.length) return null;
    files.push({ name: 'title.txt', data: enc.encode(collectionName) });
    files.push({ name: 'author.txt', data: enc.encode('Meowkit') });
    return zipStore(files);
  }

  return { $, $$, meta, loadPage, loadAll, src, toast, copyItem, downloadItem, shareItem, saveBlob, zipStore, buildPack, slug, toPngBlob, state };
})();
