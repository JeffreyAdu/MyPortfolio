/**
 * Import first in any script that sends real credentials. Refuses to run if
 * Node certificate verification has been disabled in this process.
 */
if (process.env.NODE_TLS_REJECT_UNAUTHORIZED === "0") {
  console.error(
    "Refusing to run: NODE_TLS_REJECT_UNAUTHORIZED=0 disables TLS certificate checks, so API keys could leak.\n" +
      "Run through `npm run …` (scripts/clean-env.mjs strips it) or unset it. Source: the Anima VS Code extension, see docs/studio/M1_REPORT.md §5.",
  );
  process.exit(3);
}
export {};
