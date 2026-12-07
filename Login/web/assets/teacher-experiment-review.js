/* Connects Student Experiment Reproducibility review requests to the
   Teacher Dashboard's existing #tools/experiment feature. */
"use strict";
(() => {
    if (typeof renderModule !== "function" || typeof teacher !== "function") return;

    const originalRenderModule = renderModule;

    renderModule = function () {
        if (!teacher() || S.module !== "experiment") {
            originalRenderModule();
            return;
        }
        const target = document.getElementById("module-body");
        if (!target) return;
        renderExperimentReview(target).catch(error => {
            target.innerHTML = `<section class="panel"><h2>Experiment Review</h2><p role="alert">${escapeReviewText(error.message || "Could not load experiment review requests.")}</p></section>`;
        });
    };

    function escapeReviewText(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
        })[character]);
    }

    async function fetchJSON(url, options = {}) {
        const response = await fetch(url, { credentials: "same-origin", cache: "no-store", ...options });
        let data;
        try { data = await response.json(); }
        catch { throw new Error("The server returned an invalid response."); }
        if (!response.ok) throw new Error(data.error || "The request failed.");
        return data;
    }

    async function renderExperimentReview(target) {
        const projectID = Number(S.project) || 0;
        const project = (S.projects || []).find(item => Number(item.id) === projectID);
        target.innerHTML = `
            <section class="panel">
                <p class="eyebrow">STUDENT RESEARCH SUBMISSIONS</p>
                <h2>Experiment Reproducibility Review</h2>
                <p>Review experiment records that students have explicitly submitted to you. Feedback is returned to the student's Experiment Reproducibility page and notification panel.</p>
                <p class="mini"><strong>Selected project:</strong> ${escapeReviewText(project?.title || "Research project")}</p>
            </section>
            <p class="loading" data-experiment-review-status>Loading submitted experiments…</p>
            <div data-experiment-review-list></div>`;

        const statusNode = target.querySelector("[data-experiment-review-status]");
        const list = target.querySelector("[data-experiment-review-list]");
        const records = await fetchJSON("/api/experiment-reproducibility");
        const submitted = (Array.isArray(records) ? records : []).filter(record =>
            Number(record.project_id) === projectID &&
            (record.supervisor_review_status || "Not requested") !== "Not requested"
        );
        statusNode?.remove();

        if (!submitted.length) {
            list.innerHTML = `<section class="panel"><h3>No experiment review requests yet</h3><p>When a student saves an experiment and clicks <strong>Submit for Review</strong>, it will appear here.</p></section>`;
            return;
        }

        for (const record of submitted) {
            const card = document.createElement("article");
            card.className = "project-card";
            const status = record.supervisor_review_status || "Pending";
            const detailRows = [
                ["Student", record.student_name], ["Run date", record.run_date],
                ["Hypothesis", record.hypothesis], ["Protocol", record.protocol],
                ["Dataset version", record.dataset_version], ["Environment", record.environment],
                ["Parameters", record.parameters], ["Random seed", record.random_seed],
                ["Accuracy", Number(record.accuracy) >= 0 ? `${Number(record.accuracy).toFixed(2)}%` : "Not recorded"],
                ["Result summary", record.result_summary], ["Notes", record.notes]
            ].filter(([label, value]) => String(value ?? "").trim() !== "");

            const lines = detailRows.map(([label, value]) =>
                `<p><strong>${escapeReviewText(label)}:</strong> ${escapeReviewText(value)}</p>`
            ).join("");
            const evidence = [
                record.code_link ? `<a href="${escapeReviewText(record.code_link)}" target="_blank" rel="noopener noreferrer">Open code ↗</a>` : "",
                record.artifact_link ? `<a href="${escapeReviewText(record.artifact_link)}" target="_blank" rel="noopener noreferrer">Open artifact ↗</a>` : ""
            ].filter(Boolean).join(" · ");

            card.innerHTML = `
                <div class="card-top">
                    <div><p class="eyebrow">EXPERIMENT SUBMISSION · ${escapeReviewText(record.student_name || "Student")}</p>
                    <h3>${escapeReviewText(record.experiment_name || "Experiment run")}</h3></div>
                    <span class="badge ${status === "Pending" ? "" : status === "Changes Requested" ? "rejected" : "approved"}">${escapeReviewText(status)}</span>
                </div>
                ${lines}
                ${evidence ? `<p>${evidence}</p>` : ""}
                <section class="feedback-box" data-review-history>Loading previous review history…</section>
                ${status === "Pending" ? `
                    <form class="teacher-experiment-review-form" data-record-id="${Number(record.id)}">
                        <label class="field">Review decision
                            <select name="status" required>
                                <option value="Reviewed">Reviewed</option>
                                <option value="Changes Requested">Changes Requested</option>
                            </select>
                        </label>
                        <label class="field">Feedback for student
                            <textarea name="comment" rows="4" maxlength="8000" required placeholder="Explain what is acceptable or what the student should revise."></textarea>
                        </label>
                        <p class="mini" data-review-message role="status" aria-live="polite"></p>
                        <button class="button" type="submit">Submit Experiment Review</button>
                    </form>` : `<p class="role-note">This request has been reviewed. The student can update the experiment and submit it again when needed.</p>`}
            `;
            list.appendChild(card);

            const history = card.querySelector("[data-review-history]");
            try {
                const reviews = await fetchJSON(`/api/supervisor/tool-reviews?project_id=${encodeURIComponent(record.project_id)}&feature=experiment-reproducibility&record_id=${encodeURIComponent(record.id)}`);
                history.replaceChildren();
                const heading = document.createElement("strong");
                heading.textContent = "Review history";
                history.appendChild(heading);
                if (!reviews.length) {
                    const empty = document.createElement("p"); empty.textContent = "No previous feedback."; history.appendChild(empty);
                } else {
                    reviews.forEach(review => {
                        const entry = document.createElement("p");
                        entry.textContent = `${review.status} · ${review.teacher_name || "Supervisor"} · ${new Date(review.created_at * 1000).toLocaleString()}${review.comment ? ` — ${review.comment}` : ""}`;
                        history.appendChild(entry);
                    });
                }
            } catch (_) {
                history.textContent = "Review history is temporarily unavailable.";
            }
        }

        list.querySelectorAll(".teacher-experiment-review-form").forEach(form => {
            form.addEventListener("submit", async event => {
                event.preventDefault();
                const submit = form.querySelector('button[type="submit"]');
                const message = form.querySelector("[data-review-message]");
                const status = form.elements.status.value;
                const comment = form.elements.comment.value.trim();
                if (!comment) { message.textContent = "Write feedback before submitting the review."; return; }
                submit.disabled = true;
                message.textContent = "Saving review…";
                try {
                    const result = await fetchJSON("/api/supervisor/tool-reviews", {
                        method: "POST",
                        headers: { "Content-Type": "application/json", "X-Requested-With": "ResearchBridge" },
                        body: JSON.stringify({
                            project_id: projectID,
                            feature: "experiment-reproducibility",
                            record_id: Number(form.dataset.recordId),
                            status,
                            comment
                        })
                    });
                    if (typeof notice === "function") notice(result.message || "Experiment review saved. Student notified.");
                    await renderExperimentReview(target);
                } catch (error) {
                    message.textContent = error.message || "Could not save review.";
                    submit.disabled = false;
                }
            });
        });
    }
})();
