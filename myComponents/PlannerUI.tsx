"use client";

import React, { useEffect, useRef, useState, FormEvent } from "react";
import {
  Send,
  Check,
  X,
  CalendarDays,
  Loader2,
  Sparkles,
  HeartPulse,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface DayPlan {
  day: number;
  focus: string;
  actions: string[];
  sleepTargetHours?: number;
  waterTargetGlasses?: number;
}

interface CarePlan {
  title: string;
  summary: string;
  goals: string[];
  days: DayPlan[];
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "activity";
  content: string;
  tool?: string;
  status?: "start" | "done";
  runId?: number;
}

interface Approval {
  approved: boolean;
  feedback?: string;
}

const TOOL_LABELS: Record<string, string> = {
  get_user_profile: "Reading your profile",
  get_mood_history: "Analysing mood history",
  get_wellness_logs: "Checking sleep & wellness logs",
  submit_plan: "Submitting plan for approval",
  get_crisis_support: "Fetching crisis support resources",
};

const SUGGESTIONS = ["Plan my week", "Review my progress", "I'm feeling anxious"];

export default function PlannerUI() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [plan, setPlan] = useState<CarePlan | null>(null);
  const [approval, setApproval] = useState<Approval | null>(null);
  const [pendingInterrupt, setPendingInterrupt] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [loadError, setLoadError] = useState("");

  const runIdRef = useRef(0);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    const restore = async () => {
      try {
        const res = await fetch("/api/planner", { credentials: "include" });
        if (!res.ok) throw new Error("Could not load your planner session");
        const data = await res.json();
        const restored: ChatMessage[] = (data.transcript || []).map(
          (m: { role: "user" | "assistant"; content: string }, i: number) => ({
            id: `t${i}`,
            role: m.role,
            content: m.content,
          })
        );
        if (restored.length === 0) {
          restored.push({
            id: "greeting",
            role: "assistant",
            content:
              "Hi, I'm TheraPlanner. I read your actual mood and wellness check-ins, then build a 7-day care plan you approve before it goes live. Try: \"Plan my week\".",
          });
        }
        setMessages(restored);
        if (data.plan) setPlan(data.plan);
        if (data.approval) setApproval(data.approval);
        setPendingInterrupt(Boolean(data.pendingInterrupt));
      } catch (error) {
        setLoadError(
          error instanceof Error ? error.message : "Could not load your planner session"
        );
      }
    };
    restore();
  }, []);

  const handleEvent = (data: Record<string, unknown>, runId: number) => {
    switch (data.type) {
      case "token": {
        const text = String(data.content ?? "");
        setMessages((prev) => {
          let index = -1;
          for (let i = prev.length - 1; i >= 0; i--) {
            if (prev[i].role === "assistant" && prev[i].runId === runId) {
              index = i;
              break;
            }
          }
          if (index === -1) {
            return [
              ...prev,
              { id: `m${runId}-${prev.length}`, role: "assistant", content: text, runId },
            ];
          }
          const copy = [...prev];
          copy[index] = { ...copy[index], content: copy[index].content + text };
          return copy;
        });
        break;
      }
      case "activity": {
        const tool = String(data.name ?? "tool");
        const status = data.status === "done" ? "done" : "start";
        setMessages((prev) => {
          if (status === "done") {
            for (let i = prev.length - 1; i >= 0; i--) {
              if (prev[i].role === "activity" && prev[i].tool === tool && prev[i].status === "start") {
                const copy = [...prev];
                copy[i] = { ...copy[i], status: "done" };
                return copy;
              }
            }
          }
          return [
            ...prev,
            { id: `a${runId}-${prev.length}`, role: "activity", content: "", tool, status, runId },
          ];
        });
        break;
      }
      case "interrupt": {
        setPlan(data.plan as CarePlan);
        setPendingInterrupt(true);
        setMessages((prev) => [
          ...prev,
          {
            id: `i${runId}-${prev.length}`,
            role: "assistant",
            content:
              "Your 7-day plan is ready — review it on the right. Approve it, or tell me what to change.",
            runId,
          },
        ]);
        break;
      }
      case "crisis": {
        setMessages((prev) => [
          ...prev,
          { id: `c${runId}`, role: "assistant", content: String(data.content ?? ""), runId },
        ]);
        break;
      }
      case "state": {
        if (data.plan) setPlan(data.plan as CarePlan);
        if (data.approval) setApproval(data.approval as Approval);
        break;
      }
      case "error": {
        setMessages((prev) => [
          ...prev,
          {
            id: `e${runId}`,
            role: "assistant",
            content: `⚠️ ${String(data.message ?? "Something went wrong")}`,
            runId,
          },
        ]);
        break;
      }
      default:
        break;
    }
  };

  const sendRequest = async (payload: Record<string, unknown>) => {
    const runId = ++runIdRef.current;
    setIsLoading(true);
    try {
      const response = await fetch("/api/planner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });

      if (!response.ok || !response.body) {
        const detail = await response.json().catch(() => null);
        throw new Error(detail?.error || "Request failed");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let separator = buffer.indexOf("\n\n");
        while (separator !== -1) {
          const raw = buffer.slice(0, separator);
          buffer = buffer.slice(separator + 2);
          const line = raw.trim();
          if (line.startsWith("data: ")) {
            try {
              handleEvent(JSON.parse(line.slice(6)), runId);
            } catch (parseError) {
              console.error("SSE parse error:", parseError);
            }
          }
          separator = buffer.indexOf("\n\n");
        }
      }
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err${runId}`,
          role: "assistant",
          content: `⚠️ ${error instanceof Error ? error.message : "Something went wrong"}`,
          runId,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const message = input.trim();
    if (!message || isLoading) return;
    setInput("");
    setMessages((prev) => [
      ...prev,
      { id: `u${runIdRef.current + 1}-${prev.length}`, role: "user", content: message },
    ]);
    await sendRequest({ message });
  };

  const handleApprove = async () => {
    if (isLoading) return;
    setPendingInterrupt(false);
    setFeedback("");
    await sendRequest({ resume: { approved: true } });
  };

  const handleReject = async () => {
    if (isLoading) return;
    setPendingInterrupt(false);
    await sendRequest({ resume: { approved: false, feedback: feedback.trim() } });
  };

  const approvalBadge = pendingInterrupt
    ? { label: "Awaiting your approval", className: "bg-amber-100 text-amber-800" }
    : approval?.approved
      ? { label: "Approved", className: "bg-green-100 text-green-800" }
      : approval
        ? { label: "Revision requested", className: "bg-red-100 text-red-700" }
        : { label: "Draft", className: "bg-violet-100 text-violet-700" };

  return (
    <div className="relative flex items-center justify-center w-screen min-h-screen p-4 sm:p-6">
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute w-96 h-96 bg-blue-400/30 rounded-full blur-3xl -top-20 -left-20"></div>
        <div className="absolute w-96 h-96 bg-purple-400/30 rounded-full blur-3xl top-40 left-60"></div>
        <div className="absolute w-80 h-80 bg-blue-500/30 rounded-full blur-3xl bottom-0 right-20"></div>
        <div className="absolute w-72 h-72 bg-purple-500/30 rounded-full blur-3xl -right-20 top-10"></div>
      </div>

      <div className="relative z-10 flex flex-col lg:flex-row w-full max-w-6xl gap-4">
        <div className="w-full lg:w-3/5 flex flex-col bg-white bg-opacity-60 shadow-lg rounded-xl backdrop-blur-md overflow-hidden">
          <div className="p-4 border-b border-gray-200 flex items-center space-x-3">
            <div className="w-9 h-9 rounded-full bg-violet-500 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-800 font-outfitLight">
                AI Care Planner
              </h2>
              <p className="text-xs text-slate-500 font-outfitRegular">
                Agentic planner · LangGraph + MongoDB checkpoint memory
              </p>
            </div>
            {isLoading && (
              <Loader2 className="w-4 h-4 ml-auto text-violet-500 animate-spin" />
            )}
          </div>

          <div className="flex-grow p-4 space-y-3 overflow-y-auto max-h-[65vh] min-h-[320px]">
            {loadError && (
              <div className="p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg font-outfitRegular">
                {loadError}
              </div>
            )}
            {messages.map((message) => {
              if (message.role === "activity") {
                return (
                  <div key={message.id} className="flex justify-center">
                    <span className="inline-flex items-center gap-2 text-xs text-violet-700 bg-violet-50 border border-violet-100 rounded-full px-3 py-1 font-outfitRegular">
                      {message.status === "start" ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Check className="w-3 h-3 text-green-600" />
                      )}
                      {TOOL_LABELS[message.tool || ""] || message.tool}
                    </span>
                  </div>
                );
              }
              return (
                <div
                  key={message.id}
                  className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] px-4 py-2 rounded-xl shadow-md whitespace-pre-wrap font-outfitRegular ${
                      message.role === "user"
                        ? "bg-violet-500 text-white rounded-br-none"
                        : "bg-violet-200 bg-opacity-90 text-slate-700 rounded-bl-none"
                    }`}
                  >
                    {message.content}
                  </div>
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>

          <div className="p-3 border-t border-gray-200 bg-white bg-opacity-80">
            <div className="flex flex-wrap gap-2 mb-2">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  disabled={isLoading}
                  onClick={() => setInput(suggestion)}
                  className="text-xs px-3 py-1 rounded-full border border-violet-200 text-violet-700 hover:bg-violet-50 font-outfitRegular disabled:opacity-50"
                >
                  {suggestion}
                </button>
              ))}
            </div>
            <form onSubmit={handleSubmit} className="flex w-full space-x-2">
              <Input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask TheraPlanner to plan or review your week..."
                className="flex-grow p-3 text-gray-900 bg-white border-gray-300 rounded-full bg-opacity-70 hover:border-gray-400 focus:ring-2 focus:ring-purple-500 font-outfitRegular"
              />
              <Button
                type="submit"
                disabled={isLoading}
                className="text-white bg-violet-500 rounded-full hover:bg-violet-600"
              >
                <Send className="w-5 h-5" />
              </Button>
            </form>
            <p className="mt-2 text-[11px] text-slate-500 text-center font-outfitRegular">
              Not a substitute for professional care. In a crisis, call 112 or 1800-599-0019.
            </p>
          </div>
        </div>

        <div className="w-full lg:w-2/5 flex flex-col bg-white bg-opacity-70 shadow-lg rounded-xl backdrop-blur-md p-4 max-h-[85vh] overflow-y-auto">
          <div className="flex items-center justify-between mb-3">
            <h3 className="flex items-center gap-2 text-slate-800 font-semibold font-outfitLight">
              <CalendarDays className="w-5 h-5 text-violet-600" />
              7-Day Care Plan
            </h3>
            {plan && (
              <span
                className={`text-[11px] px-2 py-1 rounded-full font-outfitRegular ${approvalBadge.className}`}
              >
                {approvalBadge.label}
              </span>
            )}
          </div>

          {!plan && (
            <div className="flex flex-col items-center justify-center text-center py-10 px-4 text-slate-500 font-outfitRegular">
              <HeartPulse className="w-10 h-10 mb-3 text-violet-300" />
              <p className="text-sm">
                No plan yet. The agent reads your mood and wellness check-ins, drafts a
                7-day plan, and waits for your approval before finalising it.
              </p>
            </div>
          )}

          {plan && (
            <div className="space-y-3">
              <div>
                <h4 className="text-base font-semibold text-slate-800 font-outfitRegular">
                  {plan.title}
                </h4>
                <p className="text-sm text-slate-600 mt-1 font-outfitRegular">{plan.summary}</p>
              </div>

              <div className="flex flex-wrap gap-2">
                {(plan.goals || []).map((goal, index) => (
                  <span
                    key={index}
                    className="text-xs px-2 py-1 rounded-full bg-violet-50 text-violet-700 border border-violet-100 font-outfitRegular"
                  >
                    {goal}
                  </span>
                ))}
              </div>

              <ol className="space-y-2">
                {(plan.days || []).map((day) => (
                  <li
                    key={day.day}
                    className="p-2.5 rounded-lg border border-violet-100 bg-violet-50/50"
                  >
                    <div className="flex items-baseline gap-2">
                      <span className="text-[11px] font-semibold text-violet-600 font-outfitRegular">
                        DAY {day.day}
                      </span>
                      <span className="text-sm font-medium text-slate-800 font-outfitRegular">
                        {day.focus}
                      </span>
                    </div>
                    <ul className="mt-1 space-y-0.5">
                      {(day.actions || []).map((action, index) => (
                        <li
                          key={index}
                          className="text-xs text-slate-600 font-outfitRegular flex gap-1.5"
                        >
                          <span className="text-violet-400">•</span>
                          {action}
                        </li>
                      ))}
                    </ul>
                    {(day.sleepTargetHours || day.waterTargetGlasses) && (
                      <div className="mt-1 text-[11px] text-slate-500 font-outfitRegular">
                        {day.sleepTargetHours ? `Sleep ${day.sleepTargetHours}h` : ""}
                        {day.sleepTargetHours && day.waterTargetGlasses ? " · " : ""}
                        {day.waterTargetGlasses ? `Water ${day.waterTargetGlasses} glasses` : ""}
                      </div>
                    )}
                  </li>
                ))}
              </ol>

              {pendingInterrupt && (
                <div className="border-t border-violet-100 pt-3 space-y-2">
                  <p className="text-xs font-medium text-slate-700 font-outfitRegular">
                    Approve this plan, or ask for changes:
                  </p>
                  <textarea
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    placeholder="e.g. Keep Day 3 lighter, I have exams"
                    rows={2}
                    className="w-full text-sm p-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-purple-400 outline-none font-outfitRegular bg-white"
                  />
                  <div className="flex gap-2">
                    <Button
                      onClick={handleApprove}
                      disabled={isLoading}
                      className="flex-1 bg-green-600 hover:bg-green-700 text-white rounded-full font-outfitRegular"
                    >
                      <Check className="w-4 h-4 mr-1" /> Approve
                    </Button>
                    <Button
                      onClick={handleReject}
                      disabled={isLoading}
                      variant="outline"
                      className="flex-1 rounded-full font-outfitRegular"
                    >
                      <X className="w-4 h-4 mr-1" /> Request changes
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
