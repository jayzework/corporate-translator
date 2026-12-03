# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
People who enjoy corporate-speak satire: a humour and community audience who browse, vote on and submit phrases, and share translations (Slack, LinkedIn) for fun. Practical decoding of real emails or meetings is a use, not the defining job. (Confirmed by the user.)

## Product Purpose
Corporate Translator turns corporate jargon into plain English and plain English back into jargon, in six personalities and a 1-10 intensity dial. It keeps a community dictionary of phrases with voting, a daily phrase, history with favourites, and leaderboards. Success is people coming back to read, submit, vote on and share phrases.

## Positioning
A living, community-voted glossary of corporate language with a satirical voice, where people submit and vote on phrases and compete on leaderboards, rather than a one-off text rewriter. (Confirmed by the user.)

## Operating Context
A signed-in web app (email and password, httpOnly session cookie) with a React client and a server that calls an AI provider for translation, detection, categorisation and daily-phrase generation. Seeded with 44 phrases across 8 categories. Source: README.md.

## Capabilities and Constraints
- Corporate to human translation in six personalities: Professional, Brutally Honest, Sarcastic, Gen Z, Passive Aggressive, Office Gossip.
- Human to corporate with an intensity slider.
- Quick translate with AI language detection, community dictionary with search, voting and submission, semantic search, Phrase of the Day, history with favourites, leaderboard, profile.
- AI is server-side only. The app degrades when the AI is not configured.
- Not yet decided: whether the leaderboard and global stats belong on the home screen (the dashboard no longer shows them).

## Brand Commitments
Satirical tone must be preserved: personality names such as "Brutally Honest" and "Office Gossip", and wry copy such as "Post to LinkedIn (ironically)". The tagline in README.md is "Because corporate speak shouldn't require a translator." The UI header uses "Jargon in. Truth out.", and the two are not yet reconciled.

## Evidence on Hand
Seeded dictionary phrases and the README feature list. No testimonials, user counts or benchmarks exist; none should be invented.

## Product Principles
- The joke serves the reader: humour never blocks the task of translating or browsing.
- The community is the content: phrases, votes and contributors are first-class.
- Satire needs specificity: copy names real corporate situations.
- Be honest about the AI: show when it is unavailable and offer retry.
