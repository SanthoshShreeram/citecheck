// The whole check: read the draft, list citations, get each cited paper, judge each citation.
import { extract } from "./extract.js";
import { getPaper } from "./fetch.js";
import { judgeReference } from "./judge.js";

const sum = list => ({ usd: list.reduce((s, u) => s + (u?.usd ?? 0), 0), seconds: list.reduce((s, u) => s + (u?.seconds ?? 0), 0) });

export async function judgeAll({ references, citations }, { papersDir, cacheDir, model = "sonnet", jobs = 3, log = () => {} } = {}) {
  const usage = [];
  const papers = new Map();
  const verdicts = new Map(); // `${n}|${refId}` -> result
  const cited = references.filter(r => citations.some(c => c.refs.includes(r.id)));
  const queue = [...cited];
  let done = 0;
  await Promise.all(Array.from({ length: jobs }, async () => {
    while (queue.length) {
      const ref = queue.shift();
      const paper = await getPaper(ref, { papersDir, cacheDir });
      papers.set(ref.id, { source: paper.source, title: paper.title, url: paper.url, note: paper.note ?? null });
      const cites = citations.filter(c => c.refs.includes(ref.id));
      if (paper.source === "not a paper") {
        for (const c of cites) verdicts.set(`${c.n}|${ref.id}`, { verdict: "not checked", reason: paper.note, quote: "", quoteOk: false });
      } else if (paper.source === "not found") {
        for (const c of cites) verdicts.set(`${c.n}|${ref.id}`, { verdict: "can't tell", reason: paper.note, quote: "", quoteOk: false });
      } else {
        try {
          const { results, usage: u } = await judgeReference(paper, cites, { model });
          usage.push(u);
          for (const r of results) verdicts.set(`${r.n}|${ref.id}`, r);
        } catch (e) {
          for (const c of cites) verdicts.set(`${c.n}|${ref.id}`, { verdict: "can't tell", reason: `The check failed: ${e.message}`, quote: "", quoteOk: false, error: true });
        }
      }
      log(`  ${++done}/${cited.length} [${ref.id}] ${paper.source}`);
    }
  }));
  const rows = citations.map(c => ({ ...c, checks: c.refs.map(id => ({ ref: id, ...papers.get(id), ...verdicts.get(`${c.n}|${id}`) })) }));
  return { rows, papers, usage: sum(usage) };
}

export async function checkDraft(draft, opts = {}) {
  const log = opts.log ?? (() => {});
  log("Reading the draft and listing its citations…");
  const ex = await extract(draft, opts);
  log(`${ex.citations.length} citing sentences, ${ex.references.length} references. Getting the papers and checking…`);
  const j = await judgeAll(ex, { ...opts, log });
  return {
    references: ex.references, dropped: ex.dropped, rows: j.rows,
    papers: Object.fromEntries(j.papers),
    usage: { usd: ex.usage.usd + j.usage.usd, seconds: ex.usage.seconds + j.usage.seconds },
  };
}
