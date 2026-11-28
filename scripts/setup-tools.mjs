// Fetches the two build tools at the commits pinned in tools.lock. Run once: node scripts/setup-tools.mjs
// Needs git and npm. Install scripts are disabled; chirp's one dependency ships prebuilt.
import { execFileSync } from "node:child_process";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), ".."), tools = join(root, "tools");
mkdirSync(tools, { recursive: true });
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, stdio: "inherit", shell: process.platform === "win32" });
for (const line of readFileSync(join(root, "tools.lock"), "utf8").split(/\r?\n/).filter(Boolean)) {
  const [name, url, commit] = line.trim().split(/\s+/), dir = join(tools, name);
  if (!existsSync(dir)) run("git", ["clone", "--quiet", url, name], tools);
  run("git", ["checkout", "--quiet", commit], dir);
  console.log(`${name} at ${commit.slice(0, 10)}`);
}
run("npm", ["install", "--ignore-scripts", "--no-fund", "--no-audit"], join(tools, "chirp"));
