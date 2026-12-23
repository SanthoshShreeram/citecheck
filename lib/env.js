// Reads scooped/.env (keys) into process.env, without overriding what is already set.
import { existsSync, readFileSync } from "node:fs";
const file = new URL("../.env", import.meta.url);
if (existsSync(file)) for (const line of readFileSync(file, "utf8").split("\n")) {
  const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
