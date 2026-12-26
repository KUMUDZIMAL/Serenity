import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { getUserId } from "@/lib/auth";
import { dbConnect } from "@/lib/mongodb";
import { getOrCreateSettings, startOfToday, todayKey } from "@/lib/extension";
import ScreenTimeDaily from "@/models/ScreenTimeDaily";
import Analysis from "@/models/Analysis";
import Analysis2 from "@/models/Analysis2";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const userId = getUserId(req);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    await dbConnect();
    const objectId = new mongoose.Types.ObjectId(userId);
    const settings = await getOrCreateSettings(userId);
    const date = todayKey();
    const since = startOfToday();

    const [screen, moodCount, wellnessCount] = await Promise.all([
      ScreenTimeDaily.findOne({ userId: objectId, date }).lean<{
        totalActiveSec?: number;
      } | null>(),
      Analysis.countDocuments({ userId: objectId, createdAt: { $gte: since } }),
      Analysis2.countDocuments({ userId: objectId, createdAt: { $gte: since } }),
    ]);

    return NextResponse.json({
      date,
      screenMinutes: Math.round((screen?.totalActiveSec ?? 0) / 60),
      moodLogged: moodCount > 0,
      wellnessLogged: wellnessCount > 0,
      settings,
    });
  } catch (error) {
    console.error("Error in GET /api/extension/status:", error);
    return NextResponse.json({ error: "Could not load status" }, { status: 500 });
  }
}
