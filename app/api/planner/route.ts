import { NextRequest, NextResponse } from "next/server";
import jwt, { JwtPayload } from "jsonwebtoken";
import { Command } from "@langchain/langgraph";
import { AIMessage, BaseMessage, ToolMessage } from "@langchain/core/messages";
import {
  createPlannerAgent,
  plannerThreadId,
  extractPlan,
  extractApproval,
  toTranscript,
} from "@/lib/agent/planner";
import { detectCrisis, CRISIS_RESPONSE } from "@/lib/agent/crisis";
import { isRateLimitError } from "@/lib/agent/contextGuard";
import { ingestMemory } from "@/lib/agent/companion/retriever";
import { dbConnect } from "@/lib/mongodb";
import type { CarePlan } from "@/lib/agent/tools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function authenticate(req: NextRequest): string | null {
  const token = req.cookies.get("token")?.value;
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET as string) as JwtPayload;
    if (!decoded?.id) return null;
    return String(decoded.id);
  } catch {
    return null;
  }
}

function readInterrupts(state: {
  tasks?: Array<{ interrupts?: Array<{ value?: unknown }> }>;
}): Array<{ value?: unknown }> {
  const tasks = state.tasks ?? [];
  return tasks.flatMap((task) => task.interrupts ?? []);
}

function readMessages(state: { values?: { messages?: BaseMessage[] } }): BaseMessage[] {
  return state.values?.messages ?? [];
}

function isPlanInterrupt(value: unknown): value is { type: string; plan: CarePlan } {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as { type?: unknown }).type === "plan_approval"
  );
}

type Send = (payload: Record<string, unknown>) => void;

async function streamRun(
  send: Send,
  agent: Awaited<ReturnType<typeof createPlannerAgent>>,
  input: Record<string, unknown>,
  config: Record<string, unknown>
) {
  const run = await agent.stream(input as never, {
    ...config,
    streamMode: ["messages", "updates"],
    recursionLimit: 30,
  } as never);

  const seenActivity = new Set<string>();

  const extractText = (content: unknown): string =>
    typeof content === "string"
      ? content
      : Array.isArray(content)
        ? content
            .map((block: { type?: string; text?: string }) =>
              block?.type === "text" ? block.text ?? "" : ""
            )
            .join("")
        : "";

  const sendToken = (payload: unknown) => {
    if (!Array.isArray(payload)) return;
    const first = payload[0] as unknown;
    if (!first || typeof first !== "object") return;
    const ev = first as {
      event?: string;
      delta?: { type?: string; text?: string };
      id?: unknown;
      kwargs?: { content?: unknown };
      content?: unknown;
      _getType?: () => string;
    };

    if (typeof ev.event === "string") {
      if (ev.event === "content-block-delta" && ev.delta?.type === "text-delta" && ev.delta.text) {
        send({ type: "token", content: ev.delta.text });
      }
      return;
    }

    const idTail = Array.isArray(ev.id) ? ev.id[ev.id.length - 1] : undefined;
    const isAI =
      idTail === "AIMessage" ||
      idTail === "AIMessageChunk" ||
      (typeof ev._getType === "function" && ev._getType() === "ai");
    if (!isAI) return;

    const content =
      ev.kwargs && "content" in ev.kwargs ? ev.kwargs.content : ev.content;
    const text = extractText(content);
    if (text) send({ type: "token", content: text });
  };

  const sendUpdate = (record: unknown) => {
    if (!record || typeof record !== "object") return;
    const updateRecord = record as Record<string, unknown>;

    if ("__interrupt__" in updateRecord) {
      const items = Array.isArray(updateRecord.__interrupt__)
        ? updateRecord.__interrupt__
        : [updateRecord.__interrupt__];
      for (const item of items as Array<{ value?: { type?: string; plan?: unknown } }>) {
        const value = item?.value ?? (item as { type?: string });
        if (value && (value as { type?: string }).type === "plan_approval") {
          send({ type: "interrupt", plan: (value as { plan: unknown }).plan });
        }
      }
      return;
    }

    for (const [node, update] of Object.entries(updateRecord)) {
      const messages = (update as { messages?: BaseMessage[] } | null)?.messages;
      if (!Array.isArray(messages)) continue;
      for (const msg of messages) {
        const key = msg.id ?? `${node}:${msg.getType()}`;
        if (seenActivity.has(key)) continue;
        seenActivity.add(key);
        if (msg instanceof ToolMessage && msg.name) {
          send({ type: "activity", name: msg.name, status: "done" });
        } else if (msg instanceof AIMessage && msg.tool_calls?.length) {
          for (const call of msg.tool_calls) {
            send({ type: "activity", name: call.name, status: "start" });
          }
        }
      }
    }
  };

  for await (const chunk of run as AsyncIterable<unknown>) {
    if (Array.isArray(chunk) && typeof chunk[0] === "string") {
      const [mode, payload] = chunk as [string, unknown];
      if (mode === "messages") sendToken(payload);
      else if (mode === "updates") sendUpdate(payload);
      continue;
    }
    if (chunk && typeof chunk === "object") sendUpdate(chunk);
  }
}

export async function POST(req: NextRequest) {
  const userId = authenticate(req);
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { message?: string; resume?: { approved: boolean; feedback?: string } };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.message && !body.resume) {
    return NextResponse.json({ error: "message or resume is required" }, { status: 400 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const send: Send = (payload) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        } catch {
          closed = true;
        }
      };
      const close = () => {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      };

      try {
        if (body.message && detectCrisis(body.message)) {
          send({ type: "crisis", content: CRISIS_RESPONSE });
          send({ type: "done" });
          return;
        }

        await dbConnect();
        const agent = await createPlannerAgent(userId);
        const config = { configurable: { thread_id: plannerThreadId(userId) } };

        if (body.resume) {
          await streamRun(send, agent, new Command({ resume: body.resume }) as never, config);
        } else {
          await streamRun(
            send,
            agent,
            { messages: [{ role: "user", content: body.message }] },
            config
          );
        }

        const state = await agent.getState(config);
        const messages = readMessages(state);
        const plan = extractPlan(messages);

        if (body.resume?.approved && plan) {
          try {
            await ingestMemory(userId, {
              source: "plan",
              text: `Approved 7-day plan: ${plan.title}. ${plan.summary} Goals: ${plan.goals.join(
                "; "
              )}. ${plan.days
                .map((day) => `Day ${day.day} ${day.focus}: ${day.actions.join(", ")}`)
                .join(" | ")}`,
              tags: ["plan", "approved"],
            });
          } catch (memoryError) {
            console.warn("Could not store plan memory:", memoryError);
          }
        }

        send({
          type: "state",
          plan,
          approval: extractApproval(messages),
          transcript: toTranscript(messages),
        });
        send({ type: "done" });
      } catch (error) {
        console.error("Planner stream error:", error);
        send({
          type: "error",
          message: isRateLimitError(error)
            ? "I'm handling a lot of requests right now. Please try again in a few seconds."
            : error instanceof Error
              ? error.message
              : "Something went wrong running the planner",
        });
        send({ type: "done" });
      } finally {
        close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}

export async function GET(req: NextRequest) {
  const userId = authenticate(req);
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await dbConnect();
    const agent = await createPlannerAgent(userId);
    const config = { configurable: { thread_id: plannerThreadId(userId) } };
    const state = await agent.getState(config);

    const messages = readMessages(state);
    const pendingItem = readInterrupts(state).find((item) => isPlanInterrupt(item?.value));
    const pendingValue =
      pendingItem && isPlanInterrupt(pendingItem.value) ? pendingItem.value : null;

    return NextResponse.json({
      transcript: toTranscript(messages),
      plan: (pendingValue?.plan ?? extractPlan(messages)) || null,
      approval: extractApproval(messages),
      pendingInterrupt: Boolean(pendingValue),
      hasThread: messages.length > 0,
    });
  } catch (error) {
    console.error("Planner state error:", error);
    return NextResponse.json({ error: "Failed to load planner state" }, { status: 500 });
  }
}
