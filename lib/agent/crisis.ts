const CRISIS_PATTERNS: RegExp[] = [
  /suicid/i,
  /self[-\s]?harm/i,
  /kill(ing)?\s*myself/i,
  /end\s+(my|it\s+all)/i,
  /hurt(ing)?\s*myself/i,
  /overdose/i,
  /want\s+to\s+die/i,
  /better\s+off\s+dead/i,
  /no\s+reason\s+to\s+live/i,
];

export function detectCrisis(text: string): boolean {
  if (!text) return false;
  return CRISIS_PATTERNS.some((pattern) => pattern.test(text));
}

export const CRISIS_RESPONSE = `I hear how much pain you're in, and I'm really glad you said it out loud. I'm an AI planner, not a crisis counsellor — please reach out to someone trained right now:

- **Emergency**: dial 112 (India) or your local emergency number
- **KIRAN Mental Health Helpline (India)**: 1800-599-0019 (24x7, toll-free)
- **iCall (TISS)**: 9152987821 (Mon-Sat, 8am-10pm)
- **AASRA (India)**: 9820466726 (24x7)
- **International Association for Suicide Prevention**: https://www.iasp.info/resources/Crisis_Centres/

If you can, reach out to a trusted person nearby and stay with someone. When you're ready, I can still help you plan small, gentle steps for the days ahead.`;
