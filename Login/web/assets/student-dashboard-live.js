/* Live Student Dashboard projections. The Go API/database is the source of truth. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const date = seconds => seconds ? new Date(Number(seconds) * 1000).toLocaleString([], {dateStyle:'medium',timeStyle:'short'}) : 'Not scheduled';
  const statusText = value => String(value || '').replaceAll('_',' ').replace(/\b\w/g, c => c.toUpperCase());
  const api = async path => {
    const response = await fetch(path, {credentials:'same-origin', cache:'no-store'});
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Dashboard data could not be loaded.');
    return data;
  };
  const set = (id, html) => { const node = $(id); if (node) node.innerHTML = html; };
  const activeDeadline = e => Number(e.start_at) > 0 && !['completed','approved','rejected','cancelled','archived'].includes(String(e.status).toLowerCase());

  function render(projects, meetingsData, milestonesData, calendar, notifications, me) {
    const projectsList = Array.isArray(projects) ? projects : [];
    const meetings = (meetingsData.meetings || []).filter(m => m.status === 'scheduled' || m.status === 'pending').sort((a,b) => Number(a.due_at)-Number(b.due_at));
    const milestones = milestonesData.milestones || [];
    const now = Math.floor(Date.now()/1000);
    const events = (Array.isArray(calendar) ? calendar : []).filter(e => e.kind !== 'meeting' && activeDeadline(e)).sort((a,b) => {
      const af = Number(a.start_at) >= now, bf = Number(b.start_at) >= now;
      if (af !== bf) return af ? -1 : 1;
      return af ? Number(a.start_at)-Number(b.start_at) : Number(b.start_at)-Number(a.start_at);
    });
    const notices = (Array.isArray(notifications) ? notifications : []).slice().sort((a,b) => Number(b.created_at)-Number(a.created_at));
    const project = projectsList.find(p => p.status === 'approved' || p.supervision_status === 'accepted') || projectsList[0] || null;

    const teamSummary = $('dashboard-team-summary');
    if (teamSummary) teamSummary.textContent = projectsList.length ? `${projectsList.length} research project${projectsList.length===1?'':'s'}` : 'No team yet';

    const proposal = project ? (project.status === 'approved' ? 'Approved' : project.status === 'submitted' ? 'Pending review' : project.status === 'changes_requested' ? 'Changes requested' : project.status === 'rejected' ? 'Rejected' : project.proposal_started ? 'Draft in progress' : 'Not submitted') : 'Not submitted';
    if ($('dashboard-proposal-summary')) $('dashboard-proposal-summary').textContent = proposal;

    const approved = milestones.filter(m => m.review_status === 'approved').length;
    const progress = milestones.length ? Math.round(approved * 100 / milestones.length) : 0;
    if ($('dashboard-progress-summary')) $('dashboard-progress-summary').textContent = milestones.length ? `${progress}% complete` : 'Not started';
    if ($('dashboard-progress-detail')) $('dashboard-progress-detail').textContent = milestones.length ? `${approved} of ${milestones.length} milestones approved` : 'No approved milestones yet';

    const deadline = events[0];
    if ($('dashboard-next-deadline-summary')) $('dashboard-next-deadline-summary').textContent = deadline ? date(deadline.start_at) : 'Not scheduled';
    if ($('dashboard-next-deadline-detail')) $('dashboard-next-deadline-detail').textContent = deadline ? `${statusText(deadline.kind)} · ${deadline.title}` : 'No upcoming deadline';
    const deadlineCard = $('dashboard-next-deadline-summary')?.closest('.card');
    if (deadlineCard) deadlineCard.dataset.dashboardDeadlineRoute = deadline?.route || '#milestones';

    if (project) {
      const members = String(project.team_members || '').trim();
      set('dashboard-current-project', `<div class="rb-dashboard-current-project"><p class="rb-kicker">ACTIVE RESEARCH PROJECT</p><h3>${esc(project.title)}</h3><p>${esc(project.area || 'Research project')}</p><dl><div><dt>Supervisor</dt><dd>${esc(project.teacher || 'Not assigned')}</dd></div><div><dt>Proposal</dt><dd>${esc(statusText(project.status))}</dd></div><div><dt>Team</dt><dd>${members ? esc(members) : 'Your research team'}</dd></div></dl><a class="button" href="#team">Open project team →</a></div>`);
    } else {
      set('dashboard-current-project', '<div class="empty"><div class="empty-icon" aria-hidden="true">＋</div><h3>Your project starts here.</h3><p>Create or join a team to begin your research journey.</p><a href="#team" class="button">Explore Teams</a></div>');
    }

    const nextMeeting = meetings.find(m => m.status === 'scheduled' && Number(m.due_at) >= Math.floor(Date.now()/1000));
    if (nextMeeting) {
      set('dashboard-next-meeting', `<p class="rb-kicker">CONFIRMED MEETING</p><h3>${esc(nextMeeting.title)}</h3><p>${esc(date(nextMeeting.due_at))}</p><p>${esc(nextMeeting.project_title || project?.title || 'Research project')} · ${esc(nextMeeting.duration_min)} minutes</p><a class="text-link" href="#meetings/${Number(nextMeeting.id)}">Open meeting →</a>`);
    } else {
      set('dashboard-next-meeting', '<h3>No meeting scheduled</h3><p>Your confirmed meetings will appear here.</p><a href="#meetings" class="text-link">View meetings →</a>');
    }

    const dueTasks = events.slice(0,4);
    set('dashboard-upcoming-tasks', dueTasks.length ? `<ul>${dueTasks.map(e => `<li><a href="${esc(e.route || `#milestones/${Number(e.id)}`)}">${esc(e.title)}</a><small> · ${esc(date(e.start_at))}</small></li>`).join('')}</ul>` : 'No assigned tasks yet. Your tasks and deadlines will appear here.');

    const feedback = [
      ...projectsList.filter(p => p.feedback).map(p => ({title:p.title, body:p.feedback, at:p.updated, route:'#proposal'})),
      ...milestones.filter(m => m.review_reason || m.feedback).map(m => ({title:m.title, body:m.review_reason || m.feedback, at:m.reviewed_at || m.updated_at, route:`#milestones/${Number(m.id)}`}))
    ].sort((a,b) => Number(b.at)-Number(a.at))[0];
    set('dashboard-supervisor-feedback', feedback ? `<p><strong>${esc(feedback.title)}</strong></p><p>${esc(feedback.body)}</p><small>${esc(date(feedback.at))}</small>` : 'No feedback yet. After submitting your work, you can read your supervisor’s comments here.');

    const recent = notices.slice(0,5);
    set('dashboard-recent-activity', recent.length ? `<ul class="rb-dashboard-activity">${recent.map(n => `<li><a href="${esc(n.route || '#notifications')}" data-dashboard-notice="${Number(n.id)}">${esc(n.message)}</a><small>${esc(date(n.created_at))}</small></li>`).join('')}</ul>` : 'No activity yet. Team updates and submissions will appear here.');

    // Mark the first onboarding steps from verified server data.
    const steps = document.querySelectorAll('#dashboard .step');
    if (steps[0]) steps[0].classList.toggle('completed', Boolean(me?.name && me?.email));
    if (steps[1]) steps[1].classList.toggle('completed', projectsList.length > 0);
    if (steps[2]) steps[2].classList.toggle('completed', Boolean(project && Number(project.teacher_id) > 0));
  }

  let busy = false;
  async function refresh() {
    if (busy || document.hidden) return;
    busy = true;
    try {
      const [projects, meetings, milestones, calendar, notifications, me] = await Promise.all([
        api('/api/projects'), api('/api/meetings'), api('/api/milestones'), api('/api/calendar'), api('/api/notifications'), api('/api/me')
      ]);
      render(projects, meetings, milestones, calendar, notifications, me);
    } catch (error) {
      const current = $('dashboard-current-project');
      if (current && !current.dataset.loaded) current.insertAdjacentHTML('beforeend', `<p role="status">${esc(error.message)}</p>`);
    } finally { busy = false; }
  }
  const deadlineSummary = $('dashboard-next-deadline-summary');
  deadlineSummary?.closest('.card')?.addEventListener('click', event => {
    const link = event.target.closest('a'); if (link) return;
    const route = event.currentTarget.dataset.dashboardDeadlineRoute;
    if (route) location.hash = route;
  });
  document.addEventListener('click', async event => {
    const link = event.target.closest('[data-dashboard-notice]');
    if (!link) return;
    event.preventDefault();
    try { await fetch(`/api/notifications/${Number(link.dataset.dashboardNotice)}/read`, {method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-Requested-With':'ResearchBridge'},body:'{}'}); } catch (_) {}
    location.hash = link.getAttribute('href') || '#notifications';
  });
  refresh();
  setInterval(() => { if (location.hash === '' || location.hash === '#dashboard') refresh(); }, 15000);
  window.addEventListener('focus', refresh);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  window.addEventListener('rb-workspace-updated', refresh);
})();
