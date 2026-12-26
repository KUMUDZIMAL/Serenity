"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Navbar from "@/myComponents/Navbar";
import { Button } from "@/components/ui/button";
import {
  Mic,
  Square,
  Loader2,
  Save,
  Play,
  Pause,
  Trash2,
  NotebookPen,
  Globe,
  Volume2,
} from "lucide-react";
import {
  speak,
  speechSupported,
  loadVoices,
  type SpeakHandle,
} from "@/lib/speech";

interface JournalEntry {
  _id: string;
  transcript: string;
  language: string;
  durationSec?: number;
  createdAt: string;
}

type Lang = "auto" | "en" | "hi";

const LANG_OPTIONS: { value: Lang; label: string }[] = [
  { value: "auto", label: "Auto-detect" },
  { value: "en", label: "English" },
  { value: "hi", label: "Hindi" },
];

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatSeconds(total: number): string {
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export default function JournalUI() {
  const router = useRouter();
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRecording, setIsRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [transcribing, setTranscribing] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [language, setLanguage] = useState<Lang>("auto");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [ttsOk, setTtsOk] = useState(true);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const speakRef = useRef<SpeakHandle | null>(null);

  useEffect(() => {
    setTtsOk(speechSupported());
    void loadVoices();

    const init = async () => {
      try {
        const auth = await fetch("/api/auth/user", { credentials: "include" });
        if (auth.status === 401 || !auth.ok) {
          router.push("/auth/login");
          return;
        }
        const res = await fetch("/api/journal", { credentials: "include" });
        if (res.ok) {
          const data = await res.json();
          setEntries(data.entries ?? []);
        }
      } catch {
        setError("Could not load your journal right now.");
      } finally {
        setLoading(false);
      }
    };
    void init();

    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      recorderRef.current?.stream.getTracks().forEach((track) => track.stop());
      speakRef.current?.cancel();
    };
  }, [router]);

  const startRecording = async () => {
    setError("");
    setNotice("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Your browser does not support microphone recording.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : undefined;
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        if (blob.size === 0) {
          setError("Nothing was recorded. Please try again.");
          return;
        }
        void transcribe(blob);
      };
      recorder.start();
      recorderRef.current = recorder;
      setIsRecording(true);
      setSeconds(0);
      timerRef.current = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    } catch {
      setError("Microphone access is blocked. Allow it in your browser settings and try again.");
    }
  };

  const stopRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRecording(false);
    recorderRef.current?.stop();
  };

  const transcribe = async (blob: Blob) => {
    setTranscribing(true);
    setError("");
    setNotice("");
    try {
      const form = new FormData();
      form.append("audio", blob, "journal.webm");
      form.append("language", language);
      const res = await fetch("/api/journal/transcribe", {
        method: "POST",
        body: form,
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not transcribe the recording.");
      if (!data.transcript) {
        setNotice("We could not hear any words. Try speaking a little closer to the mic.");
        return;
      }
      setTranscript((previous) =>
        previous ? `${previous} ${data.transcript}` : data.transcript
      );
      setNotice("Transcript ready. Review it below and save.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not transcribe the recording.");
    } finally {
      setTranscribing(false);
    }
  };

  const saveEntry = async () => {
    const text = transcript.trim();
    if (!text) {
      setError("Record something or type a few words first.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/journal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          transcript: text,
          language: language === "auto" ? "en" : language,
          durationSec: seconds,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save this entry.");
      setEntries((previous) => [data.entry, ...previous]);
      setTranscript("");
      setSeconds(0);
      setNotice("Saved to your journal.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save this entry.");
    } finally {
      setSaving(false);
    }
  };

  const deleteEntry = async (id: string) => {
    try {
      const res = await fetch(`/api/journal?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Could not delete this entry.");
      setEntries((previous) => previous.filter((entry) => entry._id !== id));
      if (playingId === id) {
        speakRef.current?.cancel();
        setPlayingId(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete this entry.");
    }
  };

  const togglePlay = (entry: JournalEntry) => {
    if (playingId === entry._id) {
      speakRef.current?.cancel();
      setPlayingId(null);
      return;
    }
    speakRef.current?.cancel();
    setPlayingId(entry._id);
    const lang = entry.language === "hi" ? "hi-IN" : "en-US";
    speakRef.current = speak(entry.transcript, lang, {
      onEnd: () => setPlayingId((current) => (current === entry._id ? null : current)),
    });
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-br from-violet-50 via-white to-blue-50 pb-16">
      <div className="pointer-events-none absolute w-96 h-96 bg-blue-400/25 rounded-full blur-3xl -top-24 -left-24" />
      <div className="pointer-events-none absolute w-96 h-96 bg-violet-400/25 rounded-full blur-3xl top-40 right-0" />
      <div className="pointer-events-none absolute w-80 h-80 bg-pink-300/20 rounded-full blur-3xl bottom-0 left-1/3" />

      <div className="relative max-w-5xl mx-auto px-4 sm:px-6 pt-4">
        <div className="rounded-full bg-white shadow-sm">
          <Navbar />
        </div>

        <header className="mt-8 mb-6 flex items-center gap-3">
          <span className="w-11 h-11 rounded-full bg-violet-500 text-white flex items-center justify-center shadow-lg">
            <NotebookPen className="w-5 h-5" />
          </span>
          <div>
            <h1 className="text-2xl font-semibold text-slate-800 font-outfitLight">
              Voice Journal
            </h1>
            <p className="text-sm text-slate-500 font-outfitRegular">
              Speak your mind. We transcribe it and keep it private to your account.
            </p>
          </div>
        </header>

        {error && (
          <div className="mb-4 p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl font-outfitRegular">
            {error}
          </div>
        )}
        {notice && !error && (
          <div className="mb-4 p-3 text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl font-outfitRegular">
            {notice}
          </div>
        )}

        <section className="grid lg:grid-cols-2 gap-6">
          <div className="bg-white/70 backdrop-blur-md rounded-2xl shadow-lg p-6 flex flex-col">
            <div className="flex items-center gap-2 text-slate-600 font-outfitRegular text-sm mb-5">
              <Globe className="w-4 h-4" />
              <span>Spoken language</span>
              <div className="ml-auto flex gap-1 bg-slate-100 rounded-full p-1">
                {LANG_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setLanguage(option.value)}
                    className={`text-xs px-3 py-1 rounded-full font-outfitRegular transition-colors ${
                      language === option.value
                        ? "bg-violet-500 text-white"
                        : "text-slate-600 hover:bg-white"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 flex flex-col items-center justify-center py-4">
              <button
                type="button"
                onClick={isRecording ? stopRecording : startRecording}
                disabled={transcribing}
                className={`relative w-28 h-28 rounded-full flex items-center justify-center text-white shadow-xl transition-transform hover:scale-105 disabled:opacity-60 ${
                  isRecording ? "bg-rose-500" : "bg-violet-500"
                }`}
                aria-label={isRecording ? "Stop recording" : "Start recording"}
              >
                {isRecording && (
                  <span className="absolute inset-0 rounded-full bg-rose-400/40 animate-ping" />
                )}
                {isRecording ? <Square className="w-9 h-9" /> : <Mic className="w-10 h-10" />}
              </button>

              <div className="mt-5 text-2xl font-mono text-slate-700">
                {formatSeconds(seconds)}
              </div>
              <p className="mt-1 text-sm text-slate-500 font-outfitRegular">
                {isRecording
                  ? "Recording... tap the button to stop."
                  : "Tap the mic and start talking."}
              </p>

              {transcribing && (
                <div className="mt-4 inline-flex items-center gap-2 text-sm text-violet-700 font-outfitRegular">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Transcribing with AI...
                </div>
              )}
            </div>

            <p className="text-xs text-slate-400 font-outfitRegular text-center">
              Audio is sent to Groq Whisper for transcription and is not stored.
            </p>
          </div>

          <div className="bg-white/70 backdrop-blur-md rounded-2xl shadow-lg p-6 flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-700 font-outfitRegular">
                Your entry
              </h2>
              <span className="text-xs text-slate-400 font-outfitRegular">
                {transcript.length}/5000
              </span>
            </div>
            <textarea
              value={transcript}
              onChange={(event) => setTranscript(event.target.value.slice(0, 5000))}
              placeholder="Your transcript will appear here. You can also type freely."
              rows={9}
              className="flex-1 w-full resize-none rounded-xl border border-slate-200 bg-white/80 p-4 text-sm text-slate-700 font-outfitRegular focus:outline-none focus:ring-2 focus:ring-violet-400"
            />
            <div className="mt-4 flex items-center gap-2">
              <Button
                onClick={saveEntry}
                disabled={saving || !transcript.trim()}
                className="rounded-full bg-violet-500 hover:bg-violet-600 text-white font-outfitRegular"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Save entry
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setTranscript("");
                  setSeconds(0);
                  setNotice("");
                }}
                disabled={saving || (!transcript && seconds === 0)}
                className="rounded-full font-outfitRegular"
              >
                Clear
              </Button>
            </div>
          </div>
        </section>

        <section className="mt-10">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-slate-800 font-outfitLight">
              Your entries
            </h2>
            {!ttsOk && (
              <span className="text-xs text-slate-400 font-outfitRegular">
                Playback needs a browser with speech support.
              </span>
            )}
          </div>

          {loading ? (
            <div className="flex items-center gap-2 text-sm text-slate-500 font-outfitRegular">
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading your journal...
            </div>
          ) : entries.length === 0 ? (
            <div className="bg-white/60 backdrop-blur-md rounded-2xl border border-dashed border-slate-300 p-8 text-center">
              <Volume2 className="w-6 h-6 text-violet-400 mx-auto mb-2" />
              <p className="text-sm text-slate-500 font-outfitRegular">
                No entries yet. Record your first voice note above.
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {entries.map((entry) => (
                <li
                  key={entry._id}
                  className="bg-white/70 backdrop-blur-md rounded-2xl shadow-sm p-4 flex gap-4"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 font-outfitRegular mb-1">
                      <span>{formatDate(entry.createdAt)}</span>
                      <span className="px-2 py-0.5 rounded-full bg-violet-50 text-violet-600">
                        {entry.language === "hi" ? "Hindi" : "English"}
                      </span>
                      {entry.durationSec ? <span>{formatSeconds(entry.durationSec)}</span> : null}
                    </div>
                    <p className="text-sm text-slate-700 font-outfitRegular whitespace-pre-wrap">
                      {entry.transcript}
                    </p>
                  </div>
                  <div className="flex flex-col gap-2 shrink-0">
                    {ttsOk && (
                      <Button
                        size="icon"
                        variant="outline"
                        onClick={() => togglePlay(entry)}
                        aria-label={playingId === entry._id ? "Stop playback" : "Play entry"}
                        className="rounded-full"
                      >
                        {playingId === entry._id ? (
                          <Pause className="w-4 h-4" />
                        ) : (
                          <Play className="w-4 h-4" />
                        )}
                      </Button>
                    )}
                    <Button
                      size="icon"
                      variant="outline"
                      onClick={() => deleteEntry(entry._id)}
                      aria-label="Delete entry"
                      className="rounded-full text-rose-600 hover:text-rose-700"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
