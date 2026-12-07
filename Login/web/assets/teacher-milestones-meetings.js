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
    if (!m) return '<aside class="panel wm-panel wm-placeholder"><h2>Submission review</h2>' + empty("Select a milestone", "Choose a stage from the timeline or list to inspect each teammate's submission and decide.") + "</aside>";
    const members = (W.members[m.project_id] || []).map((x) => h(x.name) + (x.owner ? " (owner)" : "")).join(", ") || "Loading team…";
    const review = REVIEW[m.review_status] || REVIEW.none;
    const due = dueInfo(m);
    const subs = m.submissions || [];
    const memberRows = (m.member_progress || []).map((person) => {
      const work = WORK[person.work_status] || WORK.not_started;
      const state = REVIEW[person.review_status] || REVIEW.none;
      return '<li class="wm-member-progress"><div><strong>' + h(person.student_name) + '</strong><span class="mini">' + h(work[0]) + ' · ' + h(state[0]) + '</span></div><div class="wm-progress"><span class="mini">Individual progress</span>' + bar(person.progress) + '<strong>' + pct(person.progress) + '%</strong></div>' + (person.review_reason ? '<p class="wm-reason">' + h(person.review_reason) + '</p>' : '') + '</li>';
    }).join("") || '<li class="mini">No team member progress has been recorded yet.</li>';
    const history = subs.length ? '<ol class="wm-history">' + subs.slice().reverse().map((sub, i) => {
      const reviewForm = sub.decision === "pending" ? '<form class="wm-decision" data-wm-form="review" data-submission-id="' + sub.id + '"><h4>Review ' + h(sub.submitted_by) + '’s submission</h4><label class="field">Approval comment (optional)<input name="approve_note" maxlength="300" placeholder="e.g. Clear and complete"></label><button class="button" type="submit" name="decision" value="approve">✓ Approve this submission</button><hr><label class="field">Correction reason (required for revisions)<textarea name="reason" maxlength="300" rows="3" placeholder="Say briefly what this student must fix."></textarea></label><button class="button secondary danger" type="submit" name="decision" value="revision">↺ Request revision</button></form>' : '';
      return '<li class="' + (sub.decision === "approved" ? "ok" : sub.decision === "revision_requested" ? "bad" : "warn") + '"><strong>Submission ' + (subs.length - i) + '</strong> · ' + h(when(sub.submitted_at)) + ' · by ' + h(sub.submitted_by) + (sub.note ? '<p>' + h(sub.note) + '</p>' : '') + evidenceHTML(m, sub.evidence) + '<span class="mini">' + (sub.decision === "pending" ? "Awaiting your review" : h(words(sub.decision)) + (sub.reviewed_by ? " by " + h(sub.reviewed_by) : "") + " · " + h(when(sub.reviewed_at))) + '</span>' + (sub.reason ? '<p class="wm-reason">' + h(sub.reason) + '</p>' : '') + reviewForm + '</li>';
    }).join("") + '</ol>' : '<p class="mini">No submissions yet. Each team member can submit their own work for this shared milestone.</p>';
    const editButton = m.review_status === "approved" ? "" : '<button type="button" class="button secondary" data-wm="edit-milestone" data-id="' + m.id + '">Edit milestone details</button>';
    const deadline = m.review_status === "approved" ? "" : '<form class="wm-inline" data-wm-form="deadline"><label class="field">Adjust deadline<input type="date" name="due" value="' + (m.due_at ? toLocalInput(m.due_at).slice(0, 10) : "") + '"></label><button class="button secondary" type="submit">Save deadline</button></form>';
    return '<aside class="panel wm-panel" aria-live="polite"><div class="wm-panel-head"><div><p class="eyebrow">' + h(m.project_title) + '</p><h2>' + h(m.title) + '</h2></div>' + pill(review[0], review[1]) + '</div>' +
      (m.body ? '<p class="wm-desc">' + h(m.body) + '</p>' : '<p class="mini">No description provided.</p>') +
      '<dl class="wm-facts"><div><dt>Team</dt><dd>' + members + '</dd></div><div><dt>Stage</dt><dd>' + h(m.stage === "Custom Stage" ? (m.custom_stage_name || "Custom stage") : (m.stage || "—")) + '</dd></div><div><dt>Deadline</dt><dd>' + h(day(m.due_at)) + ' ' + pill(due.text, due.tone) + '</dd></div><div><dt>Added by</dt><dd>' + h(m.author) + '</dd></div></dl>' +
      '<h3>Individual team progress</h3><ul class="wm-member-progress-list">' + memberRows + '</ul>' +
      '<p class="mini">Each teammate has an independent progress and review status. Every submitted file is listed below for the assigned supervisor.</p>' + editButton + deadline + '<h3>Submission &amp; review history</h3>' + history + '</aside>';
  }

  function renderMilestones() {
    const d = W.data;
    const list = d.milestones.filter(milestoneMatches);
    const s = d.summary;
    const filters = [["all", "All"], ["pending", "Pending Review"], ["revision", "Revision Requested"], ["overdue", "Overdue"], ["approved", "Approved"]];
    const head = '<div class="wm-toolbar">' + projectPicker() + '<button class="button" data-wm="new-milestone" data-project="' + (W.project || "") + '">＋ Add milestone</button></div>';
    const cards = '<section class="stats wm-stats" aria-label="Milestone overview">' + stat("TOTAL MILESTONES", s.total) + stat("PENDING REVIEW", s.pending_review, "warn", "Waiting for you") + stat("OVERDUE", s.overdue, "bad", "Not approved, past deadline") + stat("COMPLETED", s.completed, "ok", "Approved by you") + "</section>";
    const tabs = '<div class="module-tabs wm-filters" role="group" aria-label="Filter milestones">' + filters.map((f) => '<button type="button" data-wm="filter" data-filter="' + f[0] + '" class="' + (W.filter === f[0] ? "active" : "") + '" aria-pressed="' + (W.filter === f[0]) + '">' + f[1] + "</button>").join("") + "</div>";
    const rows = list.length ? list.map(milestoneRow).join("") : empty(d.milestones.length ? "Nothing matches this filter" : "No milestones yet", d.milestones.length ? "Choose another filter to see more milestones." : "Create a research stage here. Students will see it automatically in their Student Dashboard.");
    root().innerHTML = '<div data-wm-root="milestone">' + head + cards + timelineHTML(d.milestones) + tabs + '<div class="wm-split"><section class="wm-list" aria-label="Milestones">' + rows + "</section>" + reviewPanel(selected()) + "</div></div>";
  }

  // ------------------------------------------------------------------ meetings
  const MEET = { pending: ["Pending request", "warn"], scheduled: ["Confirmed", "ok"], completed: ["Completed", "idle"], cancelled: ["Cancelled", "bad"], rejected: ["Declined", "bad"] };

  function meetingTab(m) {
    switch (W.tab) {
      case "requests": return m.status === "pending";
      case "upcoming": return m.status === "scheduled";
      case "completed": return m.status === "completed";
      case "cancelled": return m.status === "cancelled" || m.status === "rejected";
      default: return true;
    }
  }

  function calendarHTML(list) {
    const first = W.month;
    const year = first.getFullYear(), month = first.getMonth();
    const lead = first.getDay();
    const total = new Date(year, month + 1, 0).getDate();
    const byDay = {};
    list.forEach((m) => { const k = dayKey(new Date(m.due_at * 1000)); (byDay[k] = byDay[k] || []).push(m); });
    const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    let cells = "";
    for (let i = 0; i < lead; i++) cells += '<div class="wm-cell blank" aria-hidden="true"></div>';
    for (let n = 1; n <= total; n++) {
      const date = new Date(year, month, n);
      const key = dayKey(date);
      const rows = (byDay[key] || []).sort((a, b) => a.due_at - b.due_at);
      const chips = rows.slice(0, 3).map((m) => '<button type="button" class="wm-event ' + m.status + (W.sel === m.id ? " selected" : "") + '" data-wm="select" data-id="' + m.id + '" title="' + h(m.title) + '">' + h(clock(m.due_at)) + " " + h(m.title) + "</button>").join("");
      const more = rows.length > 3 ? '<span class="mini">+' + (rows.length - 3) + " more</span>" : "";
      const today = key === dayKey(new Date());
      cells += '<div class="wm-cell' + (today ? " today" : "") + (W.day === key ? " picked" : "") + '"><button type="button" class="wm-daynum" data-wm="pick-day" data-day="' + key + '" aria-label="' + h(date.toLocaleDateString([], { dateStyle: "full" })) + (rows.length ? ", " + rows.length + " meetings" : "") + '">' + n + "</button>" + chips + more + "</div>";
    }
    return '<section class="panel wm-calendar"><div class="wm-section-head"><div><h2>' + h(first.toLocaleDateString([], { month: "long", year: "numeric" })) + '</h2><p class="mini">Meeting calendar. Select a meeting to manage it.</p></div><div class="wm-cal-nav"><button class="button secondary" data-wm="month" data-step="-1" aria-label="Previous month">‹</button><button class="button secondary" data-wm="month" data-step="0">Today</button><button class="button secondary" data-wm="month" data-step="1" aria-label="Next month">›</button></div></div><div class="wm-grid" role="grid">' + names.map((n) => '<div class="wm-dow" role="columnheader">' + n + "</div>").join("") + cells + "</div></section>";
  }

  function meetingCard(m) {
    const st = MEET[m.status] || ["", "idle"];
    const closure = m.needs_closure ? pill("Awaiting completion", "warn") : "";
    const alt = m.status === "pending" && m.alt_at ? '<p class="mini">You suggested ' + h(when(m.alt_at)) + " — waiting for the team.</p>" : "";
    return '<article class="wm-row ' + (W.sel === m.id ? "selected" : "") + '" tabindex="0" role="button" data-wm="select" data-id="' + m.id + '" aria-pressed="' + (W.sel === m.id) + '"><div class="wm-row-top"><div><h3>' + h(m.title) + '</h3><p class="mini">' + h(m.project_title) + " · requested by " + h(m.author) + '</p></div><div class="wm-badges">' + closure + pill(st[0], st[1]) + "</div></div>" +
      '<div class="wm-row-meta"><span class="wm-label">When</span><strong>' + h(when(m.due_at)) + '</strong><span class="wm-label">Length</span><span>' + m.duration_min + " min</span></div>" + (m.body ? '<p class="wm-agenda">' + h(m.body.length > 140 ? m.body.slice(0, 140) + "…" : m.body) + "</p>" : "") + alt + "</article>";
  }

  function itemsHTML(m, canEdit) {
    const decisions = m.items.filter((i) => i.kind === "decision");
    const actions = m.items.filter((i) => i.kind === "action");
    const del = (i) => (canEdit ? '<button type="button" class="text-button" data-wm="delete-item" data-id="' + i.id + '" aria-label="Remove">Remove</button>' : "");
    return "<h3>Decisions</h3>" + (decisions.length ? '<ul class="wm-items">' + decisions.map((i) => "<li><span>" + h(i.body) + "</span>" + del(i) + "</li>").join("") + "</ul>" : '<p class="mini">No decisions recorded.</p>') +
      "<h3>Action items</h3>" + (actions.length ? '<ul class="wm-items">' + actions.map((i) => '<li class="' + (i.done ? "done" : "") + '"><label><input type="checkbox" data-wm-done="' + i.id + '" ' + (i.done ? "checked" : "") + "> <span>" + h(i.body) + '</span></label><span class="mini">' + (i.assignee_name ? "Responsible: " + h(i.assignee_name) : "No owner") + (i.due_at ? " · follow-up by " + h(day(i.due_at)) : "") + "</span>" + del(i) + "</li>").join("") + "</ul>" : '<p class="mini">No action items yet.</p>');
  }

  function meetingActions(m) {
    const note = '<label class="field">' + (W.act === "suggest" ? "Message to the team (optional)" : "Reason (required)") + '<textarea name="reason" maxlength="500" rows="2"></textarea></label>';
    const when_ = (label, value) => '<label class="field">' + label + '<input type="datetime-local" name="when" min="' + toLocalInput(nowSec() + 60) + '" value="' + (value ? toLocalInput(value) : "") + '" required></label>';
    if (W.act === "suggest") return '<form class="wm-act" data-wm-form="suggest"><h3>Suggest another time</h3>' + when_("Alternative date &amp; time", m.alt_at || 0) + note + '<div class="wm-buttons"><button class="button" type="submit">Send suggestion</button><button type="button" class="button secondary" data-wm="act" data-act="">Cancel</button></div></form>';
    if (W.act === "reject") return '<form class="wm-act" data-wm-form="reject"><h3>Decline request</h3>' + note + '<div class="wm-buttons"><button class="button danger" type="submit">Decline request</button><button type="button" class="button secondary" data-wm="act" data-act="">Back</button></div></form>';
    if (W.act === "reschedule") return '<form class="wm-act" data-wm-form="reschedule"><h3>Reschedule meeting</h3>' + when_("New date &amp; time", 0) + note + '<div class="wm-buttons"><button class="button" type="submit">Reschedule</button><button type="button" class="button secondary" data-wm="act" data-act="">Back</button></div></form>';
    if (W.act === "cancel") return '<form class="wm-act" data-wm-form="cancel"><h3>Cancel meeting</h3>' + note + '<div class="wm-buttons"><button class="button danger" type="submit">Cancel meeting</button><button type="button" class="button secondary" data-wm="act" data-act="">Back</button></div></form>';
    if (m.status === "pending") return '<div class="wm-buttons"><button class="button" data-wm="accept">✓ Accept</button><button class="button secondary" data-wm="act" data-act="suggest">Suggest another time</button><button class="button secondary danger" data-wm="act" data-act="reject">Decline</button></div>';
    if (m.status === "scheduled") return '<div class="wm-buttons"><button class="button secondary" data-wm="act" data-act="reschedule">Reschedule</button><button class="button secondary danger" data-wm="act" data-act="cancel">Cancel</button>' + (m.due_at <= nowSec() ? '<button class="button" data-wm="complete">Mark completed</button>' : "") + "</div>";
    return "";
  }

  function meetingPanel(m) {
    if (!m) return '<aside class="panel wm-panel wm-placeholder"><h2>Meeting details</h2>' + empty("Select a meeting", "Pick a request, a calendar entry or a past meeting to see its agenda, notes and decisions.") + "</aside>";
    const st = MEET[m.status] || ["", "idle"];
    const live = m.status === "scheduled" || m.status === "completed";
    const reasonLine = (m.status === "rejected" || m.status === "cancelled") && m.reason ? '<p class="role-note">' + (m.status === "rejected" ? "Declined" : "Cancelled") + " — " + h(m.reason) + "</p>" : "";
    const moved = m.rescheduled_from ? '<p class="mini">Rescheduled from ' + h(when(m.rescheduled_from)) + (m.reason ? " — " + h(m.reason) : "") + "</p>" : "";
    const alt = m.status === "pending" && m.alt_at ? '<p class="role-note">You suggested <strong>' + h(when(m.alt_at)) + "</strong>. The team will accept or decline it.</p>" : "";
    const link = m.link ? '<a href="' + h(m.link) + '" target="_blank" rel="noopener noreferrer">Open meeting link ↗</a>' : "No link";
    const notes = live ? '<form class="wm-notes" data-wm-form="notes"><h3>Shared meeting summary</h3><label class="field"><span class="mini">Visible to the student and project team' + (m.shared_notes_at ? " · last saved " + h(when(m.shared_notes_at)) + (m.shared_notes_by ? " by " + h(m.shared_notes_by) : "") : "") + '</span><textarea name="notes" rows="4" maxlength="10000" placeholder="Write the meeting summary and guidance to share with the student…">' + h(m.shared_notes !== undefined ? m.shared_notes : (m.notes || '')) + '</textarea></label><button class="button" type="submit">Save &amp; share notes</button></form><form class="wm-notes" data-wm-form="private-notes"><h3>Your private notes</h3><label class="field"><span class="mini">Only you can see these notes</span><textarea name="notes" rows="3" maxlength="10000" placeholder="Private reminders for yourself…">' + h(m.personal_notes || '') + '</textarea></label><button class="button secondary" type="submit">Save private notes</button></form>' :
      ((m.shared_notes !== undefined ? m.shared_notes : m.notes) ? "<h3>Shared meeting notes</h3><p>" + h(m.shared_notes !== undefined ? m.shared_notes : m.notes) + "</p>" : "");
    const members = (W.members[m.project_id] || []);
    const form = live ? '<form class="wm-item-form" data-wm-form="item"><h3>Record a decision or action</h3><div class="wm-item-grid"><label class="field">Type<select name="kind"><option value="decision">Decision</option><option value="action">Action item</option></select></label><label class="field wide">Description<input name="body" maxlength="600" required placeholder="e.g. Use 5-fold cross validation"></label><label class="field">Responsible member<select name="assignee"><option value="0">Not assigned</option>' + members.map((x) => '<option value="' + x.id + '">' + h(x.name) + "</option>").join("") + '</select></label><label class="field">Follow-up deadline<input type="date" name="due"></label></div><p class="mini">Responsible member and deadline apply to action items only.</p><button class="button secondary" type="submit">Add</button></form>' : "";
    const hist = W.history[m.id];
    const history = hist ? (hist.length ? '<ol class="wm-history">' + hist.map((v) => '<li><strong>' + h(words(v.record.status)) + "</strong> · " + h(when(v.record.due_at)) + '<span class="mini">' + h(v.actor) + " · " + h(when(v.created_at)) + "</span>" + (v.record.feedback ? '<p class="wm-reason">' + h(v.record.feedback) + "</p>" : "") + "</li>").join("") + "</ol>" : '<p class="mini">No history yet.</p>') : '<p class="mini">Loading…</p>';
    return '<aside class="panel wm-panel" aria-live="polite"><div class="wm-panel-head"><div><p class="eyebrow">' + h(m.project_title) + "</p><h2>" + h(m.title) + "</h2></div>" + pill(st[0], st[1]) + "</div>" +
      '<dl class="wm-facts"><div><dt>Date &amp; time</dt><dd>' + h(when(m.due_at)) + " – " + h(clock(m.end_at)) + " (" + m.duration_min + " min)</dd></div><div><dt>Requested by</dt><dd>" + h(m.author) + "</dd></div><div><dt>Participants</dt><dd>" + (m.participants.length ? h(m.participants.join(", ")) : "—") + "</dd></div><div><dt>Meeting link</dt><dd>" + link + "</dd></div></dl>" +
      "<h3>Agenda &amp; description</h3>" + (m.body ? '<p class="wm-desc">' + h(m.body) + "</p>" : '<p class="mini">No agenda provided.</p>') + alt + reasonLine + moved + meetingActions(m) + notes + itemsHTML(m, live) + form +
      '<details class="wm-details" data-wm-history="' + m.id + '"><summary>Meeting history</summary>' + history + "</details></aside>";
  }

  function renderMeetings() {
    const d = W.data;
    const s = d.summary;
    let list = d.meetings.filter(meetingTab);
    if (W.day) list = list.filter((m) => dayKey(new Date(m.due_at * 1000)) === W.day);
    list = list.slice().sort((a, b) => (W.tab === "upcoming" || W.tab === "requests" ? a.due_at - b.due_at : b.due_at - a.due_at));
    const tabs = [["requests", "Requests", s.pending], ["upcoming", "Upcoming", s.upcoming], ["completed", "Completed", s.completed], ["cancelled", "Cancelled & declined", s.cancelled + s.rejected], ["history", "Full history", s.total]];
    const head = '<div class="wm-toolbar">' + projectPicker() + '<button class="button" data-wm="new-meeting">＋ Schedule meeting</button></div>';
    const cards = '<section class="stats wm-stats" aria-label="Meeting overview">' + stat("PENDING REQUESTS", s.pending, "warn", "Need your response") + stat("UPCOMING", s.upcoming, "info", "Confirmed") + stat("COMPLETED", s.completed, "ok") + stat("CANCELLED", s.cancelled, "bad", s.rejected ? s.rejected + " declined" : "") + "</section>";
    const cal = calendarHTML(d.meetings.filter((m) => m.status !== "rejected"));
    const tabBar = '<div class="module-tabs wm-filters" role="group" aria-label="Meeting lists">' + tabs.map((t) => '<button type="button" data-wm="tab" data-tab="' + t[0] + '" class="' + (W.tab === t[0] ? "active" : "") + '" aria-pressed="' + (W.tab === t[0]) + '">' + t[1] + ' <span class="wm-count">' + t[2] + "</span></button>").join("") + "</div>";
    const dayNote = W.day ? '<p class="role-note">Showing meetings on ' + h(new Date(W.day + "T00:00:00").toLocaleDateString([], { dateStyle: "full" })) + ' <button class="text-button" data-wm="pick-day" data-day="">Show all days</button></p>' : "";
    const rows = list.length ? list.map(meetingCard).join("") : empty(W.tab === "requests" ? "No pending requests" : "No meetings here", W.tab === "requests" ? "New requests from your assigned teams appear here automatically." : "Meetings will be listed here as they are scheduled and completed.");
    root().innerHTML = '<div data-wm-root="meeting">' + head + cards + cal + tabBar + dayNote + '<div class="wm-split"><section class="wm-list" aria-label="Meetings">' + rows + "</section>" + meetingPanel(selected()) + "</div></div>";
  }

  // ------------------------------------------------------------------ render + load side data
  function render() {
    if (!W.data || !root()) return;
    const top = window.scrollY;
    if (W.kind === "milestone") renderMilestones(); else renderMeetings();
    window.scrollTo(0, top);
    const m = selected();
    if (m && !W.members[m.project_id]) ensureMembers(m.project_id).then(softRender);
    if (m && W.kind === "milestone" && !W.files[m.project_id]) ensureFiles(m.project_id).then(softRender);
  }
  function softRender() { if (!busyEditing()) render(); }
  function busyEditing() {
    const el = document.activeElement;
    return !!(document.getElementById("wm-dialog") || (el && el.closest && el.closest(".wm-panel") && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && (el.value || "").length));
  }

  async function open(kind, options) {
    window.clearInterval(W.timer);
    W.kind = kind;
    W.data = null;
    W.sel = 0;
    W.filter = "all";
    W.tab = "requests";
    W.day = "";
    W.act = "";
    W.project = (options && options.project) || 0;
    W.sel = (options && Number(options.meeting)) || 0;
    W.members = {};
    W.files = {};
    W.history = {};
    document.getElementById("page-title").textContent = kind === "milestone" ? "Milestone Review" : "Meeting Management";
    root().innerHTML = '<div class="heading"><p>' + (kind === "milestone" ? "Follow each team’s research stages, review submissions and approve or request revisions." : "Respond to meeting requests, schedule discussions and keep decisions and action items with the team.") + '</p></div><p class="loading">Loading your assigned teams…</p>';
    await load(false);
    if (kind === "meeting" && W.data) {
      const selectedMeeting = W.data.meetings.find((m) => m.id === W.sel);
      const upcoming = W.data.meetings.filter((m) => m.status === "scheduled").sort((a, b) => a.due_at - b.due_at)[0];
      if (selectedMeeting) W.tab = selectedMeeting.status === "pending" ? "requests" : selectedMeeting.status === "scheduled" ? "upcoming" : "history";
      else if (!W.data.summary.pending) W.tab = upcoming ? "upcoming" : "history";
      render();
    }
    // Keep the workspace in sync with the student dashboard.
    W.timer = window.setInterval(() => {
      if (!root() || !root().querySelector("[data-wm-root]")) { window.clearInterval(W.timer); return; }
      if (document.hidden || busyEditing()) return;
      load(true);
    }, POLL_MS);
  }

  // ------------------------------------------------------------------ dialogs
  function milestoneDialog(projectId, stage) {
    const projects = (W.data && W.data.projects) || [];
    const stageOptions = STAGES.map((s) => '<option value="' + h(s) + '"' + (s === stage ? " selected" : "") + ">" + h(s) + "</option>").join("") + '<option value="__custom"' + (!stage ? " selected" : "") + ">Custom Stage</option>";
    openDialog("Add milestone", '<form data-wm-form="new-milestone"><label class="field">Research team<select name="project" required>' + projects.map((p) => '<option value="' + p.id + '"' + (Number(projectId) === p.id ? " selected" : "") + ">" + h(p.title) + "</option>").join("") + '</select></label><label class="field">Research stage<select name="stage_choice" required>' + stageOptions + '</select></label><label class="field" data-custom-stage ' + (stage ? "hidden" : "") + '>Custom stage name<input name="stage_custom" maxlength="80" placeholder="e.g. Field survey"></label><label class="field">Milestone title<input name="title" required maxlength="180" value="' + h(stage || "") + '"></label><label class="field">Description<textarea name="body" rows="3" maxlength="5000" placeholder="What should the team deliver?"></textarea></label><label class="field">Deadline<input type="date" name="due"></label><button class="button" type="submit">Add milestone</button><p class="mini">The team sees it in their Student Dashboard straight away.</p></form>', (dlg) => {
      const choice = dlg.querySelector("[name=stage_choice]"), custom = dlg.querySelector("[data-custom-stage]"), title = dlg.querySelector("[name=title]");
      choice.addEventListener("change", () => { custom.hidden = choice.value !== "__custom"; if (choice.value !== "__custom" && (!title.value || STAGES.includes(title.value))) title.value = choice.value; });
    });
  }

  function milestoneEditDialog(m) {
    const custom = m.stage === "Custom Stage";
    const stageOptions = STAGES.map((s) => '<option value="' + h(s) + '"' + (s === m.stage ? " selected" : "") + ">" + h(s) + "</option>").join("") + '<option value="__custom"' + (custom ? " selected" : "") + ">Custom Stage</option>";
    const due = m.due_at ? toLocalInput(m.due_at).slice(0, 10) : "";
    openDialog("Edit milestone", '<form data-wm-form="edit-milestone"><label class="field">Research stage<select name="stage_choice" required>' + stageOptions + '</select></label><label class="field" data-custom-stage ' + (custom ? "" : "hidden") + '>Custom stage name<input name="stage_custom" maxlength="80" value="' + h(m.custom_stage_name || "") + '" placeholder="e.g. Field survey"></label><label class="field">Milestone title<input name="title" required maxlength="180" value="' + h(m.title) + '"></label><label class="field">Description<textarea name="body" rows="3" maxlength="5000">' + h(m.body || "") + '</textarea></label><label class="field">Deadline<input type="date" name="due" value="' + due + '"></label><button class="button" type="submit">Save milestone details</button></form>', (dlg) => {
      const choice = dlg.querySelector("[name=stage_choice]"), customField = dlg.querySelector("[data-custom-stage]");
      choice.addEventListener("change", () => { customField.hidden = choice.value !== "__custom"; });
    });
  }

  function meetingDialog() {
    const projects = (W.data && W.data.projects) || [];
    if (!projects.length) { say("You need an assigned research team before scheduling a meeting.", true); return; }
    openDialog("Schedule a meeting", '<form data-wm-form="new-meeting"><label class="field">Research team<select name="project" required>' + projects.map((p) => '<option value="' + p.id + '"' + (W.project === p.id ? " selected" : "") + ">" + h(p.title) + "</option>").join("") + '</select></label><label class="field">Title<input name="title" required maxlength="180"></label><label class="field">Agenda<textarea name="body" rows="3" maxlength="5000"></textarea></label><label class="field">Date &amp; time<input type="datetime-local" name="when" required min="' + toLocalInput(nowSec() + 60) + '"></label><label class="field">Duration<select name="duration">' + [15, 30, 45, 60, 90, 120].map((n) => '<option value="' + n + '"' + (n === 60 ? " selected" : "") + ">" + n + " minutes</option>").join("") + '</select></label><label class="field">Online meeting link (optional)<input type="url" name="link" placeholder="https://meet.google.com/…"></label><button class="button" type="submit">Schedule meeting</button><p class="mini">Confirmed immediately. The team is notified and the time is reserved.</p></form>');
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
