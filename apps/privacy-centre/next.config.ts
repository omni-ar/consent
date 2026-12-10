import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: [
    "@consent/contracts",
    "@consent/design",
    "@consent/legal-clock",
    "@consent/sdk",
    "@consent/sim",
  ],
  // Keep the repo free of generated agent files; our rules live in journey.md and DESIGN.md.
  agentRules: false,
  // One 404 for both root layouts (English and Hindi).
  experimental: { agentUpgrade: false, globalNotFound: true },
};

export default config;
