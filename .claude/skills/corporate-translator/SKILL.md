---
name: corporate-translator
description: Translate corporate jargon into plain human language (in one of six personalities) or plain speech into corporate-speak (intensity 1-10). The same prompt goes to several models at once, and a judge returns only the most accurate answer. Use this whenever the user wants to decode, explain or "translate" business-speak, buzzwords or a corporate email or message, wants to know what a manager's or HR message "really means", or wants something rewritten to sound more corporate, professional or buzzword-heavy, even if they don't say "translate". This skill is also the source of the Corporate Translator app's translation prompts. Use it when editing those prompts too.
---

# Corporate Translator

This folder is the single source of truth for the translation prompts. The app's server
(`server/src/ai/skill.ts`) reads these files at runtime. An edit here changes the app's output too.

| File | What it is |
|---|---|
| `prompts/to-human.md` | Corporate → human system prompt. Variables: `{{personality_label}}`, `{{personality_voice}}`, `{{categories}}`, `{{safety}}` |
| `prompts/to-corporate.md` | Human → corporate system prompt. Variables: `{{intensity}}`, `{{intensity_scale}}`, `{{categories}}`, `{{safety}}` |
| `prompts/intensity-scale.md` | The 1-10 corporate intensity scale |
| `prompts/safety.md` | House rules appended to every prompt |
| `prompts/judge.md` | Picks the most accurate of several candidate answers. Variable: `{{task}}` |
| `personalities.json` | The six personality voices, keyed by id |

Categories: Meetings, Management, Deadlines, HR, Office Politics, Emails, Productivity, Project Management.

## Translating for the user (multi-model)

Different models fail in different ways. One drops a clause, another invents subtext, another ignores
the intensity. So don't answer from a single attempt. Ask several models and keep the most accurate answer.

1. **Work out the brief.**
   - Direction: if the text is mostly jargon, translate corporate → human. If it is plain speech, translate human → corporate.
   - Personality, for corporate → human: the user's choice, otherwise `professional`.
   - Intensity, for human → corporate: the user's choice, otherwise 5.
2. **Render the prompt.** Read the matching prompt file and replace every `{{…}}` variable: use
   `personalities.json`, `prompts/intensity-scale.md`, `prompts/safety.md` and the category list above.
   The user's text goes inside `<input>…</input>`.
3. **Fan out.** In a single message, spawn three Agent subagents in parallel, one each with
   `model: "haiku"`, `model: "sonnet"` and `model: "opus"`. Give every one the same rendered
   system prompt and input, and tell it to return only the JSON object, without using any tools.
   It must be the same prompt, because the judge compares the models, not the prompts.
4. **Judge.** Render `prompts/judge.md`, with `{{task}}` set to the brief from step 1. Label the
   candidates A, B and C in a shuffled order, so the judge doesn't learn which model wrote which.
   Judge them yourself, strictly by that rubric. Meaning fidelity comes first.
5. **Output only the winner.** Show the user the winning `translated_text`, its hidden meaning and a
   short explanation. Don't show the losing candidates or the scores unless the user asks. If only one
   subagent returned valid JSON, use that one. If none did, translate directly with the rendered prompt.

## How the app does the same thing

`server/src/ai/ensemble.ts` sends the rendered prompt to every model in `OPENCODE_ENSEMBLE_MODELS` (opt-in; unset means `OPENCODE_MODEL` alone)
(comma-separated, set in `server/.env`) in parallel. `OPENCODE_JUDGE_MODEL` (default `gpt-6-luna`, outside the ensemble) then judges the answers
with `prompts/judge.md`, and the API returns only the winning answer. Answers that arrive more than
`OPENCODE_ENSEMBLE_GRACE_MS` after the first one are left out. If the judge fails, the app falls back
to the first valid answer, in the order the models are listed.

## Editing the prompts

- Keep the JSON keys exactly as written. The server validates replies with the zod schemas in
  `server/src/ai/features.ts`, and a renamed key breaks every translation.
- Keep every `{{variable}}`. The loader throws an error if a template still has an unfilled variable,
  so a typo fails loudly instead of reaching the model.
- Explain *why* a rule exists instead of adding more MUSTs: the models follow reasons better.
