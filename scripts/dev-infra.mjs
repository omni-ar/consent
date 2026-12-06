#!/usr/bin/env node
// pnpm dev:infra [up|down|status]
// Starts Mailpit + DynamoDB Local always, and LocalStack too when LOCALSTACK_AUTH_TOKEN is set in .env.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const cmd = process.argv[2] ?? "up";

function run(args, opts = {}) {
  return spawnSync("docker", args, { stdio: "inherit", shell: false, ...opts });
}

function readEnvToken() {
  if (process.env.LOCALSTACK_AUTH_TOKEN)
    return process.env.LOCALSTACK_AUTH_TOKEN;
  if (!existsSync(".env")) return "";
  const line = readFileSync(".env", "utf8")
    .split(/\r?\n/)
    .find((l) => l.startsWith("LOCALSTACK_AUTH_TOKEN="));
  return line
    ? line
        .slice("LOCALSTACK_AUTH_TOKEN=".length)
        .trim()
        .replace(/^["']|["']$/g, "")
    : "";
}

if (spawnSync("docker", ["info"], { stdio: "ignore" }).status !== 0) {
  console.error(
    "Docker is not running. Start Docker Desktop, wait for 'Engine running', then retry.",
  );
  process.exit(1);
}

const withAws = readEnvToken() !== "";
const profileArgs = withAws ? ["--profile", "aws"] : [];

if (cmd === "down") {
  process.exit(run(["compose", "--profile", "aws", "down"]).status ?? 1);
}
if (cmd === "status") {
  process.exit(run(["compose", ...profileArgs, "ps"]).status ?? 1);
}

const up = run(["compose", ...profileArgs, "up", "-d", "--wait"]);
if (up.status !== 0) process.exit(up.status ?? 1);

console.log("\nLocal infra is up:");
console.log("  Mailpit UI      http://localhost:8025   (SMTP localhost:1025)");
console.log("  DynamoDB Local  http://localhost:8100");
if (withAws) {
  try {
    const info = await (
      await fetch("http://localhost:4566/_localstack/info")
    ).json();
    const ok = info.is_license_activated === true;
    console.log(
      `  LocalStack      http://localhost:4566   (licence ${ok ? "active" : "NOT active: see docs/local-dev.md"})`,
    );
  } catch {
    console.log(
      "  LocalStack      http://localhost:4566   (info endpoint not reachable yet)",
    );
  }
} else {
  console.log(
    "  LocalStack      skipped: add LOCALSTACK_AUTH_TOKEN to .env (docs/local-dev.md)",
  );
}
