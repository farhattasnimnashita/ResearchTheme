"use strict";

document.addEventListener("DOMContentLoaded", async () => {
    const experimentPage = document.getElementById("experiment-reproducibility");
    const feedbackPage = document.getElementById("feedback-resolution");
    if (!experimentPage || !feedbackPage) return;

    let projects = [];
    let experiments = [];
    let feedbackRecords = [];

    const $ = (id) => document.getElementById(id);
    const experimentForm = $("experiment-form");
    const feedbackForm = $("feedback-form");
    const experimentDialog = $("experiment-dialog");
    const feedbackDialog = $("feedback-dialog");
    const experimentMessage = $("experiment-message");
    const feedbackMessage = $("feedback-message");
    const experimentCancel = $("experiment-cancel");
    const feedbackCancel = $("feedback-cancel");

    const experimentFields = [
        "id", "project_id", "experiment_name", "hypothesis", "run_date",
        "protocol", "dataset_version", "code_link", "environment", "parameters",
        "random_seed", "accuracy", "result_summary", "artifact_link", "notes"
    ];
    const feedbackFields = [
        "id", "project_id", "source", "received_date", "comment_summary", "priority",
        "owner", "response_plan", "status", "due_date", "evidence_link", "resolution_note"
    ];
    const feedbackStatuses = ["Open", "In progress", "Waiting for review", "Resolved", "Blocked"];

    async function api(path, method = "GET", data = null) {
        const options = { method, credentials: "same-origin", cache: "no-store" };
        if (method !== "GET") {
            options.headers = {
                "Content-Type": "application/json",
                "X-Requested-With": "ResearchBridge"
            };
            if (data !== null) options.body = JSON.stringify(data);
        }
        const response = await fetch(path, options);
        if (response.status === 401) {
            window.location.replace("/login/student");
            throw new Error("Please log in again.");
        }
        let result;
        try { result = await response.json(); }
        catch { throw new Error("The server returned an invalid response."); }
        if (!response.ok) throw new Error(result.error || "Request failed.");
        return result;
    }

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null) node.textContent = String(text);
        return node;
    }

    function setWorkspaceStatus(id, message, isError = false) {
        const node = $(id);
        if (!node) return;
        node.textContent = message || "";
        node.classList.toggle("is-error", isError);
        node.classList.toggle("is-success", !isError && Boolean(message));
    }

    function safeURL(value) {
        if (!value) return "";
        try {
            const url = new URL(value);
            return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
        } catch { return ""; }
    }

    function fillProjectSelect(select) {
        select.replaceChildren();
        const placeholder = document.createElement("option");
        placeholder.value = "";
        placeholder.textContent = projects.length ? "Choose a research project" : "No accessible projects";
        select.appendChild(placeholder);
        projects.forEach(project => {
            const option = document.createElement("option");
            option.value = String(project.id);
            option.textContent = project.title;
            select.appendChild(option);
        });
        if (projects.length) select.value = String(projects[0].id);
        select.disabled = projects.length === 0;
    }

    function formData(form, fields) {
        const data = {};
        fields.forEach(field => {
            const control = form.elements.namedItem(field);
            data[field] = control ? String(control.value || "").trim() : "";
        });
        return data;
    }

    function setFormValues(form, record, fields) {
        fields.forEach(field => {
            const control = form.elements.namedItem(field);
            if (control) control.value = record[field] ?? "";
        });
    }

    function resetForm(form, cancelButton, message) {
        form.reset();
        const id = form.elements.namedItem("id");
        if (id) id.value = "";
        cancelButton.hidden = true;
        message.textContent = "";
    }

    function openDialog(dialog, form, cancelButton, message, projectSelect, titleID, title) {
        if (!projectSelect.value) {
            message.textContent = "Choose a research project first.";
            setWorkspaceStatus(dialog.id === "experiment-dialog" ? "experiment-workspace-status" : "feedback-workspace-status", "Choose or create a research project before adding records.", true);
            return;
        }
        resetForm(form, cancelButton, message);
        const projectInput = form.elements.namedItem("project_id");
        if (projectInput) projectInput.value = projectSelect.value;
        const titleNode = $(titleID);
        if (titleNode) titleNode.textContent = title;
        if (!dialog.open) dialog.showModal();
    }

    function closeDialog(dialog, form, cancelButton, message) {
        resetForm(form, cancelButton, message);
        if (dialog.open) dialog.close();
    }

    function addDetail(parent, label, value) {
        if (value === undefined || value === null || String(value).trim() === "") return;
        const detail = el("div", "tracking-detail");
        detail.append(el("strong", "", label), el("p", "", value));
        parent.appendChild(detail);
    }

    function addLink(parent, label, value) {
        const url = safeURL(value);
        if (!url) return;
        const detail = el("div", "tracking-detail");
        const link = el("a", "tracking-evidence-link", "Open evidence ↗");
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        detail.append(el("strong", "", label), link);
        parent.appendChild(detail);
    }

    function appendSupervisorReview(card, record, feature) {
        const box = el("section", "tracking-supervisor-feedback");
        box.appendChild(el("strong", "", "Supervisor feedback"));
        box.appendChild(el("p", "", "Loading review history…"));
        card.appendChild(box);
        api(`/api/supervisor/tool-reviews?project_id=${record.project_id}&feature=${feature}&record_id=${record.id}`).then(reviews => {
            box.replaceChildren(el("strong", "", "Supervisor feedback"));
            if (!reviews.length) { box.appendChild(el("p", "", "No supervisor feedback yet.")); return; }
            reviews.forEach(review => { const entry=el("div","tracking-review-entry"); entry.append(el("span","tracking-state-pill",review.status),el("p","",review.comment||"No written comment."),el("small","",`${review.teacher_name||"Supervisor"} · ${new Date(review.created_at*1000).toLocaleString()}`)); box.appendChild(entry); });
        }).catch(() => { box.replaceChildren(el("strong", "", "Supervisor feedback"),el("p","","Review history is unavailable.")); });
    }

    function actionButton(label, action, id, className = "") {
        const button = el("button", className, label);
        button.type = "button";
        button.dataset.action = action;
        button.dataset.id = String(id);
        return button;
    }

    function metric(label, value, hint, icon) {
        const card = el("article", "tracking-metric-card");
        const head = el("div", "tracking-metric-head");
        head.append(el("span", "tracking-metric-icon", icon || "✦"), el("span", "tracking-metric-label", label));
        card.append(head, el("strong", "tracking-metric-value", value), el("small", "tracking-metric-hint", hint || ""));
        return card;
    }

    function svgRing(percentage, className, label) {
        const ring = el("div", className);
        const svgNS = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(svgNS, "svg");
        svg.setAttribute("viewBox", "0 0 100 100");
        svg.setAttribute("role", "img");
        svg.setAttribute("aria-label", label || `${percentage}% complete`);
        const background = document.createElementNS(svgNS, "circle");
        background.setAttribute("cx", "50"); background.setAttribute("cy", "50"); background.setAttribute("r", "41");
        background.setAttribute("class", "tracking-ring-background");
        const foreground = document.createElementNS(svgNS, "circle");
        foreground.setAttribute("cx", "50"); foreground.setAttribute("cy", "50"); foreground.setAttribute("r", "41");
        foreground.setAttribute("class", "tracking-ring-foreground");
        const circumference = 2 * Math.PI * 41;
        foreground.setAttribute("stroke-dasharray", String(circumference));
        foreground.setAttribute("stroke-dashoffset", String(circumference * (1 - percentage / 100)));
        foreground.setAttribute("transform", "rotate(-90 50 50)");
        svg.append(background, foreground);
        ring.append(svg, el("strong", "", `${percentage}%`), el("span", "", "resolved"));
        return ring;
    }

    function progressBar(value, max, className, label) {
        const progress = document.createElement("progress");
        progress.className = className || "tracking-native-progress";
        progress.max = Math.max(1, Number(max) || 1);
        progress.value = Math.max(0, Math.min(progress.max, Number(value) || 0));
        if (label) progress.setAttribute("aria-label", label);
        return progress;
    }

    function currentExperiments() {
        const projectID = $("experiment-project").value;
        const search = $("experiment-search").value.trim().toLowerCase();
        return experiments.filter(record =>
            (!projectID || String(record.project_id) === projectID) &&
            JSON.stringify(record).toLowerCase().includes(search)
        );
    }

    function renderExperimentDashboard(records) {
        const dashboard = $("experiment-visual-dashboard");
        dashboard.replaceChildren();
        const allProjectRecords = experiments.filter(record => String(record.project_id) === $("experiment-project").value);
        const uniqueDatasets = new Set(allProjectRecords.map(record => record.dataset_version).filter(Boolean));
        const artifacts = allProjectRecords.filter(record => safeURL(record.artifact_link) || safeURL(record.code_link)).length;
        const latest = allProjectRecords[0];
        const metrics = el("div", "tracking-metric-grid");
        metrics.append(
            metric("Experiment runs", allProjectRecords.length, "Saved run history for this project", "◉"),
            metric("Dataset versions", uniqueDatasets.size, "Distinct versions referenced by runs", "▤"),
            metric("Runs with links", artifacts, "Runs with code or artifact evidence", "↗"),
            metric("Latest run", latest ? latest.run_date : "—", latest ? latest.experiment_name : "No run recorded yet", "◷")
        );
        dashboard.appendChild(metrics);

        const chartPanel = el("section", "tracking-chart-panel");
        const chartHeading = el("div", "tracking-panel-heading");
        chartHeading.append(el("div", "tracking-panel-kicker", "RUN ACTIVITY"), el("h3", "", "Experiment timeline"));
        chartPanel.appendChild(chartHeading);
        const dated = allProjectRecords.map(record => ({ record, date: new Date(`${record.run_date}T12:00:00`) }))
            .filter(item => !Number.isNaN(item.date.getTime()));
        const buckets = new Map();
        dated.forEach(item => {
            const key = `${item.date.getFullYear()}-${String(item.date.getMonth() + 1).padStart(2, "0")}`;
            buckets.set(key, (buckets.get(key) || 0) + 1);
        });
        const recent = Array.from(buckets.entries()).sort((a, b) => a[0].localeCompare(b[0])).slice(-6);
        if (recent.length) {
            const max = Math.max(1, ...recent.map(item => item[1]));
            const chart = el("div", "tracking-bar-chart");
            recent.forEach(([key, count]) => {
                const column = el("div", "tracking-bar-column");
                const svgNS = "http://www.w3.org/2000/svg";
                const barWrap = el("div", "tracking-bar-track");
                const svg = document.createElementNS(svgNS, "svg");
                svg.setAttribute("viewBox", "0 0 50 110");
                svg.setAttribute("preserveAspectRatio", "none");
                const bar = document.createElementNS(svgNS, "rect");
                const barHeight = Math.max(7, count / max * 100);
                bar.setAttribute("x", "5"); bar.setAttribute("y", String(105 - barHeight));
                bar.setAttribute("width", "40"); bar.setAttribute("height", String(barHeight));
                bar.setAttribute("rx", "6"); bar.setAttribute("class", "tracking-bar-fill");
                svg.appendChild(bar);
                barWrap.appendChild(svg);
                const date = new Date(`${key}-01T12:00:00`);
                column.append(barWrap, el("strong", "tracking-bar-count", count), el("span", "tracking-bar-label", date.toLocaleDateString(undefined, { month: "short", year: "2-digit" })));
                chart.appendChild(column);
            });
            chartPanel.appendChild(chart);
        } else {
            chartPanel.appendChild(el("p", "tracking-visual-empty", "Your experiment activity will appear here after the first run is recorded."));
        }
        dashboard.appendChild(chartPanel);

        // Accuracy trend uses only measured values entered for saved runs.
        const accuracyRuns = allProjectRecords.filter(record => Number.isFinite(Number(record.accuracy)) && Number(record.accuracy) >= 0 && Number(record.accuracy) <= 100)
            .slice().sort((a, b) => String(a.run_date).localeCompare(String(b.run_date)) || Number(a.id) - Number(b.id));
        const accuracyPanel = el("section", "tracking-chart-panel tracking-accuracy-panel");
        accuracyPanel.append(el("div", "tracking-panel-kicker", "MODEL PERFORMANCE"), el("h3", "", "Accuracy trend"));
        if (accuracyRuns.length) {
            const values = accuracyRuns.map(run => Number(run.accuracy));
            const latestAccuracy = values[values.length - 1];
            const averageAccuracy = values.reduce((sum, value) => sum + value, 0) / values.length;
            accuracyPanel.append(el("p", "tracking-results-note", `${accuracyRuns.length} measured run${accuracyRuns.length === 1 ? "" : "s"} · Latest ${latestAccuracy.toFixed(2)}% · Average ${averageAccuracy.toFixed(2)}%`));
            const svgNS = "http://www.w3.org/2000/svg";
            const svg = document.createElementNS(svgNS, "svg"); svg.setAttribute("viewBox", "0 0 640 230"); svg.setAttribute("role", "img"); svg.setAttribute("aria-label", "Accuracy percentage by experiment run");
            [0,25,50,75,100].forEach(v => { const y = 190 - v * 1.65; const line = document.createElementNS(svgNS,"line"); line.setAttribute("x1","48"); line.setAttribute("x2","620"); line.setAttribute("y1",String(y)); line.setAttribute("y2",String(y)); line.setAttribute("class","tracking-accuracy-gridline"); svg.appendChild(line); const label = document.createElementNS(svgNS,"text"); label.setAttribute("x","8"); label.setAttribute("y",String(y+4)); label.setAttribute("class","tracking-accuracy-axis"); label.textContent = `${v}%`; svg.appendChild(label); });
            const coords = accuracyRuns.map((run, index) => ({ x: accuracyRuns.length === 1 ? 334 : 55 + index * 560 / (accuracyRuns.length - 1), y: 190 - Number(run.accuracy) * 1.65, run }));
            if (coords.length > 1) { const line = document.createElementNS(svgNS,"polyline"); line.setAttribute("points",coords.map(p=>`${p.x},${p.y}`).join(" ")); line.setAttribute("class","tracking-accuracy-line"); svg.appendChild(line); }
            coords.forEach(point => { const circle = document.createElementNS(svgNS,"circle"); circle.setAttribute("cx",String(point.x)); circle.setAttribute("cy",String(point.y)); circle.setAttribute("r","5"); circle.setAttribute("class","tracking-accuracy-point"); circle.setAttribute("aria-label",`${point.run.experiment_name}: ${Number(point.run.accuracy).toFixed(2)}%`); svg.appendChild(circle); });
            accuracyPanel.appendChild(svg);
            const labels = el("div", "tracking-accuracy-labels"); coords.slice(-6).forEach(point => labels.appendChild(el("span", "tracking-chip", `${point.run.run_date}: ${Number(point.run.accuracy).toFixed(2)}%`))); accuracyPanel.appendChild(labels);
        } else accuracyPanel.appendChild(el("p", "tracking-visual-empty", "Accuracy graph will appear after you save measured accuracy (%) for experiment runs. No sample or estimated values are shown."));
        dashboard.appendChild(accuracyPanel);

        const datasetPanel = el("section", "tracking-insight-panel");
        datasetPanel.append(el("h3", "", "Dataset coverage"), el("p", "", uniqueDatasets.size ? `${uniqueDatasets.size} dataset version${uniqueDatasets.size === 1 ? "" : "s"} referenced across ${allProjectRecords.length} saved run${allProjectRecords.length === 1 ? "" : "s"}.` : "Dataset versions will be summarized here as you log runs."));
        if (uniqueDatasets.size) {
            const chips = el("div", "tracking-chip-row");
            Array.from(uniqueDatasets).sort().forEach(version => chips.appendChild(el("span", "tracking-chip", version)));
            datasetPanel.appendChild(chips);
        }
        dashboard.appendChild(datasetPanel);

        const visible = records.length;
        const countNote = el("p", "tracking-results-note", `${visible} of ${allProjectRecords.length} run${allProjectRecords.length === 1 ? "" : "s"} shown`);
        dashboard.appendChild(countNote);
    }

    function renderExperiments() {
        const list = $("experiment-record-list");
        const empty = $("experiment-empty");
        const matches = currentExperiments();
        renderExperimentDashboard(matches);
        list.replaceChildren();
        empty.hidden = matches.length > 0;
        empty.textContent = !$("experiment-project").value
            ? "Choose a project to explore experiment runs."
            : experiments.some(record => String(record.project_id) === $("experiment-project").value)
                ? "No experiment runs match this search."
                : "No runs yet. Log the first experiment to start a reproducibility history.";

        matches.forEach(record => {
            const card = el("article", "tracking-record-card tracking-experiment-card");
            const heading = el("div", "tracking-card-heading");
            const titleWrap = el("div", "tracking-card-title-wrap");
            titleWrap.append(el("span", "tracking-card-eyebrow", record.run_date || "Run date not set"), el("h3", "", record.experiment_name || "Untitled experiment"));
            heading.append(titleWrap, el("span", "tracking-state-pill", record.dataset_version || "Dataset not linked"));
            card.appendChild(heading);
            const reviewStatus = record.supervisor_review_status || "Not requested";
            card.append(el("span", "tracking-state-pill", `Supervisor review · ${reviewStatus}`));
            card.append(el("p", "tracking-result-highlight", record.result_summary || "No result summary recorded."));
            if (Number.isFinite(Number(record.accuracy)) && Number(record.accuracy) >= 0) card.append(el("div", "tracking-accuracy-chip", `Accuracy · ${Number(record.accuracy).toFixed(2)}%`));
            const meta = el("div", "tracking-experiment-meta");
            if (record.random_seed) meta.appendChild(el("span", "tracking-chip", `Seed ${record.random_seed}`));
            if (record.environment) meta.appendChild(el("span", "tracking-chip", "Environment documented"));
            if (safeURL(record.code_link)) meta.appendChild(el("span", "tracking-chip tracking-chip-link", "Code linked"));
            if (safeURL(record.artifact_link)) meta.appendChild(el("span", "tracking-chip tracking-chip-link", "Artifact linked"));
            card.appendChild(meta);
            const details = el("details", "tracking-card-details");
            details.appendChild(el("summary", "", "View reproducibility details"));
            const body = el("div", "tracking-details");
            addDetail(body, "Hypothesis", record.hypothesis);
            addDetail(body, "Protocol", record.protocol);
            addDetail(body, "Parameters", record.parameters);
            addDetail(body, "Environment", record.environment);
            addDetail(body, "Notes", record.notes);
            addLink(body, "Code", record.code_link);
            addLink(body, "Artifact", record.artifact_link);
            details.appendChild(body);
            card.appendChild(details);
            appendSupervisorReview(card, record, "experiment-reproducibility");
            const actions = el("div", "tracking-actions");
            const requestLabel = reviewStatus === "Pending" ? "Review request pending" : "Submit for Review";
            const requestButton = actionButton(requestLabel, "request-experiment-review", record.id, "tracking-small-action");
            const editButton = actionButton("Edit run", "edit-experiment", record.id, "tracking-small-action");
            const deleteButton = actionButton("Delete", "delete-experiment", record.id, "tracking-small-action is-danger");
            requestButton.disabled = reviewStatus === "Pending";
            editButton.disabled = reviewStatus === "Pending";
            deleteButton.disabled = reviewStatus === "Pending";
            if (reviewStatus === "Pending") requestButton.title = "Your assigned supervisor has been notified. Editing and deleting are locked until the review is complete.";
            actions.append(requestButton, editButton, deleteButton);
            card.appendChild(actions);
            list.appendChild(card);
        });
    }

    function currentFeedback() {
        const projectID = $("feedback-project").value;
        const search = $("feedback-search").value.trim().toLowerCase();
        return feedbackRecords.filter(record =>
            (!projectID || String(record.project_id) === projectID) &&
            JSON.stringify(record).toLowerCase().includes(search)
        );
    }

    function renderFeedbackDashboard(records) {
        const dashboard = $("feedback-visual-dashboard");
        dashboard.replaceChildren();
        const projectRecords = feedbackRecords.filter(record => String(record.project_id) === $("feedback-project").value);
        const count = status => projectRecords.filter(record => String(record.status).toLowerCase() === status.toLowerCase()).length;
        const resolved = count("Resolved");
        const active = projectRecords.length - resolved;
        const highPriority = projectRecords.filter(record => ["high", "critical"].includes(String(record.priority).toLowerCase())).length;
        const metrics = el("div", "tracking-metric-grid tracking-feedback-metrics");
        metrics.append(
            metric("Total feedback", projectRecords.length, "All recorded review items", "▤"),
            metric("Needs action", active, "Open, blocked or in review", "◷"),
            metric("Resolved", resolved, "Items marked resolved", "✓"),
            metric("High priority", highPriority, "High or critical items", "⚑")
        );
        dashboard.appendChild(metrics);

        const progressPanel = el("section", "tracking-resolution-panel");
        const percentage = projectRecords.length ? Math.round(resolved / projectRecords.length * 100) : 0;
        const ring = svgRing(percentage, "tracking-resolution-ring", `${percentage}% of feedback resolved`);
        const progressText = el("div", "tracking-resolution-copy");
        progressText.append(el("span", "tracking-panel-kicker", "REVISION PROGRESS"), el("h3", "", "Feedback resolution"), el("p", "", projectRecords.length ? `${resolved} of ${projectRecords.length} feedback items are resolved. Move cards across the board as revisions progress.` : "Your review progress visualization will appear here when feedback is added."));
        progressPanel.append(ring, progressText);
        dashboard.appendChild(progressPanel);

        const priorityPanel = el("section", "tracking-insight-panel");
        priorityPanel.append(el("h3", "", "Priority overview"));
        const priorityOrder = ["Critical", "High", "Medium", "Low"];
        const priorityGrid = el("div", "tracking-priority-bars");
        priorityOrder.forEach(priority => {
            const number = projectRecords.filter(record => String(record.priority).toLowerCase() === priority.toLowerCase()).length;
            const row = el("div", "tracking-priority-row");
            row.append(el("span", `tracking-priority-label priority-${priority.toLowerCase()}`, priority), progressBar(number, projectRecords.length, `tracking-priority-progress priority-${priority.toLowerCase()}`, `${number} ${priority.toLowerCase()} priority items`));
            row.appendChild(el("strong", "", number));
            priorityGrid.appendChild(row);
        });
        priorityPanel.appendChild(priorityGrid);
        dashboard.appendChild(priorityPanel);
        dashboard.appendChild(el("p", "tracking-results-note", `${records.length} of ${projectRecords.length} feedback items shown`));
    }

    function updateFeedbackStatus(record, status) {
        const payload = {};
        feedbackFields.forEach(field => {
            if (field === "id") payload.id = Number(record.id);
            else if (field === "project_id") payload.project_id = Number(record.project_id);
            else payload[field] = record[field] || "";
        });
        payload.status = status;
        return api("/api/feedback-resolution", "POST", payload);
    }

    function renderFeedback() {
        const board = $("feedback-record-list");
        const empty = $("feedback-empty");
        const matches = currentFeedback();
        renderFeedbackDashboard(matches);
        board.replaceChildren();
        empty.hidden = matches.length > 0;
        empty.textContent = !$("feedback-project").value
            ? "Choose a project to view its feedback workflow."
            : feedbackRecords.some(record => String(record.project_id) === $("feedback-project").value)
                ? "No feedback items match this search."
                : "No feedback items yet. Add the first comment to start your revision board.";

        feedbackStatuses.forEach(status => {
            const lane = el("section", `tracking-kanban-lane status-${status.toLowerCase().replace(/\s+/g, "-")}`);
            lane.dataset.status = status;
            const laneRecords = matches.filter(record => String(record.status).toLowerCase() === status.toLowerCase());
            const laneHead = el("div", "tracking-kanban-heading");
            laneHead.append(el("h3", "", status), el("span", "tracking-lane-count", laneRecords.length));
            const laneBody = el("div", "tracking-kanban-cards");
            laneBody.dataset.status = status;
            laneBody.addEventListener("dragover", event => { event.preventDefault(); laneBody.classList.add("is-drop-target"); });
            laneBody.addEventListener("dragleave", event => { if (!laneBody.contains(event.relatedTarget)) laneBody.classList.remove("is-drop-target"); });
            laneBody.addEventListener("drop", async event => {
                event.preventDefault();
                laneBody.classList.remove("is-drop-target");
                const id = Number(event.dataTransfer.getData("text/plain"));
                const record = feedbackRecords.find(item => Number(item.id) === id);
                if (!record || record.status === status) return;
                try {
                    await updateFeedbackStatus(record, status);
                    await loadRecords();
                    setWorkspaceStatus("feedback-workspace-status", `Feedback moved to ${status}.`);
                } catch (error) { setWorkspaceStatus("feedback-workspace-status", error.message, true); }
            });
            laneRecords.forEach(record => {
                const card = el("article", "tracking-kanban-card");
                card.draggable = true;
                card.dataset.id = String(record.id);
                card.addEventListener("dragstart", event => {
                    event.dataTransfer.setData("text/plain", String(record.id));
                    event.dataTransfer.effectAllowed = "move";
                    card.classList.add("is-dragging");
                });
                card.addEventListener("dragend", () => card.classList.remove("is-dragging"));
                const top = el("div", "tracking-kanban-card-top");
                top.append(el("span", `tracking-priority-pill priority-${String(record.priority || "medium").toLowerCase()}`, record.priority || "Unspecified"), el("span", "tracking-feedback-source", record.source || "Feedback"));
                card.append(top, el("h4", "", record.comment_summary || "Feedback item"), el("p", "tracking-feedback-owner", `Owner · ${record.owner || "Unassigned"}`));
                if (record.due_date) card.appendChild(el("p", "tracking-feedback-due", `Due ${record.due_date}`));
                const controls = el("div", "tracking-kanban-actions");
                const statusSelect = document.createElement("select");
                statusSelect.className = "tracking-inline-status";
                statusSelect.setAttribute("aria-label", `Change status for ${record.comment_summary || "feedback"}`);
                feedbackStatuses.forEach(optionStatus => {
                    const option = document.createElement("option");
                    option.value = optionStatus;
                    option.textContent = optionStatus;
                    statusSelect.appendChild(option);
                });
                statusSelect.value = feedbackStatuses.find(item => item.toLowerCase() === String(record.status).toLowerCase()) || "Open";
                statusSelect.addEventListener("change", async () => {
                    statusSelect.disabled = true;
                    try {
                        await updateFeedbackStatus(record, statusSelect.value);
                        await loadRecords();
                        setWorkspaceStatus("feedback-workspace-status", `Feedback moved to ${statusSelect.value}.`);
                    } catch (error) {
                        setWorkspaceStatus("feedback-workspace-status", error.message, true);
                        statusSelect.value = record.status;
                    } finally { statusSelect.disabled = false; }
                });
                controls.append(statusSelect, actionButton("Details / edit", "edit-feedback", record.id, "tracking-card-edit"));
                card.appendChild(controls);
                appendSupervisorReview(card, record, "feedback-resolution");
                if (record.evidence_link || record.resolution_note) {
                    const evidence = el("details", "tracking-feedback-evidence");
                    evidence.appendChild(el("summary", "", "Resolution evidence"));
                    if (record.resolution_note) evidence.appendChild(el("p", "", record.resolution_note));
                    addLink(evidence, "Evidence", record.evidence_link);
                    card.appendChild(evidence);
                }
                laneBody.appendChild(card);
            });
            if (!laneRecords.length) laneBody.appendChild(el("p", "tracking-lane-empty", "Drop an item here"));
            lane.append(laneHead, laneBody);
            board.appendChild(lane);
        });
    }

    async function loadRecords() {
        const results = await Promise.all([
            api("/api/experiment-reproducibility"),
            api("/api/feedback-resolution")
        ]);
        experiments = Array.isArray(results[0]) ? results[0] : [];
        feedbackRecords = Array.isArray(results[1]) ? results[1] : [];
        renderExperiments();
        renderFeedback();
    }

    experimentForm.addEventListener("submit", async event => {
        event.preventDefault();
        if (!experimentForm.reportValidity()) return;
        const saveButton = $("experiment-save");
        saveButton.disabled = true;
        try {
            const data = formData(experimentForm, experimentFields);
            data.id = Number(data.id) || 0;
            data.project_id = Number($("experiment-project").value);
            data.experiment_name = data.experiment_name || "";
            data.accuracy = Number(data.accuracy);
            await api("/api/experiment-reproducibility", "POST", data);
            closeDialog(experimentDialog, experimentForm, experimentCancel, experimentMessage);
            await loadRecords();
            setWorkspaceStatus("experiment-workspace-status", "Experiment run saved successfully.");
        } catch (error) { experimentMessage.textContent = error.message; }
        finally { saveButton.disabled = false; }
    });

    feedbackForm.addEventListener("submit", async event => {
        event.preventDefault();
        if (!feedbackForm.reportValidity()) return;
        const saveButton = $("feedback-save");
        saveButton.disabled = true;
        try {
            const data = formData(feedbackForm, feedbackFields);
            data.id = Number(data.id) || 0;
            data.project_id = Number($("feedback-project").value);
            await api("/api/feedback-resolution", "POST", data);
            closeDialog(feedbackDialog, feedbackForm, feedbackCancel, feedbackMessage);
            await loadRecords();
            setWorkspaceStatus("feedback-workspace-status", "Feedback item saved successfully.");
        } catch (error) { feedbackMessage.textContent = error.message; }
        finally { saveButton.disabled = false; }
    });

    $("experiment-open-form").addEventListener("click", () => openDialog(experimentDialog, experimentForm, experimentCancel, experimentMessage, $("experiment-project"), "experiment-dialog-title", "Log an experiment run"));
    $("feedback-open-form").addEventListener("click", () => openDialog(feedbackDialog, feedbackForm, feedbackCancel, feedbackMessage, $("feedback-project"), "feedback-dialog-title", "Add feedback item"));
    $("experiment-dialog-close").addEventListener("click", () => closeDialog(experimentDialog, experimentForm, experimentCancel, experimentMessage));
    $("feedback-dialog-close").addEventListener("click", () => closeDialog(feedbackDialog, feedbackForm, feedbackCancel, feedbackMessage));
    $("experiment-cancel").addEventListener("click", () => closeDialog(experimentDialog, experimentForm, experimentCancel, experimentMessage));
    $("feedback-cancel").addEventListener("click", () => closeDialog(feedbackDialog, feedbackForm, feedbackCancel, feedbackMessage));

    $("experiment-project").addEventListener("change", () => { setWorkspaceStatus("experiment-workspace-status", ""); renderExperiments(); });
    $("feedback-project").addEventListener("change", () => { setWorkspaceStatus("feedback-workspace-status", ""); renderFeedback(); });
    $("experiment-search").addEventListener("input", renderExperiments);
    $("feedback-search").addEventListener("input", renderFeedback);

    $("experiment-record-list").addEventListener("click", async event => {
        const button = event.target.closest("button[data-action]");
        if (!button) return;
        const record = experiments.find(item => Number(item.id) === Number(button.dataset.id));
        if (!record) return;
        if (button.dataset.action === "request-experiment-review") {
            if (record.supervisor_review_status === "Pending") return;
            if (!window.confirm("Send this saved experiment record to your assigned supervisor for review?")) return;
            button.disabled = true;
            try {
                const result = await api("/api/experiment-reproducibility", "POST", {
                    action: "request_review",
                    id: Number(record.id),
                    project_id: Number(record.project_id)
                });
                await loadRecords();
                setWorkspaceStatus("experiment-workspace-status", result.message || "Experiment submitted for supervisor review.");
            } catch (error) {
                setWorkspaceStatus("experiment-workspace-status", error.message || "Could not submit experiment for review.", true);
                button.disabled = false;
            }
        } else if (button.dataset.action === "edit-experiment") {
            setFormValues(experimentForm, record, experimentFields);
            $("experiment-project").value = String(record.project_id);
            experimentCancel.hidden = false;
            $("experiment-dialog-title").textContent = "Edit experiment run";
            if (!experimentDialog.open) experimentDialog.showModal();
        } else if (button.dataset.action === "delete-experiment" && window.confirm("Delete this experiment run?")) {
            try {
                await api(`/api/experiment-reproducibility?id=${encodeURIComponent(record.id)}`, "DELETE");
                await loadRecords();
                setWorkspaceStatus("experiment-workspace-status", "Experiment run deleted.");
            } catch (error) { setWorkspaceStatus("experiment-workspace-status", error.message, true); }
        }
    });

    $("feedback-record-list").addEventListener("click", async event => {
        const button = event.target.closest("button[data-action]");
        if (!button) return;
        const record = feedbackRecords.find(item => Number(item.id) === Number(button.dataset.id));
        if (!record || button.dataset.action !== "edit-feedback") return;
        setFormValues(feedbackForm, record, feedbackFields);
        $("feedback-project").value = String(record.project_id);
        feedbackCancel.hidden = false;
        $("feedback-dialog-title").textContent = "Edit feedback item";
        if (!feedbackDialog.open) feedbackDialog.showModal();
    });

    try {
        projects = await api("/api/projects");
        if (!Array.isArray(projects)) projects = [];
        fillProjectSelect($("experiment-project"));
        fillProjectSelect($("feedback-project"));
        $("experiment-open-form").disabled = projects.length === 0;
        $("feedback-open-form").disabled = projects.length === 0;
        await loadRecords();
    } catch (error) {
        experimentMessage.textContent = error.message;
        feedbackMessage.textContent = error.message;
        $("experiment-empty").textContent = error.message;
        $("feedback-empty").textContent = error.message;
    }
});
