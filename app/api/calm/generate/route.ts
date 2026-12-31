import { NextRequest, NextResponse } from "next/server";
import Groq from "groq-sdk";
import jwt, { JwtPayload } from "jsonwebtoken";
import { dbConnect } from "@/lib/mongodb";
import { retrieveMemory } from "@/lib/agent/companion/retriever";
import { detectCrisis } from "@/lib/agent/crisis";

export const runtime = "nodejs";
export const maxDuration = 60;

const CRISIS_CALM_SCRIPT = `I hear how much pain you are in, and I am really glad you said it out loud. Please reach out to someone trained right now. Dial 112 in an emergency, or call KIRAN Mental Health Helpline at 1800-599-0019, available 24 by 7 and toll free. You can also call iCall at 9152987821 or AASRA at 9820466726. If you can, reach out to a trusted person nearby and stay with someone. You deserve support, and you do not have to face this alone.`;

function getUserId(req: NextRequest): string | null {
  const token = req.cookies.get("token")?.value;
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET as string) as JwtPayload;
    return decoded?.id ? String(decoded.id) : null;
  } catch {
    return null;
  }
}

function parseGeneratedScript(raw: string, hindi: boolean) {
  let parsed: { title?: unknown; tag?: unknown; script?: unknown } | null = null;
  try {
    parsed = JSON.parse(raw);
  } catch {
    const match = raw.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        parsed = JSON.parse(match[0]);
      } catch {
        parsed = null;
      }
    }
  }

  const title =
    typeof parsed?.title === "string" && parsed.title.trim()
      ? parsed.title.trim().slice(0, 80)
      : hindi
        ? "एक शांत पल"
        : "A calm moment for you";
  const tag =
    typeof parsed?.tag === "string" && parsed.tag.trim()
      ? parsed.tag.trim().slice(0, 24)
      : hindi
        ? "शांति"
        : "Calm";
  const script =
    typeof parsed?.script === "string" && parsed.script.trim()
      ? parsed.script.trim().slice(0, 4000)
      : raw.replace(/```(?:json)?/gi, "").trim().slice(0, 4000);

  if (!script) {
    throw new Error("Empty script generated");
  }
  return { title, tag, script };
}

export async function POST(req: NextRequest) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "Calm script generation is not configured" }, { status: 500 });
  }

  let body: { feeling?: unknown; language?: unknown } | null = null;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const feeling = String(body?.feeling ?? "").trim().slice(0, 300);
  if (!feeling) {
    return NextResponse.json({ error: "Tell us how you are feeling first." }, { status: 400 });
  }
  const language = body?.language === "hi" ? "hi" : "en";

  if (detectCrisis(feeling)) {
    return NextResponse.json({
      title: language === "hi" ? "अभी आपके लिए सहायता" : "Support for you right now",
      tag: language === "hi" ? "सहायता" : "Support",
      script: CRISIS_CALM_SCRIPT,
    });
  }

  let context = "";
  const userId = getUserId(req);
  if (userId) {
    try {
      await dbConnect();
      const memories = await retrieveMemory(userId, feeling, 3);
      const memoryText = memories
        .map((memory) => {
          const moodPart = memory.mood ? `, mood: ${memory.mood}` : "";
          return `- (${memory.date}${moodPart}) ${memory.text}`;
        })
        .join("\n");
      if (memoryText) {
        context = `\nRecent context from the user's journal and mood history. Use it gently to personalize the script, without quoting it verbatim:\n${memoryText}`;
      }
    } catch (memoryError) {
      console.warn("Could not load calm memory context:", memoryError);
    }
  }

  try {
    const groq = new Groq({ apiKey });
    const completion = await groq.chat.completions.create({
      model: process.env.CALM_MODEL || "openai/gpt-oss-120b",
      temperature: 0.7,
      max_tokens: 2048,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `You are Serenity's calm coach. Write a short guided calming or grounding script for how the user feels right now. Return ONLY a JSON object with keys "title" (short, under 60 characters), "tag" (one or two words), and "script" (150 to 240 words, about two minutes when read aloud). The script must be slow, warm, second person, sensory, and grounded in breathing, body relaxation, or grounding techniques. Do not use markdown, headings, lists, or emojis. Do not diagnose, mention medication, or mention being an AI. If the feeling suggests distress or hopelessness, gently encourage reaching out to a trusted person or a professional. ${
            language === "hi"
              ? "Write the title, tag, and script in natural Hindi using Devanagari."
              : "Write in simple English."
          }`,
        },
        {
          role: "user",
          content: `The user says they feel: ${feeling}${context}`,
        },
      ],
    });

    const raw = completion.choices[0]?.message?.content ?? "";
    const script = parseGeneratedScript(raw, language === "hi");
    return NextResponse.json(script);
  } catch (error) {
    console.error("Error in POST /api/calm/generate:", error);
    return NextResponse.json(
      { error: "Could not create a calm script right now. Please try again." },
      { status: 502 }
    );
  }
}
