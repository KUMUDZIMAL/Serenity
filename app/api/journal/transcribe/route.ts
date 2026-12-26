import { NextRequest, NextResponse } from "next/server";
import jwt, { JwtPayload } from "jsonwebtoken";
import Groq from "groq-sdk";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BYTES = 20 * 1024 * 1024;

function isAuthorized(req: NextRequest): boolean {
  const token = req.cookies.get("token")?.value;
  if (!token) return false;
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET as string) as JwtPayload;
    return Boolean(decoded?.id);
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "Transcription is not configured" }, { status: 500 });
  }

  try {
    const form = await req.formData();
    const audio = form.get("audio");
    if (!(audio instanceof File) || audio.size === 0) {
      return NextResponse.json({ error: "Audio file is required" }, { status: 400 });
    }
    if (audio.size > MAX_BYTES) {
      return NextResponse.json({ error: "Recording is too large. Keep it under 20 MB." }, { status: 413 });
    }

    const requested = String(form.get("language") ?? "auto");
    const language = requested === "hi" || requested === "en" ? requested : undefined;

    const buffer = Buffer.from(await audio.arrayBuffer());
    const file = new File([buffer], "journal.webm", {
      type: audio.type || "audio/webm",
    });

    const groq = new Groq({ apiKey });
    const result = await groq.audio.transcriptions.create({
      file,
      model: "whisper-large-v3",
      response_format: "json",
      ...(language ? { language } : {}),
    });

    const transcript = (typeof result === "string" ? result : result.text ?? "").trim();
    return NextResponse.json({ transcript });
  } catch (error) {
    console.error("Error in POST /api/journal/transcribe:", error);
    return NextResponse.json(
      { error: "Could not transcribe the recording. Please try again." },
      { status: 502 }
    );
  }
}
