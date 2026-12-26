import { createMiddleware } from "langchain";
import {
  BaseMessage,
  getBufferString,
  trimMessages,
} from "@langchain/core/messages";

const HISTORY_TOKEN_BUDGET = 1600;
const MAX_ATTEMPTS = 4;
const MAX_WAIT_MS = 25000;

function approxTokens(messages: BaseMessage[]): number {
  return Math.ceil(getBufferString(messages).length / 4);
}

function errorText(error: unknown): string {
  if (error instanceof Error) {
    const status = (error as { status?: number }).status;
    return `${status ?? ""} ${error.message}`;
  }
  return String(error);
}

export function isRateLimitError(error: unknown): boolean {
  return /rate[_ ]?limit|429|too many requests/i.test(errorText(error));
}

export function retryDelayMs(error: unknown): number {
  const text = errorText(error);
  const inMessage = text.match(/try again in\s*([\d.]+)\s*(ms|s|seconds?)/i);
  if (inMessage) {
    const value = Number.parseFloat(inMessage[1]);
    return inMessage[2].toLowerCase() === "ms" ? value : value * 1000;
  }
  const inHeader = text.match(/retry[-_ ]?after[:\s]+([\d.]+)/i);
  if (inHeader) {
    const value = Number.parseFloat(inHeader[1]);
    return value > 100 ? value : value * 1000;
  }
  return 6000;
}

async function trimHistory(messages: BaseMessage[]): Promise<BaseMessage[]> {
  try {
    const trimmed = await trimMessages(messages, {
      maxTokens: HISTORY_TOKEN_BUDGET,
      tokenCounter: approxTokens,
      strategy: "last",
      startOn: "human",
      allowPartial: false,
    });
    if (trimmed.length > 0) return trimmed;
  } catch {
    /* fall back to the manual guard below */
  }

  const lastHuman = messages.map((message) => message._getType()).lastIndexOf("human");
  if (lastHuman >= 0) return messages.slice(lastHuman);
  return messages.slice(-6);
}

export const contextGuard = createMiddleware({
  name: "PlannerContextGuard",
  wrapModelCall: async (request, handler) => {
    const messages = await trimHistory(request.messages);

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      try {
        return await handler({ ...request, messages });
      } catch (error) {
        if (!isRateLimitError(error) || attempt === MAX_ATTEMPTS) throw error;
        const wait = Math.min(Math.max(retryDelayMs(error) + 1000, 2000), MAX_WAIT_MS);
        console.warn(
          `[planner] rate limited, retry ${attempt}/${MAX_ATTEMPTS - 1} in ${Math.round(wait)}ms`
        );
        await new Promise((resolve) => setTimeout(resolve, wait));
      }
    }

    throw new Error("Planner model call failed after retries");
  },
});
