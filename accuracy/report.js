// Scores results/accuracy.jsonl against the pass marks in docs/accuracy.md.
import { readFileSync } from "node:fs";
const runs = readFileSync(new URL("../results/accuracy.jsonl", import.meta.url), "utf8").trim().split("\n").map(l => JSON.parse(l));
const rows = runs.flatMap(r => r.rows.map(x => ({ ...x, paper: r.paper })));
const of = k => rows.filter(r => r.kind === k);
const share = (list, f) => `${list.filter(f).length}/${list.length} (${(100 * list.filter(f).length / list.length).toFixed(0)}%)`;
const flagged = r => ["not supported", "partly"].includes(r.verdict);
const pass = ok => (ok ? "PASS" : "FAIL");
const S = of("swapped"), R = of("real");
const rate = (list, f) => list.filter(f).length / list.length;

console.log(`Swapped flagged: ${share(S, flagged)} (pass mark 80%) ${pass(rate(S, flagged) >= 0.8)}`);
console.log(`Swapped called supported: ${share(S, r => r.verdict === "supported")} (pass mark at most 5%) ${pass(rate(S, r => r.verdict === "supported") <= 0.05)}`);
console.log(`Real called not supported: ${share(R, r => r.verdict === "not supported")} (pass mark at most 10%) ${pass(rate(R, r => r.verdict === "not supported") <= 0.1)}`);
const quoted = rows.filter(r => ["supported", "partly"].includes(r.verdict) || r.saidWithBadQuote);
console.log(`Quotes in the paper word for word: ${share(quoted, r => r.quoteOk)} (pass mark 95%) ${pass(rate(quoted, r => r.quoteOk) >= 0.95)}`);
for (const k of ["real", "swapped"]) {
  const c = {}; for (const r of of(k)) c[r.verdict] = (c[r.verdict] ?? 0) + 1;
  console.log(`${k}: ${JSON.stringify(c)}`);
}
console.log(`Checked against an abstract only: ${share(rows, r => r.source === "abstract")}`);
console.log(`Cost: about $${runs.reduce((s, r) => s + r.usd, 0).toFixed(2)} at list price.`);
for (const r of R.filter(r => r.verdict === "not supported")) console.log(`\nREAL, not supported [${r.paper} ref ${r.ref}]: ${r.sentence}\n  ${r.reason}`);
for (const r of S.filter(r => r.verdict === "supported")) console.log(`\nSWAPPED, supported [${r.paper} ref ${r.ref}, cited as ${r.citedAs}]: ${r.sentence}\n  ${r.reason}`);
