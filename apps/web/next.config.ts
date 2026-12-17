import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // @skippy/shared ships TypeScript source, so Next compiles it.
  transpilePackages: ["@skippy/shared"],
  cacheComponents: true,
  experimental: {
    // Next does not tree-shake Phosphor by default; without this every icon ships.
    optimizePackageImports: ["@phosphor-icons/react"],
  },
  partialPrefetching: true,
  // Threads lived at /projects until 2026-12-17; old links and bookmarks still land.
  async redirects() {
    return [
      { source: "/projects", destination: "/threads", permanent: true },
      { source: "/projects/:slug", destination: "/threads/:slug", permanent: true },
    ];
  },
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
