"use strict";

(() => {
    const definitions = {
        "risk-decision-log": {
            intro: "Use this only when a new risk appears or the team makes a decision. Existing tasks, milestones and feedback stay in their own workspaces; this log stores risk level, mitigation and decision rationale so the team can review them later.",
            fields: [
                { key: "title", label: "Title", type: "text", required: true, placeholder: "Short risk or decision name" },
                { key: "entry_type", label: "Entry Type", type: "select", required: true, options: ["Risk", "Decision"] },
                { key: "description", label: "Description", type: "textarea", required: true, rows: 3, placeholder: "What could happen, or what decision was made?" },
                { key: "likelihood", label: "Likelihood", type: "select", options: ["Low", "Medium", "High", "Not applicable"] },
                { key: "impact", label: "Impact", type: "select", options: ["Low", "Medium", "High", "Critical", "Not applicable"] },
                { key: "mitigation", label: "Mitigation / Alternative Plan", type: "textarea", rows: 3 },
                { key: "decision_rationale", label: "Decision Rationale", type: "textarea", rows: 3 },
                { key: "owner", label: "Responsible Team Member", type: "member" },
                { key: "status", label: "Status", type: "select", required: true, options: ["Open", "Monitoring", "Mitigated", "Decided", "Closed"] },
                { key: "review_date", label: "Review Date", type: "date" }
            ]
        },
        "research-question-map": {
            intro: "Connect the main question, sub-questions, hypothesis and method. Use the same wording consistently in your proposal and research notes.",
            fields: [
                { key: "title", label: "Question Label", type: "text", required: true, placeholder: "Short label for this question" },
                { key: "question_type", label: "Question Type", type: "select", required: true, options: ["Main question", "Sub-question", "Exploratory question"] },
                { key: "question", label: "Research Question", type: "textarea", required: true, rows: 3 },
                { key: "parent_question", label: "Parent Question", type: "question", hint: "Select the main question when this is a sub-question. Leave blank for a main question." },
                { key: "rationale", label: "Rationale", type: "textarea", rows: 3 },
                { key: "linked_gap", label: "Linked Research Gap", type: "gap", hint: "Choose a gap already saved in Research Gap Tracker." },
                { key: "hypothesis", label: "Hypothesis", type: "textarea", rows: 2 },
                { key: "variables", label: "Variables / Key Concepts", type: "textarea", rows: 2 },
                { key: "population_dataset", label: "Population / Dataset", type: "text" },
                { key: "method", label: "Method", type: "textarea", required: true, rows: 3 },
                { key: "status", label: "Status", type: "select", required: true, options: ["Draft", "Discussing", "Approved by team", "In progress", "Answered", "Revised"] }
            ]
        },
        "dataset-registry": {
            intro: "A shared catalogue of datasets actually used by this project. Add each dataset once, then update its version or quality notes when it changes. Do not re-enter experiment results or task progress here.",
            fields: [
                { key: "title", label: "Dataset Name / Registry ID", type: "text", required: true },
                { key: "description", label: "Description", type: "textarea", required: true, rows: 3 },
                { key: "source_url", label: "Official Source URL", type: "url", required: true },
                { key: "creator_owner", label: "Creator / Owner", type: "text" },
                { key: "version", label: "Version / Release Date", type: "text" },
                { key: "format_size", label: "Format / Size", type: "text", placeholder: "CSV · 2 GB, JSON, image folder..." },
                { key: "license", label: "Licence / Restrictions", type: "text" },
                { key: "consent_basis", label: "Consent Basis", type: "textarea", rows: 2 },
                { key: "sensitivity", label: "Sensitivity", type: "select", required: true, options: ["Public", "Internal", "Confidential", "Sensitive"] },
                { key: "access_group", label: "Access Group", type: "text", placeholder: "e.g. project team only" },
                { key: "retention_date", label: "Retention / Review Date", type: "date" },
                { key: "quality_notes", label: "Quality Notes", type: "textarea", rows: 3 }
            ]
        },
        "task-dependencies": {
            intro: "This tool links tasks and milestones already created in the existing Milestones workspace. It does not create a second copy of those tasks.",
            fields: [
                { key: "task_id", label: "Task that depends on another", type: "task", required: true },
                { key: "depends_on_id", label: "Prerequisite Task", type: "task", required: true },
                { key: "dependency_type", label: "Dependency Type", type: "select", required: true, options: ["Finish-to-start", "Start-to-start", "Finish-to-finish", "Informational only"] },
                { key: "blocker", label: "Blocker", type: "textarea", rows: 2, placeholder: "What prevents the dependent task from progressing?" },
                { key: "notes", label: "Coordination Notes", type: "textarea", rows: 2 }
            ]
        },
        "team-workload": {
            intro: "Live workload overview. Assigned tasks, completed work and remaining work are calculated from the existing Milestones & Tasks workspace. No manual form or duplicate task entry is needed.",
            fields: [
                { key: "member_id", label: "Team Member", type: "member", required: true },
                { key: "role", label: "Role / Work Area", type: "text", placeholder: "Writing, data analysis, experiment..." },
                { key: "reporting_period", label: "Reporting Period", type: "text", required: true, placeholder: "e.g. 17–23 November 2026" },
                { key: "estimated_hours", label: "Estimated Hours", type: "number", required: true, min: 0, step: 0.5 },
                { key: "capacity_hours", label: "Capacity Hours", type: "number", required: true, min: 0, step: 0.5 },
                { key: "blockers", label: "Blockers", type: "textarea", rows: 2 },
                { key: "wellbeing_note", label: "Wellbeing Note", type: "textarea", rows: 2, hint: "Keep this respectful and work-related. Do not enter private health information." }
            ]
        },
        "authorship-agreement": {
            intro: "Each student submits only their own contribution using their signed-in account. Everyone in the project can view the full author list, but only the contributor can edit or delete their own record.",
            fields: [
                { key: "proposed_order", label: "Proposed Author Order", type: "number", required: true, min: 1, step: 1 },
                { key: "contribution_roles", label: "Contribution Roles", type: "textarea", required: true, rows: 3, placeholder: "Conceptualization, data curation, analysis, writing, visualization..." },
                { key: "equal_contribution", label: "Equal Contribution", type: "checkbox" },
                { key: "acknowledgment", label: "Acknowledgment", type: "textarea", rows: 2 },
                { key: "agreement_status", label: "Agreement Status", type: "select", required: true, options: ["Not discussed", "Proposed", "Agreed", "Needs discussion", "Disputed"] },
                { key: "review_date", label: "Review Date", type: "date" },
                { key: "notes", label: "Notes / Follow-up", type: "textarea", rows: 2 }
            ]
        },
        "research-budget": {
            intro: "Submit a cost request with its amount first. Your supervisor reviews it; only accepted requests count toward the approved project budget total. Approval is handled by the supervisor, not selected in the student form.",
            fields: [
                { key: "title", label: "Item Name", type: "text", required: true },
                { key: "category", label: "Category", type: "select", required: true, options: ["Equipment", "Software / cloud", "Travel", "Printing / publication", "Data collection", "Other"] },
                { key: "description", label: "Description / Research Need", type: "textarea", rows: 2 },
                { key: "quantity", label: "Quantity", type: "number", required: true, min: 0, step: 0.01 },
                { key: "estimated_cost", label: "Estimated Total Cost", type: "number", required: true, min: 0, step: 0.01 },
                { key: "actual_cost", label: "Actual Cost", type: "number", min: 0, step: 0.01 },
                { key: "currency", label: "Currency", type: "select", required: true, options: ["BDT", "USD", "EUR", "GBP", "Other"] },
                { key: "funding_source", label: "Funding Source", type: "text", placeholder: "Grant, department, self-funded..." },
                { key: "requested_by", label: "Requested By", type: "text", placeholder: "Your name" },
                { key: "expense_date", label: "Expense Date", type: "date" },
                { key: "receipt_link", label: "Receipt / Invoice Link", type: "url" },
                { key: "notes", label: "Notes", type: "textarea", rows: 2 }
            ]
        },
        "project-export": {
            intro: "Create a handover plan and generate a real ZIP metadata bundle. Only members with project access can generate it. Selected project metadata and uploaded source-code files may be included; planned Data Access rules are not automatically enforced.",
            fields: [
                { key: "title", label: "Export / Handover Plan Name", type: "text", required: true },
                { key: "export_format", label: "Planned Export Format", type: "select", required: true, options: ["ZIP metadata bundle"] },
                { key: "include_proposal", label: "Include Proposal", type: "checkbox" },
                { key: "include_literature", label: "Include Literature Review", type: "checkbox" },
                { key: "include_code", label: "Include uploaded source-code files (if available)", type: "checkbox" },
                { key: "include_dataset_metadata", label: "Include Dataset Metadata", type: "checkbox" },
                { key: "include_experiments", label: "Include Experiments", type: "checkbox" },
                { key: "include_decisions", label: "Include Risk / Decision Records", type: "checkbox" },
                { key: "recipient", label: "Recipient", type: "text", placeholder: "Person or institution" },
                { key: "handover_date", label: "Handover Date", type: "date" },
                { key: "handover_status", label: "Handover Status", type: "select", required: true, options: ["Planned", "Preparing", "Ready for review", "Transferred", "Archived"] },
                { key: "rights_notes", label: "Rights / Export Restrictions", type: "textarea", rows: 3 },
                { key: "notes", label: "Notes / Follow-up", type: "textarea", rows: 2 }
            ]
        },
        "data-access-settings": {
            intro: "This records the intended access and embargo policy. It is a planning record only: saving a policy here does not yet enforce permissions on uploaded files or datasets.",
            fields: [
                { key: "title", label: "Resource Name / ID", type: "text", required: true },
                { key: "classification", label: "Classification", type: "select", required: true, options: ["Public", "Team only", "Restricted", "Confidential"] },
                { key: "access_rule", label: "Access Rule", type: "textarea", required: true, rows: 2, placeholder: "Which role or named members may access this resource?" },
                { key: "purpose", label: "Purpose", type: "textarea", rows: 2 },
                { key: "embargo_start", label: "Embargo Start", type: "date" },
                { key: "embargo_end", label: "Embargo End", type: "date" },
                { key: "approval_reference", label: "Approval Reference", type: "text" },
                { key: "retention_rule", label: "Retention / Access Review Rule", type: "text" },
                { key: "policy_status", label: "Policy Status", type: "select", required: true, options: ["Draft", "Pending approval", "Active", "Expired", "Revoked"] },
                { key: "review_owner", label: "Review Owner", type: "text" },
                { key: "notes", label: "Notes / Exceptions", type: "textarea", rows: 2 }
            ]
        },
        "research-impact": {
            intro: "Record outputs and evidence-backed impact. Enter only metrics verified from the named source; do not estimate citation or download counts.",
            fields: [
                { key: "title", label: "Output Title", type: "text", required: true },
                { key: "output_type", label: "Output Type", type: "select", required: true, options: ["Journal paper", "Conference paper", "Dataset", "Software", "Thesis", "Poster", "Other"] },
                { key: "publication_date", label: "Publication Date", type: "date" },
                { key: "doi_url", label: "DOI / Official URL", type: "url" },
                { key: "citations", label: "Verified Citations", type: "number", min: 0, step: 1 },
                { key: "downloads", label: "Platform Downloads", type: "number", min: 0, step: 1 },
                { key: "adoption", label: "Adoption", type: "textarea", rows: 2, placeholder: "Known organisations or researchers using this output" },
                { key: "outcomes", label: "Measurable Outcomes", type: "textarea", rows: 2 },
                { key: "impact_evidence", label: "Impact Evidence Link", type: "url" },
                { key: "metric_source", label: "Metric Source", type: "text", placeholder: "Repository analytics, citation database..." },
                { key: "verified_date", label: "Metrics Verified Date", type: "date" },
                { key: "notes", label: "Notes / Period / Limitations", type: "textarea", rows: 2 }
            ]
        }
    };

    const labels = {
        "risk-decision-log": "Risk Register & Decision Log",
        "research-question-map": "Research Question Map",
        "dataset-registry": "Dataset Registry",
        "task-dependencies": "Task Dependency Map",
        "team-workload": "Team Workload Insights",
        "authorship-agreement": "Authorship & Contribution Agreement",
        "research-budget": "Research Budget Tracker",
        "project-export": "Project Export & Handover",
        "data-access-settings": "Data Access & Embargo Settings",
        "research-impact": "Research Impact Tracker"
    };

    const contexts = new Map();
    const instances = new Map();
    let projects = [];

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function safe(value) {
        return String(value ?? "");
    }

    async function api(path, method = "GET", payload = null) {
        const options = { method, credentials: "same-origin", cache: "no-store" };
        if (payload !== null) {
            options.headers = { "Content-Type": "application/json", "X-Requested-With": "ResearchBridge" };
            options.body = JSON.stringify(payload);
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

    async function loadProjects() {
        projects = await api("/api/projects");
        if (!Array.isArray(projects)) projects = [];
    }

    async function loadContext(projectID, force = false) {
        if (!force && contexts.has(projectID)) return contexts.get(projectID);
        const ctx = { members: [], tasks: [], papers: [], gaps: [], questions: [] };
        await Promise.all([
            api(`/api/workspace/${projectID}/members`).then(value => { ctx.members = Array.isArray(value) ? value : []; }).catch(() => {}),
            api(`/api/workspace/${projectID}/records`).then(value => {
                ctx.tasks = (Array.isArray(value) ? value : []).filter(item => item.kind === "task" || item.kind === "milestone");
            }).catch(() => {}),
            api(`/api/research-tools/research-question-map?project_id=${projectID}`).then(value => { ctx.questions = Array.isArray(value) ? value : []; }).catch(() => {})
        ]);
        contexts.set(projectID, ctx);
        return ctx;
    }

    function makeSelectOptions(select, field, ctx) {
        const add = (value, label) => {
            const option = document.createElement("option");
            option.value = safe(value);
            option.textContent = label;
            select.appendChild(option);
        };
        const placeholder = {
            paper: "Choose a saved literature paper",
            member: "Choose a confirmed team member",
            task: "Choose a task or milestone",
            gap: "Choose a saved research gap",
            question: "Choose a parent question (optional)"
        }[field.type] || "Choose an option";
        add("", placeholder);
        let items = [];
        if (field.type === "paper") items = ctx.papers.map(p => ({ id: p.id, label: `${p.title} — ${p.authors || "Author not recorded"}` }));
        if (field.type === "member") items = ctx.members.map(m => ({ id: m.id, label: `${m.name}${m.owner ? " (Project owner)" : ""}` }));
        if (field.type === "task") items = ctx.tasks.map(t => ({ id: t.id, label: `${t.title} · ${t.kind} · ${t.status}` }));
        if (field.type === "gap") items = ctx.gaps.map(g => ({ id: g.id, label: g.title }));
        if (field.type === "question") items = ctx.questions.map(q => ({ id: q.id, label: q.title }));
        items.forEach(item => add(item.id, item.label));
    }

    function makeField(field, ctx, value = "") {
        const wrapper = el("div", "rt-field" + (field.type === "checkbox" ? " rt-checkbox-field" : ""));
        const id = `rt-${field.key}-${Math.random().toString(36).slice(2, 8)}`;
        const control = field.type === "textarea" ? document.createElement("textarea") : field.type === "select" || ["paper", "member", "task", "gap", "question"].includes(field.type) ? document.createElement("select") : document.createElement("input");
        control.id = id;
        control.name = field.key;
        if (field.type === "textarea") control.rows = field.rows || 3;
        if (field.type === "select") {
            const blank = document.createElement("option"); blank.value = ""; blank.textContent = "Choose an option"; control.appendChild(blank);
            field.options.forEach(option => { const node = document.createElement("option"); node.value = option; node.textContent = option; control.appendChild(node); });
        } else if (["paper", "member", "task", "gap", "question"].includes(field.type)) {
            makeSelectOptions(control, field, ctx);
        } else if (field.type === "checkbox") {
            control.type = "checkbox";
            control.checked = value === "true" || value === true;

} else {
    if (field.type !== "textarea") {
        control.type = field.type === "number" ? "number" : field.type;

        if (field.min !== undefined) control.min = String(field.min);
        if (field.step !== undefined) control.step = String(field.step);

        control.placeholder = field.placeholder || "";
    }

    control.value = safe(value);
}

        if (field.placeholder && field.type === "textarea") control.placeholder = field.placeholder;
        if (field.required) control.required = true;
        const label = el("label", "rt-label", field.label + (field.required ? " *" : ""));
        label.htmlFor = id;
        if (field.type === "checkbox") {
            wrapper.append(control, label);
        } else {
            wrapper.append(label, control);
        }
        if (field.hint) wrapper.appendChild(el("small", "rt-hint", field.hint));
        return { wrapper, control };
    }

    function displayValue(feature, field, value, ctx) {
        if (!value) return "";
        if (field.type === "checkbox") return value === "true" ? "Yes" : "No";
        if (field.type === "paper") {
            const paper = ctx.papers.find(p => String(p.id) === String(value));
            return paper ? `${paper.title} — ${paper.authors}` : `Literature record #${value}`;
        }
        if (field.type === "member") {
            const member = ctx.members.find(m => String(m.id) === String(value));
            return member ? member.name : `Member #${value}`;
        }
        if (field.type === "task") {
            const task = ctx.tasks.find(t => String(t.id) === String(value));
            return task ? task.title : `Task #${value}`;
        }
        if (field.type === "gap") {
            const gap = ctx.gaps.find(item => String(item.id) === String(value));
            return gap ? gap.title : `Gap #${value}`;
        }
        if (field.type === "question") {
            const question = ctx.questions.find(item => String(item.id) === String(value));
            return question ? question.title : `Question #${value}`;
        }
        return safe(value);
    }

    function createRecordCard(feature, record, ctx, refresh) {
        const card = el("article", `rt-record-card${feature === "dataset-registry" ? " rt-dataset-card" : feature === "authorship-agreement" ? " rt-author-record-card" : ""}`);
        const header = el("div", "rt-record-heading");
        const badgeText = feature === "dataset-registry" ? `${record.fields?.approval_status || "Pending approval"} · ${record.fields?.sensitivity || "Dataset"}` : feature === "authorship-agreement" ? (record.fields?.agreement_status || "Proposed") : feature === "research-budget" ? (record.fields?.approval_status || "Pending") : labels[feature];
        header.append(el("h3", "", record.title || labels[feature]), el("span", `rt-record-badge${feature === "dataset-registry" ? ` sensitivity-badge sensitivity-${safe(record.fields?.sensitivity).toLowerCase()}` : ""}`, badgeText));
        card.appendChild(header);
        if (feature === "citation-manager") {
            const paper = ctx.papers.find(item => String(item.id) === String(record.fields?.paper_id));
            if (paper) {
                const sourceMeta = el("p", "rt-source-meta", [paper.authors, paper.year || "Year not recorded", paper.venue, paper.doi ? `DOI: ${paper.doi}` : ""].filter(Boolean).join(" · "));
                card.appendChild(sourceMeta);
                if (paper.paper_url) {
                    try {
                        const sourceURL = new URL(paper.paper_url);
                        if (sourceURL.protocol === "http:" || sourceURL.protocol === "https:") {
                            const link = el("a", "rt-source-link", "Open source paper");
                            link.href = sourceURL.href;
                            link.target = "_blank";
                            link.rel = "noopener noreferrer";
                            card.appendChild(link);
                        }
                    } catch { /* Invalid legacy links are shown as text only in Literature Review. */ }
                }
            }
        }
        const fields = definitions[feature].fields;
        const details = el("dl", "rt-record-details");
        fields.forEach(field => {
            const value = record.fields?.[field.key];
            if (value === undefined || value === "") return;
            const dt = el("dt", "", field.label);
            const dd = el("dd", "", displayValue(feature, field, value, ctx));
            details.append(dt, dd);
        });
        if (details.children.length) card.appendChild(details);
        // Supervisor feedback is displayed inside the same research tool record.
        const reviewBox = el("section", "rt-supervisor-feedback");
        reviewBox.appendChild(el("strong", "", "Supervisor feedback"));
        reviewBox.appendChild(el("p", "rt-muted", "Loading review history…"));
        card.appendChild(reviewBox);
        api(`/api/supervisor/tool-reviews?project_id=${record.project_id}&feature=${encodeURIComponent(feature)}&record_id=${record.id}`).then(reviews => {
            reviewBox.replaceChildren(el("strong", "", "Supervisor feedback"));
            if (!reviews.length) { reviewBox.appendChild(el("p", "rt-muted", "No supervisor feedback yet.")); return; }
            if (reviews.length) {
                const latest = reviews[0];
                reviewBox.appendChild(el("span", "rt-record-badge", latest.status));
            }
            reviews.forEach(review => {
                const entry = el("div", "rt-review-entry");
                entry.append(el("span", "rt-record-badge", review.status), el("p", "", review.comment || "No written comment."), el("small", "rt-muted", `${review.teacher_name || "Supervisor"} · ${new Date(review.created_at * 1000).toLocaleString()}`));
                reviewBox.appendChild(entry);
            });
        }).catch(() => { reviewBox.replaceChildren(el("strong", "", "Supervisor feedback"), el("p", "rt-muted", "Review history is unavailable.")); });
        if (feature === "dataset-registry") {
            const source = safeExternalLink(record.fields?.source_url, "Open dataset source ↗");
            if (source) card.appendChild(source);
            if (record.fields?.version) card.appendChild(el("span", "rt-dataset-version", `Version · ${record.fields.version}`));
        }
        if (feature === "team-workload") {
            const memberID = safe(record.fields.member_id);
            const assigned = ctx.tasks.filter(task => String(task.assignee_id) === memberID);
            const done = assigned.filter(task => ["completed", "closed", "approved"].includes(String(task.status).toLowerCase()));
            const open = assigned.filter(task => !["completed", "closed", "approved"].includes(String(task.status).toLowerCase()));
            const summary = el("p", "rt-derived-summary", `From existing assigned tasks: ${open.length} open · ${done.length} completed`);
            card.appendChild(summary);
            const estimated = Number(record.fields?.estimated_hours || 0);
            const capacity = Number(record.fields?.capacity_hours || 0);
            if (capacity > 0 && Number.isFinite(estimated)) {
                const percent = Math.max(0, Math.min(100, estimated / capacity * 100));
                const meter = el("div", "rt-workload-meter");
                meter.appendChild(el("div", "rt-workload-meter-label", `${estimated} / ${capacity} hours planned (${Math.round(estimated / capacity * 100)}% of capacity)`));
                const track = el("div", "rt-workload-track");
                track.appendChild(visualProgress(percent, 100, "rt-workload-native-progress" + (estimated > capacity ? " is-over" : ""), "Planned hours as a percentage of capacity"));
                meter.appendChild(track);
                if (estimated > capacity) meter.appendChild(el("small", "rt-workload-warning", "Planned hours exceed the stated capacity."));
                card.appendChild(meter);
            }
            if (open.length) card.appendChild(el("p", "rt-derived-list", `Open: ${open.map(t => t.title).join(" · ")}`));
            if (done.length) card.appendChild(el("p", "rt-derived-list", `Completed: ${done.map(t => t.title).join(" · ")}`));
        }
        if (feature === "data-access-settings") {
            card.appendChild(el("p", "rt-caution", "Planning record only — file permissions are not enforced by this feature."));
        }
        const actions = el("div", "rt-actions");
        if (record.can_edit) {
            const edit = el("button", "rt-secondary", "Edit"); edit.type = "button";
            edit.addEventListener("click", () => loadIntoForm(record));
            const remove = el("button", "rt-danger", "Delete"); remove.type = "button";
            remove.addEventListener("click", async () => {
                if (!window.confirm("Delete this saved record? This cannot be undone.")) return;
                try { await api(`/api/research-tools/${feature}?id=${record.id}`, "DELETE", {}); await refresh(); }
                catch (error) { setStatus(feature, error.message, true); }
            });
            actions.append(edit, remove);
        }
        if (feature === "research-budget" && record.can_review && safe(record.fields?.approval_status) === "Pending") {
            const approve = el("button", "rt-primary", "Accept request"); approve.type = "button";
            approve.addEventListener("click", async () => {
                approve.disabled = true;
                try { await api(`/api/research-tools/${feature}`, "PUT", { id: record.id, project_id: record.project_id, fields: { ...record.fields, approval_status: "Approved" } }); await refresh(); setStatus(feature, "Budget request accepted and added to the approved total."); }
                catch (error) { setStatus(feature, error.message, true); }
                finally { approve.disabled = false; }
            });
            const reject = el("button", "rt-danger", "Reject"); reject.type = "button";
            reject.addEventListener("click", async () => {
                reject.disabled = true;
                try { await api(`/api/research-tools/${feature}`, "PUT", { id: record.id, project_id: record.project_id, fields: { ...record.fields, approval_status: "Rejected" } }); await refresh(); setStatus(feature, "Budget request rejected."); }
                catch (error) { setStatus(feature, error.message, true); }
                finally { reject.disabled = false; }
            });
            actions.append(approve, reject);
        }
        if (feature === "project-export") {
            const download = el("button", "rt-primary", "Download selected metadata as ZIP");
            download.type = "button";
            download.addEventListener("click", () => downloadExport(record.id, feature));
            actions.appendChild(download);
        }
        card.appendChild(actions);
        return card;
    }

    function visualProgress(value, max, className, label) {
        const progress = document.createElement("progress");
        progress.className = className || "rt-native-progress";
        progress.max = Math.max(1, Number(max) || 1);
        progress.value = Math.max(0, Math.min(progress.max, Number(value) || 0));
        if (label) progress.setAttribute("aria-label", label);
        return progress;
    }

    function workloadRing(percent) {
        const wrapper = el("div", "rt-workload-ring");
        const ns = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(ns, "svg");
        svg.setAttribute("viewBox", "0 0 80 80");
        svg.setAttribute("role", "img");
        svg.setAttribute("aria-label", `${percent}% of assigned work completed`);
        const base = document.createElementNS(ns, "circle");
        base.setAttribute("cx", "40"); base.setAttribute("cy", "40"); base.setAttribute("r", "32"); base.setAttribute("class", "rt-ring-base");
        const value = document.createElementNS(ns, "circle");
        value.setAttribute("cx", "40"); value.setAttribute("cy", "40"); value.setAttribute("r", "32"); value.setAttribute("class", "rt-ring-value");
        const circumference = 2 * Math.PI * 32;
        value.setAttribute("stroke-dasharray", String(circumference));
        value.setAttribute("stroke-dashoffset", String(circumference * (1 - percent / 100)));
        value.setAttribute("transform", "rotate(-90 40 40)");
        svg.append(base, value);
        wrapper.append(svg, el("strong", "", `${percent}%`));
        return wrapper;
    }

    function visualMetric(label, value, note, icon) {
        const card = el("article", "rt-visual-metric");
        const head = el("div", "rt-visual-metric-head");
        head.append(el("span", "rt-visual-icon", icon || "✦"), el("span", "rt-visual-metric-label", label));
        card.append(head, el("strong", "rt-visual-metric-value", value), el("small", "rt-visual-metric-note", note || ""));
        return card;
    }

    function safeExternalLink(value, label) {
        if (!value) return null;
        try {
            const url = new URL(value);
            if (url.protocol !== "https:" && url.protocol !== "http:") return null;
            const link = el("a", "rt-source-link", label || "Open source ↗");
            link.href = url.href;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            return link;
        } catch { return null; }
    }

    function riskRank(value, kind) {
        const normalized = safe(value).toLowerCase();
        if (kind === "impact") {
            return ({ low: 1, medium: 2, high: 3, critical: 4 })[normalized] || 0;
        }
        return ({ low: 1, medium: 2, high: 3 })[normalized] || 0;
    }

    function renderFeatureVisuals(instance, matches) {
        const { feature, visuals } = instance;
        if (!visuals) return;
        visuals.replaceChildren();
        const records = instance.records;
        if (feature === "risk-decision-log") {
            const risks = records.filter(record => safe(record.fields?.entry_type).toLowerCase() === "risk");
            const decisions = records.filter(record => safe(record.fields?.entry_type).toLowerCase() === "decision");
            const highRisks = risks.filter(record => riskRank(record.fields?.likelihood, "likelihood") * riskRank(record.fields?.impact, "impact") >= 6).length;
            const monitoring = risks.filter(record => safe(record.fields?.status).toLowerCase() === "monitoring").length;
            const metrics = el("div", "rt-visual-metric-grid");
            metrics.append(
                visualMetric("Tracked risks", risks.length, "Risks registered for this project", "⚑"),
                visualMetric("High exposure", highRisks, "High-scoring likelihood × impact", "◈"),
                visualMetric("Being monitored", monitoring, "Risks with monitoring status", "◷"),
                visualMetric("Team decisions", decisions.length, "Documented research decisions", "✓")
            );
            visuals.appendChild(metrics);

            const grid = el("div", "rt-risk-visual-grid");
            const heatPanel = el("section", "rt-visual-panel rt-risk-heat-panel");
            heatPanel.append(el("span", "rt-visual-kicker", "RISK MAP"), el("h3", "", "Likelihood × impact"), el("p", "rt-visual-description", "Select a cell to focus the record list on risks at that exposure level."));
            const heatmap = el("div", "rt-risk-heatmap");
            heatmap.appendChild(el("span", "rt-risk-axis-label", "Impact ↓ / Likelihood →"));
            ["Low", "Medium", "High"].forEach(label => heatmap.appendChild(el("span", "rt-risk-column-label", label)));
            ["Critical", "High", "Medium", "Low"].forEach(impact => {
                heatmap.appendChild(el("span", "rt-risk-row-label", impact));
                ["Low", "Medium", "High"].forEach(likelihood => {
                    const cellRisks = risks.filter(record => safe(record.fields?.impact).toLowerCase() === impact.toLowerCase() && safe(record.fields?.likelihood).toLowerCase() === likelihood.toLowerCase());
                    const score = riskRank(impact, "impact") * riskRank(likelihood, "likelihood");
                    const severity = score >= 8 ? "is-high" : score >= 4 ? "is-medium" : "is-low";
                    const cell = el("button", `rt-risk-cell ${severity}`, String(cellRisks.length));
                    cell.type = "button";
                    cell.title = `${impact} impact, ${likelihood} likelihood: ${cellRisks.length} risk(s)`;
                    cell.setAttribute("aria-label", cell.title);
                    if (instance.visualFilter?.likelihood === likelihood && instance.visualFilter?.impact === impact) cell.classList.add("is-selected");
                    cell.addEventListener("click", () => {
                        const same = instance.visualFilter?.likelihood === likelihood && instance.visualFilter?.impact === impact;
                        instance.visualFilter = same ? null : { likelihood, impact };
                        instance.renderRecords?.();
                    });
                    heatmap.appendChild(cell);
                });
            });
            heatPanel.appendChild(heatmap);
            const legend = el("div", "rt-risk-legend");
            legend.append(el("span", "is-low", "Low"), el("span", "is-medium", "Moderate"), el("span", "is-high", "High"));
            heatPanel.appendChild(legend);
            if (instance.visualFilter) {
                const clearFilter = el("button", "rt-visual-filter is-active", "Clear heatmap filter ×");
                clearFilter.type = "button";
                clearFilter.addEventListener("click", () => { instance.visualFilter = null; instance.renderRecords?.(); });
                heatPanel.appendChild(clearFilter);
            }

            const decisionPanel = el("section", "rt-visual-panel rt-decision-panel");
            decisionPanel.append(el("span", "rt-visual-kicker", "DECISION JOURNAL"), el("h3", "", "Recent team decisions"));
            const recentDecisions = decisions.slice().sort((a, b) => Number(b.updated_at || b.created_at || 0) - Number(a.updated_at || a.created_at || 0)).slice(0, 4);
            if (!recentDecisions.length) decisionPanel.appendChild(el("p", "rt-visual-empty", "Documented decisions will appear here as a visual timeline."));
            recentDecisions.forEach(record => {
                const item = el("article", "rt-decision-timeline-item");
                item.append(el("span", "rt-timeline-dot"), el("strong", "", record.title || "Research decision"), el("p", "", record.fields?.decision_rationale || record.fields?.description || "No rationale recorded."));
                decisionPanel.appendChild(item);
            });
            grid.append(heatPanel, decisionPanel);
            visuals.appendChild(grid);
            return;
        }

        if (feature === "dataset-registry") {
            const counts = { Public: 0, Internal: 0, Confidential: 0, Sensitive: 0 };
            records.forEach(record => {
                const key = Object.keys(counts).find(item => item.toLowerCase() === safe(record.fields?.sensitivity).toLowerCase());
                if (key) counts[key] += 1;
            });
            const versionCount = new Set(records.map(record => safe(record.fields?.version).trim()).filter(Boolean)).size;
            const privateCount = counts.Confidential + counts.Sensitive;
            const metrics = el("div", "rt-visual-metric-grid");
            metrics.append(
                visualMetric("Registered datasets", records.length, "Project data sources catalogued", "▤"),
                visualMetric("Versions recorded", versionCount, "Distinct release/version labels", "◷"),
                visualMetric("Restricted datasets", privateCount, "Confidential or sensitive", "◈")
            );
            visuals.appendChild(metrics);
            const panel = el("section", "rt-visual-panel rt-dataset-overview");
            panel.append(el("span", "rt-visual-kicker", "DATA LANDSCAPE"), el("h3", "", "Dataset sensitivity overview"));
            const total = Math.max(records.length, 1);
            const stack = el("div", "rt-sensitivity-stack");
            const sensitivitySVG = document.createElementNS("http://www.w3.org/2000/svg", "svg");
            sensitivitySVG.setAttribute("viewBox", "0 0 300 16");
            sensitivitySVG.setAttribute("preserveAspectRatio", "none");
            let sensitivityX = 0;
            Object.entries(counts).forEach(([label, number]) => {
                if (!number) return;
                const segmentWidth = number / total * 300;
                const segment = document.createElementNS("http://www.w3.org/2000/svg", "rect");
                segment.setAttribute("x", String(sensitivityX)); segment.setAttribute("y", "0");
                segment.setAttribute("width", String(segmentWidth)); segment.setAttribute("height", "16");
                segment.setAttribute("class", `sensitivity-${label.toLowerCase()}`);
                segment.setAttribute("aria-label", `${label}: ${number}`);
                sensitivitySVG.appendChild(segment);
                sensitivityX += segmentWidth;
            });
            stack.appendChild(sensitivitySVG);
            panel.appendChild(stack);
            const legend = el("div", "rt-sensitivity-legend");
            Object.entries(counts).forEach(([label, number]) => {
                const item = el("span", "rt-sensitivity-item");
                item.append(el("i", `sensitivity-dot sensitivity-${label.toLowerCase()}`), `${label} · ${number}`);
                legend.appendChild(item);
            });
            panel.appendChild(legend);
            panel.appendChild(el("p", "rt-visual-description", "Use the dataset cards below to inspect the source, version, licence and handling notes. Uploads and access permissions remain managed in the Files workspace."));
            visuals.appendChild(panel);
            return;
        }

        if (feature === "authorship-agreement") {
            const statusCounts = { Agreed: 0, Proposed: 0, "Needs discussion": 0, Disputed: 0, "Not discussed": 0 };
            records.forEach(record => {
                const key = Object.keys(statusCounts).find(item => item.toLowerCase() === safe(record.fields?.agreement_status).toLowerCase());
                if (key) statusCounts[key] += 1;
            });
            const agreed = statusCounts.Agreed;
            const pending = records.length - agreed;
            const metrics = el("div", "rt-visual-metric-grid");
            metrics.append(
                visualMetric("Listed authors", records.length, "Team members in the proposed author list", "♙"),
                visualMetric("Agreed", agreed, "Members marked as agreed", "✓"),
                visualMetric("Needs alignment", pending, "Proposed, pending or disputed", "↔")
            );
            visuals.appendChild(metrics);
            const filters = el("div", "rt-visual-filter-row");
            const filterOptions = ["All", ...Object.keys(statusCounts)];
            filterOptions.forEach(status => {
                const button = el("button", "rt-visual-filter", `${status} · ${status === "All" ? records.length : statusCounts[status]}`);
                button.type = "button";
                if ((status === "All" && !instance.visualFilter) || (instance.visualFilter === status)) button.classList.add("is-active");
                button.addEventListener("click", () => { instance.visualFilter = status === "All" ? null : status; instance.renderRecords?.(); });
                filters.appendChild(button);
            });
            visuals.appendChild(filters);
            const panel = el("section", "rt-visual-panel rt-authorship-panel");
            panel.append(el("span", "rt-visual-kicker", "AUTHOR ORDER PREVIEW"), el("h3", "", "Contribution lineup"), el("p", "rt-visual-description", "Confirmed project members appear automatically. Saved contribution records add proposed order, roles and agreement status."));
            const ordered = records.slice().sort((a, b) => (Number(a.fields?.proposed_order) || 9999) - (Number(b.fields?.proposed_order) || 9999));
            const savedMemberIDs = new Set(ordered.map(record => safe(record.fields?.member_id)));
            const lineup = el("div", "rt-author-lineup");
            ordered.forEach(record => {
                const memberID = safe(record.fields?.member_id);
                const member = instance.context.members.find(item => safe(item.id ?? item.user_id) === memberID);
                const name = member?.name || member?.full_name || `Member #${memberID || "?"}`;
                const card = el("article", "rt-author-card");
                const number = Number(record.fields?.proposed_order) || "—";
                const status = record.fields?.agreement_status || "Not discussed";
                card.append(el("span", "rt-author-order", String(number)), el("strong", "", name), el("span", `rt-author-status status-${safe(status).toLowerCase().replace(/\s+/g, "-")}`, status));
                const roles = safe(record.fields?.contribution_roles).split(/[,;\n]+/).map(role => role.trim()).filter(Boolean).slice(0, 5);
                const roleWrap = el("div", "rt-author-roles");
                roles.forEach(role => roleWrap.appendChild(el("span", "rt-role-chip", role)));
                if (roles.length) card.appendChild(roleWrap);
                lineup.appendChild(card);
            });
            instance.context.members.filter(member => !savedMemberIDs.has(safe(member.id ?? member.user_id))).forEach(member => {
                const card = el("article", "rt-author-card is-unrecorded");
                card.append(el("span", "rt-author-order", "—"), el("strong", "", member.name || member.full_name || "Team member"), el("span", "rt-author-status status-not-recorded", "Contribution not recorded"));
                card.appendChild(el("div", "rt-author-roles", "Add contribution details when the team agrees on authorship."));
                lineup.appendChild(card);
            });
            if (!lineup.children.length) lineup.appendChild(el("p", "rt-visual-empty", "Confirmed team members will appear here when the project team is available."));
            panel.appendChild(lineup);
            visuals.appendChild(panel);
        }
    }

    function setStatus(feature, message, isError = false) {
        const status = document.getElementById(`${feature}-status`);
        if (status) {
            status.textContent = message;
            status.classList.toggle("is-error", isError);
            status.classList.toggle("is-success", !isError && Boolean(message));
        }
    }

    function loadIntoForm(record) {
        const instance = instances.get(record.feature);
        if (!instance) return;
        instance.currentID = record.id;
        instance.form.querySelectorAll("[name]").forEach(control => {
            const value = record.fields?.[control.name] ?? "";
            if (control.type === "checkbox") control.checked = value === "true";
            else control.value = value;
        });
        if (record.feature === "risk-decision-log" && instance.controls.get("entry_type")) {
            instance.controls.get("entry_type").dispatchEvent(new Event("change"));
        }
        instance.saveButton.textContent = ["dataset-registry", "research-budget"].includes(record.feature) ? "Update & Resubmit for Review" : "Update Record";
        instance.cancelButton.hidden = false;
        const panel = instance.form.closest(".rt-form-card");
        if (panel) panel.hidden = false;
        if (instance.formDialog && !instance.formDialog.open) instance.formDialog.showModal();
        setStatus(record.feature, "Editing saved record.");
    }

    async function downloadExport(planID, feature) {
        try {
            const response = await fetch(`/api/research-tools/export?plan_id=${encodeURIComponent(planID)}`, { credentials: "same-origin", cache: "no-store" });
            if (response.status === 401) { window.location.replace("/login/student"); return; }
            if (!response.ok) {
                let result = {};
                try { result = await response.json(); } catch {}
                throw new Error(result.error || "Could not create the project export.");
            }
            const blob = await response.blob();
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = `researchbridge-project-export-${planID}.zip`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);
            setStatus(feature, "ZIP metadata bundle created. Review its manifest for items not included.");
        } catch (error) { setStatus(feature, error.message, true); }
    }

    async function mountFeature(feature, root) {
        if (instances.has(feature)) return;
        const definition = definitions[feature];
        const header = el("div", "rt-intro");
        header.append(el("p", "rt-eyebrow", "PROJECT RESEARCH TOOL"), el("p", "rt-description", definition.intro));
        if (["dataset-registry", "research-budget"].includes(feature)) {
            header.appendChild(el("p", "rt-approval-guidance", feature === "dataset-registry"
                ? "Teacher approval is required. Complete the form and select Submit for Review; the dataset will remain pending until your assigned supervisor decides."
                : "Teacher approval is required before this budget is counted as approved. Complete the form and select Submit for Review."));
        }
        root.appendChild(header);
        const projectRow = el("div", "rt-project-row");
        const projectLabel = el("label", "", "Research Project");
        const projectSelect = document.createElement("select");
        projectSelect.className = "rt-project-select";
        projectSelect.setAttribute("aria-label", "Select research project");
        const projectPlaceholder = document.createElement("option");
        projectPlaceholder.value = ""; projectPlaceholder.textContent = "Choose a project";
        projectSelect.appendChild(projectPlaceholder);
        projects.forEach(project => {
            const option = document.createElement("option");
            option.value = String(project.id);
            option.textContent = project.title;
            projectSelect.appendChild(option);
        });
        const autoLoadVisualProject = ["risk-decision-log", "dataset-registry", "team-workload", "authorship-agreement", "research-budget"].includes(feature);
        if (projects.length && autoLoadVisualProject) projectSelect.value = String(projects[0].id);
        projectLabel.appendChild(projectSelect);
        projectRow.append(projectLabel, el("span", "rt-project-hint", "Records are saved to the selected project and shared with people who can access that project."));
        root.appendChild(projectRow);

        // Workload is an automatic dashboard derived from existing tasks; it never asks
        // students to re-enter assignments, hours or progress already stored elsewhere.
        if (feature === "team-workload") {
            const dashboard = el("section", "rt-workload-dashboard");
            const summary = el("div", "rt-workload-summary");
            const memberGrid = el("div", "rt-workload-member-grid");
            dashboard.append(summary, memberGrid);
            root.appendChild(dashboard);

            async function renderWorkload() {
                summary.replaceChildren();
                memberGrid.replaceChildren();
                if (!projectSelect.value) {
                    summary.appendChild(el("p", "rt-empty", "Choose a project to view the team's live workload."));
                    return;
                }
                const ctx = await loadContext(projectSelect.value, true);
                const tasks = Array.isArray(ctx.tasks) ? ctx.tasks : [];
                const members = Array.isArray(ctx.members) ? ctx.members : [];
                const doneStates = new Set(["completed", "complete", "closed", "approved", "done"]);
                const total = tasks.length;
                const completed = tasks.filter(t => doneStates.has(safe(t.status).toLowerCase())).length;
                const open = total - completed;
                const metric = (label, value, hint) => {
                    const card = el("article", "rt-workload-metric");
                    card.append(el("span", "rt-workload-metric-label", label), el("strong", "rt-workload-metric-value", String(value)), el("small", "", hint));
                    return card;
                };
                const completion = total ? Math.round(completed / total * 100) : 0;
                summary.append(
                    metric("Total tasks & milestones", total, "Read from the existing project workspace"),
                    metric("Completed", completed, `${completion}% of recorded work`, "✓"),
                    metric("Still open", open, "Pending, in progress or awaiting review")
                );
                const distribution = el("section", "rt-workload-distribution");
                distribution.append(el("div", "rt-workload-distribution-head", "Team task distribution"), el("p", "rt-workload-distribution-copy", `${completed} completed · ${open} still active`));
                const statusBar = el("div", "rt-workload-status-bar");
                if (total) {
                    const statusSVG = document.createElementNS("http://www.w3.org/2000/svg", "svg");
                    statusSVG.setAttribute("viewBox", "0 0 300 14");
                    statusSVG.setAttribute("preserveAspectRatio", "none");
                    const doneSegment = document.createElementNS("http://www.w3.org/2000/svg", "rect");
                    doneSegment.setAttribute("x", "0"); doneSegment.setAttribute("y", "0"); doneSegment.setAttribute("width", String(completed / total * 300)); doneSegment.setAttribute("height", "14"); doneSegment.setAttribute("class", "is-done");
                    doneSegment.setAttribute("aria-label", `${completed} completed`);
                    const openSegment = document.createElementNS("http://www.w3.org/2000/svg", "rect");
                    openSegment.setAttribute("x", String(completed / total * 300)); openSegment.setAttribute("y", "0"); openSegment.setAttribute("width", String(open / total * 300)); openSegment.setAttribute("height", "14"); openSegment.setAttribute("class", "is-open");
                    openSegment.setAttribute("aria-label", `${open} remaining`);
                    statusSVG.append(doneSegment, openSegment);
                    statusBar.appendChild(statusSVG);
                }
                distribution.appendChild(statusBar);
                dashboard.insertBefore(distribution, memberGrid);
                if (!members.length) {
                    memberGrid.appendChild(el("p", "rt-empty", "No confirmed team members were found for this project."));
                    return;
                }
                members.forEach(member => {
                    const memberID = safe(member.id ?? member.user_id);
                    const assigned = tasks.filter(task => safe(task.assignee_id ?? task.assigned_to ?? task.owner_id) === memberID);
                    const finished = assigned.filter(task => doneStates.has(safe(task.status).toLowerCase())).length;
                    const pending = assigned.length - finished;
                    const percent = assigned.length ? Math.round(finished / assigned.length * 100) : 0;
                    const card = el("article", "rt-workload-member");
                    const head = el("div", "rt-workload-member-head");
                    head.append(el("h3", "", member.name || member.full_name || "Team member"), el("span", "rt-workload-percent", `${percent}%`));
                    const ring = workloadRing(percent);
                    const track = el("div", "rt-workload-track");
                    track.appendChild(visualProgress(finished, assigned.length, "rt-workload-native-progress", `${finished} of ${assigned.length} tasks completed`));
                    card.append(head, ring, track, el("p", "", `${assigned.length} assigned · ${finished} completed · ${pending} remaining`));
                    const titles = assigned.slice(0, 5).map(task => `${task.title} (${task.status || "Open"})`);
                    if (titles.length) card.appendChild(el("small", "rt-workload-task-list", titles.join(" · ")));
                    else card.appendChild(el("small", "rt-workload-task-list", "No assigned tasks found in the current workspace data."));
                    memberGrid.appendChild(card);
                });
                if (!tasks.length) memberGrid.appendChild(el("p", "rt-empty", "No tasks or milestones have been created yet. Add them in the Milestones workspace; workload updates automatically here."));
            }
            projectSelect.addEventListener("change", renderWorkload);
            renderWorkload().catch(error => summary.appendChild(el("p", "rt-caution", error.message)));
            return;
        }

        const visuals = el("div", "rt-feature-visuals");
        root.appendChild(visuals);
        const addButton = el("button", "rt-primary rt-add-record", feature === "dataset-registry" ? "＋ Register Dataset — Submit for Review" : feature === "research-budget" ? "＋ New Budget Request — Submit for Review" : "＋ Add item — Submit for Review");
        addButton.type = "button";
        const formDialog = el("dialog", "rt-dialog");
        const formCard = el("section", "rt-form-card");
        formCard.hidden = false;
        addButton.addEventListener("click", () => {
            form.reset();
            instance.currentID = 0;
            if (feature === "authorship-agreement") {
                const orderControl = controls.get("proposed_order");
                const statusControl = controls.get("agreement_status");
                if (orderControl) orderControl.value = String(Math.max(0, ...instance.records.map(item => Number(item.fields?.proposed_order) || 0)) + 1);
                if (statusControl) statusControl.value = "Proposed";
            }
            if (feature === "risk-decision-log" && controls.get("entry_type")) {
                controls.get("entry_type").value = "Risk";
                controls.get("entry_type").dispatchEvent(new Event("change"));
            }
            saveButton.textContent = requiresSupervisorApproval ? "Submit for Review" : "Save Record";
            cancelButton.hidden = true;
            formCard.hidden = false;
            setStatus(feature, "");
            if (!formDialog.open) formDialog.showModal();
        });
        root.append(addButton, formDialog);
        const dialogHeading = el("div", "rt-dialog-heading");
        dialogHeading.append(el("div", "rt-dialog-title", feature === "risk-decision-log" ? "Add risk or decision" : feature === "dataset-registry" ? "Register a dataset" : "Update authorship details"));
        const dialogClose = el("button", "rt-dialog-close", "×");
        dialogClose.type = "button";
        dialogClose.setAttribute("aria-label", "Close form");
        dialogHeading.appendChild(dialogClose);
        formDialog.appendChild(dialogHeading);
        formCard.append(el("h3", "", "Add a new record — submit for teacher review"));
        const form = document.createElement("form");
        form.className = "rt-form";
        const grid = el("div", "rt-fields-grid");
        const controls = new Map();
        const ctx = { members: [], tasks: [], papers: [], gaps: [], questions: [] };
        definition.fields.forEach(field => {
            const control = makeField(field, ctx);
            controls.set(field.key, control.control);
            grid.appendChild(control.wrapper);
        });
        form.appendChild(grid);
        if (feature === "risk-decision-log") {
            const entryType = controls.get("entry_type");
            const riskControls = ["likelihood", "impact", "mitigation"].map(key => controls.get(key)).filter(Boolean);
            const rationaleControl = controls.get("decision_rationale");
            const updateRiskFields = () => {
                const isRisk = entryType.value === "Risk";
                riskControls.forEach(control => {
                    const wrapper = control.closest(".rt-field");
                    if (wrapper) wrapper.hidden = !isRisk;
                    if (control.name === "likelihood" || control.name === "impact") control.required = isRisk;
                });
                if (rationaleControl) {
                    const wrapper = rationaleControl.closest(".rt-field");
                    if (wrapper) wrapper.hidden = isRisk;
                    rationaleControl.required = !isRisk && entryType.value === "Decision";
                }
            };
            entryType.addEventListener("change", updateRiskFields);
            updateRiskFields();
        }
        const actions = el("div", "rt-form-actions");
        const requiresSupervisorApproval = feature !== "team-workload";
        const saveButton = el("button", "rt-primary", requiresSupervisorApproval ? "Submit for Review" : "Save Record");
        saveButton.type = "submit";
        if (requiresSupervisorApproval) saveButton.setAttribute("aria-label", "Submit this record to the assigned teacher for approval");
        const cancelButton = el("button", "rt-secondary", "Cancel Edit");
        cancelButton.type = "button";
        cancelButton.hidden = true;
        actions.append(saveButton, cancelButton);
        form.appendChild(actions);
        formCard.appendChild(form);
        formDialog.appendChild(formCard);
        const listHeader = el("div", "rt-list-header");
        listHeader.append(el("h3", "", "Saved Records"));
        const search = document.createElement("input");
        search.type = "search"; search.placeholder = "Search this project's records..."; search.className = "rt-search";
        search.setAttribute("aria-label", "Search saved records");
        listHeader.appendChild(search);
        root.appendChild(listHeader);
        const empty = el("p", "rt-empty", "Choose a project to view or add records.");
        const list = el("div", "rt-record-grid");
        root.append(empty, list);

        const instance = { feature, root, form, formDialog, visuals, projectSelect, controls, saveButton, cancelButton, search, empty, list, currentID: 0, records: [], context: ctx, visualFilter: null };
        instances.set(feature, instance);

        async function loadRecords() {
            const projectID = projectSelect.value;
            list.replaceChildren();
            if (!projectID) {
                empty.hidden = false; empty.textContent = "Choose a project to view or add records.";
                return;
            }
            try {
                const data = await api(`/api/research-tools/${feature}?project_id=${encodeURIComponent(projectID)}`);
                instance.records = Array.isArray(data) ? data : [];
                renderRecords();
            } catch (error) {
                empty.hidden = false; empty.textContent = error.message;
            }
        }

        function renderRecords() {
            const needle = search.value.trim().toLowerCase();
            let matches = instance.records.filter(record => JSON.stringify(record).toLowerCase().includes(needle));
            if (instance.visualFilter && feature === "risk-decision-log") {
                matches = matches.filter(record => safe(record.fields?.entry_type).toLowerCase() === "risk" &&
                    safe(record.fields?.likelihood).toLowerCase() === instance.visualFilter.likelihood.toLowerCase() &&
                    safe(record.fields?.impact).toLowerCase() === instance.visualFilter.impact.toLowerCase());
            }
            if (instance.visualFilter && feature === "authorship-agreement") {
                matches = matches.filter(record => safe(record.fields?.agreement_status).toLowerCase() === instance.visualFilter.toLowerCase());
            }
            list.replaceChildren();
            renderFeatureVisuals(instance, matches);
            empty.hidden = matches.length > 0;
            empty.textContent = instance.visualFilter ? "No records match this visual filter." : instance.records.length ? "No records match your search." : "No records saved for this project yet.";
            if (feature === "research-budget" && projectSelect.value) {
                const budgetRecords = instance.records.filter(record => String(record.project_id) === String(projectSelect.value));
                const estimatedTotals = new Map();
                const actualTotals = new Map();
                budgetRecords.forEach(record => {
                    const currency = record.fields?.currency || "Other";
                    const estimated = Number(record.fields?.estimated_cost || 0);
                    if (record.fields?.approval_status === "Approved" && Number.isFinite(estimated)) estimatedTotals.set(currency, (estimatedTotals.get(currency) || 0) + estimated);
                    if (record.fields?.approval_status === "Approved" && record.fields?.actual_cost !== undefined && record.fields.actual_cost !== "") {
                        const actual = Number(record.fields.actual_cost);
                        if (Number.isFinite(actual)) actualTotals.set(currency, (actualTotals.get(currency) || 0) + actual);
                    }
                });
                const formatTotals = totals => Array.from(totals.entries()).map(([currency, total]) => `${currency} ${total.toLocaleString(undefined, { maximumFractionDigits: 2 })}`).join(" · ") || "Not recorded";
                const pendingCount = budgetRecords.filter(record => record.fields?.approval_status === "Pending").length;
                const approvedCount = budgetRecords.filter(record => record.fields?.approval_status === "Approved").length;
                const rejectedCount = budgetRecords.filter(record => record.fields?.approval_status === "Rejected").length;
                const summary = el("p", "rt-budget-summary", `Approved budget total: ${formatTotals(estimatedTotals)} · Approved actual spending: ${formatTotals(actualTotals)} · ${pendingCount} pending request(s) · ${approvedCount} accepted · ${rejectedCount} rejected`);
                list.appendChild(summary);
            }
            matches.forEach(record => list.appendChild(createRecordCard(feature, record, instance.context, loadRecords)));
        }

        instance.renderRecords = renderRecords;

        function resetForm() {
            form.reset();
            instance.currentID = 0;
            if (feature === "authorship-agreement") {
                const orderControl = controls.get("proposed_order");
                const statusControl = controls.get("agreement_status");
                if (orderControl) orderControl.value = String(Math.max(0, ...instance.records.map(item => Number(item.fields?.proposed_order) || 0)) + 1);
                if (statusControl) statusControl.value = "Proposed";
            }
            if (feature === "risk-decision-log" && controls.get("entry_type")) {
                controls.get("entry_type").value = "Risk";
                controls.get("entry_type").dispatchEvent(new Event("change"));
            }
            saveButton.textContent = requiresSupervisorApproval ? "Submit for Review" : "Save Record";
            cancelButton.hidden = true;
        }

        async function loadProjectContext(force = false) {
            const projectID = projectSelect.value;
            if (!projectID) return;
            try {
                const fresh = await loadContext(projectID, force);
                instance.context = fresh;
                for (const field of definition.fields) {
                    if (!["paper", "member", "task", "gap", "question"].includes(field.type)) continue;
                    const old = controls.get(field.key);
                    let previousValue = old.value;
                    const replacement = document.createElement("select");
                    replacement.id = old.id;
                    replacement.name = old.name;
                    replacement.required = old.required;
                    replacement.className = old.className;
                    makeSelectOptions(replacement, field, fresh);
                    replacement.value = previousValue;
                    old.replaceWith(replacement);
                    controls.set(field.key, replacement);
                }
            } catch (error) { setStatus(feature, error.message, true); }
        }

        form.addEventListener("submit", async event => {
            event.preventDefault();
            if (!projectSelect.value) { setStatus(feature, "Choose a research project first.", true); return; }
            const fields = {};
            controls.forEach((control, key) => {
                fields[key] = control.type === "checkbox" ? String(control.checked) : control.value.trim();
            });
            if (feature === "task-dependencies" && fields.task_id === fields.depends_on_id) {
                setStatus(feature, "A task cannot depend on itself. Choose two different tasks.", true); return;
            }
            const payload = { id: instance.currentID, project_id: Number(projectSelect.value), fields };
            saveButton.disabled = true;
            setStatus(feature, requiresSupervisorApproval
                ? (instance.currentID ? "Updating and resubmitting for teacher review..." : "Submitting to your assigned teacher for review...")
                : (instance.currentID ? "Updating record..." : "Saving record..."));
            try {
                await api(`/api/research-tools/${feature}`, instance.currentID ? "PUT" : "POST", payload);
                resetForm();
                if (formDialog.open) formDialog.close();
                await loadRecords();
                setStatus(feature, requiresSupervisorApproval
                    ? "Submitted successfully. Your assigned teacher has been notified. Check the Supervisor feedback section on this record for comments and decisions."
                    : "Record saved successfully.");
            } catch (error) { setStatus(feature, error.message, true); }
            finally { saveButton.disabled = false; }
        });
        cancelButton.addEventListener("click", () => { resetForm(); if (formDialog.open) formDialog.close(); setStatus(feature, "Edit cancelled."); });
        dialogClose.addEventListener("click", () => { resetForm(); if (formDialog.open) formDialog.close(); });
        formDialog.addEventListener("click", event => { if (event.target === formDialog) { resetForm(); formDialog.close(); } });
        projectSelect.addEventListener("change", async () => {
            resetForm();
            if (formDialog.open) formDialog.close();
            instance.visualFilter = null;
            if (projectSelect.value) await loadProjectContext();
            await loadRecords();
            setStatus(feature, "");
        });
        search.addEventListener("input", renderRecords);
        instance.refresh = loadRecords;
        instance.refreshContext = loadProjectContext;

        if (!projects.length) {
            projectSelect.disabled = true;
            empty.textContent = "No accessible research project found. Create or join a project first.";
        } else if (["risk-decision-log", "dataset-registry", "authorship-agreement"].includes(feature)) {
            await loadProjectContext();
            await loadRecords();
        }
    }

    async function loadActiveFeature() {
        const feature = location.hash.slice(1);
        const root = document.querySelector(`[data-feature-root="${feature}"]`);
        const instance = instances.get(feature);
        if (!root || !instance || !instance.projectSelect.value) return;
        await instance.refreshContext(true);
        await instance.refresh();
    }

    document.addEventListener("DOMContentLoaded", async () => {
        try {
            await loadProjects();
            for (const [feature, definition] of Object.entries(definitions)) {
                const root = document.querySelector(`[data-feature-root="${feature}"]`);
                if (root) await mountFeature(feature, root);
            }
            window.addEventListener("hashchange", loadActiveFeature);
            await loadActiveFeature();
        } catch (error) {
            console.error("Research tools could not be initialized:", error);
            document.querySelectorAll("[data-feature-root]").forEach(root => {
                root.textContent = "Research tools could not load. Refresh the page and try again.";
            });
        }
    });
})();
