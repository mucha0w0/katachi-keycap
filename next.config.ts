import type { NextConfig } from "next";

// GitHub Pages 用の静的書き出し（GITHUB_PAGES=true のときだけ有効）
const isPages = process.env.GITHUB_PAGES === "true";
const basePath = isPages ? "/katachi-keycap" : "";

const nextConfig: NextConfig = {
  ...(isPages ? { output: "export" as const, basePath, trailingSlash: true, images: { unoptimized: true } } : {}),
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  // 静的書き出しでは PPR 系が使えないので Pages のときは切る
  cacheComponents: !isPages,
  partialPrefetching: !isPages,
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