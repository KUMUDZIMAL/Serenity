import { z } from "zod";

export const nudgeSchema = z.object({
  action: z
    .enum(["nudge", "ignore", "insight"])
    .describe("nudge = show one small card now; ignore = stay silent; insight = suggest a reflection"),
  severity: z.enum(["low", "medium", "high"]),
  title: z.string().min(2).max(80),
  message: z.string().min(2).max(240),
  ctaLabel: z.string().min(2).max(24),
  ctaHref: z.enum(["/calm", "/journal", "/planner", "/Input1", "/Input2", "/dashboard"]),
  cooldownMinutes: z.number().int().min(5).max(1440).nullish(),
  suggestedLimitMinutes: z.number().int().min(15).max(240).nullish(),
  reason: z.string().max(160).nullish(),
});

export type NudgeDecision = z.infer<typeof nudgeSchema>;

export const safetySchema = z.object({
  riskLevel: z.enum(["none", "low", "medium", "high"]),
  category: z.enum(["self_harm", "eating", "substance", "distress", "none"]),
  escalate: z.boolean().describe("true only for explicit self-harm, suicide, overdose, or immediate danger"),
  rationale: z.string().max(200),
});

export type SafetyAssessment = z.infer<typeof safetySchema>;

export const reflectionSchema = z.object({
  headline: z.string().min(2).max(80),
  summary: z.string().min(2).max(400),
  highlights: z.array(z.string().max(120)).min(2).max(4),
  suggestions: z
    .array(
      z.object({
        title: z.string().max(80),
        detail: z.string().max(160),
      })
    )
    .min(1)
    .max(3),
});

export type Reflection = z.infer<typeof reflectionSchema>;
