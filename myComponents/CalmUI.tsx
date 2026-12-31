"use client";

import React, { useEffect, useRef, useState } from "react";
import Navbar from "@/myComponents/Navbar";
import { Button } from "@/components/ui/button";
import {
  Wind,
  HandHeart,
  Moon,
  Sparkles,
  Play,
  Square,
  ArrowRight,
  ArrowLeft,
  RotateCcw,
  Volume2,
  Mic,
  Loader2,
  Save,
} from "lucide-react";
import {
  speak,
  speechSupported,
  loadVoices,
  type SpeakHandle,
} from "@/lib/speech";

type Tab = "breathe" | "ground" | "meditate" | "ai";
type Lang = "en" | "hi";

interface BreathPhase {
  label: string;
  seconds: number;
  scale: number;
}

interface BreathPattern {
  id: string;
  label: string;
  description: string;
  phases: BreathPhase[];
}

const BREATH_PATTERNS: BreathPattern[] = [
  {
    id: "box",
    label: "Box 4-4-4-4",
    description: "Box breathing: inhale 4, hold 4, exhale 4, hold 4.",
    phases: [
      { label: "Inhale", seconds: 4, scale: 1.25 },
      { label: "Hold", seconds: 4, scale: 1.25 },
      { label: "Exhale", seconds: 4, scale: 0.8 },
      { label: "Hold", seconds: 4, scale: 0.8 },
    ],
  },
  {
    id: "478",
    label: "4-7-8 sleep",
    description: "Relaxing breath: inhale 4, hold 7, exhale 8.",
    phases: [
      { label: "Inhale", seconds: 4, scale: 1.25 },
      { label: "Hold", seconds: 7, scale: 1.25 },
      { label: "Exhale", seconds: 8, scale: 0.8 },
    ],
  },
  {
    id: "46",
    label: "4-6 calm",
    description: "Calming breath: inhale 4, exhale 6.",
    phases: [
      { label: "Inhale", seconds: 4, scale: 1.25 },
      { label: "Exhale", seconds: 6, scale: 0.8 },
    ],
  },
];

function breathState(pattern: BreathPattern, tick: number) {
  const cycleSeconds = pattern.phases.reduce((sum, phase) => sum + phase.seconds, 0);
  const total = tick % cycleSeconds;
  let start = 0;
  let index = 0;
  for (let i = 0; i < pattern.phases.length; i += 1) {
    const next = start + pattern.phases[i].seconds;
    if (total < next) {
      index = i;
      break;
    }
    start = next;
  }
  const phase = pattern.phases[index];
  const elapsedInPhase = total - start;
  return {
    phase,
    remaining: Math.max(1, phase.seconds - elapsedInPhase),
    cycles: Math.floor(tick / cycleSeconds),
    cycleSeconds,
  };
}

const GROUND_STEPS = [
  {
    count: 5,
    sense: "things you can see",
    prompt: "Look around and name five things you can see.",
    hint: "the lamp, your hands, the window",
  },
  {
    count: 4,
    sense: "things you can touch",
    prompt: "Notice four things you can feel right now.",
    hint: "the chair, your clothes, the floor",
  },
  {
    count: 3,
    sense: "things you can hear",
    prompt: "Listen for three sounds around you.",
    hint: "the fan, traffic, your own breath",
  },
  {
    count: 2,
    sense: "things you can smell",
    prompt: "Find two things you can smell.",
    hint: "soap, coffee, fresh air",
  },
  {
    count: 1,
    sense: "thing you can taste",
    prompt: "Notice one thing you can taste.",
    hint: "your lips, water, gum",
  },
];

interface Meditation {
  id: string;
  title: string;
  tag: string;
  minutes: number;
  en: string;
  hi: string;
}

const MEDITATIONS: Meditation[] = [
  {
    id: "sleep",
    title: "Wind down for sleep",
    tag: "Sleep",
    minutes: 2,
    en: "Settle into a comfortable position and let your shoulders drop. Close your eyes gently. Breathe in slowly through your nose for four counts, and out through your mouth for six. Let each breath be a little softer than the last. Notice the weight of your body on the bed. Unclench your jaw. Relax your forehead. With every exhale, imagine the day loosening its grip on you. There is nothing else to do right now. Nothing to fix. Just rest. If thoughts arrive, let them pass like clouds. Breathe in calm, breathe out tension. You are safe, and you are allowed to rest.",
    hi: "आराम से लेट जाइए और अपने कंधों को ढीला छोड़ दीजिए। आँखें धीरे से बंद कर लीजिए। नाक से चार गिनती तक साँस लीजिए, और मुँह से छह गिनती तक छोड़िए। हर साँस पिछली साँस से थोड़ी नरम होती जाए। अपने शरीर का बिस्तर पर भार महसूस कीजिए। जबड़े को ढीला छोड़िए। माथे की सिकन खोलिए। हर साँस छोड़ने के साथ सोचिए कि दिन की पकड़ ढीली हो रही है। अभी कुछ करने की ज़रूरत नहीं है। कुछ ठीक करने की ज़रूरत नहीं है। बस आराम कीजिए। विचार आएँ तो उन्हें बादलों की तरह गुज़रने दीजिए। शांति अंदर लीजिए, तनाव बाहर छोड़िए। आप सुरक्षित हैं, और आपको आराम करने का पूरा हक़ है।",
  },
  {
    id: "anxiety",
    title: "Let anxiety pass",
    tag: "Anxiety",
    minutes: 2,
    en: "Place one hand on your belly and one on your chest. Take a slow breath in, letting your belly rise first. Then exhale longer than you inhaled. You are not your anxiety. It is a wave passing through you. Notice where it sits in your body, maybe your chest, your throat, your stomach. Breathe into that place gently, without pushing it away. With each exhale, the wave softens. You have survived every hard moment so far. This one will pass too. Let your breath be slow and steady. You are here. You are safe. You are enough exactly as you are.",
    hi: "एक हाथ पेट पर रखिए और एक छाती पर। धीरे से साँस लीजिए, पहले पेट फूले। फिर साँस को उससे लंबा छोड़िए। आप अपनी घबराहट नहीं हैं। यह एक लहर है जो आपके भीतर से गुज़र रही है। देखिए यह शरीर में कहाँ है, शायद छाती में, गले में, पेट में। उस जगह पर प्यार से साँस भेजिए, बिना उसे धकेलने की कोशिश किए। हर साँस छोड़ने के साथ लहर हल्की होती जाए। अब तक के हर मुश्किल पल से आप पार हुए हैं। यह भी बीत जाएगा। साँस धीमी और स्थिर रखिए। आप यहाँ हैं। आप सुरक्षित हैं। आप जैसे हैं, वैसे ही पर्याप्त हैं।",
  },
  {
    id: "gratitude",
    title: "A moment of gratitude",
    tag: "Gratitude",
    minutes: 1,
    en: "Bring to mind one small thing that went okay today. It does not have to be big, maybe a warm cup of tea, a message from a friend, or a moment of quiet. Hold it gently in your mind. Notice how your body feels as you remember it. Let a soft breath in, and out. Now think of one person you are glad exists. Silently wish them well. Finally, thank yourself for showing up today, even if it was hard. You did enough. Breathe in gratitude, breathe out ease. Carry this feeling with you.",
    hi: "आज की एक छोटी सी अच्छी बात याद कीजिए। बड़ी होने की ज़रूरत नहीं, शायद चाय का एक गरम कप, किसी दोस्त का संदेश, या सन्नाटे का एक पल। उसे प्यार से मन में रखिए। याद करते हुए देखिए आपका शरीर कैसा महसूस करता है। एक नरम साँस अंदर लीजिए, और छोड़िए। अब किसी एक ऐसे इंसान के बारे में सोचिए जिसका होना आपको अच्छा लगता है। मन ही मन उसका भला चाहिए। आख़िर में खुद को धन्यवाद दीजिए कि आप आज मौजूद रहे, चाहे दिन मुश्किल था। आपने काफ़ी किया। कृतज्ञता अंदर लीजिए, सहजता बाहर छोड़िए। यह एहसास अपने साथ रखिए।",
  },
];

const FEELING_CHIPS = ["Anxious", "Can't sleep", "Overwhelmed", "Low mood", "Angry", "Stressed"];

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: "breathe", label: "Breathe", icon: <Wind className="w-4 h-4" /> },
  { id: "ground", label: "Ground", icon: <HandHeart className="w-4 h-4" /> },
  { id: "meditate", label: "Meditate", icon: <Moon className="w-4 h-4" /> },
  { id: "ai", label: "AI Calm", icon: <Sparkles className="w-4 h-4" /> },
];

interface CalmSessionRow {
  _id: string;
  tool: Tab;
  pattern?: string;
  moodBefore: number;
  moodAfter: number;
  durationSec: number;
  createdAt: string;
}

function formatSessionDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(safe / 60);
  const remaining = safe % 60;
  if (minutes === 0) return `${remaining}s`;
  return remaining ? `${minutes}m ${remaining}s` : `${minutes} min`;
}

function toolLabel(tool: Tab): string {
  if (tool === "ground") return "Grounding";
  if (tool === "meditate") return "Meditation";
  if (tool === "ai") return "AI Calm";
  return "Breathe";
}

function toolIcon(tool: Tab): React.ReactNode {
  if (tool === "ground") return <HandHeart className="w-4 h-4" />;
  if (tool === "meditate") return <Moon className="w-4 h-4" />;
  if (tool === "ai") return <Sparkles className="w-4 h-4" />;
  return <Wind className="w-4 h-4" />;
}

function patternLabel(pattern: string): string {
  if (pattern === "box") return "Box 4-4-4-4";
  if (pattern === "478") return "4-7-8 sleep";
  if (pattern === "46") return "4-6 calm";
  return pattern;
}

export default function CalmUI() {
  const [tab, setTab] = useState<Tab>("breathe");

  const [moodBefore, setMoodBefore] = useState(5);
  const [moodAfter, setMoodAfter] = useState(5);
  const [sessionStartedAt, setSessionStartedAt] = useState<number | null>(null);
  const [savingSession, setSavingSession] = useState(false);
  const [sessionNotice, setSessionNotice] = useState("");
  const [sessionError, setSessionError] = useState("");
  const [calmStats, setCalmStats] = useState<{
    total: number;
    totalSeconds: number;
    avgMoodBefore: number;
    avgMoodAfter: number;
    maxBreathingSec: number;
    totalBreathingSec: number;
  } | null>(null);
  const [calmHistory, setCalmHistory] = useState<CalmSessionRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyAvailable, setHistoryAvailable] = useState(false);

  const [breathing, setBreathing] = useState(false);
  const [tick, setTick] = useState(0);
  const [patternId, setPatternId] = useState("box");

  const [groundStep, setGroundStep] = useState(0);
  const [groundNotes, setGroundNotes] = useState<string[]>(["", "", "", "", ""]);
  const [recordingStep, setRecordingStep] = useState<number | null>(null);
  const [transcribingStep, setTranscribingStep] = useState<number | null>(null);
  const [noteError, setNoteError] = useState("");
  const [savingJournal, setSavingJournal] = useState(false);
  const [journalNotice, setJournalNotice] = useState("");
  const [journalError, setJournalError] = useState("");
  const noteRecorderRef = useRef<MediaRecorder | null>(null);
  const noteChunksRef = useRef<Blob[]>([]);
  const noteStreamRef = useRef<MediaStream | null>(null);
  const noteTargetStepRef = useRef<number | null>(null);

  const [medLang, setMedLang] = useState<Lang>("en");
  const [playingMed, setPlayingMed] = useState<string | null>(null);
  const [ttsOk, setTtsOk] = useState(true);
  const speakRef = useRef<SpeakHandle | null>(null);

  const [aiFeeling, setAiFeeling] = useState("");
  const [aiLang, setAiLang] = useState<Lang>("en");
  const [aiScript, setAiScript] = useState<{ title: string; tag: string; script: string } | null>(
    null
  );
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");
  const [playingAi, setPlayingAi] = useState(false);

  const loadCalmHistory = async () => {
    setHistoryLoading(true);
    try {
      const res = await fetch("/api/calm/session", { credentials: "include" });
      if (res.status === 401) {
        setHistoryAvailable(false);
        setCalmHistory([]);
        setCalmStats(null);
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      setHistoryAvailable(true);
      setCalmHistory(Array.isArray(data.sessions) ? data.sessions : []);
      setCalmStats({
        total: Number(data.total ?? 0),
        totalSeconds: Number(data.totalSeconds ?? 0),
        avgMoodBefore: Number(data.avgMoodBefore ?? 0),
        avgMoodAfter: Number(data.avgMoodAfter ?? 0),
        maxBreathingSec: Number(data.maxBreathingSec ?? 0),
        totalBreathingSec: Number(data.totalBreathingSec ?? 0),
      });
    } catch {
      /* logged-out users can still use Calm Corner */
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    setTtsOk(speechSupported());
    void loadVoices();
    void loadCalmHistory();

    return () => {
      speakRef.current?.cancel();
      const recorder = noteRecorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        recorder.onstop = null;
        recorder.stop();
      }
      noteStreamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => {
    if (!breathing) return;
    const id = window.setInterval(() => setTick((value) => value + 1), 1000);
    return () => window.clearInterval(id);
  }, [breathing]);

  const activePattern =
    BREATH_PATTERNS.find((pattern) => pattern.id === patternId) ?? BREATH_PATTERNS[0];
  const { phase, remaining, cycles } = breathState(activePattern, tick);

  const markSessionStart = () => {
    setSessionStartedAt((previous) => previous ?? Date.now());
    setSessionNotice("");
    setSessionError("");
  };

  const resetSessionState = () => {
    setSessionStartedAt(null);
    setMoodAfter(moodBefore);
    setSessionNotice("");
    setSessionError("");
  };

  const playText = (text: string, lang: string, id?: string) => {
    speakRef.current?.cancel();
    if (id) setPlayingMed(id);
    speakRef.current = speak(text, lang, {
      rate: 0.9,
      onEnd: () => {
        if (id) setPlayingMed((current) => (current === id ? null : current));
      },
    });
  };

  const stopPlayback = () => {
    speakRef.current?.cancel();
    setPlayingMed(null);
    setPlayingAi(false);
  };

  const toggleMeditation = (meditation: Meditation) => {
    if (playingMed === meditation.id) {
      stopPlayback();
      return;
    }
    stopPlayback();
    markSessionStart();
    const text = medLang === "hi" ? meditation.hi : meditation.en;
    playText(text, medLang === "hi" ? "hi-IN" : "en-US", meditation.id);
  };

  const toggleBreathing = () => {
    if (breathing) {
      setBreathing(false);
      return;
    }
    markSessionStart();
    setBreathing(true);
  };

  const resetBreathing = () => {
    setBreathing(false);
    setTick(0);
    resetSessionState();
  };

  const selectPattern = (id: string) => {
    if (id === patternId) return;
    setPatternId(id);
    setBreathing(false);
    setTick(0);
    resetSessionState();
  };

  const updateNote = (index: number, value: string) => {
    if (value.trim()) markSessionStart();
    setGroundNotes((previous) => {
      const copy = [...previous];
      copy[index] = value;
      return copy;
    });
  };

  const resetGrounding = () => {
    setGroundStep(0);
    setGroundNotes(["", "", "", "", ""]);
    setJournalNotice("");
    setJournalError("");
    setNoteError("");
    resetSessionState();
  };

  const toggleNoteRecording = async (stepIndex: number) => {
    setNoteError("");
    if (recordingStep === stepIndex) {
      stopNoteRecording();
      return;
    }
    if (recordingStep !== null || transcribingStep !== null) return;
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setNoteError("Your browser does not support voice recording.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      noteStreamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : undefined;
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      noteChunksRef.current = [];
      noteTargetStepRef.current = stepIndex;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) noteChunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        noteStreamRef.current?.getTracks().forEach((track) => track.stop());
        noteStreamRef.current = null;
        const target = noteTargetStepRef.current;
        noteTargetStepRef.current = null;
        const blob = new Blob(noteChunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        if (target === null) return;
        if (blob.size === 0) {
          setNoteError("Nothing was recorded. Please try again.");
          return;
        }
        void transcribeNote(target, blob);
      };
      recorder.start();
      noteRecorderRef.current = recorder;
      markSessionStart();
      setRecordingStep(stepIndex);
    } catch {
      setNoteError(
        "Microphone access is blocked. Allow it in your browser settings and try again."
      );
    }
  };

  const stopNoteRecording = () => {
    const recorder = noteRecorderRef.current;
    setRecordingStep(null);
    if (recorder && recorder.state !== "inactive") recorder.stop();
    noteRecorderRef.current = null;
  };

  const transcribeNote = async (stepIndex: number, blob: Blob) => {
    setTranscribingStep(stepIndex);
    setNoteError("");
    try {
      const form = new FormData();
      form.append("audio", blob, "grounding.webm");
      form.append("language", "auto");
      const res = await fetch("/api/calm/transcribe", {
        method: "POST",
        body: form,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not transcribe the recording.");
      const transcript = String(data.transcript || "").trim();
      if (!transcript) {
        setNoteError("We could not hear any words. Try again a little closer to the mic.");
        return;
      }
      setGroundNotes((previous) => {
        const copy = [...previous];
        const existing = (copy[stepIndex] ?? "").trim();
        copy[stepIndex] = existing ? `${existing} ${transcript}` : transcript;
        return copy;
      });
    } catch (err) {
      setNoteError(err instanceof Error ? err.message : "Could not transcribe the recording.");
    } finally {
      setTranscribingStep(null);
    }
  };

  const saveGroundingToJournal = async () => {
    const lines = GROUND_STEPS.map((step, index) => {
      const note = (groundNotes[index] ?? "").trim();
      return note ? `${step.count} ${step.sense}: ${note}` : null;
    }).filter(Boolean) as string[];
    if (lines.length === 0) {
      setJournalError("Add or record at least one note before saving to your journal.");
      return;
    }
    setSavingJournal(true);
    setJournalError("");
    setJournalNotice("");
    try {
      const transcript = `5-4-3-2-1 grounding exercise:\n${lines.join("\n")}`;
      const durationSec = sessionStartedAt
        ? Math.max(1, Math.round((Date.now() - sessionStartedAt) / 1000))
        : 0;
      const res = await fetch("/api/journal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          transcript,
          language: "en",
          durationSec,
          mood: `${moodAfter}/10`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) throw new Error("Log in to save your grounding notes to Journal.");
      if (!res.ok) throw new Error(data.error || "Could not save to Journal.");
      setJournalNotice("Saved to your Journal and memory.");
    } catch (err) {
      setJournalError(err instanceof Error ? err.message : "Could not save to Journal.");
    } finally {
      setSavingJournal(false);
    }
  };

  const saveCalmSession = async () => {
    if (!sessionStartedAt) return;
    setSavingSession(true);
    setSessionError("");
    setSessionNotice("");
    try {
      const durationSec = Math.max(1, Math.round((Date.now() - sessionStartedAt) / 1000));
      const groundingSummary =
        tab === "ground"
          ? GROUND_STEPS.map((step, index) => {
              const note = (groundNotes[index] ?? "").trim();
              return note ? `${step.count} ${step.sense}: ${note}` : null;
            })
              .filter(Boolean)
              .join("\n")
          : "";
      const res = await fetch("/api/calm/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          tool: tab,
          pattern: tab === "breathe" ? activePattern.id : undefined,
          moodBefore,
          moodAfter,
          durationSec,
          notes: groundingSummary || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) throw new Error("Log in to save your mood check-ins.");
      if (!res.ok) throw new Error(data.error || "Could not save your check-in.");
      setSessionStartedAt(null);
      setMoodBefore(moodAfter);
      void loadCalmHistory();
      const minutes = Math.max(1, Math.round(durationSec / 60));
      setSessionNotice(`Check-in saved — ${minutes} min of calm logged.`);
    } catch (err) {
      setSessionError(err instanceof Error ? err.message : "Could not save your check-in.");
    } finally {
      setSavingSession(false);
    }
  };

  const generateAiScript = async () => {
    const feeling = aiFeeling.trim();
    if (!feeling) {
      setAiError("Type how you are feeling or pick a chip above.");
      return;
    }
    setAiError("");
    setAiLoading(true);
    stopPlayback();
    setAiScript(null);
    try {
      const res = await fetch("/api/calm/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ feeling, language: aiLang }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not create a calm script.");
      if (!data.script) throw new Error("Could not create a calm script.");
      setAiScript({
        title: String(data.title || "A calm moment for you"),
        tag: String(data.tag || "Calm"),
        script: String(data.script),
      });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Could not create a calm script.");
    } finally {
      setAiLoading(false);
    }
  };

  const toggleAiPlay = () => {
    if (!aiScript) return;
    if (playingAi) {
      stopPlayback();
      return;
    }
    stopPlayback();
    markSessionStart();
    setPlayingAi(true);
    speakRef.current = speak(aiScript.script, aiLang === "hi" ? "hi-IN" : "en-US", {
      rate: 0.9,
      onEnd: () => setPlayingAi(false),
    });
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-br from-sky-50 via-white to-violet-50 pb-16">
      <div className="pointer-events-none absolute w-96 h-96 bg-sky-300/30 rounded-full blur-3xl -top-24 right-0" />
      <div className="pointer-events-none absolute w-96 h-96 bg-violet-300/30 rounded-full blur-3xl bottom-0 -left-24" />

      <div className="relative max-w-4xl mx-auto px-4 sm:px-6 pt-4">
        <div className="rounded-full bg-white shadow-sm">
          <Navbar />
        </div>

        <header className="mt-8 mb-6 flex items-center gap-3">
          <span className="w-11 h-11 rounded-full bg-sky-500 text-white flex items-center justify-center shadow-lg">
            <Wind className="w-5 h-5" />
          </span>
          <div>
            <h1 className="text-2xl font-semibold text-slate-800 font-outfitLight">
              Calm Corner
            </h1>
            <p className="text-sm text-slate-500 font-outfitRegular">
              A quiet space to breathe, ground yourself, and listen.
            </p>
          </div>
          {calmStats && calmStats.total > 0 && (
            <div className="ml-auto hidden text-right sm:block">
              <p className="text-sm text-slate-600 font-outfitRegular">
                {calmStats.total} calm {calmStats.total === 1 ? "session" : "sessions"}
              </p>
              <p className="text-xs text-slate-400 font-outfitRegular">
                {Math.max(1, Math.round(calmStats.totalSeconds / 60))} min logged
              </p>
            </div>
          )}
        </header>

        <div className="flex flex-wrap gap-2 mb-5">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (recordingStep !== null) stopNoteRecording();
                setTab(item.id);
                stopPlayback();
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-outfitRegular transition-colors ${
                tab === item.id
                  ? "bg-sky-500 text-white shadow"
                  : "bg-white/70 text-slate-600 hover:bg-white"
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>

        <div className="bg-white/70 backdrop-blur-md rounded-2xl shadow-lg p-6 sm:p-8">
          <div className="mb-6 rounded-xl border border-slate-100 bg-white/80 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs uppercase tracking-wide text-slate-500 font-outfitRegular">
                Mood before
              </span>
              <input
                type="range"
                min={1}
                max={10}
                step={1}
                value={moodBefore}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  setMoodBefore(value);
                  if (!sessionStartedAt) setMoodAfter(value);
                }}
                aria-label="Mood before session"
                className="min-w-[140px] flex-1 accent-sky-500"
              />
              <span className="w-10 text-right text-sm text-slate-700 font-outfitRegular">
                {moodBefore}/10
              </span>
            </div>
            {sessionStartedAt ? (
              <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3">
                <span className="text-xs uppercase tracking-wide text-slate-500 font-outfitRegular">
                  Mood after
                </span>
                <input
                  type="range"
                  min={1}
                  max={10}
                  step={1}
                  value={moodAfter}
                  onChange={(event) => setMoodAfter(Number(event.target.value))}
                  aria-label="Mood after session"
                  className="min-w-[140px] flex-1 accent-sky-500"
                />
                <span className="w-10 text-right text-sm text-slate-700 font-outfitRegular">
                  {moodAfter}/10
                </span>
                <Button
                  onClick={saveCalmSession}
                  disabled={savingSession}
                  className="rounded-full bg-sky-500 hover:bg-sky-600 text-white font-outfitRegular"
                >
                  {savingSession ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  {savingSession ? "Saving..." : "Save check-in"}
                </Button>
              </div>
            ) : (
              <p className="mt-2 text-xs text-slate-400 font-outfitRegular">
                Set how you feel before starting; after any exercise, log how you feel and save
                it.
              </p>
            )}
            {sessionNotice && (
              <p className="mt-2 text-xs text-emerald-600 font-outfitRegular">{sessionNotice}</p>
            )}
            {sessionError && (
              <p className="mt-2 text-xs text-red-500 font-outfitRegular">{sessionError}</p>
            )}
          </div>

          {tab === "breathe" && (
            <div className="flex flex-col items-center">
              <div className="mb-4 flex flex-wrap justify-center gap-2">
                {BREATH_PATTERNS.map((patternOption) => (
                  <button
                    key={patternOption.id}
                    type="button"
                    onClick={() => selectPattern(patternOption.id)}
                    className={`px-4 py-1.5 rounded-full text-xs font-outfitRegular transition-colors ${
                      patternId === patternOption.id
                        ? "bg-sky-500 text-white shadow"
                        : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {patternOption.label}
                  </button>
                ))}
              </div>
              <p className="text-sm text-slate-500 font-outfitRegular mb-6 text-center">
                {activePattern.description}
              </p>

              <div className="relative w-56 h-56 flex items-center justify-center">
                <div className="absolute inset-0 rounded-full border-4 border-sky-100" />
                <div
                  className="w-48 h-48 rounded-full bg-gradient-to-br from-sky-400 to-violet-400 shadow-2xl flex flex-col items-center justify-center text-white"
                  style={{
                    transform: `scale(${breathing ? phase.scale : 1})`,
                    transition: breathing
                      ? `transform ${phase.seconds}s linear`
                      : "transform 0.6s ease-out",
                  }}
                >
                  <span className="text-lg font-outfitRegular" aria-live="polite">
                    {breathing ? phase.label : "Ready"}
                  </span>
                  <span className="text-3xl font-semibold font-outfitLight">
                    {breathing ? remaining : ""}
                  </span>
                </div>
              </div>

              <div className="mt-6 flex items-center gap-3">
                <Button
                  onClick={toggleBreathing}
                  className="rounded-full bg-sky-500 hover:bg-sky-600 text-white font-outfitRegular px-6"
                >
                  {breathing ? <Square className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  {breathing ? "Pause" : tick > 0 ? "Resume" : "Start"}
                </Button>
                <Button
                  variant="outline"
                  onClick={resetBreathing}
                  disabled={tick === 0 && !breathing}
                  className="rounded-full font-outfitRegular"
                >
                  <RotateCcw className="w-4 h-4" />
                  Reset
                </Button>
              </div>

              <p className="mt-4 text-xs text-slate-400 font-outfitRegular">
                {cycles} {cycles === 1 ? "cycle" : "cycles"} completed
              </p>
            </div>
          )}

          {tab === "ground" && (
            <div>
              {groundStep < GROUND_STEPS.length ? (
                <div>
                  <div className="flex items-center justify-between mb-6">
                    <div className="flex gap-1.5">
                      {GROUND_STEPS.map((_, index) => (
                        <span
                          key={index}
                          className={`h-1.5 w-8 rounded-full ${
                            index <= groundStep ? "bg-sky-500" : "bg-slate-200"
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-xs text-slate-400 font-outfitRegular">
                      Step {groundStep + 1} of {GROUND_STEPS.length}
                    </span>
                  </div>

                  <div className="flex items-start gap-4">
                    <span className="w-14 h-14 rounded-full bg-sky-100 text-sky-700 flex items-center justify-center text-2xl font-semibold font-outfitLight shrink-0">
                      {GROUND_STEPS[groundStep].count}
                    </span>
                    <div className="flex-1">
                      <p className="text-slate-800 font-outfitRegular">
                        {GROUND_STEPS[groundStep].prompt}
                      </p>
                      <p className="text-sm text-slate-500 font-outfitRegular mt-1">
                        {GROUND_STEPS[groundStep].hint}
                      </p>
                    </div>
                  </div>

                  <textarea
                    value={groundNotes[groundStep]}
                    onChange={(event) => updateNote(groundStep, event.target.value)}
                    placeholder={`Note down ${GROUND_STEPS[groundStep].sense}...`}
                    rows={4}
                    className="mt-5 w-full resize-none rounded-xl border border-slate-200 bg-white/80 p-4 text-sm text-slate-700 font-outfitRegular focus:outline-none focus:ring-2 focus:ring-sky-400"
                  />

                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <Button
                      type="button"
                      onClick={() => toggleNoteRecording(groundStep)}
                      disabled={
                        transcribingStep !== null ||
                        (recordingStep !== null && recordingStep !== groundStep)
                      }
                      className={`rounded-full text-white font-outfitRegular ${
                        recordingStep === groundStep
                          ? "bg-red-500 hover:bg-red-600"
                          : "bg-sky-500 hover:bg-sky-600"
                      }`}
                    >
                      {transcribingStep === groundStep ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : recordingStep === groundStep ? (
                        <Square className="w-4 h-4 fill-current" />
                      ) : (
                        <Mic className="w-4 h-4" />
                      )}
                      {transcribingStep === groundStep
                        ? "Transcribing..."
                        : recordingStep === groundStep
                          ? "Stop recording"
                          : "Speak your answer"}
                    </Button>
                    {recordingStep === groundStep && (
                      <span className="flex items-center gap-1.5 text-xs text-red-500 font-outfitRegular">
                        <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
                        Recording... tap stop when done
                      </span>
                    )}
                  </div>
                  {noteError && (
                    <p className="mt-2 text-xs text-red-500 font-outfitRegular">{noteError}</p>
                  )}

                  <div className="mt-5 flex items-center gap-2">
                    <Button
                      variant="outline"
                      onClick={() => setGroundStep((step) => Math.max(0, step - 1))}
                      disabled={groundStep === 0 || recordingStep !== null || transcribingStep !== null}
                      className="rounded-full font-outfitRegular"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      Back
                    </Button>
                    <Button
                      onClick={() => {
                        markSessionStart();
                        setGroundStep((step) =>
                          step < GROUND_STEPS.length ? step + 1 : step
                        );
                      }}
                      disabled={recordingStep !== null || transcribingStep !== null}
                      className="rounded-full bg-sky-500 hover:bg-sky-600 text-white font-outfitRegular"
                    >
                      {groundStep === GROUND_STEPS.length - 1 ? "Finish" : "Next"}
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                    {ttsOk && (
                      <Button
                        variant="ghost"
                        onClick={() =>
                          playText(GROUND_STEPS[groundStep].prompt, "en-US")
                        }
                        className="rounded-full font-outfitRegular text-slate-500"
                      >
                        <Volume2 className="w-4 h-4" />
                        Read aloud
                      </Button>
                    )}
                  </div>
                </div>
              ) : (
                <div>
                  <h2 className="text-lg font-semibold text-slate-800 font-outfitLight mb-1">
                    You are here
                  </h2>
                  <p className="text-sm text-slate-500 font-outfitRegular mb-5">
                    Notice how your body feels after tuning into your senses.
                  </p>
                  <ul className="space-y-3">
                    {GROUND_STEPS.map((step, index) => (
                      <li
                        key={step.count}
                        className="rounded-xl bg-white/80 border border-slate-100 p-4"
                      >
                        <p className="text-xs uppercase tracking-wide text-slate-400 font-outfitRegular">
                          {step.count} {step.sense}
                        </p>
                        <p className="text-sm text-slate-700 font-outfitRegular mt-1">
                          {(groundNotes[index] ?? "").trim() || "Noted silently"}
                        </p>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-6 flex flex-wrap items-center gap-3">
                    <Button
                      onClick={resetGrounding}
                      className="rounded-full bg-sky-500 hover:bg-sky-600 text-white font-outfitRegular"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Start again
                    </Button>
                    <Button
                      variant="outline"
                      onClick={saveGroundingToJournal}
                      disabled={savingJournal}
                      className="rounded-full font-outfitRegular"
                    >
                      {savingJournal ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Save className="w-4 h-4" />
                      )}
                      {savingJournal ? "Saving..." : "Save to Journal"}
                    </Button>
                  </div>
                  {journalNotice && (
                    <p className="mt-3 text-sm text-emerald-600 font-outfitRegular">
                      {journalNotice}
                    </p>
                  )}
                  {journalError && (
                    <p className="mt-3 text-sm text-red-500 font-outfitRegular">{journalError}</p>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === "meditate" && (
            <div>
              <div className="flex items-center justify-between mb-5">
                <p className="text-sm text-slate-500 font-outfitRegular">
                  Short guided scripts, read aloud by your device.
                </p>
                <div className="flex gap-1 bg-slate-100 rounded-full p-1">
                  <button
                    type="button"
                    onClick={() => {
                      stopPlayback();
                      setMedLang("en");
                    }}
                    className={`text-xs px-3 py-1 rounded-full font-outfitRegular transition-colors ${
                      medLang === "en" ? "bg-sky-500 text-white" : "text-slate-600 hover:bg-white"
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      stopPlayback();
                      setMedLang("hi");
                    }}
                    className={`text-xs px-3 py-1 rounded-full font-outfitRegular transition-colors ${
                      medLang === "hi" ? "bg-sky-500 text-white" : "text-slate-600 hover:bg-white"
                    }`}
                  >
                    हिंदी
                  </button>
                </div>
              </div>

              {!ttsOk && (
                <div className="mb-4 p-3 text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-xl font-outfitRegular">
                  Your browser does not support speech playback. You can still read the scripts
                  below.
                </div>
              )}

              <ul className="space-y-3">
                {MEDITATIONS.map((meditation) => (
                  <li
                    key={meditation.id}
                    className="rounded-xl bg-white/80 border border-slate-100 p-4 flex items-center gap-4"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="text-slate-800 font-outfitRegular">
                          {meditation.title}
                        </h3>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-sky-50 text-sky-600 font-outfitRegular">
                          {meditation.tag}
                        </span>
                        <span className="text-xs text-slate-400 font-outfitRegular">
                          {meditation.minutes} min
                        </span>
                      </div>
                      <p className="text-sm text-slate-500 font-outfitRegular line-clamp-2">
                        {medLang === "hi" ? meditation.hi : meditation.en}
                      </p>
                    </div>
                    <Button
                      onClick={() => toggleMeditation(meditation)}
                      disabled={!ttsOk}
                      className="rounded-full bg-sky-500 hover:bg-sky-600 text-white font-outfitRegular shrink-0"
                    >
                      {playingMed === meditation.id ? (
                        <Square className="w-4 h-4" />
                      ) : (
                        <Play className="w-4 h-4" />
                      )}
                      {playingMed === meditation.id ? "Stop" : "Play"}
                    </Button>
                  </li>
                ))}
              </ul>

              {!ttsOk && (
                <p className="mt-4 text-xs text-slate-400 font-outfitRegular">
                  Tip: Chrome and Edge usually include English voices. For Hindi, install a hi-IN
                  voice in your system settings.
                </p>
              )}
            </div>
          )}

          {tab === "ai" && (
            <div>
              <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
                <p className="text-sm text-slate-500 font-outfitRegular">
                  Tell us how you feel and we&apos;ll create a short guided calm script, read aloud
                  by your device.
                </p>
                <div className="flex gap-1 bg-slate-100 rounded-full p-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      stopPlayback();
                      setAiLang("en");
                    }}
                    className={`text-xs px-3 py-1 rounded-full font-outfitRegular transition-colors ${
                      aiLang === "en" ? "bg-sky-500 text-white" : "text-slate-600 hover:bg-white"
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      stopPlayback();
                      setAiLang("hi");
                    }}
                    className={`text-xs px-3 py-1 rounded-full font-outfitRegular transition-colors ${
                      aiLang === "hi" ? "bg-sky-500 text-white" : "text-slate-600 hover:bg-white"
                    }`}
                  >
                    हिंदी
                  </button>
                </div>
              </div>

              <div className="mb-3 flex flex-wrap gap-2">
                {FEELING_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => {
                      setAiFeeling(chip);
                      setAiError("");
                    }}
                    className={`text-xs px-3 py-1.5 rounded-full font-outfitRegular transition-colors ${
                      aiFeeling === chip
                        ? "bg-sky-500 text-white"
                        : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {chip}
                  </button>
                ))}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={aiFeeling}
                  onChange={(event) => {
                    setAiFeeling(event.target.value);
                    setAiError("");
                  }}
                  maxLength={300}
                  placeholder="e.g. I feel anxious before my exam..."
                  className="flex-1 rounded-full border border-slate-200 bg-white/80 px-4 py-2 text-sm text-slate-700 font-outfitRegular focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
                <Button
                  onClick={generateAiScript}
                  disabled={aiLoading || !aiFeeling.trim()}
                  className="rounded-full bg-sky-500 hover:bg-sky-600 text-white font-outfitRegular"
                >
                  {aiLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  {aiLoading ? "Creating..." : "Create calm script"}
                </Button>
              </div>

              {aiError && <p className="mt-3 text-sm text-red-500 font-outfitRegular">{aiError}</p>}

              {!ttsOk && (
                <div className="mt-4 p-3 text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-xl font-outfitRegular">
                  Your browser does not support speech playback. You can still read the script
                  below.
                </div>
              )}

              {aiScript && (
                <div className="mt-5 rounded-xl bg-white/80 border border-slate-100 p-5">
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <h3 className="text-slate-800 font-outfitRegular">{aiScript.title}</h3>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-sky-50 text-sky-600 font-outfitRegular">
                      {aiScript.tag}
                    </span>
                  </div>
                  <p className="text-sm leading-7 text-slate-600 font-outfitRegular whitespace-pre-line">
                    {aiScript.script}
                  </p>
                  <div className="mt-4 flex items-center gap-2">
                    <Button
                      onClick={toggleAiPlay}
                      disabled={!ttsOk}
                      className="rounded-full bg-sky-500 hover:bg-sky-600 text-white font-outfitRegular"
                    >
                      {playingAi ? (
                        <Square className="w-4 h-4" />
                      ) : (
                        <Play className="w-4 h-4" />
                      )}
                      {playingAi ? "Stop" : "Play aloud"}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="mt-6 bg-white/70 backdrop-blur-md rounded-2xl shadow-lg p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
            <div>
              <h2 className="text-lg font-semibold text-slate-800 font-outfitLight">
                Your calm history
              </h2>
              <p className="text-sm text-slate-500 font-outfitRegular">
                Mood check-ins saved from your calm sessions.
              </p>
            </div>
            {calmStats && calmStats.total > 0 && (
              <div className="flex flex-wrap gap-2 text-xs font-outfitRegular">
                <span className="rounded-full bg-sky-50 px-3 py-1 text-sky-700">
                  {calmStats.total} {calmStats.total === 1 ? "session" : "sessions"}
                </span>
                <span className="rounded-full bg-violet-50 px-3 py-1 text-violet-700">
                  {Math.max(1, Math.round(calmStats.totalSeconds / 60))} min logged
                </span>
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-700">
                  Avg mood {calmStats.avgMoodBefore} → {calmStats.avgMoodAfter}
                </span>
                {calmStats.maxBreathingSec > 0 && (
                  <span className="rounded-full bg-amber-50 px-3 py-1 text-amber-700">
                    Max breathing {formatDuration(calmStats.maxBreathingSec)}
                  </span>
                )}
              </div>
            )}
          </div>
          {historyLoading ? (
            <div className="flex items-center gap-2 text-sm text-slate-500 font-outfitRegular">
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading your calm history...
            </div>
          ) : !historyAvailable ? (
            <p className="text-sm text-slate-500 font-outfitRegular">
              Log in to save mood check-ins and see your calm history here.
            </p>
          ) : calmHistory.length === 0 ? (
            <p className="text-sm text-slate-500 font-outfitRegular">
              No calm sessions yet. Start any exercise above, then save your mood check-in.
            </p>
          ) : (
            <ul className="space-y-3">
              {calmHistory.map((session) => (
                <li
                  key={session._id}
                  className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-100 bg-white/80 p-4"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sky-700">
                    {toolIcon(session.tool)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-slate-800 font-outfitRegular">
                      {toolLabel(session.tool)}
                      {session.pattern ? ` · ${patternLabel(session.pattern)}` : ""}
                    </p>
                    <p className="text-xs text-slate-400 font-outfitRegular">
                      {formatSessionDate(session.createdAt)} ·{" "}
                      {formatDuration(session.durationSec)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-sm font-outfitRegular">
                    <span className="text-slate-500">{session.moodBefore}/10</span>
                    <ArrowRight className="h-4 w-4 text-slate-400" />
                    <span
                      className={
                        session.moodAfter >= session.moodBefore
                          ? "font-semibold text-emerald-600"
                          : "font-semibold text-amber-600"
                      }
                    >
                      {session.moodAfter}/10
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
