import path from "node:path";
import type { NextConfig } from "next";
import { withWorkflow } from "workflow/next";

const nextConfig: NextConfig = {
  turbopack: {
    root: path.join(__dirname, "../.."),
  },
  // @agentforge/db and @agentforge/core ship untranspiled TypeScript source (no build step in
  // this monorepo) -- Next.js needs to be told to run them through its own compiler rather than
  // treating them as pre-built.
  transpilePackages: ["@agentforge/db", "@agentforge/core"],
};

// Enables the "use workflow" / "use step" directives (Phase 4's live-campaign trigger).
export default withWorkflow(nextConfig);
