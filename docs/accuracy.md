# Accuracy test

## Method

Three published arXiv papers act as drafts: their citations are real, so most should be supported. For each paper:

- **Real:** up to 15 citations as the authors wrote them, picked at random with a fixed seed.
- **Swapped:** 15 other citing sentences, each checked against a different reference from the same paper's list,
  picked at random. A swapped citation is almost always wrong, so it should be flagged.

Real and swapped citations are mixed together and judged the same way, without the judge knowing which is which.
Only references with a free full text or an abstract are used, because the others can't be checked at all.

Papers: arXiv 2611.09802 (instruction files for coding agents), 2612.11906 (LLM evaluation discrepancies),
2612.16400 (procedural knowledge for LLM agents). Their PDFs are downloaded when the test runs and are not
stored in this repository.

## Pass marks (written 2026-12-23, before the run)

- **Swapped citations flagged:** at least 80% are labelled "not supported" or "partly".
- **Swapped citations called supported:** at most 5%.
- **Real citations called "not supported":** at most 10%. Each one is read by hand, because published papers
  can contain real citation mistakes.
- **Quotes:** at least 95% of the quotes given for "supported" or "partly" are in the cited paper word for word.

Also reported, without a pass mark: how many real citations are "partly" and "can't tell".

## Results (2026-12-23, `results/accuracy.jsonl`)

| Pass mark | Result | |
|---|---|---|
| Swapped citations flagged: at least 80% | 36 of 44 (82%) | pass |
| Swapped citations called supported: at most 5% | 2 of 44 (4.5%) | pass, narrowly |
| Real citations called "not supported": at most 10% | 0 of 45 | pass |
| Quotes in the paper word for word: at least 95% | 43 of 43 (100%) | pass |

One paper had only 14 usable swaps, so there are 44 swapped citations, not 45.

- Real citations: 39 supported, 5 can't tell, 1 partly, 0 not supported.
- Swapped citations: 35 not supported, 1 partly, 6 can't tell, 2 supported.
- Only 2 of the 89 checks used an abstract alone; the rest used the full text.
- Cost: about $2.06 at list price for the three papers.

**The 2 swapped citations called supported, read by hand.** Both are defensible: the swapped-in paper is on the
same topic and does support the general claim. One sentence says stale instruction content is "common in
practice": the swapped-in paper says the same, and the tool added that it repeats this from other studies, so the
original source may be the better citation. The other sentence refers to "controlled studies that vary one
factor", and the swapped-in paper is one. This is a weakness of the test: references in the same paper are often
on the same topic, so a swap isn't always wrong. The counts above don't adjust for it.

**Before this run** a trial on 2611.09802 showed two bugs, both fixed: checks that crashed at the start of a run
(now retried once), and papers that failed to download being remembered as missing. That trial also showed
"partly" being used when a detail was merely absent from the passages shown, so the rule now needs a real
difference. A PDF with null characters stopped the first test run; the text is now cleaned.
