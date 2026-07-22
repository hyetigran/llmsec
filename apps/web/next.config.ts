import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    root: path.join(__dirname, "../.."),
  },
  // @agentforge/db ships untranspiled TypeScript source (no build step in this monorepo) --
  // Next.js needs to be told to run it through its own compiler rather than treating it as
  // pre-built.
  transpilePackages: ["@agentforge/db"],
};

export default nextConfig;
