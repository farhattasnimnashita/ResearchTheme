# ResearchBridge Advanced Research Portal — Integration Patch

This patch adds a student-only academic search and literature workspace to the ResearchBridge project.

## Features included

- Search OpenAlex, Semantic Scholar, arXiv and Crossref from one page.
- Search one provider or all providers at once.
- Year, provider and minimum-citation filters; sort by citation count or publication year.
- Save papers to the signed-in student's private My Research library.
- Add literature-review notes: objective, methodology, dataset, findings, limitations, research gap, relevance and additional notes.
- Find related papers by searching the selected paper's title.
- Copy a reference and export APA-style reference drafts or BibTeX files.
- Student-only authorization, same-origin mutation checks, URL validation, input limits and search throttling.

## Apply the patch

1. Make a backup of your current ResearchBridge project folder.
2. Extract this ZIP into the project root — the folder that contains `go.mod` and `main.go` — and allow the listed files to be replaced.
3. Keep your existing `.env` file. Do not replace it with `.env.example`.
4. Add the optional database/API variables shown below to your existing `.env` as needed.
5. From the project root run:

   ```bash
   gofmt -w advanced_research.go main.go postgres.go
   go test ./...
   go run .
   ```

6. Sign in as a Student, open **Advanced Research Portal**, and press **Search papers**.

## Supabase database setup

This project already supports two database modes:

- If `DATABASE_URL` is empty, the app uses local SQLite (`researchbridge.db`).
- If `DATABASE_URL` is set, the app uses Supabase PostgreSQL and creates/uses the private `researchbridge` schema.

For Supabase, open **Project Settings → Database → Connect**, copy the PostgreSQL **Session pooler** connection URI, URL-encode special characters in the password if necessary, and put it in your existing `.env`:

```env
DATABASE_URL=postgresql://postgres.<project-ref>:YOUR_URL_ENCODED_PASSWORD@<pooler-host>:5432/postgres
```

Use the actual URI shown by Supabase; do not copy the illustrative placeholders. Keep this database URI secret and never put it in browser JavaScript or commit `.env` to GitHub.

The app's Go PostgreSQL connector creates its application tables in the private `researchbridge` schema. The saved-paper table is created automatically at startup by `migrateAdvancedResearch`; you do not need to paste a separate SQL migration into the Supabase SQL editor. This is separate from the public `faculty_directory` table.

## Optional academic API keys

Add these to `.env` on the Go server (not to frontend code):

```env
OPENALEX_API_KEY=
SEMANTIC_SCHOLAR_API_KEY=
```

OpenAlex basic requests can run without a key; a free key gives a larger usage budget. Semantic Scholar may impose stricter unauthenticated rate limits. arXiv and Crossref basic public search do not need keys. If one provider is unavailable, the portal shows which sources failed while retaining results from the working providers.

## Routes added

- `GET /api/research/search?q=cybersecurity%20using%20machine%20learning&source=all`
- `GET /api/research/saved-papers`
- `POST /api/research/saved-papers`
- `PUT /api/research/saved-papers/{id}`
- `DELETE /api/research/saved-papers/{id}`

All routes require a signed-in Student. Each saved-paper read/update/delete is scoped to the current student's ID.

## Notes

- Search results are metadata supplied by external scholarly services; availability, coverage and citation counts differ by provider.
- A search result does not guarantee free full-text access or peer review. Verify publication status and read the publisher/repository record.
- APA export is a draft formatter. Check the final author order, capitalization, venue, volume/issue/pages and DOI against the original source and your department's required APA edition.
- BibTeX export uses available metadata and may need editing for a specific entry type.
- Go tests should be run on your machine with the project's Go modules available. The integration environment used to prepare this patch could not download Go modules due to network/DNS restrictions; JavaScript syntax, HTML parsing and the SQLite migration DDL smoke test passed here.
