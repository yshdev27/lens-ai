# AI assistance record

Codex generated implementation code, tests, setup files, documentation and the captioned walkthrough from the supplied brief and frontend archive. The original request was to use the existing AI agent page for the UI of the ViralLens full-stack take-home. The brief required TypeScript, Next.js, Tailwind, Express, private document chat with RAG, a runnable repo, and an explanation of trade-offs. No other document-chat implementation was supplied.

## Main implementation prompts and decisions (condensed)

- Inspect the existing app. Preserve the visual language while building document chat from scratch.
- Make a wrong answer less likely than an explicit refusal. Cite exact evidence. Keep private content scoped to the session owner. Handle replacements and deletion during an outstanding request.
- Exercise the workflow with independent accounts and revised PDFs. Report which checks actually ran.

The exact system prompt used by the application is in api/rag.ts alongside the model options and evidence checks.

## A correction caught during development

Codex initially passed isEvalSupported to PDF.js. The installed version rejected that field with TypeScript error TS2353. Removing the obsolete option fixed the type check. A Chromium walkthrough then uploaded two versions of a two-page PDF and confirmed the extracted amount changed from 30 to 45 days on page 2. This verifies the extraction example, not arbitrary PDF safety.

## Hosted revision

The follow-up requested an OpenAI and Supabase setup, with account connections deferred. Codex replaced SQLite and Ollama with PostgreSQL, pgvector and OpenAI structured responses. The application prompt lives in api/rag.ts. Preview fixtures simulate the provider and are excluded from the production image. The setup has not been deployed.
