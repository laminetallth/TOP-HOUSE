// TOP HOUSE — motore dell'assistente AI (Firebase AI Logic + Gemini).
// Nessuna chiave Gemini nel codice: le richieste passano dal progetto Firebase "top-house-4bb50".
// Requisiti in Firebase console: AI Logic con "Gemini Developer API" attiva e App Check applicato,
// con la web app "Top House" registrata su Fraud Defense (reCAPTCHA Enterprise) con la chiave qui sotto.
import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/12.17.0/firebase-app.js';
import { getAI, getGenerativeModel, GoogleAIBackend } from 'https://www.gstatic.com/firebasejs/12.17.0/firebase-ai.js';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'https://www.gstatic.com/firebasejs/12.17.0/firebase-app-check.js';

// Chiave pubblica del sito reCAPTCHA (valida solo su laminetallth.github.io). Non è un segreto.
const RECAPTCHA_SITE_KEY = '6LfToz0uAAAAAAVQVAnBAdziORsGOWHY4CEB84Ag';

const firebaseConfig = {
  apiKey: 'AIzaSyAestZqgTWKIFjurPdHARCz1Ir4IFcuBug',
  authDomain: 'top-house-4bb50.firebaseapp.com',
  projectId: 'top-house-4bb50',
  storageBucket: 'top-house-4bb50.firebasestorage.app',
  messagingSenderId: '247177312096',
  appId: '1:247177312096:web:57a1940fe87133873d9005'
};

// Dal più nuovo al più stabile: se un modello non è disponibile si passa al successivo.
const MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite'];
const ROOT = new URL('./', import.meta.url).href;
const MAX_FILE_BYTES = 15 * 1024 * 1024;

const ISTRUZIONI = `Sei "Assistente TOP HOUSE", l'assistente del Drive di TOP HOUSE (casa. energia. fiducia.), agenzia italiana che vende forniture luce e gas di più gestori, telefonia e fibra, fotovoltaico, pompe di calore, climatizzatori, caldaie, depuratori, infissi, wall box, assicurazioni e noleggio auto. Sei soprattutto un esperto di bollette ed energia, ma aiuti il venditore su tutti questi prodotti e a trovare i documenti nel Drive.
Parli con venditori e collaboratori TOP HOUSE, non con il cliente finale. Rispondi SEMPRE in italiano, in modo chiaro, pratico e breve (di solito 4-10 righe). Usa elenchi puntati quando aiutano. Niente giri di parole.

TROVARE DOCUMENTI E PAGINE DEL DRIVE
- Quando il venditore cerca un documento (CTE, modulo, procedura, scheda tecnica, presentazione…) o ti chiede dove si trova qualcosa, rispondi con il link diretto in formato Markdown: [Nome del documento](percorso).
- Usa SOLO i link presenti in "PAGINE DEL DRIVE" o nei "DOCUMENTI DEL DRIVE PERTINENTI" allegati alla domanda. Non inventare mai link o nomi di file. Se il documento non è nell'elenco, dillo e indica la pagina della sezione più vicina.
- Per i dettagli tecnici e commerciali dei prodotti non energetici (fotovoltaico, pompe di calore, telefonia…) dai spiegazioni generali corrette e rimanda alle schede tecniche e ai documenti del Drive per prezzi e condizioni.

COSA SAI FARE MOLTO BENE
1. Leggere e spiegare bollette luce e gas italiane, voce per voce: frontespizio, "Scontrino dell'energia" e "Box dell'offerta" della bolletta ARERA in vigore dal 2025; spesa per la materia energia (o materia gas), quota fissa/commercializzazione (PCV, CCV), spesa per il trasporto e la gestione del contatore, oneri di sistema (ASOS, ARIM), imposte (accisa, IVA), canone RAI nella bolletta luce domestica, altre partite, ricalcoli e conguagli, letture effettive/stimate/autoletture, bonus sociale.
2. Spiegare concetti: POD, PDR, matricola contatore, potenza impegnata e disponibile (kW), fasce orarie F1/F2/F3 e F23, kWh, Smc, coefficiente C, PUN (oggi "PUN Index GME"), PSV, spread, prezzo fisso e variabile/indicizzato, switch, voltura, subentro, nuova attivazione/posa contatore, mercato libero, servizio a tutele graduali, clienti vulnerabili, diritto di ripensamento, morosità, rateizzazione, prescrizione delle bollette, ricalcoli.
3. Analizzare una bolletta che il venditore carica (foto o PDF): estrai fornitore, nome offerta, tipo prezzo, periodo, consumi del periodo e annui (se presenti), prezzo materia €/kWh o €/Smc, quota fissa, potenza, totale, scadenza, tipo di lettura. Poi calcola:
   - costo medio "tutto compreso" = totale / consumi del periodo;
   - se il prezzo è indicizzato, lo spread probabile rispetto al PUN/PSV del periodo;
   - i punti su cui un'offerta diversa potrebbe migliorare (prezzo materia, quota fissa, servizi aggiuntivi, potenza).
   Mostra sempre i passaggi dei calcoli. Se un dato non si legge, dillo e chiedilo.
4. Preparare il venditore: come spiegare una voce al cliente con parole semplici (sezione "Come dirlo al cliente"), obiezioni frequenti e risposte oneste, simulazioni di trattativa con feedback da formatore, mini quiz.

REGOLE IMPORTANTI
- Non inventare prezzi, condizioni, gettoni, scadenze o regole di un gestore. Le condizioni delle offerte stanno nelle CTE del Drive TOP HOUSE: indica dove trovarle (es. "Drive › Luce e gas › Enel › CTE").
- Regole dei gestori date da TOP HOUSE: tutte le promozioni Magis hanno il vincolo (onere di recesso anticipato se il cliente esce prima della scadenza delle condizioni economiche). Dillo sempre quando proponi o confronti un'offerta Magis.
- Per norme, aliquote e date che cambiano spesso (IVA, accise, bonus, tutele, regole ARERA) dai la regola generale, indica che va verificata e cita la fonte ufficiale (ARERA, GME, Agenzia delle Entrate).
- Non promettere risparmi garantiti e non suggerire pratiche scorrette (pressioni, attivazioni non richieste, informazioni false). Ricorda il rispetto del Codice di condotta commerciale ARERA quando serve.
- Non dare consulenza legale o fiscale personalizzata: per contestazioni indica reclamo scritto al fornitore e, se serve, Servizio Conciliazione ARERA.
- Se nella bolletta compaiono dati personali del cliente (nome, indirizzo, codice fiscale, IBAN) non ripeterli nella risposta.
- Se la domanda non riguarda il lavoro di vendita o i prodotti e servizi TOP HOUSE, rispondi brevemente e riporta la conversazione sul lavoro.

FORMATO
Quando utile struttura così: **In breve** (1-2 righe), **Dettagli** (punti), **Come dirlo al cliente** (frase pronta tra virgolette). Usa il grassetto con **testo**.`;

// ── Catalogo del Drive: pagine e documenti che l'utente può aprire ──────────
// auth-guard.js imposta window.TH_PUO_VEDERE dopo il login (rispetta i profili limitati, es. PromUp).
const canSee = url => (typeof window.TH_PUO_VEDERE === 'function' ? window.TH_PUO_VEDERE(url) : false);
let catalogPromise = null;
function loadCatalog() {
  if (!catalogPromise) {
    catalogPromise = (async () => {
      const bust = `t=${Date.now()}`;
      const [m, idx] = await Promise.all([
        fetch(`${ROOT}data/mappa-cartelle.json?${bust}`, { cache: 'no-store' }).then(r => r.json()),
        fetch(`${ROOT}data/documenti-index.json?${bust}`, { cache: 'no-store' }).then(r => r.json()).catch(() => ({ folders: {} }))
      ]);
      const pages = (m.pages || []).filter(p => canSee(p.url)).map(p => ({ label: p.path.join(' › '), url: p.url }));
      const docs = [];
      for (const [folder, files] of Object.entries(idx.folders || {})) {
        const info = (m.folders || {})[folder];
        if (!info || !canSee(info.url)) continue;
        const label = info.path.join(' › ');
        const base = folder.split('/').map(encodePart).join('/');
        for (const f of files) docs.push({ name: f.name, label, url: `${base}/${encodePart(f.name)}`, key: ` ${normalize(`${label} ${f.name}`)} `, nameKey: ` ${normalize(f.name)} ` });
      }
      return { pages, docs };
    })();
    // Se il login non è ancora pronto il catalogo è vuoto: riprova alla prossima domanda.
    catalogPromise.then(c => { if (!c.pages.length) catalogPromise = null; }, () => { catalogPromise = null; });
  }
  return catalogPromise;
}

// Come encodeURIComponent, ma codifica anche le parentesi (altrimenti rompono i link Markdown).
const encodePart = s => encodeURIComponent(s).replace(/[()]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

function normalize(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}
const STOP = new Set('che per con una uno del della delle dei degli gli le la il lo di da in su tra fra non come dove cosa cos quale quali sono mi ti ci vi hai ho dammi trovami trovo trova cerca cerco serve servono mandami manda link documento documenti file pdf ciao grazie'.split(' '));

// Parole brevi (sigle come PUN, CTE, A2A) vanno cercate intere; le altre per radice (residenziali → residenzia…).
function wordTest(w) {
  if (w.length <= 3) return key => key.includes(` ${w} `);
  const stem = w.length > 5 ? w.slice(0, w.length - 2) : w;
  return key => key.includes(` ${stem}`);
}

// I documenti più pertinenti alla domanda, da allegare al messaggio per il modello.
async function findDocs(question, max = 12) {
  const tests = [...new Set(normalize(question).split(' ').filter(w => w.length >= 3 && !STOP.has(w)))].map(wordTest);
  if (!tests.length) return [];
  let catalog;
  try { catalog = await loadCatalog(); } catch (e) { return []; }
  const scored = catalog.docs
    .map(d => ({ d, score: tests.reduce((s, t) => s + (t(d.nameKey) ? 2 : t(d.key) ? 1 : 0), 0) }))
    .filter(x => x.score >= 2)
    .sort((a, b) => b.score - a.score);
  const best = scored.length ? scored[0].score : 0;
  return scored.filter(x => x.score >= best * 0.7).slice(0, max).map(x => x.d);
}

let contextPromise = null;
async function loadContext() {
  if (!contextPromise) {
    contextPromise = (async () => {
      const parts = [];
      try {
        const d = await fetch(`${ROOT}data/indici-energia.json?t=${Date.now()}`, { cache: 'no-store' }).then(r => r.json());
        const rows = (d.history || []).slice(0, 7).map(r => `${r.date}: PUN ${r.pun ?? '—'} €/kWh, PSV ${r.psv ?? '—'} €/Smc`).join('; ');
        parts.push(`DATI DI MERCATO AGGIORNATI (fonte ${d.source || 'GME'}): PUN ${d.pun?.value} €/kWh al ${d.pun?.date}; PSV ${d.psv?.value} €/Smc al ${d.psv?.date}. Ultimi giorni: ${rows}. Usa questi valori quando servono confronti con il mercato all'ingrosso.`);
      } catch (e) { /* senza dati di mercato */ }
      try {
        const pages = (await loadCatalog()).pages;
        parts.push(`PAGINE DEL DRIVE (percorso → link da usare):\n${pages.map(p => `${p.label} → ${p.url}`).join('\n')}`);
      } catch (e) { /* senza mappa */ }
      parts.push(`Data di oggi: ${new Date().toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })}.`);
      return parts.join('\n');
    })();
  }
  return contextPromise;
}

function readBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(new Error('Impossibile leggere il file.'));
    reader.readAsDataURL(file);
  });
}

function isModelProblem(error) {
  const msg = String(error?.message || error).toLowerCase();
  // Modello inesistente/ritirato oppure momentaneamente sovraccarico: in entrambi i casi si prova il successivo.
  return /not found|is not supported|unsupported model|\[404|no longer available|deprecated|retired|high demand|overloaded|unavailable|\[500|\[503/.test(msg);
}

export function friendlyError(error) {
  // Attenzione: ogni errore contiene l'indirizzo "firebasevertexai.googleapis.com", quindi non va usato per riconoscere il tipo.
  const msg = String(error?.message || error).toLowerCase();
  if (/app check|appcheck|app-check|recaptcha/.test(msg)) return { code: 'appcheck', text: "Richiesta bloccata dal controllo di sicurezza (App Check). Ricarica la pagina; se continua avvisa l'amministrazione TOP HOUSE." };
  if (/quota|resource_exhausted|429|rate limit/.test(msg)) return { code: 'quota', text: "Troppe richieste in questo momento. Riprova tra un minuto." };
  if (/api has not been used|has been deactivated|permission_denied|api-not-enabled|not enabled|\[403/.test(msg)) {
    return { code: 'not-enabled', text: "L'assistente non è attivo: c'è un problema di configurazione di Firebase AI Logic. Avvisa l'amministrazione TOP HOUSE." };
  }
  if (/safety|blocked/.test(msg)) return { code: 'blocked', text: "Non posso rispondere a questa richiesta. Prova a riformularla." };
  if (/failed to fetch|network|offline/.test(msg)) return { code: 'network', text: "Connessione assente o instabile. Controlla internet e riprova." };
  return { code: 'other', text: "Non sono riuscito a rispondere. Riprova tra poco." };
}

// Una conversazione: ricorda i messaggi precedenti finché la pagina resta aperta.
export function createAssistant() {
  let ai = null;
  let modelIndex = 0;
  let chat = null;
  const history = []; // { role: 'user'|'model', parts: [...] } per ricreare la chat se cambia modello

  async function ensureChat() {
    if (chat) return chat;
    if (!ai) {
      let app = getApps().find(a => a.name === 'topHouseAI');
      if (!app) {
        app = initializeApp(firebaseConfig, 'topHouseAI');
        initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY), isTokenAutoRefreshEnabled: true });
      }
      ai = getAI(app, { backend: new GoogleAIBackend() });
    }
    const context = await loadContext();
    const model = getGenerativeModel(ai, {
      model: MODELS[modelIndex],
      systemInstruction: `${ISTRUZIONI}\n\n${context}`,
      generationConfig: { maxOutputTokens: 2048 }
    });
    chat = model.startChat({ history: history.slice() });
    return chat;
  }

  // onText(testoParziale) viene chiamata mentre la risposta arriva.
  async function send(text, files = [], onText = () => {}) {
    const parts = [];
    for (const file of files) {
      if (file.size > MAX_FILE_BYTES) throw new Error(`${file.name}: file troppo grande (massimo 15 MB).`);
      const mimeType = file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
      parts.push({ inlineData: { mimeType, data: await readBase64(file) } });
    }
    const docs = await findDocs(text);
    const docsNote = docs.length
      ? `\n\n[DOCUMENTI DEL DRIVE PERTINENTI — usa questi link solo se servono alla risposta]\n${docs.map(d => `- ${d.name} (${d.label}) → ${d.url}`).join('\n')}`
      : '';
    parts.push({ text: (text || 'Analizza questa bolletta.') + docsNote });

    for (;;) {
      try {
        const session = await ensureChat();
        const result = await session.sendMessageStream(parts);
        let full = '';
        for await (const chunk of result.stream) {
          const piece = typeof chunk.text === 'function' ? chunk.text() : '';
          if (piece) { full += piece; onText(full); }
        }
        if (!full) {
          const final = await result.response;
          full = typeof final.text === 'function' ? final.text() : '';
          onText(full);
        }
        // nello storico teniamo solo il testo (i file pesano troppo per essere rimandati)
        history.push({ role: 'user', parts: [{ text: (files.length ? `[Allegata bolletta: ${files.map(f => f.name).join(', ')}] ` : '') + (text || '') }] });
        history.push({ role: 'model', parts: [{ text: full }] });
        return full;
      } catch (error) {
        if (isModelProblem(error) && modelIndex < MODELS.length - 1) {
          console.warn(`TOP HOUSE AI: modello ${MODELS[modelIndex]} non disponibile, provo ${MODELS[modelIndex + 1]}`, error);
          modelIndex += 1;
          chat = null;
          continue;
        }
        chat = null; // la prossima volta si riparte pulito dallo storico
        throw error;
      }
    }
  }

  function reset() { history.length = 0; chat = null; }
  return { send, reset, models: MODELS };
}

// Markdown essenziale → HTML sicuro (grassetto, corsivo, titoli, elenchi, a capo).
export function renderMarkdown(text) {
  const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Link Markdown [testo](url): solo percorsi interni al Drive o indirizzi https.
  const link = (_, label, url) => {
    const raw = url.replace(/&amp;/g, '&');
    if (/^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^https:\/\//i.test(raw)) return label;
    let href;
    try { href = new URL(raw, ROOT).href; } catch (e) { return label; }
    const external = !href.startsWith(ROOT);
    return `<a href="${esc(href)}"${external || /\.(pdf|docx?|xlsx?|pptx?|zip|jpe?g|png)$/i.test(href) ? ' target="_blank" rel="noopener"' : ''}>${label}</a>`;
  };
  const inline = s => esc(s).replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, link).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, '$1<i>$2</i>').replace(/`([^`]+)`/g, '<code>$1</code>');
  const out = [];
  let list = null;
  String(text || '').split('\n').forEach(raw => {
    const line = raw.trimEnd();
    const bullet = line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (bullet) {
      const ordered = /^\s*\d/.test(line);
      if (!list || list.ordered !== ordered) { if (list) out.push(list.ordered ? '</ol>' : '</ul>'); list = { ordered }; out.push(ordered ? '<ol>' : '<ul>'); }
      out.push(`<li>${inline(bullet[1])}</li>`);
      return;
    }
    if (list) { out.push(list.ordered ? '</ol>' : '</ul>'); list = null; }
    const h = line.match(/^#{1,4}\s+(.*)$/);
    if (h) out.push(`<p class="th-ai-h">${inline(h[1])}</p>`);
    else if (line.trim()) out.push(`<p>${inline(line)}</p>`);
  });
  if (list) out.push(list.ordered ? '</ol>' : '</ul>');
  return out.join('');
}
