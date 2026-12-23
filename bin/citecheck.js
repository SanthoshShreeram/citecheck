#!/usr/bin/env node
// citecheck <draft.pdf | .tex | .md | .txt> [--papers folder] [--jobs 3] [--json] [--model sonnet]
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import "../lib/env.js";
import { readDraft } from "../lib/text.js";
import { checkDraft } from "../lib/check.js";
import { report } from "../lib/report.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2);
const opt = name => { const i = args.indexOf(name); return i < 0 ? null : args.splice(i, 2)[1]; };
const flag = name => { const i = args.indexOf(name); return i < 0 ? false : (args.splice(i, 1), true); };
const json = flag("--json"), model = opt("--model") ?? "sonnet", jobs = Number(opt("--jobs") ?? 3);
const papersDir = path.resolve(opt("--papers") ?? path.join(root, "papers"));
const [file] = args;

if (!file || !existsSync(file)) {
  console.log(`Usage: citecheck <draft.pdf | .tex | .md | .txt> [--papers folder] [--jobs 3] [--json] [--model sonnet]

For a paper it can't get for free, save its PDF in the papers folder, named after the
citation label: for example papers/12.pdf for [12], or "papers/Smith 2020.pdf".`);
  process.exit(1);
}

const r = await checkDraft(readDraft(file), { model, jobs, papersDir, cacheDir: path.join(root, "cache"), log: s => console.error(s) });
mkdirSync(path.join(root, "reports"), { recursive: true });
const name = `${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}-${path.basename(file, path.extname(file)).slice(0, 50)}`;
writeFileSync(path.join(root, "reports", `${name}.json`), JSON.stringify(r, null, 2));
writeFileSync(path.join(root, "reports", `${name}.md`), report(r) + "\n");
console.log(json ? JSON.stringify(r, null, 2) : report(r));
console.error(`\nSaved to reports/${name}.md`);
