// Runs Claude Code with no tools at all: it only reads what is in the prompt.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const cleanEnv = () => ({
  PATH: process.env.PATH, HOME: process.env.HOME, USER: process.env.USER, TMPDIR: process.env.TMPDIR ?? tmpdir(), LANG: "en_US.UTF-8",
  ...(process.env.CLAUDE_CONFIG_DIR ? { CLAUDE_CONFIG_DIR: process.env.CLAUDE_CONFIG_DIR } : {}),
  CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1",
});

// One retry: a run can fail for reasons that pass, such as a busy service.
export async function askClaude(text, schema, opts = {}) {
  try { return await askOnce(text, schema, opts); }
  catch (e) { await new Promise(r => setTimeout(r, 20_000)); return askOnce(text, schema, opts); }
}

function askOnce(text, schema, { model = "sonnet", budget = 1 } = {}) {
  text = text.replace(/\u0000/g, ""); // a program argument can't contain a null character
  const cwd = mkdtempSync(path.join(tmpdir(), "citecheck-"));
  return new Promise((resolve, reject) => {
    const p = spawn("claude", ["-p", text, "--model", model, "--output-format", "json", "--json-schema", JSON.stringify(schema),
      "--tools", "", "--setting-sources", "project", "--strict-mcp-config", "--disable-slash-commands",
      "--no-session-persistence", "--max-budget-usd", String(budget)],
      { cwd, env: cleanEnv(), stdio: ["ignore", "pipe", "pipe"] });
    let out = "", err = "";
    p.stdout.on("data", d => (out += d));
    p.stderr.on("data", d => (err += d));
    const timer = setTimeout(() => p.kill(), 10 * 60_000);
    p.on("close", (code, signal) => {
      clearTimeout(timer);
      rmSync(cwd, { recursive: true, force: true });
      let a;
      try { a = JSON.parse(out); } catch { return reject(new Error(`Claude Code gave no answer (exit ${code ?? signal}): ${(err || out).trim().slice(0, 300) || "nothing printed"}`)); }
      if (a.is_error) return reject(new Error(String(a.result ?? a.subtype).slice(0, 400)));
      let answer = a.structured_output;
      if (!answer) { try { answer = JSON.parse(String(a.result).match(/\{[\s\S]*\}/)[0]); } catch { return reject(new Error("The answer wasn't in the expected form.")); } }
      resolve({ answer, usage: { usd: a.total_cost_usd ?? 0, seconds: Math.round((a.duration_ms ?? 0) / 1000), model: Object.keys(a.modelUsage ?? {}).join("+") } });
    });
  });
}
