import { NextRequest, NextResponse } from "next/server";
import { getUserId } from "@/lib/auth";
import { dbConnect } from "@/lib/mongodb";
import { getOrCreateSettings } from "@/lib/extension";
import { buildReflection } from "@/lib/agent/companion/reflection";
import { ingestMemory } from "@/lib/agent/companion/retriever";
import { isRateLimitError } from "@/lib/agent/contextGuard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET(req: NextRequest) {
  const userId = getUserId(req);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    await dbConnect();
    const settings = await getOrCreateSettings(userId);

    const reflection = await buildReflection(
      userId,
      settings.language,
      settings.useJournalMemory
    );
    if (!reflection) {
      return NextResponse.json({ error: "Could not build a reflection" }, { status: 502 });
    }

    try {
      await ingestMemory(userId, {
        source: "insight",
        text: `${reflection.headline}. ${reflection.summary} Suggestions: ${reflection.suggestions
          .map((item) => item.title)
          .join("; ")}`,
        tags: ["weekly_reflection"],
      });
    } catch (memoryError) {
      console.warn("Could not store reflection memory:", memoryError);
    }

    return NextResponse.json({ reflection });
  } catch (error) {
    console.error("Error in GET /api/extension/insight:", error);
    if (isRateLimitError(error)) {
      return NextResponse.json({ error: "busy" }, { status: 503 });
    }
    return NextResponse.json({ error: "Could not build a reflection" }, { status: 500 });
  }
}
