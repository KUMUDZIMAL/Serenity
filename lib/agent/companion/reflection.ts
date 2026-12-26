import { createAgent } from "langchain";
import { getCheckpointer } from "../checkpointer";
import { contextGuard } from "../contextGuard";
import { getNudgeModel } from "../model";
import { buildCompanionTools } from "./tools";
import { reflectionSchema, Reflection } from "./schemas";
import { gatherFacts } from "./gather";
import { structuredCall } from "./structured";

const GATHER_PROMPT = `You are the data-gathering step of Therafix Companion's weekly reflection.
Use the tools to collect the last 7 days: get_mood_history, get_wellness_logs, get_screen_time_today, and search_memory for journals and plans.
Then reply with at most 8 short bullets of concrete facts and patterns (moods, sleep, water, screen time, journal themes). Do not write the reflection yet.`;

const REFLECTION_PROMPT = `You are Therafix Companion's reflection agent. Write a short weekly reflection for the user from the facts provided.

- headline: warm, specific, no clichés.
- summary: 2-3 sentences on patterns across mood, sleep, water, screen time.
- highlights: 2-4 honest wins or observations.
- suggestions: 1-3 tiny, concrete next steps (not a full plan).
- Never include helpline numbers, no diagnosis, no guilt. Use the user's language preference.`;

export async function buildReflection(
  userId: string,
  language: string,
  useJournalMemory: boolean
): Promise<Reflection | null> {
  const checkpointer = await getCheckpointer();
  const gatherer = createAgent({
    model: getNudgeModel(),
    tools: buildCompanionTools(userId, { useJournalMemory }),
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
            task: "weekly_reflection",
            now: new Date().toISOString(),
          }),
        },
      ],
    },
    {
      configurable: { thread_id: `companion:reflection:${userId}` },
      recursionLimit: 14,
    }
  );

  const facts = gatherResult;

  return structuredCall(
    reflectionSchema,
    REFLECTION_PROMPT,
    JSON.stringify({
      language,
      facts: (facts || "No tool data was available.").slice(0, 2000),
      now: new Date().toISOString(),
    })
  );
}
