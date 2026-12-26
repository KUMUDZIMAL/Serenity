import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import { CRISIS_RESPONSE } from "../crisis";
import { decideNudge, NudgeEvent } from "./nudge";
import { assessSafety } from "./safety";
import type { NudgeDecision, SafetyAssessment } from "./schemas";

export interface CompanionResult {
  crisis: boolean;
  crisisText?: string;
  nudge: NudgeDecision | null;
  risk: SafetyAssessment | null;
}

const CompanionState = Annotation.Root({
  eventType: Annotation<NudgeEvent["type"]>(),
  payload: Annotation<Record<string, unknown>>(),
  language: Annotation<string>(),
  useJournalMemory: Annotation<boolean>(),
  risk: Annotation<SafetyAssessment | null>(),
  nudge: Annotation<NudgeDecision | null>(),
  crisis: Annotation<boolean>(),
});

export async function runCompanion(
  userId: string,
  event: NudgeEvent
): Promise<CompanionResult> {
  const safetyNode = async (state: typeof CompanionState.State) => {
    const query = String(state.payload?.query ?? "").trim();
    if (!query) return { risk: null };
    try {
      return { risk: await assessSafety(userId, query) };
    } catch (error) {
      console.warn("[companion] safety agent failed, continuing without escalation", error);
      return { risk: null };
    }
  };

  const nudgeNode = async (state: typeof CompanionState.State) => {
    const nudge = await decideNudge(userId, {
      type: state.eventType,
      payload: state.payload,
      language: state.language,
      useJournalMemory: state.useJournalMemory,
    });
    return { nudge };
  };

  const crisisNode = async () => ({ crisis: true, nudge: null });

  const graph = new StateGraph(CompanionState)
    .addNode("assess_safety", safetyNode)
    .addNode("build_nudge", nudgeNode)
    .addNode("escalate", crisisNode)
    .addConditionalEdges(
      START,
      (state: typeof CompanionState.State) => (state.eventType === "search" ? "assess_safety" : "build_nudge"),
      ["assess_safety", "build_nudge"]
    )
    .addConditionalEdges(
      "assess_safety",
      (state: typeof CompanionState.State) =>
        state.risk?.escalate || state.risk?.riskLevel === "high" ? "escalate" : "build_nudge",
      ["escalate", "build_nudge"]
    )
    .addEdge("build_nudge", END)
    .addEdge("escalate", END)
    .compile();

  const result = await graph.invoke({
    eventType: event.type,
    payload: event.payload,
    language: event.language,
    useJournalMemory: event.useJournalMemory,
    risk: null,
    nudge: null,
    crisis: false,
  });

  return {
    crisis: Boolean(result.crisis),
    crisisText: result.crisis ? CRISIS_RESPONSE : undefined,
    nudge: result.nudge ?? null,
    risk: result.risk ?? null,
  };
}
