import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    root: process.cwd(),
  },
  async rewrites() {
    const apiOrigin =
      process.env.SCHOLAREASE_API_URL ??
      (process.env.NODE_ENV === "development" ? "http://localhost:3000" : undefined);
    if (!apiOrigin) {
      throw new Error("SCHOLAREASE_API_URL must be set outside development.");
    }
    const expressOrigin = apiOrigin.replace(/\/+$/, "");

    return [
      {
        source: "/api/:path*",
        destination: `${expressOrigin}/api/:path*`,
      },
      {
        source: "/auth/:path*",
        destination: `${expressOrigin}/auth/:path*`,
      },
    ];
  },
};

export default nextConfig;
