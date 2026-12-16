import { NextRequest, NextResponse } from "next/server";

const ALLOWED_LANG_CODES: Record<string, string> = {
  en: "en",
  ta: "ta",
  hi: "hi",
  te: "te",
  ml: "ml",
  kn: "kn",
};

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const rawLang =
    (searchParams.get("lang") || "en").split("-")[0]?.toLowerCase() ?? "en";
  const tl = ALLOWED_LANG_CODES[rawLang];
  const text = (searchParams.get("text") || "").trim().slice(0, 195);

  if (!tl || !text) {
    return NextResponse.json(
      { error: "Invalid language or empty text" },
      { status: 400 }
    );
  }

  try {
    const ttsUrl = new URL("https://translate.google.com/translate_tts");
    ttsUrl.searchParams.set("ie", "UTF-8");
    ttsUrl.searchParams.set("tl", tl);
    ttsUrl.searchParams.set("client", "tw-ob");
    ttsUrl.searchParams.set("q", text);

    const upstream = await fetch(ttsUrl.toString(), {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Referer: "https://translate.google.com/",
      },
      cache: "force-cache",
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { error: `Upstream TTS returned ${upstream.status}` },
        { status: 503 }
      );
    }

    const arrayBuffer = await upstream.arrayBuffer();
    if (arrayBuffer.byteLength < 100) {
      return NextResponse.json(
        { error: "Upstream TTS returned empty audio" },
        { status: 503 }
      );
    }

    return new NextResponse(arrayBuffer, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=86400",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "TTS service unreachable" },
      { status: 503 }
    );
  }
}
