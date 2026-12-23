# Chinese Drama AI Studio

A full-stack web application for creating original AI-generated Chinese television series and short-form vertical dramas. Built with **React**, **TypeScript**, **Tailwind CSS**, **Node.js**, **Express**, and **SQLite** (no XAMPP required).

## What Works Out of the Box

- **SQLite Project Persistence (`data/studio.db`)**: Automatically creates tables for dramas, characters, episodes, scenes, dialogue lines, and studio defaults using WAL mode and foreign key constraints.
- **Starter Sample Drama**: Seeds *Embers of the Vermilion Seal (朱印余烬)* on first launch so you can immediately explore characters, scripts, scenes, voice synthesis, and video export.
- **AI Drama & Story Generator**: Supports all 11 genres (*Historical Chinese Drama, Romance, CEO Romance, Revenge, Fantasy, Wuxia, Xianxia, Palace Intrigue, Modern Romance, Comedy, Mystery*), powered by server-side **Gemini Helium** (`gemini-helium`) via `@google/genai`.
- **Character Creator**: Create main leads, supporting cast, villains, emperors, princesses, and other roles with appearance, clothing, personality, backstory, cross-scene consistency prompt builder, custom portrait upload, and voice assignment.
- **Story & Episode Manager**: Generate complete multi-scene episode scripts with narration, camera directions, dialogue, translations, and SFX/music notes. Edit inline, save to SQLite, and regenerate single scenes.
- **AI Voice Studio (Mandarin & English)**: Real server-side WAV voice synthesis using **Gemini 3.8 Flash Lite TTS** (`gemini-3.8-flash-lite-tts`) with distinct voices (`Kore`, `Zephyr`, `Charon`, `Fenrir`, `Puck`) in both `zh-CN` and `en-US`.
- **Scene & Video Editor + WebM Exporter**: Reorder scenes, upload custom images/videos per scene, upload MP3/WAV background music or choose built-in procedural Web Audio synth presets, preview synced voice audio and subtitles, and export a real `.webm` episode directly in your browser.
- **Honest Provider Status**: Paid media generation endpoints (portraits, video scenes, and AI music) are intentionally **not faked**. When not enabled on the server, they clearly report their unconnected status with guidance.

## Project Structure

```
server.ts                     Express + Vite entry point (port 3000)
server/
  db.ts                       SQLite schema, WAL setup, starter seed
  gemini.ts                   Server-side @google/genai text & TTS client
  validation.ts               Zod input schemas and shared enums
  routes/api.ts               REST API routes + safe local media upload handler
src/
  App.tsx                     Studio shell, top bar, responsive sidebar
  types/studio.ts             Shared TypeScript interfaces & presets
  lib/api.ts                  Typed frontend API client
  lib/videoExporter.ts        Canvas + Web Audio + MediaRecorder WebM exporter
  components/
    DashboardView.tsx         Studio home, hero showcase, genre launcher
    DramaGeneratorView.tsx    AI Drama Generator & blank project creator
    ProjectsView.tsx          My Projects search, filter, JSON export, delete
    CharactersView.tsx        Character bible, portrait upload, voice preview
    EpisodesView.tsx          Episode scripts, dialogue editor, scene rewrite
    VoiceLabView.tsx          Mandarin & English narration/dialogue booth
    VideoStudioView.tsx       Timeline, subtitle preview, music & WebM export
    SettingsView.tsx          Studio defaults & live provider connection matrix
data/                         Auto-created SQLite DB & uploaded/generated media
```

## Installation & Setup

### Prerequisites
- **Node.js 20+** (tested on Node v22)
- No XAMPP, MySQL, or external database server required.

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and add your Gemini API key (free tier works for story, script, and voice generation):

```env
GEMINI_API_KEY="your_gemini_api_key_here"
```

Keep API keys strictly on the server—never put secrets in browser code.

### 3. Run in Development
```bash
npm run dev
```
Open `http://localhost:3000` in a modern desktop or mobile browser.

### 4. Build & Run for Production
```bash
npm run build
npm start
```

## Connecting Optional Paid Media APIs Later

- **AI Character Portraits** (`POST /api/ai/image`), **AI Video Scenes** (`POST /api/ai/video`), and **AI Background Music** (`POST /api/ai/music`) are built as clean modular server routes in `server/routes/api.ts`.
- On a free-tier setup, these return HTTP `503` with a clear message instead of fake results.
- You can upload real portraits, images, MP4/WebM clips, and MP3/WAV scores directly into any project while keeping full studio functionality.
- When you are ready to connect a billing-enabled media provider, implement the adapter inside `server/gemini.ts` (or your preferred external provider client) and set `ENABLE_PAID_MEDIA_MODELS=true` in your server environment.

## Security Notes
- All SQLite queries use parameterized prepared statements via `better-sqlite3`.
- All API payloads are validated with `zod`.
- Uploaded and synthesized media filenames are generated with `crypto.randomUUID()` and verified strictly inside `data/uploads/`.
- API keys remain exclusively on the backend server.
