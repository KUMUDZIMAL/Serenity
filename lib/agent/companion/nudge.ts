import { createAgent } from "langchain";
import { getCheckpointer } from "../checkpointer";
import { contextGuard } from "../contextGuard";
import { getNudgeModel } from "../model";
import { buildCompanionTools } from "./tools";
import { nudgeSchema, NudgeDecision } from "./schemas";
import { gatherFacts } from "./gather";
import { structuredCall } from "./structured";

const GATHER_PROMPT = `You are the data-gathering step of Therafix Companion.
The event payload already contains the current screen-time numbers, so use tools only for context:
- screen_time: get_recent_nudges.
- search: search_memory, get_recent_nudges, get_mood_history (7 days).
- nightly: get_mood_history (7 days), get_wellness_logs (7 days).
Then reply with at most 6 short bullets of concrete facts (numbers, dates, themes). Do not decide anything, do not advise, do not write a nudge.`;

const DECISION_PROMPT = `You are Therafix Companion, a warm, concise wellness companion. You decide whether to interrupt the user with one small card.

You receive the event JSON and a facts list gathered from the user's own data.
- action "nudge" only if a short card would genuinely help right now.
- action "ignore" if it would feel naggy or there is nothing useful to add.
- action "insight" if a reflection would help more than a nudge.
- severity reflects urgency, not risk level.
- Keep title <= 60 chars and message <= 240 chars, warm and specific. Use the user's numbers when relevant.
- Use the user's language preference: hinglish (natural Hinglish), en, or hi.
- Never include helpline numbers, never diagnose, never guilt-trip, no streak pressure.
- ctaHref: prefer /calm for a break, /journal to share, /planner to adjust the plan, /Input1 for mood, /Input2 for sleep/water/food.
- For search: be gentle and curious, never alarming, never diagnose, and never quote the query verbatim.
- For screen_time: suggest one tiny break and optionally an adaptive suggestedLimitMinutes (15-240).
- For nightly: if today's mood or sleep/water/food is missing, gently invite logging; otherwise acknowledge briefly.
- Avoid repeating recent nudges.
- If action is "ignore", still fill title, message, ctaLabel and ctaHref with a short harmless fallback.`;

export interface NudgeEvent {
  type: "screen_time" | "search" | "nightly";
  payload: Record<string, unknown>;
  language: string;
  useJournalMemory: boolean;
}

export async function decideNudge(
  userId: string,
  event: NudgeEvent
): Promise<NudgeDecision | null> {
  const checkpointer = await getCheckpointer();
  const gatherer = createAgent({
    model: getNudgeModel(),
    tools: buildCompanionTools(userId, { useJournalMemory: event.useJournalMemory }),
    systemPrompt: GATHER_PROMPT,
    middleware: [contextGuard],
    checkpointer,
  });

  const gatherResult = await gatherFacts(
    gatherer,
    {
      messages: [
        {
          role: "user",
          content: JSON.stringify({
            event: event.type,
            payload: event.payload,
            now: new Date().toISOString(),
          }),
        },
      ],
    },
    {
      configurable: { thread_id: `companion:nudge:${userId}` },
      recursionLimit: 14,
    }
  );

  const facts = gatherResult;

  return structuredCall(
    nudgeSchema,
    DECISION_PROMPT,
    JSON.stringify({
      event: event.type,
      payload: event.payload,
      language: event.language,
      facts: (facts || "No tool data was available.").slice(0, 1200),
      now: new Date().toISOString(),
    })
  );
}
