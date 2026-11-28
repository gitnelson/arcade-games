// Runs pxl or chirp from their TypeScript sources on Node 22.6+ (their own launchers demand 22.18).
// Usage: node --experimental-strip-types --disable-warning=ExperimentalWarning scripts/tool.mjs <pxl|chirp> <args...>
import { pathToFileURL } from "node:url";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const [tool, ...args] = process.argv.slice(2);
const { main } = await import(pathToFileURL(resolve(root, "tools", tool, "src/node/cli.ts")).href);
process.exitCode = await main(args);
