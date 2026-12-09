// Scarica tutta la documentazione dei partner (CTE, moduli, vademecum) in cte-in-arrivo/<partner>/...
// Gira su GitHub (workflow "Scarica documenti partner"); i file finiscono nel ramo cte-in-arrivo,
// da cui vengono confrontati con il Drive e copiati nelle cartelle dei gestori.
import fs from "node:fs";
import path from "node:path";
import { apriBrowser, login, segreto, fotoErrore, riepilogo } from "./comune.mjs";

const USCITA = path.resolve(process.env.USCITA || "../../cte-in-arrivo");
const PARTNERS = (process.env.PARTNER || "bwc").split(",").map((s) => s.trim()).filter(Boolean);

function salva(partner, rel, b64) {
    const dest = path.join(USCITA, partner, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, Buffer.from(b64, "base64"));
    return dest;
}

// ---------- BWC (bwccrm.it, Documentazione: categoria > segmento > brand > cartelle) ----------
async function bwc() {
    const { browser, context } = await apriBrowser();
    const page = await context.newPage();
    const elenco = [];
    try {
        await login(page, { url: "https://bwccrm.it/", utente: segreto("BWC_USER"), password: segreto("BWC_PASSWORD") });
        const visita = async (percorso) => {
            await page.goto("https://bwccrm.it/documenti.php", { waitUntil: "networkidle", timeout: 60000 });
            const r = await page.evaluate(async (percorso) => {
                const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
                for (const s of percorso) {
                    const el = [...document.querySelectorAll("a,button")].filter((e) => e.offsetParent).reverse()
                        .find((e) => e.innerText.trim() === s && !(e.getAttribute("href") || "").startsWith("download"));
                    if (!el) return { errore: "MANCA " + s };
                    el.click();
                    await sleep(1800);
                }
                const t = document.body.innerText;
                const m = t.match(/Cartelle in[^\n]*\n([\s\S]*?)\nDocumenti in/);
                const cartelle = m && !/Nessuna cartella/.test(m[1]) ? m[1].split("\n").map((x) => x.trim()).filter(Boolean) : [];
                const docs = [];
                for (const a of [...document.querySelectorAll("a")].filter((a) => (a.getAttribute("href") || "").startsWith("download.php") && a.offsetParent)) {
                    const res = await fetch(a.href, { credentials: "include" });
                    const cd = res.headers.get("content-disposition") || "";
                    const nome = ((cd.match(/filename\*?=(?:UTF-8'')?"?([^";]+)/i) || [])[1] || a.innerText.trim() + ".pdf");
                    const u8 = new Uint8Array(await res.arrayBuffer());
                    let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
                    docs.push({ nome: decodeURIComponent(nome), b64: btoa(s), byte: u8.length });
                }
                return { cartelle, docs };
            }, percorso);
            if (r.errore) throw new Error(`BWC ${percorso.join("/")}: ${r.errore}`);
            const rel = percorso.slice(1).join("/"); // senza ENERGIA
            for (const d of r.docs) { salva("bwc", path.join(rel, d.nome), d.b64); elenco.push(`${rel}/${d.nome} | ${d.byte}`); }
            for (const c of r.cartelle) await visita([...percorso, c]);
        };
        for (const seg of ["Consumer", "Business"]) await visita(["ENERGIA", seg, "ENI"]);
    } catch (e) { await fotoErrore(page, "bwc-documenti"); throw e; }
    finally { await browser.close(); }
    return elenco;
}


// ---------- GW Drive (gwdrive.it): file indicati in GW_FILE = [{"dir":4830,"cerca":"V36"}] ----------
async function gwdrive() {
    const { browser, context } = await apriBrowser();
    const page = await context.newPage();
    const elenco = [];
    try {
        await login(page, { url: "https://gwdrive.it/login", utente: process.env.GWDRIVE_USER || segreto("GREENWORLD_USER"), password: process.env.GWDRIVE_PASSWORD || segreto("GREENWORLD_PASSWORD") });
        console.log("GW Drive dopo il login:", page.url(), (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").slice(0, 300));
        await page.goto("https://gwdrive.it/commercial/files", { waitUntil: "domcontentloaded", timeout: 60000 });
        if (!/Categorie|I Miei File/i.test(await page.content())) { await fotoErrore(page, "gwdrive-login"); throw new Error("LOGIN_GWDRIVE: accesso non riuscito"); }
        // Elenco completo (GW_FILE = "elenco"): visita tutte le cartelle e annota i file con la data
        if ((process.env.GW_FILE || "").trim() === "elenco") {
            const visti = new Set(), coda = [];
            const leggi = async () => page.evaluate(() => ({
                dirs: [...document.querySelectorAll("a[href*='/commercial/directory/']")].map((a) => ({ id: (a.href.match(/directory\/(\d+)/) || [])[1], n: a.innerText.trim().replace(/\s+/g, " ").slice(0, 80) })).filter((d) => d.id),
                files: [...document.querySelectorAll(".file-item")].map((f) => f.innerText.trim().replace(/\s+/g, " ").slice(0, 200)),
                titolo: (document.querySelector("h1,h2,h3,.breadcrumb") || {}).innerText || "",
            }));
            const r0 = await leggi();
            for (const d of r0.dirs) if (!visti.has(d.id)) { visti.add(d.id); coda.push(d); }
            const righe = [];
            while (coda.length && visti.size < 600) {
                const d = coda.shift();
                await page.goto(`https://gwdrive.it/commercial/directory/${d.id}`, { waitUntil: "domcontentloaded", timeout: 60000 });
                await page.waitForTimeout(800);
                const r = await leggi();
                righe.push(`## ${d.id} ${d.n} | ${r.titolo.replace(/\s+/g, " ").slice(0, 120)}`);
                for (const f of r.files) righe.push(`   ${f}`);
                for (const x of r.dirs) if (!visti.has(x.id)) { visti.add(x.id); coda.push(x); }
            }
            fs.mkdirSync(path.join(USCITA, "gwdrive"), { recursive: true });
            fs.writeFileSync(path.join(USCITA, "gwdrive", "elenco-gw.txt"), righe.join("\n") + "\n");
            elenco.push(`elenco-gw.txt, ${visti.size} cartelle`);
            return elenco;
        }
        const lista = JSON.parse(process.env.GW_FILE || "[]");
        for (const { dir, cerca } of lista) {
            await page.goto(`https://gwdrive.it/commercial/directory/${dir}`, { waitUntil: "domcontentloaded", timeout: 60000 });
            const items = page.locator(".file-item").filter({ hasText: cerca });
            const n = await items.count();
            for (let i = 0; i < n; i++) {
                const it = items.nth(i);
                const nome = (await it.locator(".file-name-text").first().innerText()).trim().split("\n")[0].trim();
                try {
                    const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), it.locator("button:has(i.fa-download)").first().click()]);
                    const dest = path.join(USCITA, "gwdrive", String(dir), dl.suggestedFilename() || nome);
                    fs.mkdirSync(path.dirname(dest), { recursive: true });
                    await dl.saveAs(dest);
                    elenco.push(`${dir}/${path.basename(dest)} | ${fs.statSync(dest).size}`);
                } catch (e) { elenco.push(`${dir}/${nome} | ERRORE ${e.message.slice(0, 80)}`); }
            }
        }
    } finally { await browser.close(); }
    return elenco;
}

// ---------- PromUp: testo della bacheca + allegati dei post (per ora salva la pagina per l'analisi) ----------
async function promup() {
    const { browser, context } = await apriBrowser();
    const page = await context.newPage();
    const elenco = [];
    try {
        await login(page, { url: "https://promup.sharework.it/", utente: segreto("PROMUP_USER"), password: segreto("PROMUP_PASSWORD") });
        await page.goto("https://promup.sharework.it/web/agenzia-index.php", { waitUntil: "networkidle", timeout: 60000 }).catch(() => {});
        const testo = await page.evaluate(() => document.body.innerText);
        const link = await page.evaluate(() => [...document.querySelectorAll("a")].map((a) => ({ t: (a.closest("tr,li,.card,.post,.panel,article") || a).innerText.replace(/\s+/g, " ").slice(0, 160), testo: a.innerText.trim().slice(0, 80), href: a.href })).filter((x) => /\.(pdf|zip|xlsx?|docx?)(\?|$)|download|allegat|file/i.test(x.href)));
        fs.mkdirSync(path.join(USCITA, "promup"), { recursive: true });
        fs.writeFileSync(path.join(USCITA, "promup", "bacheca.txt"), testo);
        fs.writeFileSync(path.join(USCITA, "promup", "link.json"), JSON.stringify(link.map((l) => ({ ...l, href: l.href.replace(/[?&](token|sid|session)[^&]*/gi, "") })), null, 1));
        elenco.push(`bacheca.txt, ${link.length} link`);
        // Allegati dei post indicati in PROMUP_POST (parte del titolo, separati da "|")
        const cerca = (process.env.PROMUP_POST || "").split("|").map((s) => s.trim()).filter(Boolean);
        const leggiLink = () => page.evaluate(() => [...document.querySelectorAll("a")].map((a) => ({ testo: a.innerText.trim(), href: a.href, blocco: (a.parentElement && a.parentElement.parentElement ? a.parentElement.parentElement.innerText : "").replace(/\s+/g, " ").slice(0, 200) })));
        const tutti = await leggiLink();
        // Elenco completo degli allegati (docs.php): tutti i post, non solo gli ultimi 3 della home
        await page.goto("https://promup.sharework.it/web/docs.php", { waitUntil: "networkidle", timeout: 60000 }).catch(() => {});
        fs.writeFileSync(path.join(USCITA, "promup", "allegati.txt"), await page.evaluate(() => document.body.innerText));
        for (const l of await leggiLink()) if (!tutti.some((t) => t.href === l.href)) tutti.push(l);
        fs.writeFileSync(path.join(USCITA, "promup", "tutti-link.json"), JSON.stringify(tutti.map((l) => ({ ...l, href: l.href.split("?")[0] + (l.href.includes("?") ? "?…" : "") })), null, 1));
        for (const c of cerca) {
            // Link diretto a un allegato (es. "Titolo=>https://promup.sharework.it/web/upload/docs/123.zip")
            const diretto = c.match(/^(.*?)=>(https:\/\/promup\.sharework\.it\/\S+)$/);
            if (diretto) {
                const r = await page.request.get(diretto[2], { timeout: 120000 });
                const cart = path.join(USCITA, "promup", diretto[1].replace(/[^\w .-]+/g, "_"));
                fs.mkdirSync(cart, { recursive: true });
                const b = await r.body();
                const nome = decodeURIComponent(diretto[2].split("?")[0].split("/").pop());
                if (r.ok()) { fs.writeFileSync(path.join(cart, nome), b); elenco.push(`${diretto[1]}/${nome} | ${b.length}`); }
                else elenco.push(`${diretto[1]}: HTTP ${r.status()}`);
                continue;
            }
            const l = tutti.find((x) => /VEDI TUTTO/i.test(x.testo) && x.blocco.toUpperCase().includes(c.toUpperCase()));
            if (!l) { elenco.push(`post non trovato: ${c}`); continue; }
            await page.goto(l.href, { waitUntil: "networkidle", timeout: 60000 }).catch(() => {});
            const cart = path.join(USCITA, "promup", c.replace(/[^\w .-]+/g, "_"));
            fs.mkdirSync(cart, { recursive: true });
            fs.writeFileSync(path.join(cart, "_pagina.txt"), await page.evaluate(() => document.body.innerText));
            const files = await page.evaluate(() => [...document.querySelectorAll("a")].map((a) => ({ t: a.innerText.trim(), h: a.href })).filter((x) => /\.(pdf|zip|xlsx?|docx?|pptx?)(\?|$)|download|scarica|allegat|getfile|file\.php/i.test(x.h + " " + x.t)));
            for (const f of files) {
                try {
                    const r = await page.request.get(f.h, { timeout: 120000 });
                    if (!r.ok()) { elenco.push(`${c}: ${f.t} HTTP ${r.status()}`); continue; }
                    const cd = r.headers()["content-disposition"] || "";
                    let nome = (cd.match(/filename\*?=(?:UTF-8'')?"?([^";]+)/i) || [])[1] || decodeURIComponent(f.h.split("?")[0].split("/").pop()) || f.t;
                    nome = decodeURIComponent(nome).replace(/[\\/:*?"<>|]+/g, "_");
                    const b = await r.body();
                    if (/text\/html/.test(r.headers()["content-type"] || "")) continue;
                    fs.writeFileSync(path.join(cart, nome), b);
                    elenco.push(`${c}/${nome} | ${b.length}`);
                } catch (e) { elenco.push(`${c}: ${f.t} ERRORE ${e.message.slice(0, 60)}`); }
            }
        }
    } catch (e) { await fotoErrore(page, "promup-bacheca"); throw e; }
    finally { await browser.close(); }
    return elenco;
}

// ---------- Google Drive condiviso (es. cartella Sales di EKO): GDRIVE_FILE = [{"id":"...","n":"nome.pdf"}] ----------
async function gdrive() {
    const elenco = [];
    for (const { id, n } of JSON.parse(process.env.GDRIVE_FILE || "[]")) {
        const r = await fetch(`https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`);
        const b = Buffer.from(await r.arrayBuffer());
        if (!r.ok || /text\/html/.test(r.headers.get("content-type") || "")) { elenco.push(`${n} | ERRORE HTTP ${r.status} ${r.headers.get("content-type")}`); continue; }
        const dest = path.join(USCITA, "gdrive", n);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, b);
        elenco.push(`${n} | ${b.length}`);
    }
    return elenco;
}

const LETTORI = { bwc, gwdrive, promup, gdrive };
const tutti = [];
for (const p of PARTNERS) {
    if (!LETTORI[p]) { riepilogo(`Partner sconosciuto: ${p}`); continue; }
    const el = await LETTORI[p]();
    riepilogo(`### ${p}: ${el.length} file`);
    el.forEach((x) => riepilogo(`- ${x}`));
    tutti.push(...el.map((x) => `${p}/${x}`));
}
fs.mkdirSync(USCITA, { recursive: true });
fs.writeFileSync(path.join(USCITA, "elenco.txt"), tutti.join("\n") + "\n");
