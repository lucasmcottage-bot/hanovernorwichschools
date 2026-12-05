# Project memory

## Product intent & audience

- **Nexus** (renamed from "Wish Calculator") — a personal web app combining an AI chat assistant with a full scientific calculator; free-to-run, budget-conscious product (user references a $15 budget).
- Single end user (the project owner) prioritizing zero ongoing cost; AI chat must degrade gracefully when unconfigured/quota-limited.
- Access-controlled: a first-visit welcome screen gates the entire app behind a password, to keep casual visitors out.

## Brand personality & voice

- Friendly, plain-language, reassuring explanations of cost and technical matters; quota/config states communicated as non-blocking messaging rather than errors.
- User expects rigorous, evidence-based debugging ("do not guess") — explanation-style root-cause summaries appreciated.
- User values honest caveats about limitations (accepted the client-side password gate with the trade-off explained).
- User prefers a playful, casual brand feel — chose Comic Sans and a ChatGPT-like minimal mark.

## Visual design & UX direction

- Vite + React app using Tailwind classes and lucide-react icons (per `.bolt/prompt`; no other UI/icon packages).
- **Typography: Comic Sans MS throughout (bold), with Comic Neue as web fallback** for devices without Comic Sans; the previous Baloo display font was removed.
- **Logo: "NexusLogo"** — a simple monoline ChatGPT-style mark: hexagon outline with a continuous loop forming an "N" and a small center dot, in the app's green, drawn as inline SVG. Used on welcome screen, sidebar, and as AI chat avatar; favicon matches.
- **Naming: "Nexus" everywhere** — welcome screen ("Welcome to Nexus"), sidebar, settings page, chat, browser tab title, and AI persona (the assistant introduces itself as Nexus).
- Three themes: light, dark, Christmas (falling snowflake animation); theme persisted across visits.
- Two-panel experience: streaming chat with history sidebar; full scientific calculator panel with graphing view, keyboard support, memory keys, deg/rad, 100-entry history.
- File handling: local in-browser parsing (PDF, DOCX, TXT, CSV) with previews; image/video attachments with playback before AI analysis.
- AI failures surface as a generic "Could not reach the AI service" — diagnose server-side, never show raw errors.
- **Password gate UX**: full-screen welcome screen with Nexus branding and password input; app hidden until unlocked. Wrong guesses count down ("4 of 5 attempts remaining"), red warning style at 2 left. After 5 wrong tries, a 20-minute lockout with live MM:SS countdown persisted in localStorage. Correct password unlocks instantly and stays unlocked on the device. Wrong input uses a shake animation (CSS keyframe).

## Decisions, constraints & rationale

- Stack: Vite + React (JSX), Tailwind, lucide-react; `@/` path alias.
- AI model: `gemini-3.5-flash-lite` (switched from `gemini-2.5-flash-lite` after Google shut down 2.5 Flash for new keys — 404s; verified free tier ~500 req/day, 15/min).
- Architecture: API key server-side in Supabase edge function `gemini-chat`; frontend calls it via Supabase env vars at build time. Edge function passes through Google's exact error messages for debuggability. Function redeployed after rename so the AI persona is "Nexus".
- Debugging playbook: inspect deployed bundle → call deployed function directly → read Google's real message in logs → fix only after confirming root cause.
- Chat history in localStorage (no database — zero cost); everything works offline except AI chat.
- No paid APIs or billing; deploy target: static `dist` on free Netlify + included Supabase backend.
- **Password gate is client-side only** (no accounts/server) — deliberately accepted as sufficient against casual visitors; a skilled user could bypass it. State persisted in localStorage.
- CSS gotcha: Google Fonts `@import` must be first line of the CSS file.
- Cleanup pattern: avoid inline object creation in App; remove unused handlers (old CalcLogo was fully deleted on rename).

## Open questions & assumptions

- Password gate security is client-side; user may later request a true login system.
- Password (2438) is hardcoded client-side; no mechanism yet for the owner to change it.
- Flash-Lite daily quota (~500/day) assumed sufficient; if Google deprecates the model, expect a 404 pattern for new keys — re-check via the function's error pass-through.
- Comic Sans preference may conflict with the "beautiful, not cookie cutter" global instruction — user explicitly requested it, so treat as deliberate, but note the tension if polish issues arise.
- Netlify deployment assumed; re-verify Supabase env vars on deploy config changes.