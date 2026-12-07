"use strict";
/*
 * Teacher Dashboard · Milestones & Meetings
 * Renders into the existing #research-content area and talks only to the Go API:
 *   GET  /api/milestones, /api/meetings            (scoped to assigned projects)
 *   POST /api/milestones[/{id}/update|submit|review]
 *   POST /api/meetings[/{id}/respond|notes|items], /api/meeting-items/{id}
 * Nothing is stored in the browser; every change is saved by the backend.
 */
(function () {
  const STAGES = ["Research Proposal", "Literature Review", "Methodology", "Implementation", "Results & Analysis", "Final Report"];
  const POLL_MS = 30000;
  const W = { kind: "", project: 0, data: null, sel: 0, filter: "all", tab: "requests", month: startOfMonth(new Date()), day: "", act: "", members: {}, files: {}, history: {}, version: 0, timer: 0, busy: false };

  const h = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const words = (v) => String(v || "").replaceAll("_", " ");
  const root = () => document.getElementById("research-content");
  const when = (s) => (s ? new Date(s * 1000).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "Not set");
  const day = (s) => (s ? new Date(s * 1000).toLocaleDateString([], { dateStyle: "medium" }) : "No deadline");
  const clock = (s) => new Date(s * 1000).toLocaleTimeString([], { timeStyle: "short" });
  const pct = (n) => Math.max(0, Math.min(100, Number(n) || 0));
  const dayKey = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  function startOfMonth(d) { return new Date(d.getFullYear(), d.getMonth(), 1); }
  const nowSec = () => Math.floor(Date.now() / 1000);
  const toEpoch = (value) => { const t = new Date(value).getTime(); return Number.isFinite(t) ? Math.floor(t / 1000) : 0; };
  const toLocalInput = (sec) => { const d = new Date(sec * 1000); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

  function say(message, error) {
    const node = document.getElementById("app-status");
    if (!node) return;
    node.textContent = message || "";
    node.classList.toggle("error", !!error);
  }

  async function api(path, body, method) {
    const options = { credentials: "same-origin" };
    if (body !== undefined) {
      options.method = method || "POST";
      options.headers = { "X-Requested-With": "ResearchBridge", "Content-Type": "application/json" };
      options.body = JSON.stringify(body);
    } else if (method) {
      options.method = method;
      options.headers = { "X-Requested-With": "ResearchBridge" };
    }
    const response = await fetch(path, options);
    if (response.status === 401) { location.replace("/login/teacher"); throw new Error("Your session expired. Please log in."); }
    let result;
    try { result = await response.json(); } catch { throw new Error("The server did not return a valid response. Please try again."); }
    if (!response.ok) throw new Error(result.error || "Request failed.");
    return result;
  }

  // ------------------------------------------------------------------ data
  async function load(silent) {
    const version = ++W.version;
    const query = W.project ? "?project_id=" + encodeURIComponent(W.project) : "";
    try {
      const data = await api(W.kind === "milestone" ? "/api/milestones" + query : "/api/meetings" + query);
      if (version !== W.version) return;
      W.data = data;
      const list = items();
      if (W.sel && !list.some((x) => x.id === W.sel)) W.sel = 0;
      render();
    } catch (error) {
      if (version === W.version && !silent) { say(error.message, true); root().innerHTML = '<div class="empty"><span class="empty-icon" aria-hidden="true">!</span><h3>Could not load this workspace</h3><p>' + h(error.message) + '</p><button class="button" data-wm="reload">Try again</button></div>'; }
    }
  }
  const items = () => (W.data ? (W.kind === "milestone" ? W.data.milestones : W.data.meetings) : []);
  const selected = () => items().find((x) => x.id === W.sel) || null;

  async function ensureMembers(pid) {
    if (!pid || W.members[pid]) return;
    try { W.members[pid] = await api("/api/workspace/" + pid + "/members"); } catch { W.members[pid] = []; }
  }
  async function ensureFiles(pid) {
    if (!pid || W.files[pid]) return;
    try {
      const files = await api("/api/workspace/" + pid + "/files");
      W.files[pid] = Object.fromEntries((Array.isArray(files) ? files : []).map((f) => [f.link, f.name]));
    } catch { W.files[pid] = {}; }
  }
  async function ensureHistory(id) {
    if (W.history[id]) return;
    try { W.history[id] = await api("/api/records/" + id + "/history"); } catch { W.history[id] = []; }
  }

  // ------------------------------------------------------------------ shared pieces
  function projectPicker() {
    const projects = (W.data && W.data.projects) || [];
    const options = ['<option value="0">All assigned teams</option>'].concat(projects.map((p) => '<option value="' + p.id + '"' + (W.project === p.id ? " selected" : "") + ">" + h(p.title) + "</option>"));
    return '<label class="field wm-picker">Research team<select data-wm-project aria-label="Filter by research team">' + options.join("") + "</select></label>";
  }
  const stat = (label, value, tone, hint) => '<article class="stat wm-stat ' + (tone || "") + '"><p>' + h(label) + "</p><strong>" + h(value) + "</strong>" + (hint ? '<span class="mini">' + h(hint) + "</span>" : "") + "</article>";
  const bar = (value) => '<progress class="wm-bar" max="100" value="' + pct(value) + '" aria-label="Progress ' + pct(value) + '%"></progress>';
  const empty = (title, text) => '<div class="empty"><span class="empty-icon" aria-hidden="true">♧</span><h3>' + h(title) + "</h3><p>" + h(text) + "</p></div>";
  const pill = (text, tone) => '<span class="wm-pill ' + (tone || "") + '">' + h(text) + "</span>";

  function openDialog(title, body, onReady) {
    closeDialog();
    const dlg = document.createElement("dialog");
    dlg.className = "wm-dialog";
    dlg.id = "wm-dialog";
    dlg.setAttribute("aria-labelledby", "wm-dialog-title");
    dlg.innerHTML = '<div class="dialog-top"><h2 id="wm-dialog-title">' + h(title) + '</h2><button type="button" class="icon-button" data-wm="close-dialog" aria-label="Close dialog">✕</button></div><div class="wm-dialog-body">' + body + "</div>";
    document.body.appendChild(dlg);
    dlg.addEventListener("close", () => dlg.remove());
    dlg.showModal();
    if (onReady) onReady(dlg);
  }
  function closeDialog() { const dlg = document.getElementById("wm-dialog"); if (dlg) { try { dlg.close(); } catch { /* already closed */ } dlg.remove(); } }

  // ------------------------------------------------------------------ milestones
  const WORK = { not_started: ["Not Started", "idle"], in_progress: ["In Progress", "info"], submitted: ["Submitted", "ok"] };
  const REVIEW = { none: ["Awaiting submission", "idle"], pending_review: ["Pending Review", "warn"], revision_requested: ["Revision Requested", "bad"], approved: ["Approved", "ok"] };

  function dueInfo(m) {
    if (!m.due_at) return { text: "No deadline", tone: "idle" };
    if (m.review_status === "approved") return { text: "Done · due " + day(m.due_at), tone: "ok" };
    const diff = m.due_at - nowSec();
    const days = Math.ceil(Math.abs(diff) / 86400);
    if (diff < 0) return { text: days + (days === 1 ? " day" : " days") + " overdue", tone: "bad" };
    if (diff < 86400) return { text: "Due today", tone: "warn" };
    if (days <= 3) return { text: "Due in " + days + " days", tone: "warn" };
    return { text: "Due " + day(m.due_at), tone: "idle" };
  }
  const nodeTone = (m) => (m.review_status === "approved" ? "ok" : m.overdue ? "bad" : m.review_status === "pending_review" ? "warn" : m.review_status === "revision_requested" ? "bad" : m.work_status === "in_progress" ? "info" : "idle");

  function milestoneMatches(m) {
    switch (W.filter) {
      case "pending": return m.review_status === "pending_review";
      case "revision": return m.review_status === "revision_requested";
      case "overdue": return m.overdue;
      case "approved": return m.review_status === "approved";
      default: return true;
    }
  }

  function timelineHTML(list) {
    if (!list.length) return "";
    const groups = new Map();
    list.forEach((m) => { if (!groups.has(m.project_id)) groups.set(m.project_id, { title: m.project_title, rows: [] }); groups.get(m.project_id).rows.push(m); });
    const projects = (W.data.projects || []).filter((p) => !W.project || p.id === W.project);
    return '<section class="panel wm-timeline-panel"><div class="wm-section-head"><div><h2>Milestone timeline</h2><p class="mini">Research stages ordered by deadline. Select a stage to review it.</p></div></div>' +
      projects.map((p) => {
        const rows = (groups.get(p.id) || { rows: [] }).rows;
        const used = new Set(rows.map((m) => (m.stage || m.title).toLowerCase()));
        const suggestions = STAGES.filter((s) => !used.has(s.toLowerCase()));
        const track = rows.length ? '<ol class="wm-track">' + rows.map((m) => {
          const due = dueInfo(m);
          return '<li class="wm-node ' + nodeTone(m) + (W.sel === m.id ? " selected" : "") + '"><button type="button" data-wm="select" data-id="' + m.id + '" aria-label="' + h(m.title) + ", " + h(REVIEW[m.review_status][0]) + '"><span class="wm-dot"></span><strong>' + h(m.title) + '</strong><span class="mini">' + h(m.stage === "Custom Stage" ? (m.custom_stage_name || "Custom stage") : (m.stage && m.stage !== m.title ? m.stage + " · " : "")) + h(due.text) + "</span>" + bar(m.progress) + "</button></li>";
        }).join("") + "</ol>" : '<p class="mini wm-none">No milestones for this team yet.</p>';
        const chips = suggestions.length ? '<div class="wm-suggest"><span class="mini">Add a research stage:</span>' + suggestions.map((s) => '<button type="button" class="wm-chip" data-wm="new-milestone" data-project="' + p.id + '" data-stage="' + h(s) + '">＋ ' + h(s) + "</button>").join("") + '<button type="button" class="wm-chip custom" data-wm="new-milestone" data-project="' + p.id + '">＋ Custom milestone</button></div>' : '<div class="wm-suggest"><button type="button" class="wm-chip custom" data-wm="new-milestone" data-project="' + p.id + '">＋ Custom milestone</button></div>';
        return '<div class="wm-project-block"><h3>' + h(p.title) + "</h3>" + track + chips + "</div>";
      }).join("") + "</section>";
  }

  function milestoneRow(m) {
    const due = dueInfo(m);
    const work = WORK[m.work_status] || WORK.not_started;
    const review = REVIEW[m.review_status] || REVIEW.none;
    return '<article class="wm-row ' + (W.sel === m.id ? "selected" : "") + '" tabindex="0" role="button" data-wm="select" data-id="' + m.id + '" aria-pressed="' + (W.sel === m.id) + '"><div class="wm-row-top"><div><h3>' + h(m.title) + '</h3><p class="mini">' + h(m.project_title) + (m.stage ? " · " + h(m.stage === "Custom Stage" ? (m.custom_stage_name || "Custom stage") : m.stage) : "") + '</p></div><div class="wm-badges">' + (m.overdue ? pill("Overdue", "bad") : "") + pill(review[0], review[1]) + "</div></div>" +
      '<div class="wm-row-meta"><span class="wm-label">Student work</span>' + pill(work[0], work[1]) + '<span class="wm-label">Deadline</span>' + pill(due.text, due.tone) + "</div>" +
      '<div class="wm-progress"><span class="mini">Progress</span>' + bar(m.progress) + "<strong>" + pct(m.progress) + "%</strong></div></article>";
  }

  function evidenceHTML(m, links) {
    if (!links || !links.length) return '<p class="mini">No files or links attached.</p>';
    const names = W.files[m.project_id] || {};
    return '<ul class="wm-evidence">' + links.map((link) => {
      const internal = link.startsWith("/api/files/");
      let label = names[link] || (internal ? "Project file" : link);
      if (!internal) { try { label = new URL(link).hostname; } catch { /* keep link */ } }
      return '<li><a href="' + h(link) + '" ' + (internal ? "" : 'target="_blank" rel="noopener noreferrer"') + ">" + (internal ? "📎 " : "🔗 ") + h(label) + "</a></li>";
    }).join("") + "</ul>";
  }

  function reviewPanel(m) {
    if (!m) return '<aside class="panel wm-panel wm-placeholder"><h2>Submission review</h2>' + empty("Select a milestone", "Choose a stage from the timeline or list to inspect its submission and decide.") + "</aside>";
    const members = (W.members[m.project_id] || []).map((x) => h(x.name) + (x.owner ? " (owner)" : "")).join(", ") || "Loading team…";
    const review = REVIEW[m.review_status] || REVIEW.none;
    const due = dueInfo(m);
    const subs = m.submissions || [];
    const latest = subs[subs.length - 1];
    const memberRows = (m.member_progress || []).map((person) => {
      const work = WORK[person.work_status] || WORK.not_started;
      const state = REVIEW[person.review_status] || REVIEW.none;
      return '<li class="wm-member-progress"><div><strong>' + h(person.student_name) + '</strong><span class="mini">' + h(work[0]) + ' · ' + h(state[0]) + '</span></div><div class="wm-progress"><span class="mini">Individual progress</span>' + bar(person.progress) + '<strong>' + pct(person.progress) + '%</strong></div>' + (person.review_reason ? '<p class="wm-reason">' + h(person.review_reason) + '</p>' : '') + '</li>';
    }).join("") || '<li class="mini">No team member progress has been recorded yet.</li>';
    const history = subs.length ? '<ol class="wm-history">' + subs.slice().reverse().map((sub, i) => {
      const reviewForm = sub.decision === "pending" ? `<form class="wm-decision" data-wm-form="review" data-submission-id="${sub.id}"><h4>Review ${h(sub.submitted_by)}’s submission</h4><label class="field">Approval comment (optional)<input name="approve_note" maxlength="300" placeholder="e.g. Clear and complete"></label><button class="button" type="submit" name="decision" value="approve">✓ Approve this submission</button><hr><label class="field">Correction reason (required for revisions)<textarea name="reason" maxlength="300" rows="3" placeholder="Say briefly what this student must fix."></textarea></label><button class="button secondary danger" type="submit" name="decision" value="revision">↺ Request revision</button></form>` : "";
      return '<li class="' + (sub.decision === "approved" ? "ok" : sub.decision === "revision_requested" ? "bad" : "warn") + '"><strong>Submission ' + (subs.length - i) + '</strong> · ' + h(when(sub.submitted_at)) + ' · by ' + h(sub.submitted_by) + (sub.note ? '<p>' + h(sub.note) + '</p>' : '') + evidenceHTML(m, sub.evidence) + '<span class="mini">' + (sub.decision === "pending" ? "Awaiting your review" : h(words(sub.decision)) + (sub.reviewed_by ? " by " + h(sub.reviewed_by) : "") + " · " + h(when(sub.reviewed_at))) + '</span>' + (sub.reason ? '<p class="wm-reason">' + h(sub.reason) + '</p>' : '') + reviewForm + '</li>';
    }).join("") + '</ol>' : '<p class="mini">No submissions yet.</p>';
    const editButton = '<button type="button" class="button secondary" data-wm="edit-milestone" data-id="' + m.id + '">Edit milestone details</button>';
    const deadline = '<form class="wm-inline" data-wm-form="deadline"><label class="field">Adjust deadline<input type="date" name="due" value="' + (m.due_at ? toLocalInput(m.due_at).slice(0, 10) : "") + '"></label><button class="button secondary" type="submit">Save deadline</button></form>';
    return '<aside class="panel wm-panel" aria-live="polite"><div class="wm-panel-head"><div><p class="eyebrow">' + h(m.project_title) + '</p><h2>' + h(m.title) + '</h2></div>' + pill(review[0], review[1]) + '</div>' +
      (m.body ? '<p class="wm-desc">' + h(m.body) + '</p>' : '<p class="mini">No description provided.</p>') +
      '<dl class="wm-facts"><div><dt>Team</dt><dd>' + members + '</dd></div><div><dt>Stage</dt><dd>' + h(m.stage === "Custom Stage" ? (m.custom_stage_name || "Custom stage") : (m.stage || "—")) + '</dd></div><div><dt>Deadline</dt><dd>' + h(day(m.due_at)) + ' ' + pill(due.text, due.tone) + '</dd></div><div><dt>Added by</dt><dd>' + h(m.author) + '</dd></div></dl>' +
      '<h3>Individual team progress</h3><ul class="wm-member-progress-list">' + memberRows + '</ul>' +
      (latest ? '<h3>Latest evidence · ' + h(latest.submitted_by) + '</h3>' + evidenceHTML(m, latest.evidence) : '') +
      '<p class="mini">Detailed comments and supervisor guidance are available in <a href="#projects/' + m.project_id + '/feedback">Feedback</a>.</p>' + editButton + deadline + '<h3>Submission &amp; review history</h3>' + history + '</aside>';
  }

  // ------------------------------------------------------------------ actions
  async function run(task, success) {
    if (W.busy) return;
    W.busy = true;
    try {
      const result = await task();
      if (success !== false) say((result && result.message) || success || "Saved.");
      W.act = "";
      closeDialog();
      await load(true);
      if (W.sel && W.history[W.sel]) { delete W.history[W.sel]; }
      render();
      return result;
    } catch (error) {
      say(error.message, true);
    } finally {
      W.busy = false;
    }
  }

  async function onSubmit(event) {
    const form = event.target.closest("[data-wm-form]");
    if (!form || !root() || !(root().contains(form) || form.closest("#wm-dialog"))) return;
    event.preventDefault();
    const kind = form.dataset.wmForm;
    const data = new FormData(form);
    const m = selected();
    if (kind === "review") {
      const decision = (event.submitter && event.submitter.value) || "";
      const reason = String(data.get(decision === "revision" ? "reason" : "approve_note") || "").trim();
      if (decision === "revision" && reason.length < 3) { say("Write a short correction reason (at least 3 characters) before requesting a revision.", true); return; }
      const submissionID = Number(form.dataset.submissionId || 0);
      if (!submissionID) { say("This submission could not be identified. Reload the milestone and try again.", true); return; }
      await run(() => api("/api/milestones/" + m.id + "/review", { submission_id: submissionID, decision, reason }));
    } else if (kind === "deadline") {
      const due = String(data.get("due") || "");
      await run(() => api("/api/milestones/" + m.id + "/update", { due_at: due ? toEpoch(due + "T23:59") : 0 }), "Deadline saved.");
    } else if (kind === "new-milestone") {
      const choice = String(data.get("stage_choice"));
      const customStage = choice === "__custom" ? String(data.get("stage_custom") || "").trim() : "";
      const stage = choice === "__custom" ? "Custom Stage" : choice;
      const due = String(data.get("due") || "");
      const project = Number(data.get("project"));
      await run(async () => { const r = await api("/api/milestones", { project_id: project, title: String(data.get("title")).trim(), body: String(data.get("body") || "").trim(), stage, custom_stage_name: customStage, due_at: due ? toEpoch(due + "T23:59") : 0 }); W.sel = r.id; return r; });
    } else if (kind === "edit-milestone") {
      const choice = String(data.get("stage_choice"));
      const due = String(data.get("due") || "");
      await run(() => api("/api/milestones/" + m.id + "/update", { title: String(data.get("title") || "").trim(), body: String(data.get("body") || "").trim(), stage: choice === "__custom" ? "Custom Stage" : choice, custom_stage_name: choice === "__custom" ? String(data.get("stage_custom") || "").trim() : "", due_at: due ? toEpoch(due + "T23:59") : 0 }), "Milestone details updated.");
    } else if (kind === "new-meeting") {
      const at = toEpoch(String(data.get("when")));
      await run(async () => { const r = await api("/api/meetings", { project_id: Number(data.get("project")), title: String(data.get("title")).trim(), body: String(data.get("body") || "").trim(), due_at: at, duration_min: Number(data.get("duration")), link: String(data.get("link") || "").trim() }); W.sel = r.id; W.tab = "upcoming"; return r; });
    } else if (kind === "suggest") {
      await run(() => api("/api/meetings/" + m.id + "/respond", { action: "suggest", alt_at: toEpoch(String(data.get("when"))), reason: String(data.get("reason") || "").trim() }));
    } else if (kind === "reject" || kind === "cancel") {
      await run(() => api("/api/meetings/" + m.id + "/respond", { action: kind, reason: String(data.get("reason") || "").trim() }));
    } else if (kind === "reschedule") {
      await run(() => api("/api/meetings/" + m.id + "/respond", { action: "reschedule", due_at: toEpoch(String(data.get("when"))), reason: String(data.get("reason") || "").trim() }));
    } else if (kind === "notes") {
      await run(() => api("/api/meetings/" + m.id + "/notes", { notes: String(data.get("notes") || ""), visibility: "shared" }));
    } else if (kind === "private-notes") {
      await run(() => api("/api/meetings/" + m.id + "/notes", { notes: String(data.get("notes") || ""), visibility: "private" }));
    } else if (kind === "item") {
      const type = String(data.get("kind"));
      const due = String(data.get("due") || "");
      const body = { kind: type, body: String(data.get("body")).trim(), assignee_id: type === "action" ? Number(data.get("assignee")) : 0, due_at: type === "action" && due ? toEpoch(due + "T23:59") : 0 };
      await run(() => api("/api/meetings/" + m.id + "/items", body));
    }
  }

  async function onClick(event) {
    const target = event.target.closest("[data-wm]");
    if (!target) return;
    const inRoot = root() && root().contains(target);
    const inDialog = target.closest("#wm-dialog");
    if (!inRoot && !inDialog) return;
    const action = target.dataset.wm;
    const m = selected();
    if (action === "close-dialog") { closeDialog(); return; }
    if (action === "reload") { load(false); return; }
    if (action === "select") {
      if (event.target.closest("a")) return;
      W.sel = Number(target.dataset.id); W.act = ""; render();
      if (W.kind === "meeting") { await ensureHistory(W.sel); softRender(); }
      return;
    }
    if (action === "filter") { W.filter = target.dataset.filter; render(); return; }
    if (action === "tab") { W.tab = target.dataset.tab; render(); return; }
    if (action === "month") { const step = Number(target.dataset.step); W.month = step === 0 ? startOfMonth(new Date()) : new Date(W.month.getFullYear(), W.month.getMonth() + step, 1); render(); return; }
    if (action === "pick-day") { W.day = W.day === target.dataset.day ? "" : target.dataset.day; if (W.day) W.tab = "history"; render(); return; }
    if (action === "act") { W.act = target.dataset.act; render(); return; }
    if (action === "new-milestone") { milestoneDialog(target.dataset.project, target.dataset.stage || ""); return; }
    if (action === "edit-milestone") { const item = items().find((x) => x.id === Number(target.dataset.id)); if (item) milestoneEditDialog(item); return; }
    if (action === "new-meeting") { meetingDialog(); return; }
    if (action === "accept" && m) { await run(() => api("/api/meetings/" + m.id + "/respond", { action: "accept" })); return; }
    if (action === "complete" && m) { await run(() => api("/api/meetings/" + m.id + "/respond", { action: "complete" })); return; }
    if (action === "delete-item") { await run(() => api("/api/meeting-items/" + target.dataset.id, undefined, "DELETE"), "Removed."); }
  }

  async function onChange(event) {
    const el = event.target;
    if (!root() || !root().contains(el)) return;
    if (el.matches("[data-wm-project]")) { W.project = Number(el.value); W.sel = 0; W.act = ""; await load(false); return; }
    if (el.matches("[data-wm-done]")) {
      try { await api("/api/meeting-items/" + el.dataset.wmDone, { done: el.checked }); await load(true); } catch (error) { el.checked = !el.checked; say(error.message, true); }
    }
  }

  // Lazy-load meeting history only when the section is opened.
  function onToggle(event) {
    const details = event.target;
    if (!(details instanceof HTMLElement) || !details.dataset.wmHistory || !details.open) return;
    ensureHistory(Number(details.dataset.wmHistory)).then(() => { const keep = details; softRender(); const again = root() && root().querySelector('[data-wm-history="' + keep.dataset.wmHistory + '"]'); if (again) again.open = true; });
  }

  document.addEventListener("click", onClick);
  document.addEventListener("submit", onSubmit);
  document.addEventListener("change", onChange);
  document.addEventListener("toggle", onToggle, true);
  document.addEventListener("keydown", (event) => {
    if ((event.key === "Enter" || event.key === " ") && event.target.matches && event.target.matches('.wm-row[role="button"]')) { event.preventDefault(); event.target.click(); }
  });

  window.RBTeacherWM = { open };
})();
