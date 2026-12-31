import { NextRequest, NextResponse } from "next/server";
import jwt, { JwtPayload } from "jsonwebtoken";
import mongoose from "mongoose";
import { dbConnect } from "@/lib/mongodb";
import CalmSession from "@/models/CalmSession";
import User from "@/models/User";

const TOOLS = ["breathe", "ground", "meditate", "ai"] as const;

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

function parseMood(value: unknown): number | null {
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  const rounded = Math.round(num);
  if (rounded < 1 || rounded > 10) return null;
  return rounded;
}

export async function GET(req: NextRequest) {
  const userId = getUserId(req);
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await dbConnect();
    const objectId = new mongoose.Types.ObjectId(userId);
    const [sessions, total, aggregate] = await Promise.all([
      CalmSession.find({ userId: objectId }).sort({ createdAt: -1 }).limit(20).lean(),
      CalmSession.countDocuments({ userId: objectId }),
      CalmSession.aggregate([
        { $match: { userId: objectId } },
        {
          $group: {
            _id: null,
            totalSeconds: { $sum: "$durationSec" },
            avgMoodBefore: { $avg: "$moodBefore" },
            avgMoodAfter: { $avg: "$moodAfter" },
            maxBreathingSec: {
              $max: { $cond: [{ $eq: ["$tool", "breathe"] }, "$durationSec", 0] },
            },
            totalBreathingSec: {
              $sum: { $cond: [{ $eq: ["$tool", "breathe"] }, "$durationSec", 0] },
            },
          },
        },
      ]),
    ]);
    const totalSeconds = Math.round(Number(aggregate[0]?.totalSeconds ?? 0));
    const avgMoodBefore =
      aggregate[0]?.avgMoodBefore != null
        ? Math.round(Number(aggregate[0].avgMoodBefore) * 10) / 10
        : 0;
    const avgMoodAfter =
      aggregate[0]?.avgMoodAfter != null
        ? Math.round(Number(aggregate[0].avgMoodAfter) * 10) / 10
        : 0;
    const maxBreathingSec = Math.round(Number(aggregate[0]?.maxBreathingSec ?? 0));
    const totalBreathingSec = Math.round(Number(aggregate[0]?.totalBreathingSec ?? 0));
    return NextResponse.json({
      sessions,
      total,
      totalSeconds,
      avgMoodBefore,
      avgMoodAfter,
      maxBreathingSec,
      totalBreathingSec,
    });
  } catch (error) {
    console.error("Error in GET /api/calm/session:", error);
    return NextResponse.json({ error: "Could not load calm sessions" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const userId = getUserId(req);
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json().catch(() => null);
    const tool = String(body?.tool ?? "");
    if (!TOOLS.includes(tool as (typeof TOOLS)[number])) {
      return NextResponse.json({ error: "Valid calm tool is required" }, { status: 400 });
    }

    const moodBefore = parseMood(body?.moodBefore);
    const moodAfter = parseMood(body?.moodAfter);
    if (moodBefore === null || moodAfter === null) {
      return NextResponse.json({ error: "Mood must be between 1 and 10" }, { status: 400 });
    }

    const rawDuration = Number(body?.durationSec);
    const durationSec = Number.isFinite(rawDuration)
      ? Math.min(Math.max(Math.round(rawDuration), 0), 7200)
      : 0;
    const pattern =
      typeof body?.pattern === "string" ? body.pattern.trim().slice(0, 60) : undefined;
    const notes =
      typeof body?.notes === "string" ? body.notes.trim().slice(0, 5000) : undefined;

    await dbConnect();
    const user = await User.findById(userId);
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const session = await CalmSession.create({
      userId: user._id,
      username: user.username,
      tool: tool as (typeof TOOLS)[number],
      pattern: pattern || undefined,
      moodBefore,
      moodAfter,
      durationSec,
      notes: notes || undefined,
    });

    return NextResponse.json({ session }, { status: 201 });
  } catch (error) {
    console.error("Error in POST /api/calm/session:", error);
    return NextResponse.json({ error: "Could not save calm session" }, { status: 500 });
  }
}
