import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: true,
  transpilePackages: [
    "@consent/contracts",
    "@consent/sdk",
    "@consent/sim",
    "@consent/webhooks",
  ],
  // Keep the repo free of generated agent files; our rules live in journey.md and DESIGN.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default config;
