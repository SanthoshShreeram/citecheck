# Cite-check

Does the paper you cite really say that?

Cite-check reads a draft (a paper, a thesis chapter, a report) and checks every citation against the paper it
cites. For each one it finds the passages in the cited paper closest to what your sentence says, and labels the
citation **supported**, **partly**, **not supported** or **can't tell**. Every "supported" or "partly" comes with a
quote from the cited paper, and a script checks that the quote really is in that paper, word for word.

A real run, on the arXiv paper "When Instruction Files Go Stale" (2611.09802), start of the report:

```
$ citecheck stale.pdf

# 1 citation to look at

44 citing sentences, 69 citations of 33 papers: 0 not supported, 1 partly, 13 can't tell, 37 supported, 18 not checked.
Papers read: 4 not a paper, 20 full text, 3 abstract, 6 not found. A citation checked against an abstract only is weaker evidence.

## Look at these

### ~ Partly: [9] Context Rot in AI-Assisted Software Development: Repurposing Documentation Consistency for AI Configuration Artifacts
> The search served only to find cases, not to count them; it covers a small sample of repositories that use instruction files, and stale lines are common in practice [9].

The paper found stale references in 23.0% of repositories (about 1.3% of verified references) but explicitly does not present this as a precise prevalence, so it is weaker support for "common in practice".

The paper says: "We therefore read 23.0% as a feasibility signal rather than a precise prevalence; our sample also covers only public GitHub repositories that contain AI configuration files."

https://arxiv.org/abs/2606.09090
…
```

## How it works

1. **Read the draft.** A PDF, or a `.tex`, `.md` or `.txt` file. Claude lists the reference list and every
   sentence that cites something. Each sentence is looked up in the draft, so a reworded one is dropped.
2. **Get each cited paper.** It looks the reference up on OpenAlex and arXiv and downloads a free full text if
   there is one (arXiv first). Otherwise it uses the abstract. GitHub repositories, websites and datasets are
   marked "not a paper". For a paper behind a paywall, put its PDF in `papers/`, named after its label:
   `papers/12.pdf` for [12], or `papers/Smith 2020.pdf`.
3. **Find the passages.** The cited paper is cut into short overlapping passages (its own reference list removed),
   and a word-overlap ranking picks the five closest to each citing sentence.
4. **Judge.** One Claude run per cited paper reads its title, its start and the passages for each sentence that
   cites it. "Partly" needs a real difference (a different number, a weaker or more hedged result, a different
   cause). A detail that simply isn't in the passages shown doesn't count against a citation.
5. **Check the quotes.** A "supported" or "partly" whose quote isn't in the paper word for word becomes
   "can't tell".

Claude runs through [Claude Code](https://docs.claude.com/en/docs/claude-code) in headless mode with no tools, so it
can only read what is in the prompt.

## Is it accurate?

Tested in [docs/accuracy.md](docs/accuracy.md), with pass marks written down before the run. Three published arXiv
papers were used as drafts. Real citations should be supported. Swapped citations, each checked against a different
reference from the same paper, should be flagged.

| | Result | Pass mark |
|---|---|---|
| Swapped citations flagged | 36 of 44 (82%) | at least 80% |
| Swapped citations called supported | 2 of 44 (4.5%) | at most 5% |
| Real citations called "not supported" | 0 of 45 | at most 10% |
| Quotes found word for word | 43 of 43 | at least 95% |

It passes, but two marks only narrowly. Both swapped citations called "supported" were defensible when read by hand:
the swapped-in paper was on the same topic and did support the general claim. A check of a 44-sentence paper costs
about $0.50 to $0.70 of Claude usage at list price and takes 5 to 15 minutes, mostly downloading papers.

**What it can't do:** it sees five passages of each paper, not the whole paper, so "can't tell" is common and is
not an accusation. It can't read paywalled papers unless you add them. It judges what the text says, not whether
the cited paper is right.

## Use it

Needs Node 20+, `pdftotext` (from Poppler: `brew install poppler`) and
[Claude Code](https://docs.claude.com/en/docs/claude-code), signed in.

```
git clone https://github.com/SanthoshShreeram/citecheck && cd citecheck
node bin/citecheck.js drafts/chapter2.pdf
node bin/citecheck.js thesis.tex --papers ~/papers-for-thesis
```

Reports are saved to `reports/`, as Markdown and JSON. Downloaded papers are kept in `cache/`, so a second check
is quicker. An optional free [OpenAlex](https://openalex.org) key goes in `.env` as `OPENALEX_KEY=...`.

## Your draft stays private

- `drafts/`, `papers/`, `cache/`, `reports/` and `.env` are git-ignored.
- Paper databases receive only reference titles, which are public anyway.
- The draft goes only to Claude, through your own Claude Code sign-in. Check your Claude privacy settings if you
  don't want conversations used for training.

## Other tools

[scite](https://scite.ai) classifies how papers cite each other, and research tools such as SemanticCite check
citations with AI. Cite-check is a small personal tool for checking your own draft before you submit it, and its
rule is that every "supported" has to show a checked quote.

## Tests

```
npm test
```

## Licence

MIT
