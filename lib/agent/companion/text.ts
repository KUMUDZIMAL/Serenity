import type { BaseMessage } from "@langchain/core/messages";

export function messageText(message: BaseMessage | undefined): string {
  if (!message) return "";
  const content = message.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((block) => {
        if (typeof block === "string") return block;
        if (block && typeof block === "object" && "text" in block) {
          return typeof block.text === "string" ? block.text : "";
        }
        return "";
      })
      .join("");
  }
  return "";
}

export function lastAssistantText(messages: BaseMessage[] | undefined): string {
  if (!Array.isArray(messages)) return "";
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.getType() === "ai") {
      const text = messageText(message);
      if (text.trim()) return text.trim();
    }
  }
  return "";
}
