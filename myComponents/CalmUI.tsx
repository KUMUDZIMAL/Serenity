"use client";

import React, { useEffect, useRef, useState } from "react";
import Navbar from "@/myComponents/Navbar";
import { Button } from "@/components/ui/button";
import {
  Wind,
  HandHeart,
  Moon,
  Play,
  Square,
  ArrowRight,
  ArrowLeft,
  RotateCcw,
  Volume2,
} from "lucide-react";
import {
  speak,
  speechSupported,
  loadVoices,
  type SpeakHandle,
} from "@/lib/speech";

type Tab = "breathe" | "ground" | "meditate";

const PHASES = [
  { label: "Inhale", scale: 1.25 },
  { label: "Hold", scale: 1.25 },
  { label: "Exhale", scale: 0.8 },
  { label: "Hold", scale: 0.8 },
];

const CYCLE_SECONDS = PHASES.length * 4;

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

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: "breathe", label: "Breathe", icon: <Wind className="w-4 h-4" /> },
  { id: "ground", label: "Ground", icon: <HandHeart className="w-4 h-4" /> },
  { id: "meditate", label: "Meditate", icon: <Moon className="w-4 h-4" /> },
];

export default function CalmUI() {
  const [tab, setTab] = useState<Tab>("breathe");

  const [breathing, setBreathing] = useState(false);
  const [tick, setTick] = useState(0);

  const [groundStep, setGroundStep] = useState(0);
  const [groundNotes, setGroundNotes] = useState<string[]>(["", "", "", "", ""]);

  const [medLang, setMedLang] = useState<"en" | "hi">("en");
  const [playingMed, setPlayingMed] = useState<string | null>(null);
  const [ttsOk, setTtsOk] = useState(true);
  const speakRef = useRef<SpeakHandle | null>(null);

  useEffect(() => {
    setTtsOk(speechSupported());
    void loadVoices();
    return () => speakRef.current?.cancel();
  }, []);

  useEffect(() => {
    if (!breathing) return;
    const id = window.setInterval(() => setTick((value) => value + 1), 1000);
    return () => window.clearInterval(id);
  }, [breathing]);

  const total = tick % CYCLE_SECONDS;
  const phaseIndex = Math.floor(total / 4) % PHASES.length;
  const remaining = 4 - (total % 4);
  const cycles = Math.floor(tick / CYCLE_SECONDS);
  const phase = PHASES[phaseIndex];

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
  };

  const toggleMeditation = (meditation: Meditation) => {
    if (playingMed === meditation.id) {
      stopPlayback();
      return;
    }
    const text = medLang === "hi" ? meditation.hi : meditation.en;
    playText(text, medLang === "hi" ? "hi-IN" : "en-US", meditation.id);
  };

  const updateNote = (index: number, value: string) => {
    setGroundNotes((previous) => {
      const copy = [...previous];
      copy[index] = value;
      return copy;
    });
  };

  const resetGrounding = () => {
    setGroundStep(0);
    setGroundNotes(["", "", "", "", ""]);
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
        </header>

        <div className="flex gap-2 mb-5">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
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
          {tab === "breathe" && (
            <div className="flex flex-col items-center">
              <p className="text-sm text-slate-500 font-outfitRegular mb-6 text-center">
                Box breathing: inhale 4, hold 4, exhale 4, hold 4.
              </p>

              <div className="relative w-56 h-56 flex items-center justify-center">
                <div className="absolute inset-0 rounded-full border-4 border-sky-100" />
                <div
                  className="w-48 h-48 rounded-full bg-gradient-to-br from-sky-400 to-violet-400 shadow-2xl flex flex-col items-center justify-center text-white"
                  style={{
                    transform: `scale(${breathing ? phase.scale : 1})`,
                    transition: breathing ? "transform 4s linear" : "transform 0.6s ease-out",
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
                  onClick={() => setBreathing((value) => !value)}
                  className="rounded-full bg-sky-500 hover:bg-sky-600 text-white font-outfitRegular px-6"
                >
                  {breathing ? <Square className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  {breathing ? "Pause" : tick > 0 ? "Resume" : "Start"}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setBreathing(false);
                    setTick(0);
                  }}
                  disabled={tick === 0}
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

                  <div className="mt-5 flex items-center gap-2">
                    <Button
                      variant="outline"
                      onClick={() => setGroundStep((step) => Math.max(0, step - 1))}
                      disabled={groundStep === 0}
                      className="rounded-full font-outfitRegular"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      Back
                    </Button>
                    <Button
                      onClick={() =>
                        setGroundStep((step) =>
                          step < GROUND_STEPS.length ? step + 1 : step
                        )
                      }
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
                          {groundNotes[index].trim() || "Noted silently"}
                        </p>
                      </li>
                    ))}
                  </ul>
                  <Button
                    onClick={resetGrounding}
                    className="mt-6 rounded-full bg-sky-500 hover:bg-sky-600 text-white font-outfitRegular"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Start again
                  </Button>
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
                  Your browser does not support speech playback. You can still read the scripts below.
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
                  Tip: Chrome and Edge usually include English voices. For Hindi, install a
                  hi-IN voice in your system settings.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
