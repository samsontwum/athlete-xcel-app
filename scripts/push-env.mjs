/*
 * Copies the three public settings from .env.local to EAS (the build
 * servers), for the preview and production builds. The values are never
 * printed. Run once after `eas init`: npm run env:eas
 */
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const NAMES = ["EXPO_PUBLIC_SUPABASE_URL", "EXPO_PUBLIC_SUPABASE_ANON_KEY", "EXPO_PUBLIC_SITE_URL"];
const ENVIRONMENTS = ["preview", "production"];

const values = {};
for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (match) values[match[1]] = match[2].replace(/^["']|["']$/g, "");
}

let failed = false;
for (const name of NAMES) {
  if (!values[name]) {
    console.log(`${name}: missing in .env.local`);
    failed = true;
    continue;
  }
  for (const environment of ENVIRONMENTS) {
    const result = spawnSync(
      "npx",
      ["eas-cli", "env:create", "--name", name, "--value", values[name], "--environment", environment, "--visibility", "plaintext", "--force", "--non-interactive"],
      { stdio: "pipe", encoding: "utf8" }
    );
    const ok = result.status === 0;
    if (!ok) failed = true;
    console.log(`${name} → ${environment}: ${ok ? "ok" : "failed"}`);
    if (!ok) console.log((result.stderr || "").split("\n").filter((l) => !l.includes(values[name])).slice(-3).join("\n"));
  }
}
process.exit(failed ? 1 : 0);
