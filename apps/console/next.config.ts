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
    "@consent/webhooks",
  ],
  // Keep the repo free of generated agent files; our rules live in journey.md and DESIGN.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
  /** Old or guessable addresses move permanently (301, as the §21 checklist asks) to where things live. */
  async redirects() {
    return [
      { source: "/docs", destination: "/#how-it-works", statusCode: 301 },
      { source: "/privacy-policy", destination: "/privacy", statusCode: 301 },
      { source: "/login", destination: "/console/sign-in", statusCode: 301 },
    ];
  },
};

export default config;
