import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";

export async function GET() {
  const manifestPath = path.join(process.cwd(), "ml", "artifacts", "manifest.json");
  if (!fs.existsSync(manifestPath)) {
    return NextResponse.json(
      {
        status: "MODEL_TRAINING_PENDING",
        message: "Run `python -m ml.scripts.run_all` to train models and export metrics.",
      },
      { status: 200 }
    );
  }
  try {
    const raw = fs.readFileSync(manifestPath, "utf-8");
    return NextResponse.json(JSON.parse(raw));
  } catch {
    return NextResponse.json({ status: "ERROR" }, { status: 500 });
  }
}
