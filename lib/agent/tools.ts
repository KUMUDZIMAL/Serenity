import mongoose from "mongoose";
import { tool } from "langchain";
import { interrupt } from "@langchain/langgraph";
import { z } from "zod";
import User from "@/models/User";
import Analysis from "@/models/Analysis";
import Analysis2 from "@/models/Analysis2";
import { CRISIS_RESPONSE } from "./crisis";

export const planDaySchema = z.object({
  day: z.number().int().min(1).max(7).describe("Day number, 1 to 7"),
  focus: z.string().describe("One-line theme for this day, e.g. 'Sleep regulation'"),
  actions: z
    .array(z.string())
    .min(1)
    .max(5)
    .describe("2-4 small, concrete, achievable actions for the day"),
  sleepTargetHours: z
    .number()
    .optional()
    .describe("Sleep target in hours for this day if relevant"),
  waterTargetGlasses: z
    .number()
    .optional()
    .describe("Water intake target in glasses for this day if relevant"),
});

export const carePlanSchema = z.object({
  title: z.string().describe("Short, motivating title for the 7-day plan"),
  summary: z
    .string()
    .describe("2-3 sentence rationale linking the plan to the user's actual data"),
  goals: z.array(z.string()).min(2).max(4).describe("Overall goals for the week"),
  days: z
    .array(planDaySchema)
    .min(7)
    .max(7)
    .describe("Exactly 7 daily entries, day 1 through day 7"),
});

export type CarePlan = z.infer<typeof carePlanSchema>;

export interface PlanApproval {
  approved: boolean;
  feedback?: string;
}

export function buildPlannerTools(userId: string) {
  const objectId = () => new mongoose.Types.ObjectId(userId);

  const getUserProfile = tool(
    async () => {
      const user = await User.findById(userId).select("username age gender").lean();
      if (!user) return JSON.stringify({ error: "User not found" });
      return JSON.stringify({
        username: user.username,
        age: user.age,
        gender: user.gender,
      });
    },
    {
      name: "get_user_profile",
      description:
        "Returns the logged-in user's basic profile (username, age, gender). Call this first.",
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
        return JSON.stringify({
          entries: [],
          note: "No mood check-ins in this period. Ask the user to log moods via Input1/Dashboard.",
        });
      }
      const summary: Record<string, string[]> = {};
      for (const row of rows) {
        (summary[row.date] ||= []).push(row.mood);
      }
      return JSON.stringify({
        entries: Object.entries(summary).map(([date, moods]) => ({ date, moods })),
        total: rows.length,
      });
    },
    {
      name: "get_mood_history",
      description:
        "Reads the user's mood check-in history from the last N days (default 14). Returns dates with logged mood labels. Call this before drafting or revising any plan.",
      schema: z.object({
        days: z.number().int().min(1).max(90).default(14).describe("Look-back window in days"),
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
        return JSON.stringify({
          logs: [],
          note: "No daily wellness entries yet (sleep, water, calories, emotions). Tell the user to fill Input2.",
        });
      }
      return JSON.stringify({
        logs: rows.map((r) => ({
          date: new Date(r.createdAt as unknown as string).toISOString().slice(0, 10),
          emotions: r.emotion,
          sleepHours: Number(r.sleep) || r.sleep,
          waterGlasses: Number(r.water) || r.water,
          calories: Number(r.calories) || r.calories,
          betterMe: r.betterMe,
          note: r.quickNote,
        })),
        total: rows.length,
      });
    },
    {
      name: "get_wellness_logs",
      description:
        "Reads the user's daily wellness entries from the last N days (default 14): emotions, sleep hours, water, calories, gratitude notes. Call this before drafting or revising any plan.",
      schema: z.object({
        days: z.number().int().min(1).max(90).default(14).describe("Look-back window in days"),
      }),
    }
  );

  const getCrisisSupport = tool(
    async () => CRISIS_RESPONSE,
    {
      name: "get_crisis_support",
      description:
        "Returns official crisis helpline text. Use ONLY when the user explicitly mentions suicide, self-harm, or immediate danger. Never use it for general sadness, low mood, stress, or anxiety.",
      schema: z.object({}),
    }
  );

  const submitPlan = tool(
    async (plan: CarePlan) => {
      const decision = interrupt<{ type: "plan_approval"; plan: CarePlan }, PlanApproval>({
        type: "plan_approval",
        plan,
      });
      if (decision && decision.approved) {
        return JSON.stringify({ status: "approved" });
      }
      return JSON.stringify({
        status: "rejected",
        feedback: decision?.feedback || "No feedback given",
      });
    },
    {
      name: "submit_plan",
      description:
        "Submits the 7-day care plan for the user's approval. The run pauses until the user approves or rejects it. After reading the tool result: if approved, confirm briefly; if rejected, revise the plan using the feedback and call submit_plan again.",
      schema: carePlanSchema,
    }
  );

  return [getUserProfile, getMoodHistory, getWellnessLogs, getCrisisSupport, submitPlan];
}
