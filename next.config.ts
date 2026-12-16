import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep the map attribution visible in the lower left corner.
  devIndicators: false,
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      // Rewriting *.module.css as plain CSS loses the component class names.
      "globals.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
