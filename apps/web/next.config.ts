import { resolve } from "node:path";
import type { NextConfig } from "next";

// The repo root holds .env, flagguard.rules.json and data/. In Docker, compose sets these instead.
const root = resolve(process.cwd(), "../..");
try {
  process.loadEnvFile(resolve(root, ".env"));
} catch {}
process.env.FLAGGUARD_RULES ??= resolve(root, "flagguard.rules.json");
process.env.FLAGGUARD_DATA_DIR ??= resolve(root, "data");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  transpilePackages: ["flagguard"],
  output: "standalone",
  outputFileTracingRoot: root,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
