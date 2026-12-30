import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";

export const dynamic = "force-dynamic";

function isLoopbackHost(hostHeader: string | null, forwardedFor: string | null): boolean {
  const host = (hostHeader || "").toLowerCase().split(":")[0];
  if (host !== "localhost" && host !== "127.0.0.1" && host !== "::1") {
    return false;
  }
  if (forwardedFor) {
    const first = (forwardedFor.split(",")[0] ?? "").trim();
    if (
      first !== "127.0.0.1" &&
      first !== "::1" &&
      first !== "::ffff:127.0.0.1"
    ) {
      return false;
    }
  }
  return true;
}

export async function POST(req: NextRequest) {
  const host = req.headers.get("host");
  const xff = req.headers.get("x-forwarded-for");
  if (!isLoopbackHost(host, xff)) {
    return NextResponse.json(
      { detail: "Operator bridge is restricted to MacBook localhost admin sessions." },
      { status: 403 }
    );
  }

  const secret =
    process.env.LOGICORE_JWT_SECRET ||
    "dev-only-change-in-production-logicore-secret-key-2026";
  const proof = crypto
    .createHmac("sha256", secret)
    .update("logicore-local-bridge-2026")
    .digest("hex");

  const backendBase =
    process.env.INTERNAL_API_BASE_URL?.replace(/\/$/, "") || "http://127.0.0.1:8000";

  try {
    const upstream = await fetch(`${backendBase}/api/auth/local-bridge`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Local-Bridge-Proof": proof,
      },
      cache: "no-store",
    });
    const body = await upstream.json();
    return NextResponse.json(body, { status: upstream.status });
  } catch (err) {
    return NextResponse.json(
      {
        detail:
          err instanceof Error
            ? `FastAPI backend unreachable on ${backendBase}: ${err.message}`
            : "Backend unavailable",
      },
      { status: 503 }
    );
  }
}
