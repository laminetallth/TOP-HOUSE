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

const LETTORI = { bwc };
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
