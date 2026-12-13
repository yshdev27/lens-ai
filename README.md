# Lens • Chat with your documents

## Run with local generation

Install Docker Desktop with Compose v2. From the directory containing compose.yaml run

```sh
docker compose up --build
```

Open http://127.0.0.1:3000 after the app starts. The first run downloads the images and Qwen 2.5 3B weights (several GB). Allow about 8 GB of available RAM. No API credentials are needed. The download service exits successfully before the app starts. Subsequent runs reuse the model and database volumes. Stop with Ctrl+C. Removing volumes with docker compose down -v also destroys all accounts and documents.

### Lightweight alternative

With Node 24.24 and npm, run the following from the repo root in a POSIX shell.

```sh
(cd web && npm ci && npm run build) && (cd api && npm ci && npm start)
```

This serves the same UI in **Excerpt mode**. It ranks matching sentences without calling a model. To enable generation with an existing Ollama installation, pull qwen2.5:3b and set OLLAMA_URL=http://127.0.0.1:11434 in the API environment. The header shows which mode is active. A configured but unavailable model returns an error, never a disguised excerpt.

## Try the failure cases

1. Create an account with a password of at least ten characters. Upload a text PDF or a UTF-8 policy.txt containing “The refund window is 30 days.”
2. Ask “What is the refund window?” Expand the source to verify the quote. Ask about warranty coverage, which the document does not mention.
3. Change 30 to 45 and upload using the identical filename. Confirm replacement and ask again. A different name adds another document.
4. In a private window create another account and check that the workspace is empty. Delete the policy from the original account.

## How it works

Next.js App Router exports the React and Tailwind interface. Express serves it and the same-origin REST endpoints. The sign-up page adapts the hero and theme from the supplied Magic UI agent landing page. Workspace, authentication, ingestion, retrieval and generation were built for this task. See AI.md for the assistance record.

- Passwords use salted scrypt. A random HttpOnly SameSite=Strict cookie maps to a hashed, expiring session. The API requires a custom header with no cross-origin permission. Owner IDs come exclusively from sessions. Upload, auth and chat requests have per-IP limits.
- Multer buffers one file up to 20 MB. PDF.js reads text coordinates, groups nearby baselines and sorts cells horizontally. Pages stay separate. Blank pages are reported. Text is split into 1,250-character passages with 200 characters of overlap. TXT is treated as one page. Original bytes are never saved to disk by the app.
- SQLite FTS5 uses stemming and BM25 ranking. Up to eight owner-filtered passages go to a private Ollama service along with the current question. The model has no tools. Answers must include matching verbatim excerpts. The server derives filenames and page numbers from matching records. Quotes render as text. A missing or invalid quote causes abstention.
- Replacement uses one database transaction for removal and insertion. A delete trigger clears the old index entries. A failed replacement rolls back. The server checks all retrieved version IDs again after generation and returns HTTP 409 if one disappeared. This is the decision I would defend hardest. A quote from yesterday’s policy can be accurate and still lead to the wrong decision.
- No server-side conversation archive or original-file store. This reduces deletion scope. The active UI clears messages on document changes. Other open tabs can retain previously rendered answers until refreshed. SQLite secure deletion is enabled for the database and FTS index. This does not erase external backups, browser copies or transient process memory.

## Limits and next steps

This is a single-host evaluation build. It prioritizes inspectable evidence and simple startup. Lexical matching can miss synonyms, shared corpus statistics can influence ranking, and overlapping passages may crowd out relevant evidence. Ask self-contained questions. No cross-turn context, OCR, graph database, queues or cloud integrations. For larger workloads I would isolate PDF parsing in resource-limited workers and evaluate hybrid retrieval on a labelled corpus before adding a vector index.

The biggest risk is a real quote supporting the wrong interpretation. Quote checks cannot validate entailment or fully prevent prompt injection. Similar text on multiple pages can make attribution ambiguous. Multi-column PDFs, merged cells, repeating headers and tables spanning pages can lose relationships. Check important numbers against the original file. The excerpt heuristic may return a topically related sentence. Low-confidence generation and contradictory evidence need further evaluation.

Before public hosting, add HTTPS with HTTPS=1 for secure cookies, account recovery, quotas, stronger parser isolation, monitoring without sensitive payloads, encrypted storage and retention controls. Do not expose the model service publicly.

## Verification

From api after npm ci run `npm test` and `npx tsc`. The integration suite uses temporary in-memory databases and a simulated generation response. It covers two users, login/logout, replacement rollback, unsupported quotes, deletion and a concurrent version change. The Next production build and a Chromium PDF walkthrough ran in excerpt mode. Docker Compose and live Ollama generation were not exercised in the build environment. Before submission run the full stack and repeat the checks above, including an adversarial PDF and a multi-page table.
