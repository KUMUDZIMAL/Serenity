import type { BaseMessage } from "@langchain/core/messages";
import { lastAssistantText } from "./text";

type Agent = {
  invoke: (input: never, config: never) => Promise<{ messages?: BaseMessage[] }>;
};

function isToolCallFailure(error: unknown): boolean {
  const text = error instanceof Error ? error.message : String(error);
  return /tool_use_failed|failed to parse tool call/i.test(text);
}

export async function gatherFacts(
  agent: Agent,
  input: Record<string, unknown>,
  config: Record<string, unknown>
): Promise<string> {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const result = await agent.invoke(input as never, config as never);
      return lastAssistantText(result.messages);
    } catch (error) {
      if (!isToolCallFailure(error) || attempt === 3) throw error;
      console.warn(`[companion] malformed tool call, retry ${attempt}/2`);
      await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
    }
  }
  return "";
}
