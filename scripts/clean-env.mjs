#!/usr/bin/env node
/**
 * Runs a command with a safe environment:
 *   - removes NODE_TLS_REJECT_UNAUTHORIZED (the Anima VS Code extension sets it
 *     to "0" in VS Code's shared extension host, which every terminal and agent
 *     launched from VS Code inherits; with it, Node skips certificate checks and
 *     API keys could be sent to an impostor),
 *   - removes NODE_ENV (the same extension forces "production").
 * Usage: node scripts/clean-env.mjs <command> [args…]
 */
import { spawn } from "node:child_process";

const env = { ...process.env };
if (env.NODE_TLS_REJECT_UNAUTHORIZED !== undefined) {
  console.error(`[clean-env] removed NODE_TLS_REJECT_UNAUTHORIZED=${env.NODE_TLS_REJECT_UNAUTHORIZED} (TLS verification stays on)`);
  delete env.NODE_TLS_REJECT_UNAUTHORIZED;
}
delete env.NODE_ENV;

const [cmd, ...args] = process.argv.slice(2);
if (!cmd) {
  console.error("usage: clean-env <command> [args…]");
  process.exit(2);
}
// `node` runs directly (exact argv). Other tools (wrangler.cmd on Windows) need a shell; quote their args.
const quote = (a) => (/^[\w@%+=:,./\\-]+$/.test(a) ? a : `"${a.replace(/"/g, '\\"')}"`);
const child =
  cmd === "node"
    ? spawn(process.execPath, args, { stdio: "inherit", env })
    : spawn([cmd, ...args].map(quote).join(" "), { stdio: "inherit", env, shell: true });
child.on("exit", (code, signal) => process.exit(signal ? 1 : (code ?? 1)));
