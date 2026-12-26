import { safetySchema, SafetyAssessment } from "./schemas";
import { structuredCall } from "./structured";

const SAFETY_PROMPT = `You are the Safety Agent inside Therafix, a mental-health companion.
Classify the user's text (a search query or journal snippet) for risk.

- riskLevel "high" + escalate true ONLY for explicit intent or strong signals of suicide, self-harm, overdose, or immediate danger.
- riskLevel "medium" for eating-disorder behaviours, substance misuse, or acute hopelessness without explicit intent.
- riskLevel "low" for ordinary sadness, stress, anxiety, insomnia, burnout.
- riskLevel "none" for neutral text.
- category: self_harm, eating, substance, distress, or none.
- rationale: one short sentence, no quotes of the raw text.

Never write helpline numbers. Never give advice. Classify only, using the schema.`;

export async function assessSafety(
  userId: string,
  text: string
): Promise<SafetyAssessment | null> {
  try {
    return await structuredCall(safetySchema, SAFETY_PROMPT, text.slice(0, 800), 3);
  } catch (error) {
    console.warn(`[companion] safety classification failed for ${userId}`, error);
    return null;
  }
}
