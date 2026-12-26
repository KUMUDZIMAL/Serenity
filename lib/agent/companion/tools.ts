import mongoose from "mongoose";
import { tool } from "langchain";
import { z } from "zod";
import User from "@/models/User";
import Analysis from "@/models/Analysis";
import Analysis2 from "@/models/Analysis2";
import ScreenTimeDaily from "@/models/ScreenTimeDaily";
import Nudge from "@/models/Nudge";
import { retrieveMemory } from "./retriever";

function todayKey(now = new Date()): string {
  const date = new Date(now);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function buildCompanionTools(
  userId: string,
  options: { useJournalMemory: boolean }
) {
  const objectId = () => new mongoose.Types.ObjectId(userId);

  const getUserProfile = tool(
    async () => {
      const user = await User.findById(userId).select("username age gender").lean();
      if (!user) return JSON.stringify({ error: "User not found" });
      return JSON.stringify({ username: user.username, age: user.age, gender: user.gender });
    },
    {
      name: "get_user_profile",
      description: "Returns the user's basic profile (username, age, gender).",
      schema: z.object({}),
    }
  );

  const getMoodHistory = tool(
    async ({ days }) => {
      const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      const rows = await Analysis.aggregate([
        { $match: { userId: objectId(), createdAt: { $gte: since } } },
        {
          $project: {
            mood: 1,
            date: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          },
        },
        { $sort: { date: 1 } },
      ]);
      if (rows.length === 0) {
        return JSON.stringify({ entries: [], note: "No mood check-ins in this window." });
      }
      const summary: Record<string, string[]> = {};
      for (const row of rows) (summary[row.date] ||= []).push(row.mood);
      return JSON.stringify({
        entries: Object.entries(summary).map(([date, moods]) => ({ date, moods })),
        total: rows.length,
      });
    },
    {
      name: "get_mood_history",
      description: "Reads the user's mood check-ins for the last N days.",
      schema: z.object({
        days: z.number().int().min(1).max(30).default(7),
      }),
    }
  );

  const getWellnessLogs = tool(
    async ({ days }) => {
      const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      const rows = await Analysis2.find({ userId: objectId(), createdAt: { $gte: since } })
        .sort({ createdAt: -1 })
        .limit(30)
        .lean();
      if (rows.length === 0) {
        return JSON.stringify({ logs: [], note: "No sleep/water/food logs in this window." });
      }
      const sleeps = rows
        .map((row) => Number.parseFloat(String(row.sleep)))
        .filter((value) => Number.isFinite(value));
      const waters = rows
        .map((row) => Number.parseFloat(String(row.water)))
        .filter((value) => Number.isFinite(value));
      const avg = (values: number[]) =>
        values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : null;
      return JSON.stringify({
        days: rows.length,
        avgSleepHours: avg(sleeps),
        avgWaterGlasses: avg(waters),
        latest: rows.slice(0, 3).map((row) => ({
          date: new Date(row.createdAt).toISOString().slice(0, 10),
          sleep: row.sleep,
          water: row.water,
          calories: row.calories,
          emotion: row.emotion,
        })),
      });
    },
    {
      name: "get_wellness_logs",
      description: "Reads recent sleep, water, food and emotion logs and their averages.",
      schema: z.object({
        days: z.number().int().min(1).max(30).default(7),
      }),
    }
  );

  const getScreenTimeToday = tool(
    async () => {
      const doc = await ScreenTimeDaily.findOne({
        userId: objectId(),
        date: todayKey(),
      }).lean<{
        date: string;
        totalActiveSec: number;
        domains: Array<{ domain: string; seconds: number }>;
      } | null>();
      if (!doc) {
        return JSON.stringify({ date: todayKey(), totalMinutes: 0, topDomains: [] });
      }
      const topDomains = [...doc.domains]
        .sort((a, b) => b.seconds - a.seconds)
        .slice(0, 3)
        .map((item) => ({ domain: item.domain, minutes: Math.round(item.seconds / 60) }));
      return JSON.stringify({
        date: doc.date,
        totalMinutes: Math.round(doc.totalActiveSec / 60),
        topDomains,
      });
    },
    {
      name: "get_screen_time_today",
      description: "Returns today's tracked screen time total and top domains.",
      schema: z.object({}),
    }
  );

  const getRecentNudges = tool(
    async ({ limit }) => {
      const rows = await Nudge.find({ userId: objectId() })
        .sort({ createdAt: -1 })
        .limit(limit)
        .select("type title createdAt")
        .lean();
      return JSON.stringify({
        nudges: rows.map((row) => ({
          type: row.type,
          title: row.title,
          date: new Date(row.createdAt).toISOString(),
        })),
      });
    },
    {
      name: "get_recent_nudges",
      description: "Returns recent nudges so you do not repeat the same message.",
      schema: z.object({
        limit: z.number().int().min(1).max(10).default(5),
      }),
    }
  );

  const searchMemory = tool(
    async ({ query }) => {
      const sources = options.useJournalMemory
        ? undefined
        : (["plan", "nudge", "insight"] as const).slice();
      const rows = await retrieveMemory(userId, query, 4, sources ? [...sources] : undefined);
      return JSON.stringify({
        memories: rows.map((row) => ({
          source: row.source,
          date: row.date,
          mood: row.mood,
          text: row.text.slice(0, 300),
        })),
      });
    },
    {
      name: "search_memory",
      description:
        "Searches the user's private memory (journals, approved plans, past nudges) for relevant context. Use it to personalize nudges.",
      schema: z.object({
        query: z.string().min(1).max(160).describe("What to look for, e.g. 'sleep neend' or 'anxiety work'"),
      }),
    }
  );

  return [getUserProfile, getMoodHistory, getWellnessLogs, getScreenTimeToday, getRecentNudges, searchMemory];
}
