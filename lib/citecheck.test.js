import { test } from "node:test";
import assert from "node:assert/strict";
import { tidy, passages, closest, withoutReferences, sentences } from "./text.js";
import { sameTitle } from "./fetch.js";
import { report, counts } from "./report.js";
import { quoteFound } from "./quotes.js";

test("PDF line breaks are undone", () => {
  assert.equal(tidy("Neural net-\nworks learn\nfrom data.\n\n\n\nNew para."), "Neural networks learn from data.\n\nNew para.");
  assert.equal(tidy("Null\u0000 bytes\u0007 go."), "Null bytes go.");
});

test("passages overlap, so a claim across two sentences lands in one", () => {
  const p = passages("One a. Two b. Three c. Four d. Five e. Six f.", 4, 2);
  assert.deepEqual(p, ["One a. Two b. Three c. Four d.", "Three c. Four d. Five e. Six f."]);
  assert.equal(sentences("We use [3]. Then (Smith, 2020) found it.").length, 2);
});

test("the closest passage comes first", () => {
  const top = closest("dropout reduces overfitting in neural networks", ["Rainfall in Chennai rose.", "Dropout prevents overfitting of neural networks.", "We train on ImageNet."], 1);
  assert.equal(top[0].text, "Dropout prevents overfitting of neural networks.");
});

test("the cited paper's own reference list is cut off", () => {
  const body = "Intro text. ".repeat(100);
  assert.equal(withoutReferences(`${body}\nReferences\n[1] A. Smith. Something.`), body);
  assert.equal(withoutReferences("References\nearly heading " + body), "References\nearly heading " + body, "a heading near the start is kept");
});

test("titles match despite small differences", () => {
  assert.ok(sameTitle("Attention Is All You Need", "Attention is all you need."));
  assert.ok(!sameTitle("BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding", "BERT"), "too short to trust");
  assert.ok(sameTitle("Deep residual learning for image recognition", "Deep Residual Learning for Image Recognition: extended version with appendix"));
  assert.ok(!sameTitle("Deep learning", "Deep learning for crops"));
});

test("a citing sentence must be in the draft as written", () => {
  const draft = "Transformers replaced recurrence entirely [3]. Later work scaled them up [4, 5].";
  assert.ok(quoteFound("Transformers replaced recurrence entirely [3].", draft));
  assert.ok(!quoteFound("Transformers replaced convolution entirely [3].", draft));
});

test("the report puts problems first and counts each citation", () => {
  const r = {
    rows: [
      { sentence: "A did X [1].", checks: [{ ref: "1", title: "Paper one", verdict: "supported", quote: "We do X.", quoteOk: true, source: "full text" }] },
      { sentence: "B showed Y [2, 1].", checks: [
        { ref: "2", title: "Paper two", verdict: "not supported", quote: "", reason: "It is about Z.", source: "abstract" },
        { ref: "1", title: "Paper one", verdict: "partly", quote: "We do Y once.", quoteOk: true, reason: "Only once.", source: "full text" }] },
    ],
    papers: { 1: { source: "full text" }, 2: { source: "abstract" } },
    usage: { usd: 0.12, seconds: 90 },
  };
  assert.deepEqual(counts(r), { "not supported": 1, partly: 1, "can't tell": 0, supported: 1, "not checked": 0 });
  const md = report(r);
  assert.ok(md.startsWith("# 2 citations to look at"));
  assert.ok(md.indexOf("Not supported") < md.indexOf("✓ Supported"));
  assert.ok(md.includes("(Checked against: abstract.)"));
});
