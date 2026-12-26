import { ChatGroq } from "@langchain/groq";

declare global {
  var _plannerModel: ChatGroq | undefined;
  var _nudgeModel: ChatGroq | undefined;
}

export function getPlannerModel(): ChatGroq {
  if (!globalThis._plannerModel) {
    globalThis._plannerModel = new ChatGroq({
      apiKey: process.env.GROQ_API_KEY || "missing-groq-key",
      model: process.env.PLANNER_MODEL || "openai/gpt-oss-120b",
      temperature: 0.4,
      maxTokens: 2048,
      maxRetries: 1,
    });
  }
  return globalThis._plannerModel;
}

export function getNudgeModel(): ChatGroq {
  if (!globalThis._nudgeModel) {
    globalThis._nudgeModel = new ChatGroq({
      apiKey: process.env.GROQ_API_KEY || "missing-groq-key",
      model: process.env.NUDGE_MODEL || "openai/gpt-oss-20b",
      temperature: 0.5,
      maxTokens: 2048,
      maxRetries: 1,
      reasoningEffort: "low",
    });
  }
  return globalThis._nudgeModel;
}
