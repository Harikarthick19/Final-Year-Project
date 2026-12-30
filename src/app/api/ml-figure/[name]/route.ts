import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";

const ALLOWED_FIGURES = new Set([
  "model_comparison_eta.png",
  "gps_masking_ablation.png",
  "roc_pr_curves.png",
  "shap_importance.png",
]);

export async function GET(
  _req: Request,
  context: { params: Promise<{ name: string }> }
) {
  const { name } = await context.params;
  if (!ALLOWED_FIGURES.has(name)) {
    return new NextResponse("Not found", { status: 404 });
  }
  const filePath = path.join(process.cwd(), "ml", "reports", "figures", name);
  if (!fs.existsSync(filePath)) {
    return new NextResponse("Figure not generated yet", { status: 404 });
  }
  const buf = fs.readFileSync(filePath);
  return new NextResponse(buf, {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "no-store",
    },
  });
}
