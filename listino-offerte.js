// TOP HOUSE — Listino offerte luce e gas (dati in data/listino-offerte.json).
// Cursore del consumo: le schede si riordinano con un'animazione; tocchi una scheda e si gira sulle condizioni.
(function () {
  // Consumo annuo proposto quando si cambia filtro e scala del cursore (il venditore li può cambiare).
  const CONSUMO = {
    'luce-residenziale': { tipico: 2700, max: 8000, step: 50 },
    'gas-residenziale': { tipico: 1400, max: 4000, step: 25 },
    'luce-business': { tipico: 10000, max: 60000, step: 250 },
    'gas-business': { tipico: 5000, max: 30000, step: 100 },
  };
  const UNITA = { luce: 'kWh', gas: 'Smc' };
  const QUIETO = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const state = { f: 'luce', c: 'residenziale', scadute: false, consumo: CONSUMO['luce-residenziale'].tipico };
  let data = null;
  let shownKey = '';
  const cards = new Map(); // id → scheda già nella pagina

  const grid = document.querySelector('.th-lo-grid');
  const range = document.querySelector('.th-lo-range');
  const input = document.querySelector('.th-lo-num input');
  const unit = document.getElementById('loUnit');
  const empty = document.querySelector('.th-lo-empty');
  const toggle = document.getElementById('loScadute');
  const toggleN = document.getElementById('loScaduteN');
  const note = document.querySelector('.th-lo-note');

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const euro = (n, dec = 2) => n.toLocaleString('it-IT', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  const href = p => p.split('/').map(encodeURIComponent).join('/');
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const daysLeft = iso => Math.round((new Date(`${iso}T00:00:00`) - today()) / 86400000);
  const dataIt = iso => new Date(`${iso}T00:00:00`).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const durata = m => (m % 12 === 0 ? `${m / 12} ${m === 12 ? 'anno' : 'anni'}` : `${m} mesi`);

  function badge(iso) {
    const n = daysLeft(iso);
    if (n < 0) return `<span class="th-lo-badge is-off">Scaduta il ${dataIt(iso)}</span>`;
    if (n === 0) return `<span class="th-lo-badge is-warn is-today">Scade oggi</span>`;
    if (n <= 7) return `<span class="th-lo-badge is-warn">Scade ${n === 1 ? 'domani' : `tra ${n} giorni`}</span>`;
    return `<span class="th-lo-badge">Fino al ${dataIt(iso)}</span>`;
  }

  // Retro della scheda: non cambia col consumo.
  function backHtml(o) {
    const u = UNITA[o.fornitura];
    const link = o.cte || o.pagina;
    return `<b class="th-lo-bt">${esc(o.gestore)} · ${esc(o.offerta)}</b>
      <dl>
        <dt>Prezzo materia</dt><dd>${euro(o.prezzo, 4)} €/${u}</dd>
        <dt>Quota fissa</dt><dd>${euro(o.ccv_anno, 0)} €/anno</dd>
        <dt>Durata</dt><dd>${durata(o.durata_mesi)}</dd>
        <dt>Valida fino al</dt><dd>${dataIt(o.scadenza)}</dd>
        ${o.potenza_max_kw ? `<dt>Potenza</dt><dd>fino a ${o.potenza_max_kw} kW</dd>` : ''}
      </dl>
      <p>${o.condizioni ? esc(o.condizioni) : 'Nessuna condizione particolare: dettagli completi nella CTE.'}</p>
      ${link ? `<a class="th-lo-cte" href="${href(link)}"${o.cte ? ' target="_blank" rel="noopener"' : ''}><i class="fa-solid fa-file-pdf" aria-hidden="true"></i> ${o.cte ? 'Apri la CTE' : 'CTE del gestore'}</a>` : ''}
      <button type="button" class="th-lo-less"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i> Torna all'offerta</button>`;
  }

  // Fronte della scheda: posizione, costo annuo e differenza cambiano col consumo.
  function frontHtml(o, pos, costo, best, second) {
    const u = UNITA[o.fornitura];
    const scaduta = daysLeft(o.scadenza) < 0;
    const isBest = best && o === best.o;
    const diff = !state.consumo || scaduta || !best ? ''
      : isBest ? (second ? `<div class="th-lo-diff is-best"><i class="fa-solid fa-piggy-bank" aria-hidden="true"></i> Risparmi ${euro(second.costo - costo, 0)} € l'anno sulla seconda</div>` : '')
      : `<div class="th-lo-diff">+${euro(costo - best.costo, 0)} € l'anno rispetto alla prima</div>`;
    return `<div class="th-lo-head"><div><b class="th-lo-g">${esc(o.gestore)}</b><span class="th-lo-o">${esc(o.offerta)}</span></div>
        <span class="th-lo-rank" aria-label="Posizione ${pos}">${pos}</span></div>
      <div class="th-lo-badges">${isBest ? '<span class="th-lo-badge is-best">Più conveniente</span>' : ''}${badge(o.scadenza)}</div>
      <div class="th-lo-cost"><strong>${state.consumo > 0 ? `${euro(costo, 0)} €` : '—'}</strong><span>l'anno*</span></div>
      ${diff || '<div class="th-lo-diff"></div>'}
      <div class="th-lo-meta">${euro(o.prezzo, 4)} €/${u} · quota fissa ${euro(o.ccv_anno / 12)} €/mese</div>
      <button type="button" class="th-lo-more">Condizioni e CTE <i class="fa-solid fa-rotate" aria-hidden="true"></i></button>`;
  }

  function makeCard(o) {
    const el = document.createElement('article');
    el.className = 'th-lo-card';
    el.dataset.id = o.id;
    el.innerHTML = `<div class="th-lo-inner"><div class="th-lo-face th-lo-front"></div><div class="th-lo-face th-lo-back" inert>${backHtml(o)}</div></div>`;
    return el;
  }

  function flip(card, toBack) {
    card.classList.toggle('is-flipped', toBack);
    const front = card.querySelector('.th-lo-front');
    const back = card.querySelector('.th-lo-back');
    front.inert = toBack;
    back.inert = !toBack;
    (toBack ? back.querySelector('.th-lo-less') : front.querySelector('.th-lo-more'))?.focus({ preventScroll: true });
  }

  function setRangeFill() {
    const p = Math.min(100, (state.consumo / Number(range.max)) * 100);
    range.style.setProperty('--p', `${p}%`);
  }

  function render() {
    const key = `${state.f}-${state.c}-${state.scadute}`;
    unit.textContent = UNITA[state.f];
    setRangeFill();

    const all = data.offerte.filter(o => o.fornitura === state.f && o.cliente === state.c);
    const expired = all.filter(o => daysLeft(o.scadenza) < 0);
    const rows = (state.scadute ? all : all.filter(o => daysLeft(o.scadenza) >= 0))
      .map(o => ({ o, costo: o.prezzo * (state.consumo || 0) + o.ccv_anno }))
      .sort((a, b) => (daysLeft(a.o.scadenza) < 0) - (daysLeft(b.o.scadenza) < 0) || a.costo - b.costo);
    const valide = rows.filter(r => daysLeft(r.o.scadenza) >= 0);
    const best = state.consumo > 0 ? valide[0] : null;
    const second = best ? valide[1] : null;

    toggleN.textContent = expired.length ? `(${expired.length})` : '';
    toggle.parentElement.hidden = !expired.length;

    const sameSet = key === shownKey;
    shownKey = key;

    // FLIP: posizione prima del riordino…
    const before = new Map();
    if (sameSet && !QUIETO) cards.forEach((el, id) => before.set(id, el.getBoundingClientRect()));

    if (!sameSet) { cards.clear(); grid.replaceChildren(); }
    rows.forEach(({ o, costo }, i) => {
      let el = cards.get(o.id);
      if (!el) { el = makeCard(o); cards.set(o.id, el); }
      el.classList.toggle('is-best', !!best && o === best.o);
      el.classList.toggle('is-expired', daysLeft(o.scadenza) < 0);
      el.querySelector('.th-lo-front').innerHTML = frontHtml(o, i + 1, costo, best, second);
      grid.appendChild(el);
    });

    // …e scivolamento dalla vecchia posizione alla nuova.
    if (!QUIETO) {
      cards.forEach((el, id) => {
        const a = before.get(id);
        if (a) {
          const b = el.getBoundingClientRect();
          const dx = a.left - b.left, dy = a.top - b.top;
          if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
            el.getAnimations().forEach(x => x.cancel());
            el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.2,.8,.2,1)' });
          }
        } else if (!sameSet) {
          const i = [...grid.children].indexOf(el);
          el.animate([{ opacity: 0, transform: 'translateY(18px) scale(.97)' }, { opacity: 1, transform: 'none' }],
            { duration: 420, delay: i * 70, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
        }
      });
    }

    empty.hidden = rows.length > 0;
    empty.textContent = all.length
      ? 'Tutte le offerte di questa categoria sono scadute: il listino va aggiornato. Puoi comunque vederle con "Mostra anche le offerte scadute".'
      : 'Nessuna offerta in listino per questa categoria.';
  }

  function setConsumo(v, from) {
    state.consumo = Math.max(0, Math.round(Number(v) || 0));
    if (from !== 'input') input.value = state.consumo;
    if (from !== 'range') range.value = Math.min(state.consumo, Number(range.max));
    if (data) render();
  }

  function setFilter(kind, value) {
    state[kind] = value;
    document.querySelectorAll(`[data-${kind}]`).forEach(b => b.classList.toggle('is-on', b.dataset[kind] === value));
    const c = CONSUMO[`${state.f}-${state.c}`];
    range.max = c.max;
    range.step = c.step;
    setConsumo(c.tipico);
  }

  document.querySelectorAll('[data-f]').forEach(b => b.addEventListener('click', () => setFilter('f', b.dataset.f)));
  document.querySelectorAll('[data-c]').forEach(b => b.addEventListener('click', () => setFilter('c', b.dataset.c)));
  range.addEventListener('input', () => setConsumo(range.value, 'range'));
  input.addEventListener('input', () => setConsumo(input.value, 'input'));
  toggle.addEventListener('change', () => { state.scadute = toggle.checked; render(); });

  // Tocchi la scheda (o il pulsante) e si gira; i link alla CTE si aprono normalmente.
  grid.addEventListener('click', e => {
    if (e.target.closest('a')) return;
    const card = e.target.closest('.th-lo-card');
    if (!card) return;
    if (e.target.closest('.th-lo-less')) return flip(card, false);
    if (e.target.closest('.th-lo-front')) flip(card, true);
  });

  range.min = 0;
  setFilter('f', state.f);
  fetch(`data/listino-offerte.json?t=${Date.now()}`, { cache: 'no-store' })
    .then(r => r.json())
    .then(d => {
      data = d;
      note.textContent = `* Costo annuo = prezzo materia × consumo + quota fissa. Trasporto, oneri di sistema e imposte sono uguali per tutti i fornitori e non sono inclusi: il confronto vale per la parte che cambia tra un'offerta e l'altra. Listino aggiornato al ${dataIt(d.aggiornato)} (fonte: ${d.fonte}). Prezzi e condizioni vanno sempre verificati sulla CTE.`;
      render();
    })
    .catch(() => { empty.hidden = false; empty.textContent = 'Impossibile caricare il listino. Riprova tra poco.'; });
})();
