// node accuracy/run.js → results/accuracy.jsonl, then node accuracy/report.js
// Uses published papers as drafts: real citations should be supported, swapped ones flagged.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import "../lib/env.js";
import { pdfText } from "../lib/text.js";
import { extract } from "../lib/extract.js";
import { getPaper } from "../lib/fetch.js";
import { judgeReference } from "../lib/judge.js";

const PAPERS = ["2611.09802", "2612.11906", "2612.16400"];
const PER_KIND = 15;
const at = p => new URL(`../${p}`, import.meta.url).pathname;
const cacheDir = at("cache");
mkdirSync(cacheDir, { recursive: true });
mkdirSync(at("results"), { recursive: true });
const out = at("results/accuracy.jsonl");
const done = new Set(existsSync(out) ? readFileSync(out, "utf8").trim().split("\n").filter(Boolean).map(l => JSON.parse(l).paper) : []);

let seed = 20261223;
const random = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = (list, n) => { const l = [...list], o = []; while (l.length && o.length < n) o.push(l.splice(Math.floor(random() * l.length), 1)[0]); return o; };

for (const id of PAPERS) {
  if (done.has(id)) { console.log(`${id}: already done`); continue; }
  const pdf = `${cacheDir}/accuracy-${id}.pdf`;
  if (!existsSync(pdf)) writeFileSync(pdf, Buffer.from(await (await fetch(`https://arxiv.org/pdf/${id}`, { headers: { "User-Agent": "citecheck/0.1" } })).arrayBuffer()));
  const exFile = `${cacheDir}/accuracy-${id}.extract.json`;
  const ex = existsSync(exFile) ? JSON.parse(readFileSync(exFile, "utf8")) : await extract(pdfText(pdf));
  writeFileSync(exFile, JSON.stringify(ex));
  console.log(`${id}: ${ex.citations.length} citing sentences, ${ex.references.length} references`);

  const texts = new Map();
  for (const ref of ex.references.filter(r => ex.citations.some(c => c.refs.includes(r.id)))) {
    const p = await getPaper(ref, { cacheDir });
    if (["full text", "abstract"].includes(p.source)) texts.set(ref.id, p);
  }
  const usable = ex.citations.filter(c => c.refs.some(r => texts.has(r)));
  const realCites = pick(usable, PER_KIND);
  const real = realCites.map(c => ({ kind: "real", c, ref: pick(c.refs.filter(r => texts.has(r)), 1)[0] }));
  const swapped = pick(usable.filter(c => !realCites.includes(c)), PER_KIND).map(c => ({
    kind: "swapped", c, ref: pick([...texts.keys()].filter(r => !c.refs.includes(r)), 1)[0],
  })).filter(x => x.ref);

  // Judge per cited paper, real and swapped mixed, exactly as a normal check would.
  const byRef = new Map();
  for (const x of [...real, ...swapped]) byRef.set(x.ref, [...(byRef.get(x.ref) ?? []), x]);
  const rows = [];
  let usd = 0;
  for (const [ref, list] of byRef) {
    const items = list.map((x, i) => ({ n: i, sentence: x.c.sentence, claim: x.c.claim }));
    try {
      const { results, usage } = await judgeReference(texts.get(ref), items);
      usd += usage.usd;
      for (const r of results) {
        const x = list[r.n];
        rows.push({ kind: x.kind, ref, source: texts.get(ref).source, sentence: x.c.sentence, citedAs: x.c.refs, verdict: r.verdict,
          saidWithBadQuote: /\(Said "/.test(r.reason), quote: r.quote, quoteOk: r.quoteOk, reason: r.reason });
      }
    } catch (e) { console.log(`  [${ref}] failed: ${e.message}`); }
  }
  appendFileSync(out, JSON.stringify({ paper: id, usd: usd + (ex.usage?.usd ?? 0), rows }) + "\n");
  const t = k => rows.filter(r => r.kind === k);
  console.log(`  real ${t("real").length}, swapped ${t("swapped").length}, $${usd.toFixed(2)}`);
}
