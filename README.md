# Serenity - AI Powered Mental Health Assessment & Tracking

Serenity is an innovative mental health platform that combines AI-driven self-assessment with live therapist support and community features. Designed for a hackathon setting, Serenity leverages cutting-edge technology to make mental health care more accessible, personalized, and engaging.

---

## **Overview**

Our platform redefines mental health evaluations by moving away from static questionnaires and embracing a fully dynamic, machine learning–powered approach. By analyzing user responses in real time, our ML engine adapts the assessment process, providing nuanced insights and personalized recommendations.

This innovation is complemented by an intelligent chatbot, agentic AI care planner, voice journal, interactive dashboard, secure WebRTC doctor portal, a thriving community space, and a Chrome companion extension — creating a holistic ecosystem for mental health support.

## **Key Features**

- **Interactive AI Therapy**: Adaptive MCQ-based questioning for personalized symptom insights.
- **One-on-One Teletherapy**: Real-time video consultations via WebRTC.
- **Community Engagement**: Connect with peers in a supportive environment.
- **Mental Health Journaling**: Secure note-taking for self-reflection and progress tracking.
- **Personalized Dashboards**: Visual health tracking for users and doctors.
- **Agentic AI Care Planner**: LangGraph-powered 7-day care plans grounded in the user's mood, sleep, water, and food logs, with a human-approval interrupt before finalizing.
- **Voice Journal**: Speech-to-text journaling (Groq Whisper) with entries stored in a shared RAG memory.
- **Calm Corner**: Guided breathing (box 4-4-4-4, 4-7-8, 4-6), 5-4-3-2-1 grounding with typed or voice-recorded notes, TTS meditations, AI-generated calming scripts, mood check-ins, and save-to-Journal support.
- **Chrome Companion Extension**: Tracks screen time on monitored sites, offers in-page support after concerning searches, sends a nightly check-in reminder, and prepares a weekly reflection.

---

## **Agentic AI Companion (Chrome MV3 Extension)**

The companion is a plain-JS Manifest V3 Chrome extension backed by a LangGraph multi-agent pipeline on the Next.js API.

- **Screen-time tracking**: Tracks active time on monitored sites (YouTube, Instagram, Facebook, X/Twitter, Reddit, Netflix, TikTok, Snapchat) and sends a gentle in-page break card after the limit is crossed.
- **Search support**: On Google, Bing, DuckDuckGo, Brave, and YouTube search, scans the query on-device and shows a supportive in-page overlay when it matches concerning terms. A deterministic crisis regex bypasses the LLM and shows official KIRAN (`1800-599-0019`) and `112` resources.
- **Nightly check-in**: OS notification at the configured time (default 21:00) nudging the user to log mood and sleep/water/food; deep-links to the right page.
- **Weekly reflection**: Summarizes the last 7 days of mood, sleep, water, screen time, and journal themes.
- **Multi-agent graph**: `safety → nudge | escalate` for search events, `nudge` for screen time, and a reflection agent; structured outputs via Zod + Groq native JSON Schema.
- **Shared RAG memory**: `MemoryChunk` collection with a MongoDB `$text` index (recency fallback) shared across journal, approved planner plans, nudges, and insights.
- **Policy controls**: Cooldowns (90 min screen, 30 min search, 1440 min nightly), quiet hours (23:00–07:00), max 5 nudges/day, adaptive suggested limits.
- **Privacy first**: Raw search queries are never stored; concern detection is local-only by default and sending query text to the AI is opt-in. Crisis resources never depend on the LLM.

### Load the extension

1. Start the app at `http://localhost:3100` and log in (cookie is read by the extension).
2. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**.
3. Select the `extension/` folder from this repo.
4. Pin the extension. The popup shows today's screen time, mood/wellness status, and toggles for nudges, search support, and AI query sharing.
5. Popup buttons: **Test support card on this page** (verifies the overlay) and **Preview evening reminder** (shows the nightly notification without changing the schedule).
6. After changing extension files, click **Reload** on `chrome://extensions` and refresh open tabs.

Settings (limits, monitored sites, quiet hours, nightly time, language, privacy) live in the extension's **Settings** page and are persisted at `/api/extension/settings`.

---

## **Planner, Journal & Calm Corner**

- **AI Care Planner (`/planner`)**: Streams tokens over SSE (`/api/planner`), calls tools for mood (`Analysis`), sleep/water/food (`Analysis2`), and profile data, interrupts for plan approval, and stores the approved plan in RAG memory.
- **Voice Journal (`/journal`)**: Record audio, transcribe with Groq `whisper-large-v3` (`/api/journal/transcribe`), save entries (`/api/journal`), and ingest them into RAG memory.
- **Calm Corner (`/calm`)**: Box/4-7-8/4-6 breathing, 5-4-3-2-1 grounding with typed or voice notes (saved to Journal + RAG memory), TTS meditations, AI-generated calm scripts (`/api/calm/generate`), and before/after mood check-ins stored as `CalmSession` rows (`/api/calm/session`).
- **Rate-limit guard**: Middleware trims conversation history and backs off on Groq 429 / 8k TPM limits, so streaming stays reliable.

---

## **Tech Stack**

- **Frontend**: Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, Framer Motion, Recharts/Chart.js
- **Backend**: Next.js Route Handlers (Node runtime), MongoDB + Mongoose, JWT (`jsonwebtoken`), SSE
- **AI/Agents**: LangChain, LangGraph, Groq `openai/gpt-oss-120b` (planner) and `openai/gpt-oss-20b` (companion), Zod structured outputs, MongoDB checkpointer + RAG memory
- **Realtime**: WebRTC (ZegoCloud) for video consultations, WebSockets (Socket.IO) for community
- **Extension**: Chrome Manifest V3, plain JavaScript, Shadow DOM overlays, `chrome.storage`, `chrome.alarms`, `chrome.notifications`, `chrome.scripting`

---

## **Getting Started**

### Environment

Create `.env.local` with:

```bash
GROQ_API_KEY=your_groq_key
MONGODB_URI=mongodb://127.0.0.1:27017/therafix
JWT_SECRET=your_jwt_secret
```

### Run

```bash
npm install
npm run dev -- -p 3100
```

Open `http://localhost:3100`. (The extension expects the app on port `3100`.)

### Demo data

```bash
node scripts/seed-demo-data.js --force   # seed 2 weeks of mood + wellness data
node scripts/seed-demo-data.js --clear   # remove seeded demo data
```

### Extension

See **Load the extension** above.

---

## **API Routes (new)**

| Route | Purpose |
| --- | --- |
| `POST /api/planner` | SSE planner chat + approval resume |
| `GET /api/planner` | Load planner state/transcript/plan |
| `GET/POST/DELETE /api/journal` | Voice journal entries |
| `POST /api/journal/transcribe` | Audio → text via Groq Whisper |
| `GET/PUT /api/extension/settings` | Extension settings (Bearer or cookie auth) |
| `POST /api/extension/screen-time` | Daily screen-time upsert |
| `GET /api/extension/status` | Today's screen time + mood/wellness logged flags |
| `POST /api/extension/nudge` | Policy-checked screen/search/nightly nudge (crisis + preview modes) |
| `GET /api/extension/insight` | Weekly reflection |
| `POST /api/calm/generate` | AI-generated calm script from how the user feels |
| `GET/POST /api/calm/session` | Calm session history/stats and mood check-in logging |
| `POST /api/calm/transcribe` | Voice notes transcription for grounding exercises |

---

## **🖼️ Screenshots**

### 🏠 Homepage
![Homepage](https://github.com/Abhishek222983101/Serenity/blob/main/components/ui/homepage.png)

### 🤖 AI Assessment
![AI Assessment](https://github.com/Abhishek222983101/Serenity/blob/main/components/ui/ai_assessment.png)

### 📊 Dashboard
![Dashboard](https://github.com/Abhishek222983101/Serenity/blob/main/components/ui/dashboard.jpeg)

### 💬 Chatbot & Community
![Chatbot & Community](https://github.com/Abhishek222983101/Serenity/blob/main/components/ui/chatbot_community.png)

### 🎥 WebRTC Teletherapy
![WebRTC](https://github.com/KUMUDZIMAL/Serenity/blob/main/ScreenShots/Video%20call.png)
