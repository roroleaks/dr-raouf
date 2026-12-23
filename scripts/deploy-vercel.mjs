#!/usr/bin/env node
// Builds the site for Vercel and deploys it, in one command:
//
//   npm run deploy:vercel             production deploy (dr-raouf.vercel.app)
//   npm run deploy:vercel -- --preview   preview deploy only
//
// Lovable hosting stays the main site. This only adds a Vercel copy.
// What it does beyond a plain build:
//   - builds with the Vercel target instead of Lovable's default (Cloudflare).
// vite.config.ts makes Lovable-hosted images load on Vercel, so deployments that
// Vercel builds from GitHub have them too.
//
// First time on a new computer: `npx vercel login`, then `npx vercel link --project dr-raouf`.
// Note: Gmail sign-in to the editor only works on the Lovable site.

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const OUTPUT_CONFIG = ".vercel/output/config.json";
const preview = process.argv.includes("--preview");

function run(command, args, env = {}) {
  const result = spawnSync(command, args, {
    stdio: "inherit",
    shell: process.platform === "win32",
    env: { ...process.env, ...env },
  });
  if (result.status !== 0) {
    console.error(`\n✖ "${command} ${args.join(" ")}" failed.`);
    process.exit(result.status ?? 1);
  }
}

if (!existsSync(".vercel/project.json")) {
  console.error(
    "✖ This folder is not linked to the Vercel project yet.\n" +
      "  Run: npx vercel login   then   npx vercel link --project dr-raouf\n" +
      "  (vercel link may add lines to .gitignore; don't commit an `.env*` line, the repo's .env is tracked.)",
  );
  process.exit(1);
}

console.log("▶ Building for Vercel…");
run("npx", ["vite", "build"], { NITRO_PRESET: "vercel" });

if (!existsSync(OUTPUT_CONFIG)) {
  console.error(`✖ The build did not produce ${OUTPUT_CONFIG}.`);
  process.exit(1);
}

console.log(preview ? "▶ Deploying a preview…" : "▶ Deploying to production…");
run("npx", ["--yes", "vercel", "deploy", "--prebuilt", "--yes", ...(preview ? [] : ["--prod"])]);

console.log("✔ Done.");
