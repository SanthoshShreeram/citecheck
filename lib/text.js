// Turning PDFs and text files into plain text, cutting papers into passages, and finding the passages
// closest to a claim.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

// Undo PDF line breaks: rejoin hyphenated words and lines inside a paragraph, keep blank lines.
export function tidy(text) {
  return String(text)
    .replace(/[\u0000-\u0008\u000b\u000e-\u001f\u007f]/g, "") // control characters some PDFs contain
    .replace(/\r/g, "")
    .replace(/\f/g, "\n\n")
    .replace(/(\p{Ll})-\n(\p{Ll})/gu, "$1$2")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/([^\n])\n(?!\n)/g, "$1 ")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// Text files keep their own line breaks; only control characters are removed.
const tidyKeepLines = t => t.replace(/[\u0000-\u0008\u000b\u000e-\u001f\u007f]/g, "");

export function pdfText(file) {
  return tidy(execFileSync("pdftotext", ["-enc", "UTF-8", file, "-"], { maxBuffer: 64 * 1024 * 1024 }).toString("utf8"));
}

export function readDraft(file) {
  return path.extname(file).toLowerCase() === ".pdf" ? pdfText(file) : tidyKeepLines(readFileSync(file, "utf8"));
}

// The cited paper's own reference list would match almost any claim, so it is cut off.
export function withoutReferences(text) {
  const m = [...text.matchAll(/(^|\n)\s*(\d+\.?\s*)?(References|Bibliography|REFERENCES|BIBLIOGRAPHY)\s*(\n|$)/g)].pop();
  return m && m.index > text.length * 0.4 ? text.slice(0, m.index) : text;
}

export const sentences = text => text.replace(/\s+/g, " ").split(/(?<=[.!?])\s+(?=[\p{Lu}\d(\["“])/u).filter(s => s.trim().length > 1);

// Overlapping windows of a few sentences, so a claim that spans two sentences still lands in one passage.
export function passages(text, size = 4, step = 2) {
  const s = sentences(text);
  const out = [];
  for (let i = 0; i < s.length; i += step) {
    out.push(s.slice(i, i + size).join(" "));
    if (i + size >= s.length) break;
  }
  return out;
}

const STOP = new Set("a an and are as at be by can for from has have in into is it its of on or our over that the their them these this to using use used via we which with without while within how what when where who than then also more most such based new paper study approach method methods results show shows shown propose proposed et al".split(" "));
export const words = text => String(text).toLowerCase().normalize("NFKD").match(/[\p{L}\p{N}]+/gu)?.filter(w => w.length > 2 && !STOP.has(w)).map(w => w.replace(/(ies|es|s)$/, "")) ?? [];

// Word-overlap ranking (tf-idf and cosine). Returns the top k texts with their position.
export function closest(query, texts, k = 5) {
  const docs = texts.map(words);
  const df = new Map();
  for (const d of docs) for (const w of new Set(d)) df.set(w, (df.get(w) ?? 0) + 1);
  const idf = w => Math.log(1 + docs.length / (1 + (df.get(w) ?? 0)));
  const vec = list => { const v = new Map(); for (const w of list) v.set(w, (v.get(w) ?? 0) + 1); for (const [w, c] of v) v.set(w, (1 + Math.log(c)) * idf(w)); return v; };
  const norm = v => Math.sqrt([...v.values()].reduce((s, x) => s + x * x, 0)) || 1;
  const q = vec(words(query)), qn = norm(q);
  return texts.map((text, i) => {
    const v = vec(docs[i]);
    let dot = 0;
    for (const [w, x] of q) dot += x * (v.get(w) ?? 0);
    return { text, i, score: dot / (qn * norm(v)) };
  }).sort((a, b) => b.score - a.score).slice(0, k);
}
