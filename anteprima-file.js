// TOP HOUSE — Anteprima al passaggio del mouse: la prima pagina dei PDF e le immagini.
// Caricato da drive.js quando una pagina mostra un elenco di file. Solo con mouse (non su telefono).
(function () {
  if (window.__thAnteprima) return;
  window.__thAnteprima = true;
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

  const BASE = (document.currentScript?.src || location.href).replace(/[^/]*$/, '');
  const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/';
  const W = 230;               // larghezza dell'anteprima
  const ATTESA = 380;          // ms prima di mostrarla (così non lampeggia mentre si scorre)
  const cache = new Map();     // src → { img, pagine } | { errore }
  let pdfjs = null, timer = 0, corrente = null, richiesta = 0;

  const box = document.createElement('div');
  box.className = 'th-pv';
  box.setAttribute('aria-hidden', 'true');
  box.innerHTML = '<div class="th-pv-page"></div><div class="th-pv-cap"></div>';
  document.body.appendChild(box);
  const page = box.firstElementChild, cap = box.lastElementChild;

  const ext = n => String(n || '').split('.').pop().toLowerCase();
  const tipo = n => (ext(n) === 'pdf' ? 'pdf' : ['jpg', 'jpeg', 'png'].includes(ext(n)) ? 'img' : '');

  async function loadPdfjs() {
    if (!pdfjs) {
      pdfjs = import(`${PDFJS}pdf.min.mjs`).then(m => { m.GlobalWorkerOptions.workerSrc = `${PDFJS}pdf.worker.min.mjs`; return m; });
    }
    return pdfjs;
  }

  async function renderPdf(src) {
    const lib = await loadPdfjs();
    const doc = await lib.getDocument({ url: src, disableAutoFetch: true, disableStream: true }).promise;
    try {
      const p = await doc.getPage(1);
      const v1 = p.getViewport({ scale: 1 });
      const scale = (W * 2) / v1.width; // doppia risoluzione per schermi nitidi
      const vp = p.getViewport({ scale });
      const c = document.createElement('canvas');
      c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      await p.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      return { img: c.toDataURL('image/jpeg', 0.82), pagine: doc.numPages };
    } finally { doc.destroy(); }
  }

  function renderImg(src) {
    return new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok({ img: src, pagine: 0, w: i.naturalWidth, h: i.naturalHeight }); i.onerror = ko; i.src = src; });
  }

  async function get(src, t) {
    if (cache.has(src)) return cache.get(src);
    let r;
    try { r = t === 'pdf' ? await renderPdf(src) : await renderImg(src); } catch { r = { errore: true }; }
    if (cache.size > 40) cache.delete(cache.keys().next().value);
    cache.set(src, r);
    return r;
  }

  function place(row) {
    const r = row.getBoundingClientRect();
    const h = box.offsetHeight || 300;
    const name = row.querySelector('.th-file-name');
    const nr = name ? name.getBoundingClientRect() : r;
    let left = Math.min(nr.left + Math.min(nr.width, 360) + 18, window.innerWidth - W - 16);
    let top = r.top + r.height / 2 - h / 2;
    top = Math.max(12, Math.min(top, window.innerHeight - h - 12));
    // se a destra non c'è spazio, sopra la riga
    if (left < nr.left + 40) { left = Math.max(12, nr.left); top = Math.max(12, r.top - h - 10); }
    box.style.left = `${left}px`;
    box.style.top = `${top}px`;
  }

  function show(row) {
    const src = row.dataset.src, t = tipo(row.dataset.name);
    if (!src || !t) return;
    const n = ++richiesta;
    corrente = row;
    const cached = cache.get(src);
    if (cached?.errore) return;
    box.classList.toggle('is-loading', !cached);
    page.innerHTML = cached ? `<img src="${cached.img}" alt="">` : `<img class="th-pv-wait" src="${BASE}casetta.svg" alt="">`;
    cap.textContent = cached ? caption(cached, t) : (t === 'pdf' ? 'Apro la prima pagina…' : 'Carico l’immagine…');
    place(row);
    box.classList.add('is-on');
    if (cached) return;
    get(src, t).then(r => {
      if (n !== richiesta || corrente !== row) return;
      if (r.errore) { hide(); return; }
      box.classList.remove('is-loading');
      page.innerHTML = `<img src="${r.img}" alt="">`;
      cap.textContent = caption(r, t);
      requestAnimationFrame(() => place(row));
    });
  }

  function caption(r, t) {
    if (t === 'pdf') return r.pagine > 1 ? `Pagina 1 di ${r.pagine}` : '1 pagina';
    return r.w ? `${r.w} × ${r.h} px` : 'Immagine';
  }

  function hide() {
    clearTimeout(timer);
    richiesta++;
    corrente = null;
    box.classList.remove('is-on');
  }

  document.addEventListener('pointerover', e => {
    const row = e.target.closest?.('.th-file[data-src]');
    if (!row || !e.target.closest('.th-file-main, .th-file-type')) return;
    if (row === corrente) return;
    hide();
    timer = setTimeout(() => show(row), ATTESA);
  });
  document.addEventListener('pointerout', e => {
    const row = e.target.closest?.('.th-file[data-src]');
    if (!row) return;
    const to = e.relatedTarget;
    if (to && row.contains(to) && to.closest('.th-file-main, .th-file-type')) return;
    hide();
  });
  window.addEventListener('scroll', hide, { passive: true });
  document.addEventListener('click', hide, true);
  document.addEventListener('keydown', hide);
})();
