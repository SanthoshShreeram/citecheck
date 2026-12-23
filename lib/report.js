// A Markdown report: problems first, then what couldn't be checked, then the rest.
const ORDER = ["not supported", "partly", "can't tell", "supported", "not checked"];
const ICON = { "not supported": "✗ Not supported", partly: "~ Partly", "can't tell": "? Can't tell", supported: "✓ Supported", "not checked": "– Not a paper" };

export function counts(r) {
  const n = Object.fromEntries(ORDER.map(v => [v, 0]));
  for (const row of r.rows) for (const c of row.checks) n[c.verdict]++;
  return n;
}

export function report(r) {
  const n = counts(r);
  const total = Object.values(n).reduce((a, b) => a + b, 0);
  const flagged = n["not supported"] + n.partly;
  const src = Object.values(r.papers).reduce((m, p) => ((m[p.source] = (m[p.source] ?? 0) + 1), m), {});
  const lines = [
    `# ${flagged ? `${flagged} citation${flagged > 1 ? "s" : ""} to look at` : "No problems found"}`,
    "",
    `${r.rows.length} citing sentences, ${total} citations of ${Object.keys(r.papers).length} papers: ${ORDER.map(v => `${n[v]} ${v}`).join(", ")}.`,
    `Papers read: ${Object.entries(src).map(([k, v]) => `${v} ${k}`).join(", ")}. A citation checked against an abstract only is weaker evidence.`,
    "",
  ];
  const section = (title, verdicts) => {
    const items = r.rows.flatMap(row => row.checks.filter(c => verdicts.includes(c.verdict)).map(c => ({ row, c })));
    if (!items.length) return;
    lines.push(`## ${title}`, "");
    for (const { row, c } of items) {
      lines.push(`### ${ICON[c.verdict]}: [${c.ref}] ${c.title ?? ""}`,
        `> ${row.sentence}`, "",
        `${c.reason}${["abstract", "your PDF"].includes(c.source) ? ` (Checked against: ${c.source}.)` : ""}${c.note && c.source === "abstract" ? ` ${c.note}` : ""}`);
      if (c.quote) lines.push("", `The paper says: "${c.quote}"${c.quoteOk ? "" : " (not found word for word in the paper)"}`);
      if (c.url) lines.push("", c.url);
      lines.push("");
    }
  };
  section("Look at these", ["not supported", "partly"]);
  section("Couldn't check", ["can't tell"]);
  section("Supported", ["supported"]);
  section("Not papers", ["not checked"]);
  if (r.dropped?.length) lines.push("---", `${r.dropped.length} citing sentences were left out because they couldn't be matched to the draft's text.`);
  lines.push("---", `About $${r.usage.usd.toFixed(2)} of Claude usage at list price, ${Math.round(r.usage.seconds / 60)} min of Claude time.`);
  return lines.join("\n");
}
