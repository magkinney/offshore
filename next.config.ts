import type { NextConfig } from "next";

// Cache Components is deliberately off: this app uses the simpler model where
// pages that read cookies are dynamic and `fetch` opts into caching explicitly.
const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;
