#!/usr/bin/env node
/**
 * LogiCore Single-Command Mobile Development Launcher (MacBook Pro M2 -> Mobile Phone)
 * Starts:
 *  1. Alembic schema upgrade + idempotent demo seed check
 *  2. FastAPI backend (0.0.0.0:8000) with WebSockets & Voice Connect
 *  3. Next.js frontend (0.0.0.0:3000)
 *  4. Local single-origin HTTPS reverse proxy (0.0.0.0:3443) for Service Workers,
 *     Web Push, and Browser Geolocation on iPhone & Android over Wi-Fi!
 */
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import https from "node:https";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";

const ROOT = process.cwd();
const CERTS_DIR = path.join(ROOT, ".certs");
const CERT_PATH = path.join(CERTS_DIR, "logicore-dev.crt");
const KEY_PATH = path.join(CERTS_DIR, "logicore-dev.key");
const CERT_META = path.join(CERTS_DIR, "cert-ip.txt");

const HTTPS_PORT = Number(process.env.MOBILE_HTTPS_PORT || "3443");
const FRONTEND_PORT = Number(process.env.PORT || "3000");
const BACKEND_PORT = Number(process.env.BACKEND_PORT || "8000");

function detectLanIp() {
  const ifaces = os.networkInterfaces();
  const candidates = [];
  for (const [name, addrs] of Object.entries(ifaces)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family !== "IPv4" || addr.internal) continue;
      if (addr.address.startsWith("169.254.")) continue;
      let priority = 10;
      if (name === "en0" || name.startsWith("wl")) priority = 1;
      else if (addr.address.startsWith("192.168.")) priority = 2;
      else if (addr.address.startsWith("10.")) priority = 3;
      candidates.push({ address: addr.address, priority });
    }
  }
  candidates.sort((a, b) => a.priority - b.priority);
  return candidates[0]?.address || "127.0.0.1";
}

function ensureTlsCert(lanIp) {
  fs.mkdirSync(CERTS_DIR, { recursive: true });
  const prevIp = fs.existsSync(CERT_META) ? fs.readFileSync(CERT_META, "utf8").trim() : "";
  if (fs.existsSync(CERT_PATH) && fs.existsSync(KEY_PATH) && prevIp === lanIp) {
    return { cert: fs.readFileSync(CERT_PATH), key: fs.readFileSync(KEY_PATH) };
  }

  const mkcertCheck = spawnSync("which", ["mkcert"], { encoding: "utf8" });
  if (mkcertCheck.status === 0) {
    console.log(`[LogiCore TLS] Generating trusted mkcert certificate for localhost & ${lanIp}...`);
    const res = spawnSync(
      "mkcert",
      ["-cert-file", CERT_PATH, "-key-file", KEY_PATH, "localhost", "127.0.0.1", "::1", lanIp],
      { stdio: "inherit" }
    );
    if (res.status === 0) {
      fs.writeFileSync(CERT_META, lanIp);
      return { cert: fs.readFileSync(CERT_PATH), key: fs.readFileSync(KEY_PATH) };
    }
  }

  console.log(`[LogiCore TLS] Generating multi-SAN OpenSSL dev certificate for localhost & ${lanIp}...`);
  const cnfPath = path.join(CERTS_DIR, "openssl.cnf");
  fs.writeFileSync(
    cnfPath,
    `[req]
default_bits = 2048
prompt = no
default_md = sha256
x509_extensions = v3_req
distinguished_name = dn

[dn]
CN = LogiCore Local Dev

[v3_req]
subjectAltName = @alt_names
keyUsage = digitalSignature, keyEncipherment
extendedKeyUsage = serverAuth

[alt_names]
DNS.1 = localhost
IP.1 = 127.0.0.1
IP.2 = ${lanIp}
`
  );
  const res = spawnSync(
    "openssl",
    [
      "req",
      "-x509",
      "-nodes",
      "-days",
      "365",
      "-newkey",
      "rsa:2048",
      "-keyout",
      KEY_PATH,
      "-out",
      CERT_PATH,
      "-config",
      cnfPath,
    ],
    { stdio: "inherit" }
  );
  if (res.status !== 0) {
    throw new Error("Failed to generate development TLS certificate via OpenSSL");
  }
  fs.writeFileSync(CERT_META, lanIp);
  return { cert: fs.readFileSync(CERT_PATH), key: fs.readFileSync(KEY_PATH) };
}

function resolveUpstreamPort(url = "/") {
  if (
    url.startsWith("/ws/voice-connect") ||
    url.startsWith("/ws/shipments") ||
    url.startsWith("/ws/track") ||
    url.startsWith("/api/driver/") ||
    url.startsWith("/api/tracking/") ||
    url.startsWith("/api/verification/") ||
    url.startsWith("/api/auth/") ||
    (url.startsWith("/api/voice-connect/") && !url.startsWith("/api/voice-connect/operator-session"))
  ) {
    return BACKEND_PORT;
  }
  return FRONTEND_PORT;
}

function startHttpsProxy(lanIp, tlsOpts) {
  const server = https.createServer(tlsOpts, (req, res) => {
    const targetPort = resolveUpstreamPort(req.url || "/");
    const proxyReq = http.request(
      {
        hostname: "127.0.0.1",
        port: targetPort,
        path: req.url,
        method: req.method,
        headers: {
          ...req.headers,
          "x-forwarded-proto": "https",
          "x-forwarded-host": req.headers.host || `${lanIp}:${HTTPS_PORT}`,
        },
      },
      (proxyRes) => {
        res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
        proxyRes.pipe(res, { end: true });
      }
    );
    proxyReq.on("error", () => {
      if (!res.headersSent) {
        res.writeHead(502, { "Content-Type": "text/plain" });
      }
      res.end("Upstream starting...");
    });
    req.pipe(proxyReq, { end: true });
  });

  // WebSocket Upgrade Tunneling (WSS -> local WS)
  server.on("upgrade", (req, socket, head) => {
    const targetPort = resolveUpstreamPort(req.url || "/");
    const upstream = net.connect(targetPort, "127.0.0.1", () => {
      const headerLines = [`${req.method} ${req.url} HTTP/${req.httpVersion}`];
      for (let i = 0; i < req.rawHeaders.length; i += 2) {
        headerLines.push(`${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}`);
      }
      upstream.write(headerLines.join("\r\n") + "\r\n\r\n");
      if (head && head.length) upstream.write(head);
      socket.pipe(upstream);
      upstream.pipe(socket);
    });
    upstream.on("error", () => socket.destroy());
    socket.on("error", () => upstream.destroy());
  });

  server.listen(HTTPS_PORT, "0.0.0.0", () => {
    console.log("");
    console.log("==============================================================");
    console.log("  LogiCore Voice Connect — Local Two-Device Dev Stack Ready   ");
    console.log("==============================================================");
    console.log(`  MacBook Admin (HTTP):   http://localhost:${FRONTEND_PORT}/admin/drivers`);
    console.log(`  MacBook Admin (HTTPS):  https://localhost:${HTTPS_PORT}/admin/drivers`);
    console.log(`  Mobile Phone (HTTPS):   https://${lanIp}:${HTTPS_PORT}/driver/connect`);
    console.log(`  Mobile Phone (HTTP):    http://${lanIp}:${FRONTEND_PORT}/driver/connect`);
    console.log(`  Backend API + WS:       http://0.0.0.0:${BACKEND_PORT}`);
    console.log("==============================================================");
    console.log("  Tip: Pair by scanning the QR code generated on MacBook Admin.");
    console.log("       On first HTTPS open on phone, accept the dev cert prompt.");
    console.log("==============================================================");
    console.log("");
  });

  return server;
}

function main() {
  const lanIp = detectLanIp();
  const venvPython = path.join(ROOT, ".venv", "bin", "python");
  const alembicBin = path.join(ROOT, ".venv", "bin", "alembic");

  if (fs.existsSync(alembicBin)) {
    spawnSync(alembicBin, ["-c", "backend/alembic.ini", "upgrade", "head"], {
      stdio: "inherit",
    });
  }
  if (fs.existsSync(venvPython)) {
    spawnSync(venvPython, ["-m", "backend.cli", "seed-demo"], { stdio: "inherit" });
  }

  const tlsOpts = ensureTlsCert(lanIp);
  const proxy = startHttpsProxy(lanIp, tlsOpts);

  const backend = spawn(
    venvPython,
    ["-m", "uvicorn", "backend.app.main:app", "--host", "0.0.0.0", "--port", String(BACKEND_PORT)],
    { stdio: "inherit", env: { ...process.env, LOGICORE_ENV: process.env.LOGICORE_ENV || "development" } }
  );

  const frontend = spawn(
    "npx",
    ["next", "dev", "--hostname", "0.0.0.0", "--port", String(FRONTEND_PORT)],
    { stdio: "inherit", env: { ...process.env, PORT: String(FRONTEND_PORT) } }
  );

  const shutdown = () => {
    proxy.close();
    backend.kill("SIGTERM");
    frontend.kill("SIGTERM");
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main();
