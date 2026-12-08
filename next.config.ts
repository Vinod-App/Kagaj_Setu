import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  /* config options here */
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  /* allow the sandbox preview proxy origin during development */
  allowedDevOrigins: ["*.space-z.ai", "localhost", "127.0.0.1"],
  /* Development convenience: the sandbox preview gateway routes
     ?XTransformPort=3001 straight to the API service, but direct
     localhost access (and any unparametrised /api/v1 request) lands
     on Next — proxy it to the API mini-service so both paths work. */
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: "http://localhost:3001/api/v1/:path*",
      },
    ];
  },
};

export default nextConfig;
