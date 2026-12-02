// TOP HOUSE — Listino offerte luce e gas (dati in data/listino-offerte.json).
(function () {
  // Consumi annui di riferimento proposti quando si cambia filtro (il venditore li può cambiare).
  const CONSUMO_TIPICO = { 'luce-residenziale': 2700, 'gas-residenziale': 1400, 'luce-business': 10000, 'gas-business': 5000 };
  const UNITA = { luce: 'kWh', gas: 'Smc' };

  const state = { f: 'luce', c: 'residenziale', scadute: false, consumo: CONSUMO_TIPICO['luce-residenziale'] };
  let data = null;

  const tbody = document.querySelector('.th-lo-table tbody');
  const input = document.querySelector('.th-lo-cons input');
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
    if (n === 0) return `<span class="th-lo-badge is-warn">Scade oggi</span>`;
    if (n <= 7) return `<span class="th-lo-badge is-warn">${dataIt(iso)} · ${n === 1 ? 'domani' : `tra ${n} giorni`}</span>`;
    return `<span class="th-lo-badge">${dataIt(iso)}</span>`;
  }

  function render() {
    const u = UNITA[state.f];
    unit.textContent = u;
    const all = data.offerte.filter(o => o.fornitura === state.f && o.cliente === state.c);
    const expired = all.filter(o => daysLeft(o.scadenza) < 0);
    const rows = (state.scadute ? all : all.filter(o => daysLeft(o.scadenza) >= 0))
      .map(o => ({ o, costo: o.prezzo * (state.consumo || 0) + o.ccv_anno }))
      .sort((a, b) => a.costo - b.costo);

    toggleN.textContent = expired.length ? `(${expired.length})` : '';
    toggle.parentElement.hidden = !expired.length;

    const best = rows.find(r => daysLeft(r.o.scadenza) >= 0);
    tbody.innerHTML = rows.map(({ o, costo }) => {
      const link = o.cte || o.pagina;
      const isBest = best && o === best.o && state.consumo > 0;
      const diff = best && !isBest && state.consumo > 0 && daysLeft(o.scadenza) >= 0 ? `<small>+${euro(costo - best.costo, 0)} €</small>` : '';
      return `<tr class="${daysLeft(o.scadenza) < 0 ? 'is-expired' : ''}${isBest ? ' is-best' : ''}">
        <td><b>${esc(o.gestore)}</b> · ${esc(o.offerta)}${isBest ? ' <span class="th-lo-badge is-best">Più conveniente</span>' : ''}
          ${o.condizioni ? `<br><small>${esc(o.condizioni)}</small>` : ''}
          ${link ? `<br><a href="${href(link)}"${o.cte ? ' target="_blank" rel="noopener"' : ''}><i class="fa-solid fa-file-pdf" aria-hidden="true"></i> ${o.cte ? 'Apri la CTE' : 'CTE del gestore'}</a>` : ''}</td>
        <td data-l="Prezzo materia"><b>${euro(o.prezzo, 4)}</b> <small>€/${u}</small></td>
        <td data-l="Quota fissa">${euro(o.ccv_anno / 12)} <small>€/mese</small><br><small>${euro(o.ccv_anno, 0)} €/anno</small></td>
        <td data-l="Durata">${durata(o.durata_mesi)}</td>
        <td data-l="Scadenza">${badge(o.scadenza)}</td>
        <td data-l="Costo annuo">${state.consumo > 0 ? `<b>${euro(costo, 0)} €</b>${diff ? `<br>${diff}` : ''}` : '—'}</td>
      </tr>`;
    }).join('');

    empty.hidden = rows.length > 0;
    empty.textContent = all.length
      ? 'Tutte le offerte di questa categoria sono scadute: il listino va aggiornato. Puoi comunque vederle con "Mostra anche le offerte scadute".'
      : 'Nessuna offerta in listino per questa categoria.';
  }

  function setFilter(kind, value) {
    state[kind] = value;
    document.querySelectorAll(`[data-${kind}]`).forEach(b => b.classList.toggle('is-on', b.dataset[kind] === value));
    state.consumo = CONSUMO_TIPICO[`${state.f}-${state.c}`];
    input.value = state.consumo;
    render();
  }

  document.querySelectorAll('[data-f]').forEach(b => b.addEventListener('click', () => setFilter('f', b.dataset.f)));
  document.querySelectorAll('[data-c]').forEach(b => b.addEventListener('click', () => setFilter('c', b.dataset.c)));
  input.addEventListener('input', () => { state.consumo = Math.max(0, Number(input.value) || 0); if (data) render(); });
  toggle.addEventListener('change', () => { state.scadute = toggle.checked; render(); });

  input.value = state.consumo;
  fetch(`data/listino-offerte.json?t=${Date.now()}`, { cache: 'no-store' })
    .then(r => r.json())
    .then(d => {
      data = d;
      note.textContent = `* Costo annuo = prezzo materia × consumo + quota fissa. Trasporto, oneri di sistema e imposte sono uguali per tutti i fornitori e non sono inclusi: il confronto vale per la parte che cambia tra un'offerta e l'altra. Listino aggiornato al ${dataIt(d.aggiornato)} (fonte: ${d.fonte}). Prezzi e condizioni vanno sempre verificati sulla CTE.`;
      render();
    })
    .catch(() => { empty.hidden = false; empty.textContent = 'Impossibile caricare il listino. Riprova tra poco.'; });
})();
