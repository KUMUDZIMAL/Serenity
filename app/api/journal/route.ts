import { NextRequest, NextResponse } from "next/server";
import jwt, { JwtPayload } from "jsonwebtoken";
import mongoose from "mongoose";
import { dbConnect } from "@/lib/mongodb";
import JournalEntry from "@/models/JournalEntry";
import User from "@/models/User";
import { ingestMemory } from "@/lib/agent/companion/retriever";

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

export async function GET(req: NextRequest) {
  const userId = getUserId(req);
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await dbConnect();
    const entries = await JournalEntry.find({ userId })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    return NextResponse.json({ entries });
  } catch (error) {
    console.error("Error in GET /api/journal:", error);
    return NextResponse.json({ error: "Could not load journal entries" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const userId = getUserId(req);
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const transcript = String(body?.transcript ?? "").trim();
    if (!transcript) {
      return NextResponse.json({ error: "Transcript is required" }, { status: 400 });
    }
    if (transcript.length > 5000) {
      return NextResponse.json(
        { error: "Entry is too long. Keep it under 5000 characters." },
        { status: 400 }
      );
    }

    await dbConnect();
    const user = await User.findById(userId);
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const language = body?.language === "hi" ? "hi" : "en";
    const durationSec = Number(body?.durationSec);
    const mood = typeof body?.mood === "string" ? body.mood.slice(0, 40) : undefined;

    const entry = await JournalEntry.create({
      userId: user._id,
      username: user.username,
      transcript,
      language,
      durationSec: Number.isFinite(durationSec) && durationSec > 0 ? Math.round(durationSec) : 0,
      mood,
    });

    try {
      await ingestMemory(userId, {
        source: "journal",
        text: transcript,
        date: entry.createdAt,
        mood,
        tags: ["journal"],
      });
    } catch (memoryError) {
      console.warn("Could not store journal memory:", memoryError);
    }

    return NextResponse.json({ entry }, { status: 201 });
  } catch (error) {
    console.error("Error in POST /api/journal:", error);
    return NextResponse.json({ error: "Could not save journal entry" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const userId = getUserId(req);
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const id = req.nextUrl.searchParams.get("id");
  if (!id || !mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Valid entry id is required" }, { status: 400 });
  }

  try {
    await dbConnect();
    const result = await JournalEntry.deleteOne({ _id: id, userId });
    if (result.deletedCount === 0) {
      return NextResponse.json({ error: "Entry not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Error in DELETE /api/journal:", error);
    return NextResponse.json({ error: "Could not delete journal entry" }, { status: 500 });
  }
}
