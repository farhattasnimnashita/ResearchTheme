"use strict";

(() => {
  const section = document.getElementById("student-research-teams");
  const host = section?.querySelector(".team-info");
  const grid = document.getElementById("dashboard-research-projects");
  if (!host || !grid) return;

  const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));

  function isActiveSupervision(project) {
    const supervision = String(project.supervision_status || "none").toLowerCase();
    const projectStatus = String(project.status || "draft").toLowerCase();

    // Pending/declined requests are not active supervised teams, even if an
    // older proposal status still says approved.
    if (supervision === "pending" || supervision === "declined") return false;
    const hasSupervisor = Number(project.teacher_id) > 0 ||
      Boolean(project.teacher && project.teacher !== "Not assigned");
    return hasSupervisor && (supervision === "accepted" || projectStatus === "approved");
  }

  function statusLabel(project) {
    const supervision = String(project.supervision_status || "none").toLowerCase();
    if (supervision === "accepted") return "Accepted";
    return "Approved";
  }

  function uniqueActiveProjects(projects) {
    const byProjectID = new Map();
    for (const project of projects) {
      const id = Number(project?.id);
      if (!Number.isSafeInteger(id) || id <= 0 || !isActiveSupervision(project)) continue;
      // The project ID is the identity. Project titles are not unique keys.
      if (!byProjectID.has(id)) byProjectID.set(id, project);
    }
    return [...byProjectID.values()];
  }

  function renderProjects(projects) {
    grid.setAttribute("aria-busy", "false");

    if (!projects.length) {
      grid.innerHTML = '<div class="rb-project-empty">No accepted or approved research teams yet. Pending supervision requests remain available in the Supervisor section.</div>';
    } else {
      grid.innerHTML = projects.map(project => {
        const projectID = Number(project.id);
        const title = String(project.title || "Untitled research project");
        const supervisor = project.teacher && project.teacher !== "Not assigned"
          ? project.teacher
          : "Supervisor information unavailable";
        const members = project.team_members || "No team members added yet";
        const state = statusLabel(project);

        return `<article class="rb-research-project-card" data-project-id="${projectID}" aria-label="Research team: ${esc(title)}">
          <div class="rb-project-card-head">
            <div>
              <span class="rb-project-eyebrow">RESEARCH TOPIC</span>
              <h4>${esc(title)}</h4>
            </div>
            <span class="rb-project-status">${esc(state)}</span>
          </div>
          <dl>
            <div><dt>Team Members</dt><dd>${esc(members)}</dd></div>
            <div><dt>Supervisor</dt><dd>${esc(supervisor)}</dd></div>
            <div><dt>Status</dt><dd>${esc(state)}</dd></div>
          </dl>
        </article>`;
      }).join("");
    }

    const summary = document.getElementById("dashboard-team-summary");
    if (summary) {
      summary.textContent = projects.length === 0
        ? "No accepted teams yet"
        : projects.length === 1
          ? "1 research project"
          : `${projects.length} research projects`;
      summary.closest(".card")?.classList.toggle("team-is-confirmed", projects.length > 0);
    }
  }

  async function loadProjects() {
    try {
      const response = await fetch("/api/projects", {
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Accept": "application/json" }
      });
      if (!response.ok) throw new Error("Could not load research projects");

      const projects = await response.json();
      renderProjects(uniqueActiveProjects(Array.isArray(projects) ? projects : []));
    } catch (error) {
      grid.setAttribute("aria-busy", "false");
      grid.innerHTML = '<div class="rb-project-empty" role="status">Your research teams could not be loaded right now. Please refresh the dashboard.</div>';
      // Keep the dashboard itself usable if the project endpoint is temporarily unavailable.
      console.warn("Research team cards could not be refreshed:", error);
    }
  }

  loadProjects();
  window.addEventListener("focus", loadProjects);
  window.addEventListener("placement-updated", loadProjects);
  window.addEventListener("team-members-changed", loadProjects);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) loadProjects();
  });
  window.setInterval(() => {
    if (!document.hidden) loadProjects();
  }, 20000);
})();
