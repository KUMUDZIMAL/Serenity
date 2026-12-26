import { NextRequest, NextResponse } from "next/server";
import { getUserId } from "@/lib/auth";
import { dbConnect } from "@/lib/mongodb";
import { getOrCreateSettings } from "@/lib/extension";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const userId = getUserId(req);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    await dbConnect();
    const settings = await getOrCreateSettings(userId);
    return NextResponse.json({ settings });
  } catch (error) {
    console.error("Error in GET /api/extension/settings:", error);
    return NextResponse.json({ error: "Could not load settings" }, { status: 500 });
  }
}

function timeValue(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function clampNumber(value: unknown, min: number, max: number): number | null {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

export async function PUT(req: NextRequest) {
  const userId = getUserId(req);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    await dbConnect();
    await getOrCreateSettings(userId);

    const update: Record<string, unknown> = {};
    if (typeof body.enabled === "boolean") update.enabled = body.enabled;
    if (typeof body.concernDetection === "boolean") update.concernDetection = body.concernDetection;
    if (typeof body.sendQueryToAI === "boolean") update.sendQueryToAI = body.sendQueryToAI;
    if (typeof body.useJournalMemory === "boolean") update.useJournalMemory = body.useJournalMemory;

    const screenLimit = clampNumber(body.screenLimitMinutes, 15, 240);
    if (screenLimit !== null) update.screenLimitMinutes = screenLimit;
    const dailyLimit = clampNumber(body.dailyLimitMinutes, 30, 720);
    if (dailyLimit !== null) update.dailyLimitMinutes = dailyLimit;

    if (Array.isArray(body.monitoredDomains)) {
      update.monitoredDomains = body.monitoredDomains
        .map((domain: unknown) => String(domain).trim().toLowerCase())
        .map((domain: string) => domain.replace(/^https?:\/\//, "").replace(/\/.*$/, ""))
        .filter((domain: string) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain))
        .slice(0, 50);
    }

    if (body.quietHours && typeof body.quietHours === "object") {
      const start = timeValue(body.quietHours.start);
      const end = timeValue(body.quietHours.end);
      if (start && end) update.quietHours = { start, end };
    }

    const nightly = timeValue(body.nightlyTime);
    if (nightly) update.nightlyTime = nightly;

    if (["hinglish", "en", "hi"].includes(body.language)) update.language = body.language;

    const settings = await getOrCreateSettings(userId);
    Object.assign(settings, update);
    await settings.save();

    return NextResponse.json({ settings });
  } catch (error) {
    console.error("Error in PUT /api/extension/settings:", error);
    return NextResponse.json({ error: "Could not save settings" }, { status: 500 });
  }
}
