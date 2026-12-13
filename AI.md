# AI assistance

Codex helped implement the application, tests, documentation and captioned demo. The landing page adapts the supplied Magic UI marketing template. The document workspace, ingestion, retrieval and citation logic were built for Lens.

## Main prompts, condensed

- Retain the existing landing page and give sign-up, sign-in, document management and chat separate routes.
- Restrict search to the session owner. Reject unsupported citations and handle replacement or deletion during generation.
- Use TypeScript, Express, Next.js, Supabase Postgres and OpenAI. Test the provider contract without sending private documents.

The [runtime prompt and response schema](api/rag.ts) define how the model handles untrusted text, conflicting evidence and citations.

## A mistake caught in review

The first implementation retained only the template’s hero and theme. Comparing the rendered home page with the supplied source exposed the missing navigation, slideshow, FAQ and footer. The revised version restores those sections and moves authentication to dedicated routes. Chromium checks covered mobile and desktop layouts, theme switching, FAQ interaction and the demo player.

## Verification scope

[Integration tests](api/test.ts) exercise PostgreSQL and pgvector in PGlite using the restricted application role. The OpenAI SDK receives simulated HTTP responses. The video uses local excerpt retrieval. Neither establishes live model quality.
