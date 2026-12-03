import type { NextConfig } from "next";

const origin = process.env.DJANGO_API_ORIGIN ?? "http://127.0.0.1:8000";
const config: NextConfig = {
  poweredByHeader: false,
  async rewrites() {
    return [{ source: "/api/:path*",
      destination: new URL("/api/:path*/", origin).toString() }];
  },
};

export default config;
