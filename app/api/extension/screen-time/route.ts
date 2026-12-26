import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { getUserId } from "@/lib/auth";
import { dbConnect } from "@/lib/mongodb";
import { todayKey } from "@/lib/extension";
import ScreenTimeDaily from "@/models/ScreenTimeDaily";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface DomainInput {
  domain: string;
  seconds: number;
}

export async function POST(req: NextRequest) {
  const userId = getUserId(req);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(body.date ?? "")) ? String(body.date) : todayKey();

    const total = Number(body.totalActiveSec);
    if (!Number.isFinite(total) || total < 0 || total > 172800) {
      return NextResponse.json({ error: "Invalid totalActiveSec" }, { status: 400 });
    }

    const rawDomains = Array.isArray(body.domains) ? body.domains.slice(0, 200) : [];
    const domains: DomainInput[] = [];
    for (const item of rawDomains) {
      const domain = String(item?.domain ?? "")
        .trim()
        .toLowerCase()
        .replace(/^www\./, "");
      const seconds = Number(item?.seconds);
      if (!domain || !/^[a-z0-9.-]+$/.test(domain)) continue;
      if (!Number.isFinite(seconds) || seconds <= 0) continue;
      domains.push({ domain: domain.slice(0, 100), seconds: Math.round(seconds) });
    }

    await dbConnect();
    const doc = await ScreenTimeDaily.findOneAndUpdate(
      { userId: new mongoose.Types.ObjectId(userId), date },
      { $set: { totalActiveSec: Math.round(total), domains } },
      { upsert: true, new: true }
    ).lean<{ totalActiveSec?: number } | null>();

    return NextResponse.json({
      ok: true,
      date,
      totalMinutes: Math.round((doc?.totalActiveSec ?? 0) / 60),
    });
  } catch (error) {
    console.error("Error in POST /api/extension/screen-time:", error);
    return NextResponse.json({ error: "Could not save screen time" }, { status: 500 });
  }
}
