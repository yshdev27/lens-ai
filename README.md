# Lens

Ask questions across your PDFs and text files. Open a citation to see the filename, page and exact passage behind an answer.

[Watch the 63-second demo](docs/Lens-demo.mp4) · [Retrieval SQL](api/schema.sql) · [Tests](api/test.ts) · [AI use and prompts](AI.md)

## Try it

From a fresh checkout, use Node.js 24.10 or later in the 24.x line with npm and internet access.

```sh
node review.mts
```

Open [127.0.0.1:3000](http://127.0.0.1:3000) and sign up. The command installs locked dependencies, builds Next.js and starts Express with an in-memory PostgreSQL database (PGlite + pgvector). Data disappears on exit. Use a test account.

| Mode | What runs |
| --- | --- |
| No key required | Local excerpt search. This is the mode shown in the video. |
| Full RAG | Set `GROQ_API_KEY` in the root `.env` before running the same command. The first upload downloads MiniLM. Groq receives the question and retrieved passages. |

Neither review mode needs a Supabase account. The hosted configuration uses Supabase PostgreSQL for persistence. Keep credentials out of Git.

## The day-38 refund

A support agent has proof of purchase for an unopened order. The customer is asking for a refund 38 days after purchase. The fictional retailer has just revised its policy.

| Action | Expected result |
| --- | --- |
| Upload [the original Policy.pdf](examples/original/Policy.pdf). Ask “What is the refund window?” | 30 days, page 2. Day 38 falls outside the window. |
| Upload [the revised Policy.pdf](examples/revised/Policy.pdf) with the same filename and confirm replacement. Ask again. | 45 days, page 2. Day 38 now qualifies under the time limit. |
| Ask “What is the warranty period?” | Neither file says. Lens should decline to answer. |
| Open a second account in a private window. Then delete the policy from the first account. | The second account never sees the file. The first account loses access to its passages after deletion. |

## The decision I would defend

**A correct quote can still be stale.** Lens builds the replacement embeddings before touching the active version. PostgreSQL checks the expected version under a lock, then swaps the document and its passages in one transaction. Failed indexing leaves the previous version available.

A second race occurs while the model is answering. Express rechecks retrieved document IDs before returning the result. If a version disappeared, the request returns HTTP 409 so the user can retry. This costs an extra query and occasionally discards a completed answer.

## How full RAG works

1. **Index.** PDF.js groups text by position. Passages overlap within a page so citations retain page boundaries. MiniLM runs on the server. Its 384 values are zero-padded to fit the original 1,536-dimensional column. This preserves cosine similarity between MiniLM vectors at a storage cost. Re-index documents when changing encoders.
2. **Retrieve.** Express derives ownership from the session. PostgreSQL scopes candidates to that owner, then combines keyword and cosine rankings using reciprocal rank fusion. The model sees at most eight passages.
3. **Verify.** Groq returns structured claims. The API rejects missing, invalid or unmatched quotes. It derives the filename and page from the retrieved record.

## Risks and next steps

- **Misleading evidence.** Exact quotation cannot prove a claim follows from its source. Untrusted documents can also contain instructions. Measure citation accuracy, retrieval recall and correct refusals on adversarial examples before adding reranking.
- **PDF layout.** Scans, merged cells and split tables can lose meaning. OCR and layout-aware extraction were deferred until they can be evaluated against labelled pages.
- **Latency.** Synchronous uploads keep replacement semantics simple. Move long jobs to a retryable queue while preserving the version check.
- **Privacy.** Lens stores extracted text and vectors. Original files and chat history are not archived by the app. Deletion clears active search data. Backups, provider records and previously displayed answers have separate lifetimes.
