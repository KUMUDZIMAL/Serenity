import Nudge, { NudgeType } from "@/models/Nudge";

export const NUDGE_COOLDOWN_MINUTES: Record<NudgeType, number> = {
  screen_time: 90,
  search: 30,
  nightly: 1440,
  crisis: 0,
  insight: 1440,
};

export const MAX_NUDGES_PER_DAY = 5;

export interface QuietHours {
  start: string;
  end: string;
}

function parseMinutes(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function isQuietHours(quiet: QuietHours, now = new Date()): boolean {
  const start = parseMinutes(quiet?.start ?? "");
  const end = parseMinutes(quiet?.end ?? "");
  if (start === null || end === null) return false;
  const current = now.getHours() * 60 + now.getMinutes();
  if (start === end) return false;
  if (start < end) return current >= start && current < end;
  return current >= start || current < end;
}

function startOfToday(now = new Date()): Date {
  const date = new Date(now);
  date.setHours(0, 0, 0, 0);
  return date;
}

export async function checkNudgePolicy(
  userId: string,
  type: NudgeType,
  quiet: QuietHours
): Promise<{ allowed: boolean; reason?: string }> {
  if (type === "crisis") return { allowed: true };

  if (isQuietHours(quiet) && type !== "nightly") {
    return { allowed: false, reason: "quiet_hours" };
  }

  const cooldownMinutes = NUDGE_COOLDOWN_MINUTES[type] ?? 60;
  if (cooldownMinutes > 0) {
    const since = new Date(Date.now() - cooldownMinutes * 60 * 1000);
    const recent = await Nudge.findOne({ userId, type, createdAt: { $gte: since } })
      .select("_id")
      .lean();
    if (recent) return { allowed: false, reason: "cooldown" };
  }

  const todayCount = await Nudge.countDocuments({
    userId,
    type: { $ne: "crisis" },
    createdAt: { $gte: startOfToday() },
  });
  if (todayCount >= MAX_NUDGES_PER_DAY) {
    return { allowed: false, reason: "daily_limit" };
  }

  return { allowed: true };
}
