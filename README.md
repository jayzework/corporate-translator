# Corporate Translator

> *Because corporate speak shouldn't require a translator.*

Corporate Translator is a full-stack, AI-powered web app that turns corporate jargon into plain English, and plain English back into dazzling corporate jargon. It has six translation personalities, a searchable community dictionary with voting, an AI-picked Phrase of the Day, translation history with favourites, leaderboards, and an **AI semantic search**: describe what you want to say and it finds the corporate phrase that says it.

```
"Let's circle back on this after aligning with the relevant stakeholders."
        ↓  Brutally Honest
"I don't want to deal with this right now."
```

---

## Features

| Area | What it does |
|---|---|
| **Auth** | Email + password registration, login and logout. Passwords are hashed with bcrypt (cost 12). Sessions are httpOnly JWT cookies. Includes protected routes, a profile page (edit details, change password, delete account) and per-user history. |
| **Corporate → Human** | Six personalities: Professional, Brutally Honest, Sarcastic, Gen Z, Passive Aggressive and Office Gossip. Each result includes the translation, hidden meaning, an explanation, decoded jargon terms, a humour rating, a jargon score and a category, with **Copy / Save / Regenerate / Add to dictionary** actions. Picking another personality re-translates instantly, and you can compare the results side by side. |
| **Human → Corporate** | An intensity slider from 1 to 10, from *Basically English* to *Buzzword Singularity*. Shows the buzzwords used and alternative versions at levels 2, 6 and 10. |
| **Quick translate** | On the dashboard, the AI **detects** whether text is jargon or plain speech, then translates it the other way. |
| **Corporate Dictionary** | 44 seeded phrases across 8 categories, plus community submissions. Supports browsing, keyword search, category filters, sorting, upvotes and downvotes, and add / edit / delete for your own phrases. |
| **AI semantic search** | *"How do I politely tell someone their idea is terrible?"* returns ranked matching phrases from the dictionary, each with a relevance score and a usage tip, plus fresh AI suggestions. |
| **Community** | Submit a phrase and the AI checks it for duplicates, then writes the translation, explanation, example and category and rates its humour. You can review everything before you submit. Tabs: most popular, newest, and my submissions. |
| **Phrase of the Day** | The AI picks a fresh real-world phrase each day, and the phrase is added to the dictionary. If the AI is unavailable, the app picks a phrase from the dictionary instead. Includes a share button (Web Share API or clipboard). |
| **History** | Search, filter by mode or personality, favourites-only view, expand for full details, delete. |
| **Leaderboard** | Top contributors (with corporate ranks), most-liked phrases, most active translators, most popular translations, and personality popularity. |

### Where the AI is used (all server-side, all validated)

1. **Corporate language detection**: `POST /api/translate/detect` and `/auto` (jargon score, suggested direction)
2. **Corporate → human translation**: `POST /api/translate`
3. **Human → corporate translation**: `POST /api/translate`
4. **Tone/personality control**: personality voice guides plus an intensity scale in the prompts
5. **Hidden meaning explanations**: part of every translation
6. **Automatic categorisation**: in every entry, plus a dedicated classifier when a user fills in everything except the category
7. **Dictionary entry generation**: `POST /api/phrases/draft` and `POST /api/phrases`
8. **Duplicate detection**: exact normalised match, then a token-similarity shortlist that the AI judges
9. **Daily phrase generation**: `GET /api/daily`, also checked hourly
10. **Semantic search**: intent interpretation and re-ranking over the dictionary catalogue

**Translation prompts live in a Claude Code skill**, `.claude/skills/corporate-translator/`. The server renders them at runtime (`server/src/ai/skill.ts`), so the app and Claude Code share one copy. When `OPENCODE_ENSEMBLE_MODELS` lists several models (opt-in; unset means `OPENCODE_MODEL` alone), each translation is sent to all of them in parallel. A judge model (`OPENCODE_JUDGE_MODEL`, using the skill's `prompts/judge.md`) then compares their answers, and only the most accurate one is returned (`server/src/ai/ensemble.ts`).

Every AI call goes through `server/src/ai/client.ts`, which:
- asks for **strict JSON** and validates it with **zod** schemas (`server/src/ai/features.ts`),
- asks the model to **repair** invalid output once, then fails cleanly,
- retries `429` / `5xx` / network errors with backoff (and honours `Retry-After`),
- maps failures to clear user-facing errors (`not_configured`, `rate_limited`, `timeout`, `invalid_response`, …),
- treats user text as data (it is wrapped in `<input>` tags with injection-resistant instructions),
- drops anything the model invents. For example, semantic-search IDs that don't exist are discarded.

**No responses are faked.** If the AI is unavailable, the UI shows an error with a Retry button and nothing is saved. The one exception is the Phrase of the Day: when the AI is unavailable, it is *selected* from the existing dictionary, as the spec allows.

---

## Tech stack

- **Frontend:** React 19 + TypeScript, Vite, Tailwind CSS v4, React Router, lucide-react icons
- **Backend:** Node.js + Express 5 (TypeScript via `tsx`), zod validation, helmet, express-rate-limit
- **Database:** SQLite through Node's built-in `node:sqlite`. No native build step.
- **Auth:** bcryptjs + JSON Web Tokens in httpOnly, SameSite=Lax cookies. Also requires a custom-header check against CSRF.
- **AI:** OpenCode Go API (OpenAI-compatible `chat/completions`)

```
proj5/
├── package.json          # npm workspaces + `npm run dev` runs both apps
├── server/
│   ├── .env.example
│   └── src/
│       ├── index.ts      # boot: auto-seed, listen, daily phrase scheduler
│       ├── app.ts        # express app, middleware, routers, static client in prod
│       ├── config.ts     # env config
│       ├── db.ts         # schema + typed query helpers
│       ├── seed.ts       # demo users, 44 phrases, community posts, votes, history
│       ├── ai/
│       │   ├── client.ts   # OpenCode Go client: retries, JSON extraction, validation/repair
│       │   ├── features.ts # prompts + zod schemas for all 9 AI capabilities
│       │   ├── skill.ts    # loads the translator prompts from .claude/skills/corporate-translator
│       │   └── ensemble.ts # multi-model fan-out + judge for translations
│       ├── lib/          # auth middleware, http errors, constants
│       └── routes/       # auth, translate, history, phrases, daily, stats
└── client/
    └── src/
        ├── components/   # Layout, ui kit, TranslationResult, PhraseCard, PhraseForm
        ├── context/      # AuthContext, ToastContext
        ├── lib/          # api client, types, constants, utils
        └── pages/        # Auth, Dashboard, Translator, Dictionary, Community, History, Leaderboard, Profile
```

### Database schema

| Table | Key columns |
|---|---|
| `users` | id, email (unique, case-insensitive), password_hash, display_name, job_title, bio, avatar_color, timestamps |
| `translations` | id, **user_id → users** (cascade), direction, personality, intensity, input_text, translated_text, explanation, hidden_meaning, category, humour_rating, jargon_score, details_json, created_at |
| `corporate_phrases` | id, phrase, phrase_normalized (**unique**, so duplicates are blocked), plain_english, explanation, category (CHECK), example_usage, humour_rating (1–10), **user_id → users** (null = official), is_community, ai_generated, timestamps |
| `phrase_votes` | **(user_id, phrase_id)** PK, value ∈ {-1, 1}, created_at |
| `favourites` | **(user_id, translation_id)** PK, created_at |
| `daily_phrases` | id, day (unique), **phrase_id → corporate_phrases**, phrase snapshot, source ∈ {ai, dictionary} |

Ownership is enforced on the server for every edit and delete, which return `403` or `404` when the item belongs to someone else.

---

## Setup

### Requirements
- **Node.js 22.13+** (needs the built-in `node:sqlite`; developed on Node 25)
- An **OpenCode Go** API key

### 1. Install
```bash
npm install
```

### 2. Configure environment
```bash
cp server/.env.example server/.env
```
Then edit `server/.env`:

| Variable | Default | Description |
|---|---|---|
| `PORT` | `4000` | API port |
| `JWT_SECRET` | *(required in prod)* | Long random string. Generate with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `DATABASE_PATH` | `./data/corporate-translator.db` | SQLite file (relative to `server/`) |
| `OPENCODE_API_KEY` | — | **Your OpenCode Go API key.** It is read only by the backend and never sent to the browser. |
| `OPENCODE_BASE_URL` | `https://opencode.ai/inference/go/v1` | OpenAI-compatible base URL. The app calls `{BASE_URL}/chat/completions`. |
| `OPENCODE_MODEL` | `kimi-k3` | Any text model in your Go plan |
| `OPENCODE_TIMEOUT_MS` | `45000` | Per-request timeout |

#### AI API configuration
The OpenCode Go docs give the API base as `https://opencode.ai/inference/go`, with `Authorization: Bearer <key>`, and say every text model is also served through the other API formats. This app uses the OpenAI-compatible Chat Completions format. To see which model IDs your key can use:

```bash
curl -H "Authorization: Bearer $OPENCODE_API_KEY" https://opencode.ai/inference/go/v1/models
```

Put one of the returned IDs in `OPENCODE_MODEL`. If your account uses a different chat path, change `OPENCODE_BASE_URL` so that `{BASE_URL}/chat/completions` is correct. Check the setup with:

```bash
curl localhost:4000/api/health   # → {"ok":true,"ai":{"configured":true,"model":"..."}}
```

### 3. Database
Nothing to install: SQLite is created at `server/data/` on first start and **seeded automatically**. To reseed manually:
```bash
npm run seed       # add any missing seed data (idempotent)
npm run db:reset   # drop everything and reseed from scratch
```

### 4. Run (development)
```bash
npm run dev
```
- Frontend: http://localhost:5173 (Vite; proxies `/api` to the backend)
- Backend: http://localhost:4000

To run them separately: `npm run dev -w server` and `npm run dev -w client`.

### 5. Run (production)
```bash
npm run build      # builds the client into client/dist and typechecks the server
npm start          # serves API + built frontend on http://localhost:4000
```

When you deploy, include `.claude/skills/corporate-translator/`, which holds the translation prompts. The server reads that folder at runtime and won't start without it. If your deploy puts it somewhere else, set `SKILL_DIR` in `server/.env` to the folder's path.

---

## Demo accounts

All seeded accounts use the password **`synergy123`**:

| Email | Persona |
|---|---|
| `demo@corptranslator.app` | Alex Rivera, Senior Associate, Strategic Things *(use this one; there's also a one-click button on the login page)* |
| `priya@corptranslator.app` | Priya Shah, Head of Alignment |
| `marcus@corptranslator.app` | Marcus Chen, VP of Circling Back |
| `jo@corptranslator.app` | Jo Okafor, Chief Vibes Officer |
| `sam@corptranslator.app` | Sam Lindqvist, Junior Synergy Intern |

The seed history entries were written by hand so the leaderboard and history aren't empty. Every translation you make live comes from the AI.

## Live demo script (about 5 minutes)

1. **Register** a new account on `/register` (or log in with the demo account).
2. **Translator → Corporate → Human:** click the example *"Let's circle back on this after aligning with the relevant stakeholders."* Choose **Brutally Honest** and click **Translate to Human**. Point out the hidden meaning, decoded jargon and humour meter.
3. **Change personalities:** click **Sarcastic**, then **Gen Z**, then **Office Gossip**. Each one re-translates instantly. Use the **Compare** chips to flip between them. Click **Regenerate** for a fresh take, and **Save** to favourite it.
4. **Human → Corporate:** type *"I don't want to do this."* and drag the slider to **10**. Click **Make it Corporate** and show the buzzword bingo and the alternatives at levels 2, 6 and 10.
5. **Dictionary:** search *"email"* and filter by **HR**.
6. **Submit a phrase:** click **Add phrase**, type *"Let's double-click on that"* and click **Generate with AI**. The AI writes the entry. Edit it if you like, then click **Submit**. Then try submitting *"Let's circle back on this"* to show **duplicate detection**.
7. **Community:** upvote or downvote submissions. Switch between Most popular and Newest.
8. **History:** search, filter by personality, toggle favourites, expand an entry, delete an entry.
9. **AI semantic search:** on the Dictionary page, click **AI semantic search** and choose *"How do I politely tell someone that their idea is terrible?"*
10. Finish on the **Dashboard** (Phrase of the Day share button, quick translate with auto-detection) and the **Leaderboard**.

---

## API overview

All endpoints are under `/api`. State-changing requests must send `X-Requested-With: CorporateTranslator` (CSRF guard). AI endpoints are rate-limited to 20 requests per minute per user.

| Method | Path | Notes |
|---|---|---|
| POST | `/auth/register`, `/auth/login`, `/auth/logout` | |
| GET | `/auth/me` | |
| PATCH | `/auth/profile` | |
| POST | `/auth/password` | |
| DELETE | `/auth/account` | |
| POST | `/translate` | `{direction, text, personality? , intensity?, previous?}` |
| POST | `/translate/detect`, `/translate/auto` | |
| GET | `/history` | `?q&direction&personality&favourites&page` |
| DELETE | `/history/:id` | |
| PUT / DELETE | `/history/:id/favourite` | |
| GET | `/phrases` | `?q&category&scope=all\|community\|mine&sort=popular\|newest\|funniest\|alpha&page` |
| GET | `/phrases/categories`, `/phrases/:id` | |
| POST | `/phrases/draft` | AI draft + duplicate check, not saved |
| POST | `/phrases` | Blank fields are AI-filled |
| PUT / DELETE | `/phrases/:id` | Owner only |
| POST | `/phrases/:id/vote` | `{value: 1 \| -1 \| 0}` |
| POST | `/phrases/semantic-search` | `{query}` |
| GET | `/daily` | |
| GET | `/stats/dashboard`, `/stats/leaderboard`, `/stats/me` | |
