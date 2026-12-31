import { NextResponse } from "next/server";
import Groq from "groq-sdk";

const MAX_BYTES = 20 * 1024 * 1024;

export async function transcribeAudioRequest(
  req: Request,
  filename = "audio.webm"
): Promise<NextResponse> {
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
      return NextResponse.json(
        { error: "Recording is too large. Keep it under 20 MB." },
        { status: 413 }
      );
    }

    const requested = String(form.get("language") ?? "auto");
    const language = requested === "hi" || requested === "en" ? requested : undefined;

    const buffer = Buffer.from(await audio.arrayBuffer());
    const file = new File([buffer], filename, {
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
    console.error(`Error transcribing audio (${filename}):`, error);
    return NextResponse.json(
      { error: "Could not transcribe the recording. Please try again." },
      { status: 502 }
    );
  }
}
