import { defineConfig } from "@playwright/test";

/**
 * End-to-end tests against production builds (prototype mode: no data plane,
 * no AWS, no LocalStack), so they run anywhere, including CI. Production
 * matters here: it's the strict CSP (no unsafe-eval) that ships.
 *
 *   pnpm --filter @consent/e2e e2e
 *
 * Locally it drives the installed Microsoft Edge (no browser download);
 * CI installs Playwright's Chromium.
 */
const CI = Boolean(process.env.CI);

export default defineConfig({
  testDir: "tests",
  timeout: 60_000,
  fullyParallel: true,
  retries: CI ? 1 : 0,
  reporter: CI ? "github" : "list",
  use: {
    ...(CI ? {} : { channel: "msedge" }),
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command:
        "pnpm --filter @consent/privacy-centre build && pnpm --filter @consent/privacy-centre exec next start -p 4001",
      url: "http://localhost:4001",
      timeout: 300_000,
      reuseExistingServer: !CI,
      env: { NEXT_PUBLIC_DATA_PLANE_URL: "" },
    },
    {
      command:
        "pnpm --filter @consent/console build && pnpm --filter @consent/console exec next start -p 4000",
      url: "http://localhost:4000",
      timeout: 300_000,
      reuseExistingServer: !CI,
      env: {
        NEXT_PUBLIC_DATA_PLANE_URL: "",
        SITE_URL: "http://localhost:4000",
      },
    },
  ],
});
