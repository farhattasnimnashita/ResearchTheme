/* Displays Student Feedback Resolution Tracker entries inside Teacher > Feedback. */
"use strict";
(() => {
  if (typeof renderModule !== "function" || typeof teacher !== "function") return;
  const previousRenderModule = renderModule;
  const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  async function requestJSON(url, options = {}) {
    const response = await fetch(url, { credentials: "same-origin", cache: "no-store", ...options });
    let data;
    try { data = await response.json(); } catch { throw new Error("Server returned an invalid response."); }
    if (!response.ok) throw new Error(data.error || "Request failed.");
    return data;
  }
  function dateLabel(value) {
    if (!value) return "Not set";
    const date = new Date(Number(value) * 1000);
    return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
  }
  async function drawFeedbackQueue(target) {
    target.querySelector(".teacher-feedback-resolution-queue")?.remove();
    const allProjects = (location.hash || "") === "#tools/feedback" || (location.hash || "").startsWith("#tools/feedback?");
    const currentProjectID = Number(S.project) || 0;
    target.insertAdjacentHTML("beforeend", `
      <section class="panel teacher-feedback-resolution-queue">
        <p class="eyebrow">STUDENT RESEARCH SUBMISSIONS</p>
        <h2>Feedback Resolution Tracker</h2>
        <p>Student-submitted feedback records from your supervised projects. Add a review comment or request changes; the student will receive a notification.</p>
        <p class="loading" data-feedback-queue-status>Loading student feedback…</p>
        <div data-feedback-queue-list></div>
      </section>`);
    const panel = target.querySelector(".teacher-feedback-resolution-queue");
    const statusNode = panel.querySelector("[data-feedback-queue-status]");
    const list = panel.querySelector("[data-feedback-queue-list]");
    try {
      const records = await requestJSON("/api/feedback-resolution");
      if (!target.isConnected || S.module !== "feedback") return;
      const visible = (Array.isArray(records) ? records : []).filter(record =>
        allProjects || !currentProjectID || Number(record.project_id) === currentProjectID
      );
      statusNode.remove();
      if (!visible.length) {
        list.innerHTML = `<div class="empty-state"><h3>No student feedback records yet</h3><p>When students save a Feedback Resolution Tracker entry, it will appear here.</p></div>`;
        return;
      }
      for (const record of visible) {
        const card = document.createElement("article");
        card.className = "project-card";
        card.innerHTML = `
          <div class="card-top">
            <div><p class="eyebrow">${escapeHTML(record.project_title || "Research project")}</p>
            <h3>${escapeHTML(record.comment_summary || "Feedback record")}</h3></div>
            <span class="badge">${escapeHTML(record.status || "Open")}</span>
          </div>
          <div class="grid-two">
            <p><strong>Student:</strong><br>${escapeHTML(record.student_name || "Student")}</p>
            <p><strong>Source:</strong><br>${escapeHTML(record.source || "Not specified")}</p>
            <p><strong>Received:</strong><br>${escapeHTML(record.received_date || "Not specified")}</p>
            <p><strong>Priority:</strong><br>${escapeHTML(record.priority || "Not specified")}</p>
            <p><strong>Owner:</strong><br>${escapeHTML(record.owner || "Not specified")}</p>
            <p><strong>Due date:</strong><br>${escapeHTML(record.due_date || "Not set")}</p>
          </div>
          <p><strong>Response plan:</strong> ${escapeHTML(record.response_plan || "Not provided")}</p>
          ${record.resolution_note ? `<p><strong>Student resolution note:</strong> ${escapeHTML(record.resolution_note)}</p>` : ""}
          ${record.evidence_link ? `<p><a href="${escapeHTML(record.evidence_link)}" target="_blank" rel="noopener noreferrer">Open evidence ↗</a></p>` : ""}
          <div class="feedback-box" data-feedback-history>Loading review history…</div>
          <form class="teacher-feedback-review-form" data-project-id="${Number(record.project_id)}" data-record-id="${Number(record.id)}">
            <label class="field">Review decision
              <select name="status" required>
                <option value="Reviewed">Reviewed</option>
                <option value="Comment">Comment</option>
                <option value="Changes Requested">Changes Requested</option>
              </select>
            </label>
            <label class="field">Feedback for student
              <textarea name="comment" rows="3" maxlength="8000" required placeholder="Write specific feedback or explain what should be revised."></textarea>
            </label>
            <p class="mini" data-feedback-review-message role="status" aria-live="polite"></p>
            <button class="button" type="submit">Send Feedback to Student</button>
          </form>`;
        list.appendChild(card);
        const history = card.querySelector("[data-feedback-history]");
        try {
          const reviews = await requestJSON(`/api/supervisor/tool-reviews?project_id=${encodeURIComponent(record.project_id)}&feature=feedback-resolution&record_id=${encodeURIComponent(record.id)}`);
          history.replaceChildren();
          const title = document.createElement("strong"); title.textContent = "Teacher review history"; history.appendChild(title);
          if (!reviews.length) { const empty = document.createElement("p"); empty.textContent = "No review comments yet."; history.appendChild(empty); }
          else reviews.forEach(item => { const p = document.createElement("p"); p.textContent = `${item.status} · ${item.teacher_name || "Supervisor"} · ${dateLabel(item.created_at)}${item.comment ? " — " + item.comment : ""}`; history.appendChild(p); });
        } catch { history.textContent = "Review history is temporarily unavailable."; }
      }
      list.querySelectorAll(".teacher-feedback-review-form").forEach(form => form.addEventListener("submit", async event => {
        event.preventDefault();
        const button = form.querySelector("button[type=submit]");
        const message = form.querySelector("[data-feedback-review-message]");
        const comment = form.elements.comment.value.trim();
        if (!comment) { message.textContent = "Write feedback before sending."; return; }
        button.disabled = true; message.textContent = "Sending feedback…";
        try {
          const result = await requestJSON("/api/supervisor/tool-reviews", {
            method: "POST", headers: { "Content-Type": "application/json", "X-Requested-With": "ResearchBridge" },
            body: JSON.stringify({ project_id: Number(form.dataset.projectId), feature: "feedback-resolution", record_id: Number(form.dataset.recordId), status: form.elements.status.value, comment })
          });
          message.textContent = result.message || "Feedback sent; student notified.";
          if (typeof notice === "function") notice(result.message || "Feedback sent; student notified.");
          await drawFeedbackQueue(target);
        } catch (error) { message.textContent = error.message || "Could not send feedback."; button.disabled = false; }
      }));
    } catch (error) {
      statusNode.textContent = error.message || "Could not load student feedback.";
      statusNode.classList.add("error");
    }
  }
  renderModule = function () {
    previousRenderModule();
    if (!teacher() || S.module !== "feedback") return;
    const target = document.getElementById("module-body");
    if (target) drawFeedbackQueue(target).catch(error => { if (typeof notice === "function") notice(error.message, true); });
  };
})();
