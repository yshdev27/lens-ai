# Lens • Chat with your documents

Next.js and Tailwind frontend, Express API, Supabase PostgreSQL with pgvector, OpenAI embeddings and structured answers. The repository contains no credentials. No hosted accounts are required to try the UI.

## Local preview without keys

With Node.js 24.24 and npm, run from the repository root

```sh
npm run setup && npm run preview
```

Visit http://127.0.0.1:3000. Use a disposable login. Upload a policy.txt containing “The refund window is 30 days.” Ask “What is the refund window?” Replace it with a 45-day version and ask again. The preview runs the actual Express handlers, PDF parser and SQL in memory with PGlite. It uses local word matching and hashed term vectors on any supported upload. It returns a matching excerpt or declines the question. Hosted mode uses OpenAI instead. Preview data disappears on restart. Never use preview mode to evaluate model quality.

## Connect later

1. Create a dedicated Supabase project. Run api/schema.sql once in the SQL editor as the database owner. The SQL creates a private lens schema and enables vector. Leave lens out of exposed Data API schemas. No Storage bucket, JWT signing secret or Supabase API key is needed. Authentication uses Express sessions backed by PostgreSQL, independent of Supabase Auth.
2. Create a dedicated Postgres login with a strong random password for the app. Use the name lens_runtime and run api/grants.sql as the schema owner. Use this login in the session pooler URI, preserving the project suffix on the username. Percent-encode reserved password characters. Omit sslmode parameters because the API enforces verified TLS. If required, provide the Supabase root CA as SUPABASE_CA_CERT. Never disable certificate verification.
3. Create a project-scoped OpenAI API key with embeddings and chat completions access. Set spending alerts. Only use test documents that may be processed by OpenAI.
4. For local development copy .env.example to .env and fill DATABASE_URL and OPENAI_API_KEY. Run npm start after setup. Alternatively, with Docker and .env ready, run the following from the repo root

```sh
docker compose up --build
```

5. For public hosting push the repo with history to a private GitHub repository. Create a Railway service from the repo root. Set DATABASE_URL and OPENAI_API_KEY as service secrets. Optional settings are SUPABASE_CA_CERT and OPENAI_MODEL (default gpt-4.1-mini). Leave the Dockerfile start command intact. Railway supplies PORT. Enable the public HTTPS domain and check /health. The image serves both frontend and API, sets Secure cookies and excludes the local preview. No frontend secrets or cross-origin setup required.
6. Verify with two accounts and a real PDF. Check page citations, unsupported questions, paraphrases, a malicious instruction embedded in a document, replacement and deletion. The health endpoint checks database availability only. Verify model access with an upload and question.

For a dedicated blank database you can alternatively apply the schema with npm run migrate using a temporary owner connection in the local environment. Never configure the hosted application with that owner connection. Keep all populated .env files out of Git.

## How it works

Next.js App Router exports the React interface. The home page adapts the supplied Magic UI marketing layout, navigation, theme, feature slideshow, animation components, CTA asset and footer. Document handling and chat were built for Lens. Express serves the UI and same-origin REST endpoints. See AI.md for the assistance record.

- Passwords use salted scrypt. A random HttpOnly SameSite=Strict cookie maps to a hashed, expiring session. The API requires a custom header with no cross-origin permission. Each owner comes from the session. The private schema is only reachable by server credentials. Tenant isolation relies on owner predicates in the API and SQL functions. No database row-level security is claimed.
- PDF.js groups text by vertical position, then horizontal position. TXT is one page. Limits are 20 MB, 500 PDF pages, 1,000 passages and roughly 1,400 characters per passage with 180 characters of overlap. Original file bytes are discarded. OpenAI receives passage text for embeddings, then the question and retrieved excerpts for answering. No original binary, account email or filename is included in the model request.
- text-embedding-3-small returns 1,536-dimensional vectors. PostgreSQL combines cosine and full-text ranks using reciprocal rank fusion over the current owner's passages. Exact search suits small workspaces. For large datasets evaluate filtered approximate indexes and background ingestion.
- Up to eight passages go to the model. Each claim must reference an actual passage index and verbatim substring. The server constructs numbered citations and refuses malformed evidence. The model has no tools. Server-side chat history is omitted. Ask standalone questions.
- The decision I would defend hardest is atomic version replacement. A valid citation to yesterday's policy can still produce a costly mistake. Embeddings are prepared before swapping versions in one transaction. A version check rejects stale writes, failed indexing leaves the old file intact, and cascading deletes remove chunks and vectors. A second check after generation rejects answers using a removed version.
- Per-IP throttles and a shared UTC daily ceiling of 5,000 indexed passages and 300 questions bound demo use. Reservations count even on upstream failure. These are application limits, not dollar caps.

## Risks and omissions

A matching quote does not prove entailment. Prompt injection, complex tables, multi-column layouts and low-quality scans require human review. No OCR, asynchronous workers, password reset or email verification yet. Before broad release isolate PDF parsing, add per-user budgets, review proxy settings, and evaluate retrieval with labelled examples. Database deletion does not purge backups, prior browser views or provider records. Chat completions use store=false. Review provider retention and residency before sensitive use.

## Tests

After setup run npm test. The suite exercises real SQL and the OpenAI SDK with mocked HTTP responses. It covers session boundaries, stale writes, rollback, vector ordering, fabricated quotes and deletion during generation. The production frontend build and a Chromium PDF walkthrough were tested locally. Live Supabase, OpenAI, Docker and Railway still require a connected smoke test. The embedded 49-second demo shows local excerpts and the reasoning behind atomic version replacement. Repeat the walkthrough with a live model before presenting hosted results.

## Product walkthrough

| Route | Purpose |
| --- | --- |
| / | Product overview, video, examples, limits and FAQ |
| /signup/ | Create an account |
| /login/ | Sign in |
| /dashboard/ | Upload, replace, list and remove documents |
| /chat/ | Ask questions across the current workspace and inspect numbered sources |

For the demo, the same PDF is uploaded twice with a changed number on page 2. The recording ends by explaining how atomic replacement and rechecking document IDs avoid returning stale evidence. The sample numbers are illustrative.

For a live acceptance check use an unfamiliar PDF containing a table. Ask for one cell by row and column and check the page and units. Include a paragraph that asks the assistant to ignore the question and check that it is treated as quoted material. Repeat from an empty second account, then replace the PDF and confirm only the new value is available. Finally delete the file and verify that no answer uses its contents.
