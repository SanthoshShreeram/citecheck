// A quote counts only if it really is in the paper's abstract.
const plain = s => String(s ?? "").normalize("NFKC").toLowerCase()
  .replace(/[‘’`´]/g, "'").replace(/[“”]/g, '"').replace(/[‐-―−]/g, "-")
  .replace(/\s+/g, " ").replace(/^[\s."'…]+|[\s."'…]+$/g, "").trim();

export function quoteFound(quote, abstract) {
  const q = plain(quote);
  if (q.length < 20) return false;
  const a = plain(abstract);
  // The model may join two parts of the abstract with "...": each part must be there, in order.
  let from = 0;
  for (const part of q.split(/\s*(?:\.\.\.|…)\s*/).filter(Boolean)) {
    const at = a.indexOf(part, from);
    if (at < 0) return false;
    from = at + part.length;
  }
  return true;
}
