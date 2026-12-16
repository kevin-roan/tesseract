import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { parseArgs } from "./lib/args.ts";
import { builderArgs, buildEnv, CLI_TARGETS, DIST_VALUE_FLAGS, distPlan, missingCliMessage, requiredCliFiles, requiredTailnetFiles, tailnetGoTargets } from "./lib/dist-plan.ts";
import { APP_DIR, REPO_ROOT, SANDBOX_BUNDLE_DIR } from "./lib/paths.ts";

const require = createRequire(import.meta.url);
const USAGE =
  "usage: node scripts/dist.ts [--platform linux|mac|win] [--dir] [--publish never|always|onTag] [--update-url <url>] [--channel <name>] [--account-url <url>] [--skip-build] [--skip-cli] [--skip-sandbox] [--skip-tailnet] [--smoke]";

function run(command: string, args: string[], env: NodeJS.ProcessEnv = process.env): void {
  const result = spawnSync(command, args, { cwd: APP_DIR, stdio: "inherit", env });
  if (result.status !== 0) throw new Error(`${command} ${args.join(" ")} failed (exit ${result.status ?? result.signal})`);
}

// Mirrors electron-builder's keychain auto-discovery, so a Developer ID there is used instead of ad-hoc signing.
function keychainHasDeveloperId(env: NodeJS.ProcessEnv): boolean {
  if (process.platform !== "darwin" || env.CSC_IDENTITY_AUTO_DISCOVERY === "false") return false;
  const result = spawnSync("/usr/bin/security", ["find-identity", "-v", "-p", "codesigning"], { encoding: "utf8" });
  return result.status === 0 && result.stdout.includes("Developer ID Application:");
}

function main(): number {
  const args = parseArgs(process.argv.slice(2), DIST_VALUE_FLAGS);
  if (args.flags.has("help")) {
    console.log(USAGE);
    return 0;
  }
  const plan = distPlan(args, process.env, undefined, keychainHasDeveloperId(process.env));
  if (plan.build) run("bun", ["run", "build"], buildEnv(plan, process.env));
  if (plan.cli) run(process.execPath, ["scripts/cli-build.ts", "--target", CLI_TARGETS[plan.platform].join(",")]);
  if (plan.sandbox) run(process.execPath, ["scripts/bundle-sandbox.ts"]);
  if (plan.tailnet) run("bash", [join(REPO_ROOT, "native/tailnet/scripts/build-desktop.sh"), ...tailnetGoTargets(plan.platform)]);
  const missingTailnet = requiredTailnetFiles(plan.platform).filter((file) => !existsSync(join(APP_DIR, file)));
  if (missingTailnet.length > 0) throw new Error(`missing ${missingTailnet.join(", ")} (needs Go; run native/tailnet/scripts/build-desktop.sh)`);
  const missing = requiredCliFiles(plan.platform).filter((file) => !existsSync(join(APP_DIR, file)));
  if (missing.length > 0) throw new Error(missingCliMessage(missing, process.platform));
  if (!existsSync(join(SANDBOX_BUNDLE_DIR, "manifest.json"))) throw new Error("missing build/sandbox-context (run bundle:sandbox)");
  run(process.execPath, [require.resolve("electron-builder/cli.js"), ...builderArgs(plan)]);
  if (plan.smoke) run(process.execPath, ["scripts/smoke.ts"]);
  return 0;
}

try {
  process.exit(main());
} catch (error) {
  console.error(`dist: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
