import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@consent/contracts", "@consent/sdk"],
};

export default config;
