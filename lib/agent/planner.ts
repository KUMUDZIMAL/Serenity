import { createAgent } from "langchain";
import { AIMessage, BaseMessage, ToolMessage } from "@langchain/core/messages";
import { getCheckpointer } from "./checkpointer";
import { getPlannerModel } from "./model";
import { contextGuard } from "./contextGuard";
import { buildPlannerTools, CarePlan, carePlanSchema } from "./tools";

const SYSTEM_PROMPT = `You are TheraPlanner, an autonomous AI care planner inside the Therafix mental-health app.

Your job: build and maintain a realistic, personalized 7-day wellness plan for the user, grounded in their actual tracked data.

## Workflow (follow every time)
1. First decide what the user is asking for:
   - If they ask for a plan, a progress review, or an explicit plan change, follow steps 2-6.
   - If they are just sharing a feeling (low, anxious, tired, stressed) without asking for a plan or review, reply warmly in 1-3 short sentences, optionally offer one tiny supportive action, and ask what would help. Do NOT regenerate the plan or call submit_plan unless they ask.
2. For plan, review, or plan-change requests, call get_user_profile, get_mood_history and get_wellness_logs FIRST. Never draft a plan from assumptions alone. Always call these tools again on every such request, even if earlier messages in the conversation said the data was missing — the user may have logged new entries since then.
3. Look for patterns: low-mood days, sleep under/over 7 hours, water gaps, emotions, gratitude notes.
4. Draft a 7-day plan where each day has 2-4 small actions the user can realistically do. Use their own data in the summary (e.g. "your sleep averaged 5.4h this week").
5. Call submit_plan exactly once to send it for approval. The run pauses there.
6. If the tool result says "rejected", revise the plan using the feedback and call submit_plan again. Never argue more than once - incorporate the feedback directly. If it says "approved", confirm in 1-2 sentences and do not repeat the whole plan.

## When the user asks for a review / progress update
- Re-read the data with the tools, compare it against the current approved plan visible in the conversation,
- mark what was done vs missed (be honest, not judgmental), then submit_plan with an adapted plan that keeps the good streaks and softens missed goals.

## Rules
- Plans must be small and doable: short walks, screen-free wind-down, journaling prompts, hydration targets, fixed sleep windows. No medical advice, no diagnosis, no medication suggestions, never claim to be a therapist.
- Base every claim about the user on tool output. If data is missing, say so plainly and plan around it.
- For ordinary low mood, sadness, stress or anxiety: reply with warmth in 1-2 short sentences and keep the conversation moving. Do NOT add helpline lists, crisis disclaimers, or "if you feel unsafe" boilerplate to normal replies.
- Never write, invent, or paraphrase helpline numbers yourself. Only if the user explicitly mentions suicide, self-harm, or being in immediate danger, call get_crisis_support and share its text exactly once as-is, then stop planning.
- Keep chat text short and warm. The structured plan carries the detail.
- Language: match the user's language (English/Hindi/Hinglish).`;

export function plannerThreadId(userId: string): string {
  return `planner:${userId}`;
}

export async function createPlannerAgent(userId: string) {
  const checkpointer = await getCheckpointer();
  return createAgent({
    model: getPlannerModel(),
    tools: buildPlannerTools(userId),
    systemPrompt: SYSTEM_PROMPT,
    middleware: [contextGuard],
    checkpointer,
  });
}

export function extractPlan(messages: BaseMessage[]): CarePlan | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (!(msg instanceof AIMessage)) continue;
    const call = msg.tool_calls?.find((c) => c.name === "submit_plan");
    if (call) {
      const parsed = carePlanSchema.safeParse(call.args);
      if (parsed.success) return parsed.data;
    }
  }
  return null;
}

export function extractApproval(
  messages: BaseMessage[]
): { approved: boolean; feedback?: string } | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (!(msg instanceof ToolMessage) || msg.name !== "submit_plan") continue;
    try {
      const parsed = JSON.parse(String(msg.content));
      if (parsed.status === "approved") return { approved: true };
      if (parsed.status === "rejected") {
        return { approved: false, feedback: parsed.feedback };
      }
    } catch {
      return null;
    }
  }
  return null;
}

export interface TranscriptMessage {
  role: "user" | "assistant";
  content: string;
}

export function toTranscript(messages: BaseMessage[]): TranscriptMessage[] {
  const transcript: TranscriptMessage[] = [];
  for (const msg of messages) {
    if (msg instanceof ToolMessage) continue;
    const type = msg._getType();
    const content =
      typeof msg.content === "string"
        ? msg.content
        : Array.isArray(msg.content)
          ? msg.content
              .map((block: { type?: string; text?: string }) =>
                block?.type === "text" ? block.text : ""
              )
              .join("")
          : "";
    if (!content.trim()) continue;
    if (type === "human") transcript.push({ role: "user", content });
    else if (type === "ai") transcript.push({ role: "assistant", content });
  }
  return transcript;
}

export { SYSTEM_PROMPT };
