import type { NextConfig } from "next";
import os from "node:os";

const backendOrigin =
  process.env.INTERNAL_API_BASE_URL?.replace(/\/$/, "") || "http://127.0.0.1:8000";

function getLanHostnames(): string[] {
  const hosts = new Set<string>(["localhost", "127.0.0.1", "*.trycloudflare.com", "*.ngrok-free.app"]);
  try {
    const ifaces = os.networkInterfaces();
    for (const addrs of Object.values(ifaces)) {
      if (!addrs) continue;
      for (const addr of addrs) {
        if (addr.family === "IPv4" && !addr.internal) {
          hosts.add(addr.address);
        }
      }
    }
  } catch {
    // ignore network enumeration error
  }
  return Array.from(hosts);
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  allowedDevOrigins: getLanHostnames(),
  images: {
    unoptimized: true,
  },
  async rewrites() {
    return {
      fallback: [
        {
          source: "/api/voice-connect/:path*",
          destination: `${backendOrigin}/api/voice-connect/:path*`,
        },
        {
          source: "/api/driver/:path*",
          destination: `${backendOrigin}/api/driver/:path*`,
        },
        {
          source: "/api/tracking/:path*",
          destination: `${backendOrigin}/api/tracking/:path*`,
        },
      ],
    };
  },
};

export default nextConfig;
