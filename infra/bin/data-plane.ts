import { App } from "aws-cdk-lib";
import { nimbusHandlers, notice } from "@consent/sim";
import { DataPlaneStack } from "../lib/data-plane-stack";

/**
 * Stages:
 * - `ConsentDataPlane-local`: LocalStack on this machine (`pnpm --filter
 *   @consent/infra local:deploy`). Lambdas reach the demo clinic and Mailpit
 *   on the host through host.docker.internal.
 *
 * A real-AWS stage is added only when Arjit approves a deploy (journey.md §19).
 */
const app = new App();
const legalDaySeconds = Number(process.env.LEGAL_DAY_SECONDS ?? 86_400);

new DataPlaneStack(app, "ConsentDataPlane-local", {
  env: { account: "000000000000", region: "ap-south-1" },
  stage: "local",
  tenantId: notice.tenantId,
  notice,
  handlers: nimbusHandlers("http://host.docker.internal:3002"),
  allowedOrigins: [
    "http://localhost:3000",
    "http://localhost:3001",
    "http://localhost:3002",
  ],
  operatorEmail: "dpo@nimbus-care.example",
  operatorEmails: ["dpo@nimbus-care.example"],
  controlPlaneUrl: "http://host.docker.internal:3000",
  legalDaySeconds:
    Number.isInteger(legalDaySeconds) && legalDaySeconds > 0
      ? legalDaySeconds
      : 86_400,
  smtp: {
    host: "host.docker.internal",
    port: 1025,
    from: "privacy@nimbus-care.example",
  },
  checkpointRetentionDays: 1,
});
