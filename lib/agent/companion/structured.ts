import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { z } from "zod";
import { getNudgeModel } from "../model";
import { isRateLimitError, retryDelayMs } from "../contextGuard";

function isTruncatedJsonError(error: unknown): boolean {
  const text = error instanceof Error ? error.message : String(error);
  return /json_validate_failed|max completion tokens reached|failed to generate json/i.test(text);
}

export async function structuredCall<T extends z.ZodTypeAny>(
  schema: T,
  systemPrompt: string,
  userContent: string,
  maxAttempts = 4
): Promise<z.infer<T> | null> {
  const runnable = getNudgeModel().withStructuredOutput(schema, {
    name: "respond",
    method: "jsonSchema",
  });

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const result = await runnable.invoke([
        new SystemMessage(systemPrompt),
        new HumanMessage(userContent),
      ]);
      return result as z.infer<T>;
    } catch (error) {
      const transient = isRateLimitError(error) || isTruncatedJsonError(error);
      if (!transient || attempt === maxAttempts) throw error;
      const wait = Math.min(Math.max(retryDelayMs(error) + 1000, 2000), 25000);
      console.warn(`[companion] structured call retry in ${Math.round(wait)}ms`);
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }

  return null;
}
