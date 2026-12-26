"use client";

export interface SpeakOptions {
  onStart?: () => void;
  onEnd?: () => void;
  rate?: number;
  pitch?: number;
}

export interface SpeakHandle {
  cancel: () => void;
}

export function speechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  if (!speechSupported()) return Promise.resolve([]);
  const synth = window.speechSynthesis;
  const existing = synth.getVoices();
  if (existing.length > 0) return Promise.resolve(existing);

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      synth.removeEventListener("voiceschanged", finish);
      resolve(synth.getVoices());
    };
    synth.addEventListener("voiceschanged", finish);
    window.setTimeout(finish, 1500);
  });
}

export function pickVoice(
  voices: SpeechSynthesisVoice[],
  lang: string
): SpeechSynthesisVoice | undefined {
  const target = lang.toLowerCase();
  const matches = voices.filter((voice) => voice.lang.toLowerCase().startsWith(target.slice(0, 2)));
  return matches.find((voice) => voice.localService) ?? matches[0];
}

function splitIntoChunks(text: string, maxLength = 180): string[] {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) return [];
  const sentences = normalized.match(/[^.!?।]+[.!?।]?/g) ?? [normalized];
  const chunks: string[] = [];
  let current = "";

  for (const sentence of sentences) {
    const piece = sentence.trim();
    if (!piece) continue;
    if ((current + " " + piece).trim().length > maxLength && current) {
      chunks.push(current.trim());
      current = piece;
    } else {
      current = (current + " " + piece).trim();
    }
  }
  if (current) chunks.push(current.trim());
  return chunks;
}

export function speak(text: string, lang = "en-US", options: SpeakOptions = {}): SpeakHandle {
  if (!speechSupported()) {
    options.onEnd?.();
    return { cancel: () => undefined };
  }

  const synth = window.speechSynthesis;
  synth.cancel();

  const chunks = splitIntoChunks(text);
  const rate = options.rate ?? 0.92;
  const pitch = options.pitch ?? 1;
  let cancelled = false;
  let index = 0;

  const speakNext = () => {
    if (cancelled) return;
    if (index >= chunks.length) {
      options.onEnd?.();
      return;
    }
    const utterance = new SpeechSynthesisUtterance(chunks[index]);
    utterance.lang = lang;
    utterance.rate = rate;
    utterance.pitch = pitch;
    const voice = pickVoice(synth.getVoices(), lang);
    if (voice) utterance.voice = voice;
    utterance.onend = () => {
      index += 1;
      speakNext();
    };
    utterance.onerror = () => {
      cancelled = true;
      options.onEnd?.();
    };
    if (index === 0) options.onStart?.();
    synth.speak(utterance);
  };

  speakNext();

  return {
    cancel: () => {
      cancelled = true;
      synth.cancel();
    },
  };
}

export function stopSpeaking(): void {
  if (speechSupported()) window.speechSynthesis.cancel();
}
