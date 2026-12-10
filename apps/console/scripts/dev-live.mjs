// Starts the operator console in live mode against the local data plane
// (LocalStack). Reads the API URL from the last `local:deploy` and refuses
// anything that isn't LocalStack, so it can't point at real AWS by accident.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const outputs = JSON.parse(
  readFileSync(
    fileURLToPath(
      new URL("../../../infra/cdk.out/local-outputs.json", import.meta.url),
    ),
    "utf8",
  ),
);
const url = outputs["ConsentDataPlane-local"]?.ApiUrl;
if (!url || !/\.localhost\.localstack\.cloud:4566\/?$/.test(url)) {
  console.error(
    "No local data plane. Run: pnpm --filter @consent/infra local:deploy",
  );
  process.exit(1);
}
console.log(`Live mode: data plane ${url}`);
const child = spawn("npx", ["next", "dev", "--port", "3000"], {
  stdio: "inherit",
  shell: true,
  env: { ...process.env, NEXT_PUBLIC_DATA_PLANE_URL: url },
});
child.on("exit", (code) => process.exit(code ?? 0));
