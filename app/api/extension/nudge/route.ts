import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { getUserId } from "@/lib/auth";
import { dbConnect } from "@/lib/mongodb";
import { getOrCreateSettings } from "@/lib/extension";
import { detectCrisis, CRISIS_RESPONSE } from "@/lib/agent/crisis";
import { checkNudgePolicy } from "@/lib/agent/nudgePolicy";
import { runCompanion } from "@/lib/agent/companion/graph";
import { isRateLimitError } from "@/lib/agent/contextGuard";
import Nudge from "@/models/Nudge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const TYPES = ["screen_time", "search", "nightly"] as const;
type EventType = (typeof TYPES)[number];

export async function POST(req: NextRequest) {
  const userId = getUserId(req);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const type = TYPES.includes(body.type) ? (body.type as EventType) : null;
    if (!type) {
      return NextResponse.json({ error: "type must be screen_time, search or nightly" }, { status: 400 });
    }

    const payload =
      body.payload && typeof body.payload === "object"
        ? (body.payload as Record<string, unknown>)
        : {};
    const preview = body.preview === true && type === "nightly";

    await dbConnect();
    const settings = await getOrCreateSettings(userId);
    const objectId = new mongoose.Types.ObjectId(userId);

    if (!settings.enabled) {
      return NextResponse.json({ shouldNudge: false, reason: "disabled" });
    }

    if (type === "search") {
      const query = String(payload.query ?? "").trim().slice(0, 300);
      if (query && detectCrisis(query)) {
        if (!preview) {
          await Nudge.create({
            userId: objectId,
            type: "crisis",
            severity: "high",
            title: "Crisis support shown",
            message: "Official crisis resources displayed after an explicit self-harm search.",
            meta: { category: "crisis" },
          });
        }
        return NextResponse.json({ shouldNudge: false, crisis: true, content: CRISIS_RESPONSE });
      }
    }

    if (!preview) {
      const policy = await checkNudgePolicy(userId, type, settings.quietHours);
      if (!policy.allowed) {
        return NextResponse.json({ shouldNudge: false, reason: policy.reason });
      }
    }

    const result = await runCompanion(userId, {
      type,
      payload,
      language: settings.language,
      useJournalMemory: settings.useJournalMemory,
    });

    if (result.crisis) {
      if (!preview) {
        await Nudge.create({
          userId: objectId,
          type: "crisis",
          severity: "high",
          title: "Crisis support shown",
          message: "Safety agent escalated to official crisis resources.",
          meta: { category: result.risk?.category ?? "crisis" },
        });
      }
      return NextResponse.json({ shouldNudge: false, crisis: true, content: result.crisisText });
    }

    const nudge = result.nudge;
    if (!nudge || nudge.action !== "nudge") {
      return NextResponse.json({
        shouldNudge: false,
        reason: nudge?.reason ?? nudge?.action ?? "no_nudge",
        decision: nudge,
        preview,
      });
    }

    if (!preview) {
      await Nudge.create({
        userId: objectId,
        type,
        severity: nudge.severity,
        title: nudge.title,
        message: nudge.message,
        ctaLabel: nudge.ctaLabel,
        ctaHref: nudge.ctaHref,
        meta: {
          cooldownMinutes: nudge.cooldownMinutes,
          suggestedLimitMinutes: nudge.suggestedLimitMinutes,
          riskLevel: result.risk?.riskLevel,
        },
      });
    }

    return NextResponse.json({
      shouldNudge: true,
      preview,
      nudge: {
        ...nudge,
        type,
        severity: result.risk?.riskLevel === "medium" ? "medium" : nudge.severity,
      },
      risk: result.risk,
    });
  } catch (error) {
    console.error("Error in POST /api/extension/nudge:", error);
    if (isRateLimitError(error)) {
      return NextResponse.json({ shouldNudge: false, reason: "busy" });
    }
    return NextResponse.json({ shouldNudge: false, reason: "error" }, { status: 500 });
  }
}
