// Finds each cited paper and gets its text: a PDF you added, else a free full text (arXiv first),
// else just the abstract. Downloads are kept in cache/ so a second check is quick.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pdfText } from "./text.js";

const UA = "citecheck/0.1 (citation check)";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const titleKey = t => String(t).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
const titleWords = t => new Set(String(t).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);

export function sameTitle(a, b) {
  const ka = titleKey(a), kb = titleKey(b);
  if (!ka || !kb) return false;
  if (ka === kb) return true;
  if (Math.min(ka.length, kb.length) >= 25 && (ka.startsWith(kb) || kb.startsWith(ka))) return true; // "Title: subtitle"
  const wa = titleWords(a), wb = titleWords(b);
  if (Math.min(wa.size, wb.size) < 4) return false;
  const both = [...wa].filter(w => wb.has(w)).length;
  return both / (wa.size + wb.size - both) >= 0.8;
}

let networkTrouble = 0; // counted so a report can say "some downloads failed, try again"
export const troubleSince = () => networkTrouble;

async function get(url, { tries = 4, timeout = 60_000 } = {}) {
  for (let i = 0; i < tries; i++) {
    const r = await fetch(url, { headers: { "User-Agent": UA }, redirect: "follow", signal: AbortSignal.timeout(timeout) }).catch(() => ({ ok: false, status: 0 }));
    if (r.ok) return r;
    if (r.status === 429 || r.status >= 500 || r.status === 0) { await sleep(4000 * 2 ** i); continue; }
    return { failed: false, status: r.status }; // a real answer, such as 404: not worth retrying
  }
  networkTrouble++;
  return { failed: true };
}
const okBody = r => r && r.ok;

// arXiv asks for one request at a time, a few seconds apart.
let arxivTurn = Promise.resolve();
const politely = (url, fn) => {
  if (!/arxiv\.org/.test(url)) return fn();
  const mine = arxivTurn.then(fn);
  arxivTurn = mine.catch(() => {}).then(() => sleep(3500));
  return mine;
};

const openAlexKey = () => process.env.OPENALEX_KEY ? `api_key=${encodeURIComponent(process.env.OPENALEX_KEY)}&` : "";
const SELECT = "select=id,title,doi,ids,publication_year,abstract_inverted_index,locations,primary_location";

function abstractOf(index) {
  if (!index) return "";
  const w = [];
  for (const [word, places] of Object.entries(index)) for (const i of places) w[i] = word;
  return w.join(" ").replace(/\s+/g, " ").trim();
}

export async function findWork(ref) {
  if (ref.doi) {
    const r = await get(`https://api.openalex.org/works/doi:${encodeURIComponent(ref.doi)}?${openAlexKey()}${SELECT}`);
    if (okBody(r)) return r.json();
    if (r.failed) throw new Error("OpenAlex didn't answer");
  }
  const q = ref.title.replace(/[^\p{L}\p{N}\s-]/gu, " ").replace(/\s+/g, " ").trim();
  const r = await get(`https://api.openalex.org/works?${openAlexKey()}${SELECT}&per-page=8&search=${encodeURIComponent(q)}`);
  if (r.failed) throw new Error("OpenAlex didn't answer");
  if (!okBody(r)) return null;
  const list = (await r.json()).results ?? [];
  return list.find(w => sameTitle(w.title, ref.title) && (!ref.year || !w.publication_year || Math.abs(w.publication_year - Number(ref.year)) <= 2))
    ?? list.find(w => sameTitle(w.title, ref.title)) ?? null;
}

async function arxivByTitle(title) {
  const words = title.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(w => w.length > 2).slice(0, 12);
  const url = `https://export.arxiv.org/api/query?search_query=${words.map(w => `ti:${encodeURIComponent(w)}`).join("+AND+")}&max_results=5`;
  const r = await politely(url, () => get(url));
  if (r.failed) throw new Error("arXiv didn't answer");
  if (!okBody(r)) return null;
  const xml = await r.text();
  for (const [, e] of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const t = (e.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "").replace(/\s+/g, " ");
    if (sameTitle(t, title)) return e.match(/<id>https?:\/\/arxiv\.org\/abs\/([^<]+?)(v\d+)?<\/id>/)?.[1] ?? null;
  }
  return null;
}

async function pdfFrom(url, cacheDir) {
  const file = path.join(cacheDir, createHash("sha256").update(url).digest("hex").slice(0, 20));
  if (existsSync(`${file}.txt`)) return { text: readFileSync(`${file}.txt`, "utf8") };
  if (existsSync(`${file}.notpdf`)) return { text: null };
  const r = await politely(url, () => get(url, { tries: 3 }));
  if (r.failed) return { text: null, failed: true }; // not remembered: next time it is tried again
  const buf = okBody(r) ? Buffer.from(await r.arrayBuffer()) : null;
  if (!buf || buf.subarray(0, 5).toString() !== "%PDF-" || buf.length > 40e6) { writeFileSync(`${file}.notpdf`, ""); return { text: null }; }
  writeFileSync(`${file}.pdf`, buf);
  let text = "";
  try { text = pdfText(`${file}.pdf`); } catch {}
  if (text.length < 2000) { writeFileSync(`${file}.notpdf`, ""); return { text: null }; } // a scan or a cover page
  writeFileSync(`${file}.txt`, text);
  return { text };
}

const safeName = id => String(id).replace(/[^\p{L}\p{N}._ -]+/gu, "_");

// Returns { source: "your PDF" | "full text" | "abstract" | "not found" | "not a paper", title, url, text, note }
export async function getPaper(ref, { papersDir, cacheDir }) {
  mkdirSync(cacheDir, { recursive: true });
  const mine = papersDir && path.join(papersDir, `${safeName(ref.id)}.pdf`);
  if (mine && existsSync(mine)) return { source: "your PDF", title: ref.title, url: null, text: pdfText(mine) };
  if (ref.kind && ref.kind !== "paper") return { source: "not a paper", title: ref.title, url: ref.url ?? null, text: "", note: `It's ${ref.kind === "software" ? "software or a code repository" : `a ${ref.kind}`}, so there's no paper to check.` };

  const trouble = [];
  let work = null;
  try { work = await findWork(ref); } catch (e) { trouble.push(e.message); }
  let arxiv = ref.arxiv ?? work?.ids?.arxiv?.replace(/^https?:\/\/arxiv\.org\/abs\//, "").replace(/v\d+$/, "") ?? null;
  if (!arxiv) try { arxiv = await arxivByTitle(ref.title); } catch (e) { trouble.push(e.message); }
  const urls = [
    ...(arxiv ? [`https://arxiv.org/pdf/${arxiv}`] : []),
    ...(work?.locations ?? []).map(l => l.pdf_url).filter(Boolean),
  ];
  for (const url of [...new Set(urls)].slice(0, 4)) {
    const { text, failed } = await pdfFrom(url, cacheDir);
    if (failed) trouble.push(`Couldn't download ${new URL(url).host}`);
    if (text) return { source: "full text", title: work?.title ?? ref.title, url: arxiv ? `https://arxiv.org/abs/${arxiv}` : (work?.doi ?? url), text };
  }
  const note = trouble.length ? `${[...new Set(trouble)].join("; ")}. Run the check again later.` : null;
  const abstract = abstractOf(work?.abstract_inverted_index);
  if (abstract) return { source: "abstract", title: work.title, url: work.doi ?? work.id, text: abstract, note };
  return { source: "not found", title: ref.title, url: null, text: "", note: note ?? "Couldn't find a free copy. Add its PDF to check it." };
}
