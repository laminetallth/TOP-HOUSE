// TOP HOUSE — Home: tessere delle sezioni "vive".
// Inclinazione 3D e luce che segue il mouse, numeri che salgono contando.
(function () {
  const tiles = [...document.querySelectorAll('.th-sections .th-sec')];
  if (!tiles.length) return;
  const QUIETO = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const MOUSE = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  // Finita l'entrata, la tessera può essere inclinata (l'animazione d'entrata bloccherebbe il transform).
  tiles.forEach(el => el.addEventListener('animationend', e => {
    if (e.animationName === 'th-rise') el.classList.add('is-in');
  }));

  if (MOUSE && !QUIETO) {
    tiles.forEach(el => {
      let raf = 0;
      el.addEventListener('pointermove', e => {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => {
          const r = el.getBoundingClientRect();
          const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
          el.style.setProperty('--mx', `${x * 100}%`);
          el.style.setProperty('--my', `${y * 100}%`);
          if (el.classList.contains('is-in')) {
            const k = el.classList.contains('th-sec--big') ? 5 : 9;
            el.style.transform = `perspective(700px) rotateX(${(0.5 - y) * k}deg) rotateY(${(x - 0.5) * k}deg) translateY(-3px)`;
          }
        });
      });
      el.addEventListener('pointerleave', () => { cancelAnimationFrame(raf); el.style.transform = ''; });
    });
  }

  // Numeri che salgono: "30 gestori", "56 file"…
  function countUp(el, delay) {
    const m = /^(\d+)(\s.*)$/.exec(el.textContent.trim());
    if (!m || QUIETO) return;
    const to = Number(m[1]), rest = m[2];
    if (to < 2) return;
    el.dataset.counting = '1';
    el.textContent = `0${rest}`;
    setTimeout(() => {
      const t0 = performance.now(), ms = Math.min(1100, 500 + to * 12);
      (function step(t) {
        const p = Math.min(1, (t - t0) / ms);
        el.textContent = `${Math.round(to * (1 - Math.pow(1 - p, 3)))}${rest}`;
        if (p < 1) requestAnimationFrame(step); else delete el.dataset.counting;
      })(t0);
    }, delay);
  }

  tiles.forEach((tile, i) => {
    const small = tile.querySelector('small');
    if (!small) return;
    const delay = 250 + i * 45 + 200;
    if (small.hasAttribute('data-count-folders')) {
      // il numero arriva da drive.js quando ha letto l'indice dei documenti
      const mo = new MutationObserver(() => {
        if (small.dataset.counting || !small.textContent.trim()) return;
        mo.disconnect();
        countUp(small, Math.max(0, delay - performance.now()));
      });
      mo.observe(small, { childList: true, characterData: true, subtree: true });
    } else {
      countUp(small, delay);
    }
  });
})();
