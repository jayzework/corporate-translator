# Corporate Translator — Live Demo Runbook

Total slot: **about 15 minutes**: 8 minutes of slides, 6 minutes of live demo, 1–2 minutes of questions.

- Slides (with speaker notes on every slide): https://claude.ai/artifact/YQMrokyk2Z7C6ifZq2wCGn
- PRD: https://claude.ai/artifact/RwCkqZcBjRmZr3VmgxNHVX
- Backup video: `docs/demo-video.mp4` (2 min 15 s, captioned, recorded against the live AI)

---

## 1. Pre-flight (30 minutes before)

- [ ] `npm run dev` from the project root. Both `[api]` and `[web]` lines appear.
- [ ] `curl localhost:4000/api/health` returns `"configured":true` and the model name.
- [ ] **Warm-up translation:** run one translation in the app, so the first live call isn't the slow one.
- [ ] Fresh demo data (optional): `npm run db:reset`, then restart `npm run dev`. This wipes everything and reseeds the demo accounts, so the live "submit a phrase" step won't hit a duplicate from rehearsal.
- [ ] Browser: a clean window at `http://localhost:5173/login`, zoom **125%**, bookmarks bar hidden, notifications off (macOS Focus mode).
- [ ] Have `docs/demo-video.mp4` open in QuickTime, paused at 0:00, in a second window.
- [ ] Slides open in Present mode; check the speaker notes are visible on your screen.
- [ ] Network: wired or a reliable hotspot. The AI is a cloud API, so the venue Wi-Fi is the biggest risk.

## 2. Run sheet

| Time | Slide / screen | What to do and say |
| --- | --- | --- |
| 0:00 | Cover | Ask “Who has read a leadership email twice to work out what it meant?” |
| 0:30 | The problem | Read “they said” in a manager voice, “they meant” flatly. |
| 1:15 | The product | Four capabilities; it is a real product with accounts and a database. |
| 2:00 | Six personalities | Read Brutally Honest and Gen Z aloud. All six are real output. |
| 3:00 | Translator screenshot | Walk the card: translation, hidden meaning, explanation, decoded jargon. |
| 3:45 | Human → Corporate | Read level 2, level 6, then all of level 10. |
| 4:30 | Semantic search | “Search by meaning, not keywords”; invented results are dropped. |
| 5:30 | AI inside | Nine capabilities, none of them a chat window. |
| 6:15 | No fake answers | Schema check, one repair, retries, clear error, nothing saved. |
| 7:00 | Stack | Keep short unless the audience is technical. |
| 7:30 | **Live demo** | Switch to the browser. Steps below. |
| 13:30 | What’s next | Streaming, browser extension, Slack and email. |
| 14:00 | Closing | “Questions? Let’s take them offline. Or right now.” |

## 3. Live demo steps (about 6 minutes)

1. **Register** (30 s): name, job title “Head of Vibes”, any email, a password with letters and numbers. You land on the dashboard. Point at the Phrase of the Day.
2. **Translate** (45 s): Translator → click the first example (“Let’s circle back…”) → **Brutally Honest** → **Translate to Human**. Point at the hidden meaning and decoded jargon.
3. **Change personalities** (45 s): click **Sarcastic**, then **Gen Z**. Each re-translates with no extra click. Flip between them with the **Compare** chips. Click **Save**.
4. **Extremely corporate** (45 s): **Human → Corporate** → type *“I don’t want to do this.”* → slider to **10** → **Make it Corporate**. Scroll to the buzzwords and the 2 / 6 / 10 alternatives.
5. **Search the dictionary** (30 s): Corporate Dictionary → search *email* → clear → click the **Office Politics** chip.
6. **Submit a phrase** (60 s): **Add phrase** → *“Let’s double-click on that”* → **Generate with AI** → **Submit**. Then **Add phrase** → *“Circling back on this”* → **Generate with AI** to show duplicate detection → **Cancel**.
7. **Vote** (20 s): Community → upvote a card → **Newest** tab, where your submission is.
8. **History** (30 s): Translation History → filter by **Gen Z** → expand an entry → toggle **Favourites**.
9. **Semantic search** (45 s): Corporate Dictionary → **AI semantic search** → click *“How do I politely tell someone that their idea is terrible?”* Read the interpreted intent and the top match.

Typing tip: paste long text rather than typing it live; the examples are one click.

## 4. If something goes wrong

| Problem | What you see | What to do |
| --- | --- | --- |
| AI slow (over 10 s) | Rotating “Aligning stakeholders…” loader | Fill the time: “It’s aligning with the relevant stakeholders.” Most calls take 2–7 s. |
| AI error | Red card: “The AI could not finish that” + **Retry** | Say “This is the no-fake-answers rule in action: nothing was saved.” Click **Retry** once. |
| AI down or rate limited | Repeated errors | Switch to the backup video at the matching timestamp (below). |
| Duplicate on step 6 | Amber “Already in the dictionary?” card | Good: that *is* the feature. Use a different phrase, such as *“Let’s peel the onion on this”*. |
| Wi-Fi drops | “Cannot reach the server” / AI errors | Phone hotspot, or switch to the video. |
| Logged out unexpectedly | Login page | Click **Use the demo account**. |

**Backup video timestamps** (`docs/demo-video.mp4`): login 0:03 · translator 0:17 · personalities 0:30 · human → corporate 0:45 · dictionary 1:03 · semantic search 1:12 · submit + duplicate 1:25 · community 1:50 · history 1:57 · leaderboard 2:03. These are approximate: check them once in QuickTime before the talk.

## 5. Likely questions

- **Which model?** `glm-5.3-flash` through the OpenCode Go API (OpenAI-compatible). The base URL and model are environment variables, so switching is a config change.
- **Is the AI output stored blindly?** No. Every reply is parsed as JSON and checked against a schema; invalid replies get one repair attempt, then a clear error. IDs the model invents in search are dropped.
- **What stops offensive jokes?** House rules in every prompt (target jargon, never people or protected groups), and the AI rejects submissions that aren’t workplace jargon.
- **Prompt injection?** User text is wrapped as data with instructions to ignore commands inside it.
- **How are duplicates caught?** A unique constraint on the normalised phrase, then a word-overlap shortlist that the AI judges with a confidence threshold of 0.7.
- **Security?** bcrypt passwords, httpOnly session cookies, a custom-header CSRF guard, rate limits (login and AI), and ownership checks on every edit and delete.
- **Could it scale?** Swap SQLite for PostgreSQL and stream AI responses; the AI client is a single file.

## 6. Demo accounts

All use password `synergy123`: `demo@corptranslator.app` (main), `priya@…`, `marcus@…`, `jo@…`, `sam@…` (all `@corptranslator.app`).
