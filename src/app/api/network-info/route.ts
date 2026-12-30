import { NextResponse } from "next/server";
import os from "node:os";
import http from "node:http";
import net from "node:net";

export const dynamic = "force-dynamic";

function detectLanIp(): string | null {
  const ifaces = os.networkInterfaces();
  const candidates: Array<{ iface: string; address: string; priority: number }> = [];

  for (const [name, addrs] of Object.entries(ifaces)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family !== "IPv4" || addr.internal) continue;
      if (addr.address.startsWith("169.254.")) continue; // Link-local
      let priority = 10;
      if (name === "en0" || name.startsWith("wl")) priority = 1; // Wi-Fi primary
      else if (addr.address.startsWith("192.168.")) priority = 2;
      else if (addr.address.startsWith("10.")) priority = 3;
      else if (/^172\.(1[6-9]|2\d|3[01])\./.test(addr.address)) priority = 4;
      candidates.push({ iface: name, address: addr.address, priority });
    }
  }

  candidates.sort((a, b) => a.priority - b.priority);
  return candidates[0]?.address ?? null;
}

function checkPortOpen(host: string, port: number, useTcpOnly: boolean): Promise<boolean> {
  return new Promise((resolve) => {
    if (useTcpOnly) {
      const sock = net.createConnection({ host, port, timeout: 500 }, () => {
        sock.destroy();
        resolve(true);
      });
      sock.on("error", () => resolve(false));
      sock.on("timeout", () => {
        sock.destroy();
        resolve(false);
      });
      return;
    }

    const req = http.request(
      {
        host,
        port,
        path: "/health",
        method: "GET",
        timeout: 700,
      },
      (res) => {
        res.resume();
        resolve((res.statusCode ?? 500) < 500);
      }
    );
    req.on("error", () => resolve(false));
    req.on("timeout", () => {
      req.destroy();
      resolve(false);
    });
    req.end();
  });
}

export async function GET() {
  const lanIp = detectLanIp();
  const httpsPort = Number(process.env.MOBILE_HTTPS_PORT || "3443");
  const httpPort = Number(process.env.PORT || "3000");
  const backendPort = Number(process.env.BACKEND_PORT || "8000");
  const configuredTunnel = process.env.NEXT_PUBLIC_MOBILE_BASE_URL?.trim().replace(/\/$/, "");

  const [backendHealthy, httpsProxyActive] = await Promise.all([
    checkPortOpen("127.0.0.1", backendPort, false),
    checkPortOpen("127.0.0.1", httpsPort, true),
  ]);

  let mobileBaseUrl = "";
  let recommendedScheme: "https-tunnel" | "https-lan" | "http-lan" = "http-lan";

  if (configuredTunnel && !configuredTunnel.includes("localhost") && !configuredTunnel.includes("127.0.0.1")) {
    mobileBaseUrl = configuredTunnel;
    recommendedScheme = "https-tunnel";
  } else if (lanIp && httpsProxyActive) {
    mobileBaseUrl = `https://${lanIp}:${httpsPort}`;
    recommendedScheme = "https-lan";
  } else if (lanIp) {
    mobileBaseUrl = `http://${lanIp}:${httpPort}`;
    recommendedScheme = "http-lan";
  }

  return NextResponse.json({
    lanIp,
    mobileBaseUrl,
    httpLanUrl: lanIp ? `http://${lanIp}:${httpPort}` : null,
    httpsLanUrl: lanIp ? `https://${lanIp}:${httpsPort}` : null,
    httpsProxyActive,
    recommendedScheme,
    backendHealthy,
    backendPort,
    httpsPort,
  });
}
