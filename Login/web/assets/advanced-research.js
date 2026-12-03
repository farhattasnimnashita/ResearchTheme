window.initAdvancedResearchPortal = (root = document) => {
    const byId = (id) => root.querySelector(`[id="${id}"]`);
    const form = byId("advanced-research-form");
    if (!form || form.dataset.initialized === "true") return;
    form.dataset.initialized = "true";

    const queryInput = byId("advanced-research-query");
    const sourceInput = byId("advanced-research-source");
    const status = byId("advanced-research-status");
    const sourceStatus = byId("advanced-research-source-status");
    const resultsBox = byId("advanced-research-results");
    const savedBox = byId("advanced-saved-papers");
    const savedStatus = byId("advanced-saved-status");
    const submit = byId("advanced-research-submit");
    const pageSize = 8;

    let allResults = [];
    let savedPapers = [];
    let currentPage = 1;

    const make = (tag, className, text) => {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    };

    function safeLink(value) {
        try {
            const parsed = new URL(value);
            return (parsed.protocol === "https:" || parsed.protocol === "http:") ? parsed.href : "";
        } catch { return ""; }
    }

    function sourceLabel(source) {
        return ({ openalex: "OpenAlex", semantic: "Semantic Scholar", arxiv: "arXiv", crossref: "Crossref" })[source] || source;
    }

    async function api(url, options = {}) {
        const method = (options.method || "GET").toUpperCase();
        const headers = { ...(options.headers || {}) };
        if (["POST", "PUT", "DELETE"].includes(method)) {
            headers["X-Requested-With"] = "ResearchBridge";
            if (options.body) headers["Content-Type"] = "application/json";
        }
        const response = await fetch(url, {
            credentials: "same-origin",
            ...options,
            method,
            headers
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            const error = new Error(data.error || `Request failed (${response.status})`);
            error.data = data;
            throw error;
        }
        return data;
    }

    function filteredResults() {
        const from = Number(byId("advanced-year-from").value) || 0;
        const to = Number(byId("advanced-year-to").value) || 9999;
        const minCitations = Number(byId("advanced-min-citations").value) || 0;
        const authorQuery = (byId("advanced-author-filter")?.value || "").trim().toLowerCase();
        const doiQuery = (byId("advanced-doi-filter")?.value || "").trim().toLowerCase();
        const source = sourceInput.value;
        let rows = allResults.filter((paper) => {
            const yearOK = !paper.year || (paper.year >= from && paper.year <= to);
            const citationOK = (paper.citation_count || 0) >= minCitations;
            const sourceOK = source === "all" ||
                (source === "semantic" ? paper.source === "Semantic Scholar" :
                    paper.source.toLowerCase() === source);
            const authorOK = !authorQuery || (paper.authors || "").toLowerCase().includes(authorQuery);
            const doiOK = !doiQuery || (paper.doi || "").toLowerCase().includes(doiQuery);
            return yearOK && citationOK && sourceOK && authorOK && doiOK;
        });

        const sort = byId("advanced-sort").value;
        if (sort === "citations") rows.sort((a, b) => (b.citation_count || 0) - (a.citation_count || 0));
        if (sort === "newest") rows.sort((a, b) => (b.year || 0) - (a.year || 0));
        if (sort === "oldest") rows.sort((a, b) => (a.year || 9999) - (b.year || 9999));
        return rows;
    }

    function citationText(paper) {
        const year = paper.year || "n.d.";
        const venue = paper.venue ? ` ${paper.venue}.` : "";
        const doi = paper.doi || paper.url || "";
        const apaAuthors = (paper.authors || "").split(",").map((name) => {
            const parts = name.trim().split(/\s+/).filter(Boolean);
            if (!parts.length) return "";
            const surname = parts.pop();
            const initials = parts.map((part) => `${part[0].toUpperCase()}.`).join(" ");
            return initials ? `${surname}, ${initials}` : surname;
        }).filter(Boolean);
        let authorText = "Author unavailable";
        if (apaAuthors.length === 1) authorText = apaAuthors[0];
        else if (apaAuthors.length === 2) authorText = `${apaAuthors[0]}, & ${apaAuthors[1]}`;
        else if (apaAuthors.length > 2) authorText = `${apaAuthors.slice(0, 19).join(", ")}, ... ${apaAuthors[apaAuthors.length - 1]}`;
        const doiURL = paper.doi ? (paper.doi.startsWith("http") ? paper.doi : `https://doi.org/${paper.doi}`) : (paper.url || "");
        return `${authorText} (${year}). ${paper.title}.${venue}${doiURL ? ` ${doiURL}` : ""}`;
    }

    function ieeeCitationText(paper) {
        const authors = (paper.authors || "Author unavailable").split(",").map((name) => name.trim()).filter(Boolean);
        let authorText = authors.join(", ");
        if (authors.length > 6) authorText = authors.slice(0, 6).join(", ") + ", et al.";
        const year = paper.year || "n.d.";
        const venue = paper.venue ? `, in ${paper.venue}` : "";
        const doi = paper.doi ? `, doi: ${paper.doi.replace(/^https?:\/\/doi.org\//i, "")}` : "";
        return `${authorText}, "${paper.title || "Untitled"},"${venue}, ${year}${doi}.`;
    }

    function bibtexText(paper) {
        const first = (paper.authors || "paper").split(",")[0].trim().split(/\s+/).pop() || "paper";
        const key = `${first.replace(/[^a-z0-9]/gi, "")}${paper.year || "nd"}`;
        const fields = {
            title: paper.title,
            author: (paper.authors || "").split(",").map((name) => name.trim()).filter(Boolean).join(" and "),
            year: paper.year || "",
            journal: paper.venue || "",
            doi: paper.doi || "",
            url: paper.url || ""
        };
        const lines = Object.entries(fields)
            .filter(([, value]) => value !== "" && value !== undefined)
            .map(([name, value]) => `  ${name} = {${String(value).replace(/[{}]/g, "")}}`);
        return `@${paper.venue ? "article" : "misc"}{${key},\n${lines.join(",\n")}\n}`;
    }

    async function copyText(text, messageTarget) {
        try {
            await navigator.clipboard.writeText(text);
            messageTarget.textContent = "Citation copied.";
        } catch {
            messageTarget.textContent = "Clipboard access is unavailable in this browser.";
        }
    }

    function createSearchCard(paper) {
        const card = make("article", "advanced-paper-card");
        const title = make("h4", "", paper.title || "Untitled paper");
        card.appendChild(title);
        card.appendChild(make("p", "advanced-paper-authors", paper.authors || "Authors unavailable"));

        const tags = make("div", "advanced-paper-tags");
        [paper.source, paper.year || "Year unavailable", `${paper.citation_count || 0} citations`].forEach((label) => {
            tags.appendChild(make("span", "advanced-paper-tag", String(label)));
        });
        card.appendChild(tags);

        if (paper.abstract) {
            const details = make("details", "advanced-abstract");
            details.appendChild(make("summary", "", "Read abstract"));
            details.appendChild(make("p", "", paper.abstract));
            card.appendChild(details);
        }

        const actions = make("div", "advanced-card-actions");
        const linkURL = safeLink(paper.url);
        if (linkURL) {
            const link = make("a", "advanced-secondary-button", "View paper ↗");
            link.href = linkURL;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            actions.appendChild(link);
        }

        const save = make("button", "advanced-primary-button", "Save to My Research");
        save.type = "button";
        save.addEventListener("click", async () => {
            save.disabled = true;
            try {
                const result = await api("/api/research/saved-papers", {
                    method: "POST",
                    body: JSON.stringify({
                        title: paper.title || "",
                        authors: paper.authors || "",
                        year: paper.year || 0,
                        venue: paper.venue || "",
                        doi: paper.doi || "",
                        url: paper.url || "",
                        abstract: paper.abstract || "",
                        source: paper.source || "",
                        citation_count: paper.citation_count || 0
                    })
                });
                savedStatus.textContent = result.message || "Paper saved.";
                await loadSavedPapers();
                save.textContent = "Saved";
            } catch (error) {
                savedStatus.textContent = error.message;
                save.disabled = false;
            }
        });
        actions.appendChild(save);

        const related = make("button", "advanced-text-button", "Find related papers");
        related.type = "button";
        related.addEventListener("click", () => {
            queryInput.value = paper.title || "";
            sourceInput.value = "all";
            form.requestSubmit();
        });
        actions.appendChild(related);

        const apa = make("button", "advanced-text-button", "Copy APA-style reference");
        apa.type = "button";
        apa.addEventListener("click", () => copyText(citationText(paper), status));
        actions.appendChild(apa);
        card.appendChild(actions);
        return card;
    }

    function renderResults() {
        const rows = filteredResults();
        const pages = Math.max(1, Math.ceil(rows.length / pageSize));
        currentPage = Math.min(currentPage, pages);
        const start = (currentPage - 1) * pageSize;
        resultsBox.replaceChildren();
        rows.slice(start, start + pageSize).forEach((paper) => resultsBox.appendChild(createSearchCard(paper)));
        byId("advanced-results-count").textContent = `${rows.length} matching papers · ${allResults.length} unique results received`;
        byId("advanced-page-label").textContent = `Page ${currentPage} of ${pages}`;
        byId("advanced-prev-page").disabled = currentPage <= 1;
        byId("advanced-next-page").disabled = currentPage >= pages;
        if (!rows.length) resultsBox.appendChild(make("p", "advanced-empty", "No papers match these filters. Try changing the year or citation filters."));
    }

    async function searchPapers(event) {
        if (event) event.preventDefault();
        const query = queryInput.value.trim();
        if (!query) { status.textContent = "Enter a research topic first."; return; }
        submit.disabled = true;
        status.textContent = "Searching academic databases. This may take a few seconds...";
        sourceStatus.replaceChildren();
        resultsBox.replaceChildren();
        try {
            const params = new URLSearchParams({ q: query, source: sourceInput.value });
            const data = await api(`/api/research/search?${params.toString()}`);
            allResults = Array.isArray(data.results) ? data.results : [];
            currentPage = 1;
            const good = (data.sources || []).map(sourceLabel);
            const failed = (data.failed_sources || []).map((source) => {
                const detail = data.source_errors?.[source];
                return detail ? `${sourceLabel(source)} (${detail})` : sourceLabel(source);
            });
            sourceStatus.textContent = `Available: ${good.join(", ") || "none"}` +
                (failed.length ? ` · Unavailable: ${failed.join("; ")}` : "");
            status.textContent = `Search completed for “${data.query}”.`;
            renderResults();
        } catch (error) {
            allResults = [];
            status.textContent = error.message || "Search failed. Please try again.";
            const sourceErrors = error.data?.source_errors || {};
            const failedSources = Object.entries(sourceErrors).map(([source, detail]) =>
                `${sourceLabel(source)}: ${detail}`
            );
            sourceStatus.textContent = failedSources.length
                ? failedSources.join(" · ")
                : "Check your connection and academic-source configuration, then try again.";
            renderResults();
        } finally {
            submit.disabled = false;
        }
    }

    function createNoteField(label, key, value) {
        const wrapper = make("label", "advanced-note-field");
        wrapper.appendChild(make("span", "", label));
        const input = document.createElement("textarea");
        input.name = key;
        input.rows = 2;
        input.maxLength = key === "dataset" || key === "limitations" || key === "research_gap" ? 3000 : 5000;
        input.value = value || "";
        wrapper.appendChild(input);
        return wrapper;
    }

    function createSavedCard(paper) {
        const card = make("article", "advanced-paper-card advanced-saved-card");
        card.appendChild(make("h4", "", paper.title));
        card.appendChild(make("p", "advanced-paper-authors", paper.authors || "Authors unavailable"));
        card.appendChild(make("div", "advanced-paper-tags", `${paper.source} · ${paper.year || "Year unavailable"}`));

        const url = safeLink(paper.url);
        if (url) {
            const link = make("a", "advanced-text-button", "Open original paper ↗");
            link.href = url; link.target = "_blank"; link.rel = "noopener noreferrer";
            card.appendChild(link);
        }

        const citationActions = make("div", "advanced-card-actions");
        const apa = make("button", "advanced-secondary-button", "Copy APA-style citation");
        apa.type = "button"; apa.addEventListener("click", () => copyText(citationText(paper), savedStatus));
        const bib = make("button", "advanced-secondary-button", "Copy BibTeX");
        bib.type = "button"; bib.addEventListener("click", () => copyText(bibtexText(paper), savedStatus));
        citationActions.append(apa, bib); card.appendChild(citationActions);

        const details = make("details", "advanced-review-notes");
        details.open = false;
        details.appendChild(make("summary", "", "Literature review notes"));
        const fields = [
            ["Research objective", "objective"], ["Methodology / algorithm", "methodology"],
            ["Dataset / sample", "dataset"], ["Key findings", "key_findings"],
            ["Limitations", "limitations"], ["Research gap", "research_gap"],
            ["Relevance to my thesis", "relevance"], ["Additional notes", "notes"]
        ];
        const grid = make("div", "advanced-notes-grid");
        fields.forEach(([label, key]) => grid.appendChild(createNoteField(label, key, paper[key])));
        details.appendChild(grid);
        const saveNotes = make("button", "advanced-primary-button", "Save review notes");
        saveNotes.type = "button";
        saveNotes.addEventListener("click", async () => {
            const payload = {};
            grid.querySelectorAll("textarea").forEach((field) => { payload[field.name] = field.value; });
            saveNotes.disabled = true;
            try {
                await api(`/api/research/saved-papers/${paper.id}`, { method: "PUT", body: JSON.stringify(payload) });
                savedStatus.textContent = "Literature review notes saved.";
                Object.assign(paper, payload);
            } catch (error) { savedStatus.textContent = error.message; }
            finally { saveNotes.disabled = false; }
        });
        details.appendChild(saveNotes);
        card.appendChild(details);

        const remove = make("button", "advanced-danger-button", "Remove from My Research");
        remove.type = "button";
        remove.addEventListener("click", async () => {
            if (!window.confirm("Remove this paper from My Research?")) return;
            remove.disabled = true;
            try { await api(`/api/research/saved-papers/${paper.id}`, { method: "DELETE" }); await loadSavedPapers(); }
            catch (error) { savedStatus.textContent = error.message; remove.disabled = false; }
        });
        card.appendChild(remove);
        return card;
    }

    async function loadSavedPapers() {
        const data = await api("/api/research/saved-papers");
        savedPapers = Array.isArray(data) ? data : [];
        savedBox.replaceChildren();
        savedPapers.forEach((paper) => savedBox.appendChild(createSavedCard(paper)));
        byId("advanced-saved-count").textContent = `${savedPapers.length} saved`;
        if (!savedPapers.length) savedBox.appendChild(make("p", "advanced-empty", "No saved papers yet. Use Save to My Research on a search result."));
    }

    function exportBibliography() {
        if (!savedPapers.length) { savedStatus.textContent = "Save at least one paper before exporting."; return; }
        const bib = savedPapers.map(bibtexText).join("\n\n") + "\n";
        const blob = new Blob([bib], { type: "application/x-bibtex;charset=utf-8" });
        const objectURL = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = objectURL; link.download = "researchbridge-bibliography.bib";
        document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(objectURL);
        savedStatus.textContent = "BibTeX bibliography exported.";
    }

    function exportIEEEBibliography() {
        if (!savedPapers.length) { savedStatus.textContent = "Save at least one paper before exporting."; return; }
        const text = savedPapers.map(ieeeCitationText).join("\n\n") + "\n";
        const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
        const objectURL = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = objectURL; link.download = "researchbridge-ieee-references.txt";
        document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(objectURL);
        savedStatus.textContent = "IEEE-style reference draft exported. Verify each reference against the original publication.";
    }

    function exportAPABibliography() {
        if (!savedPapers.length) { savedStatus.textContent = "Save at least one paper before exporting."; return; }
        const text = savedPapers.map(citationText).join("\n\n") + "\n";
        const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
        const objectURL = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = objectURL; link.download = "researchbridge-apa-references.txt";
        document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(objectURL);
        savedStatus.textContent = "APA-style reference draft exported. Verify each reference against the original publication.";
    }

    form.addEventListener("submit", searchPapers);
    ["advanced-year-from", "advanced-year-to", "advanced-min-citations", "advanced-sort", "advanced-author-filter", "advanced-doi-filter"].forEach((id) => {
        const field = byId(id);
        if (field) field.addEventListener("input", () => { currentPage = 1; renderResults(); });
    });
    byId("advanced-prev-page").addEventListener("click", () => { currentPage--; renderResults(); });
    byId("advanced-next-page").addEventListener("click", () => { currentPage++; renderResults(); });
    byId("advanced-export-bibtex").addEventListener("click", exportBibliography);
    byId("advanced-export-apa").addEventListener("click", exportAPABibliography);
    byId("advanced-export-ieee")?.addEventListener("click", exportIEEEBibliography);

    loadSavedPapers().catch((error) => { savedStatus.textContent = error.message; });
};

document.addEventListener("DOMContentLoaded", () => window.initAdvancedResearchPortal(document));


// Teacher Research Portal is rendered dynamically after dashboard navigation.
// The DOMContentLoaded initialization above runs before that form exists.
document.addEventListener("researchbridge:mount-advanced-research", () => {
    window.initAdvancedResearchPortal(document);
});
