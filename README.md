# Lens

Ask questions across your PDFs and text files. Each answer links its claims to quoted passages, filenames and page numbers.

**TypeScript · Next.js · Tailwind CSS · Express · Supabase · OpenAI**

[Watch the 49-second walkthrough](web/public/demo.mp4) · [Review the retrieval query](api/schema.sql) · [AI assistance](AI.md)

## The decision that matters

A refund policy changes from 30 days to 45. The old answer still has a perfect citation.

Lens indexes the revision before replacing the original in one PostgreSQL transaction. If indexing fails, the original remains searchable. If a document changes or disappears while an answer is being generated, Lens discards the answer and asks the user to retry.

## How answers work

1. **Index.** Express extracts page-level text, splits it into overlapping passages and stores OpenAI embeddings in Supabase Postgres.
2. **Retrieve.** Hybrid RAG combines full-text and pgvector similarity rankings with reciprocal rank fusion. Only documents owned by the signed-in user qualify.
3. **Verify.** OpenAI receives up to eight passages. The server checks every quote against its cited passage and withholds answers with missing or invalid evidence.

## Review the hosted app

Create an account, upload a policy and ask about a deadline. Expand the citation, then upload a revision under the same filename. Ask again and compare the result. A second account should see neither version.

The walkthrough uses local excerpts. The hosted path uses OpenAI for embeddings and generation.

## Limits and privacy

- A genuine quote can still support a mistaken interpretation. Check exceptions, units and table headers in the original. Scanned pages require OCR.
- Uploads are limited to 20 MB, 500 PDF pages and 1,000 passages. Indexing runs during upload to keep the first release simple.
- OpenAI processes document text and questions. Lens retains extracted passages and vectors, without storing original files or a chat archive. Deletion clears active search data. Backups and provider records have separate retention policies.

## Roadmap

1. **Measure retrieval quality.** Track recall at eight passages, citation accuracy and correct refusals on unseen documents.
2. **Extend hybrid RAG.** Rerank candidates and verify that each quote supports the claim. Benchmark against the current pipeline.
3. **Handle complex PDFs.** Add OCR and preserve row labels, column headers and units across page breaks.
4. **Scale ingestion.** Move large uploads to retryable background jobs with progress updates and version checks.
