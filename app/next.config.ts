import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: { unoptimized: true },
  // Snapshot MCP dibaca lewat fs, jadi harus disertakan eksplisit di bundle server.
  outputFileTracingIncludes: { "/api/mcp": ["./src/lib/mcp-snapshot.json"] },
};

export default nextConfig;
