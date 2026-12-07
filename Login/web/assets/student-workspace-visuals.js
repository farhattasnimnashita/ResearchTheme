(function () {
  'use strict';
  const $ = (selector) => document.querySelector(selector);
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const dateLabel = (seconds) => {
    if (!seconds) return 'Date not set';
    const date = new Date(Number(seconds) * 1000);
    return Number.isNaN(date.getTime()) ? 'Date not set' : date.toLocaleString([], {dateStyle:'medium', timeStyle:'short'});
  };
  const statusLabel = (status) => ({pending:'Awaiting supervisor',planned:'Planned',active:'In progress',approved:'Approved',completed:'Completed',scheduled:'Confirmed',changes_requested:'Changes requested',rejected:'Declined',cancelled:'Cancelled',closed:'Closed'}[status] || String(status || 'Open').replaceAll('_',' '));
  async function api(path, options = {}) {
    const response = await fetch(path, {credentials:'same-origin', ...options, headers:{'Content-Type':'application/json', ...(options.headers || {})}});
    if (response.status === 401) { location.replace('/login/student'); throw new Error('Please log in again.'); }
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Could not load project workspace.');
    return data;
  }
  let projectID = 0;
  let records = [];
  let milestones = [];
  let meetings = [];
  let files = [];
  let filesByProject = {};
  let calendarEvents = [];
  let calendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  let open = 0;

  const WORK = {not_started:'Not started', in_progress:'In progress', submitted:'Submitted'};
  const REVIEW = {none:'Not submitted', pending_review:'Pending review', revision_requested:'Revision requested', approved:'Approved'};
  const toEpoch = (v) => { const t = new Date(v).getTime(); return Number.isFinite(t) ? Math.floor(t / 1000) : 0; };
  const post = (path, body) => api(path, {method:'POST', headers:{'X-Requested-With':'ResearchBridge'}, body:JSON.stringify(body)});

  function renderMilestones() {
    const tasks = records.filter(r => r.kind === 'task');
    const all = [...milestones.map(m => ({...m, _m:true})), ...tasks.map(t => ({...t, project_title:t.project_title || 'Current project', project_id:t.project_id || projectID}))].sort((a,b) => (Number(a.project_id)||0) - (Number(b.project_id)||0) || (a.due_at || 0) - (b.due_at || 0));
    const done = r => r._m ? r.review_status === 'approved' : r.status === 'completed';
    const completed = all.filter(done).length;
    const value = r => r._m ? (r.review_status === 'approved' ? 100 : Math.max(0, Math.min(100, Number(r.progress)||0))) : (r.status === 'completed' ? 100 : 0);
    const percent = all.length ? Math.round(all.reduce((sum,r) => sum + value(r),0) / all.length) : 0;
    const ring = $('#milestone-ring');
    if (ring) ring.setAttribute('stroke-dashoffset', String(251.2 * (1 - percent / 100)));
    $('#milestone-percent').textContent = percent + '%';
    $('#milestone-summary').textContent = all.length ? (percent === 100 ? 'All planned work is complete' : 'Your project is moving forward') : 'Your research journey starts here';
    $('#milestone-caption').textContent = all.length ? `${completed} of ${all.length} milestones and tasks completed (approved by your supervisor).` : 'Milestones created by your assigned teacher will appear here.';
    $('#milestone-count').textContent = milestones.length;
    $('#milestone-completed').textContent = completed;
    $('#milestone-remaining').textContent = Math.max(0, all.length - completed);
    $('#milestone-status').textContent = projectID ? `${new Set(milestones.map(m => m.project_id)).size} project(s) · Live data` : 'No active project';
    const target = $('#milestone-list');
    if (!all.length) {
      target.innerHTML = '<div class="rb-empty-illustration"><span>⌁</span><strong>No milestones have been created yet</strong><p>Your assigned teacher will add the research stages and deadlines. You can then update progress and submit work for review.</p></div>';
      return;
    }
    target.innerHTML = all.map((r, index) => {
      const marker = `<div class="rb-milestone-marker">${String(index+1).padStart(2,'0')}</div>`;
      const previous = index ? all[index-1] : null;
      const groupHead = !previous || Number(previous.project_id) !== Number(r.project_id) ? `<div class="rb-milestone-project-heading"><span>PROJECT</span><h3>${esc(r.project_title || 'Research project')}</h3></div>` : ''; 
      if (!r._m) {
        const p = value(r);
        return `${groupHead}<article class="rb-milestone-card" data-milestone-card="${r.id}">${marker}<div><h4>${esc(r.title)}</h4><p>${esc(r.body || 'No additional description provided.')}</p><div class="rb-milestone-meta"><span>TASK</span><span>Due: ${esc(dateLabel(r.due_at))}</span>${r.author ? `<span>Added by ${esc(r.author)}</span>` : ''}</div></div><span class="rb-status-pill">${esc(statusLabel(r.status))}</span><div class="rb-milestone-progress"><progress max="100" value="${p}"></progress><strong>${p}%</strong></div></article>`;
      }
      const p = value(r);
      const canEdit = r.review_status === 'none' || r.review_status === 'revision_requested';
      const stage = r.stage === 'Custom Stage' ? (r.custom_stage_name || 'Custom stage') : (r.stage || 'Research milestone');
      const deadline = ({upcoming:'Upcoming',due_soon:'Due soon',overdue:'Overdue',completed:'Completed'}[r.deadline_status] || (r.overdue ? 'Overdue' : 'Upcoming'));
      const deadlineClass = r.deadline_status === 'overdue' || r.overdue ? 'rb-overdue' : '';
      const meta = `<span>${esc(r.project_title || 'Research project')}</span><span>${esc(stage)}</span><span>Deadline: ${esc(dateLabel(r.due_at))}</span>`;
      const reason = r.review_status === 'revision_requested' && r.review_reason ? `<p class="rb-form-message"><strong>Correction requested:</strong> ${esc(r.review_reason)}</p>` : (r.review_status === 'approved' && r.review_reason ? `<p class="rb-form-message"><strong>Supervisor note:</strong> ${esc(r.review_reason)}</p>` : '');
      const workLabel = WORK[r.work_status] || statusLabel(r.work_status) || 'Not started';
      const reviewLabel = REVIEW[r.review_status] || statusLabel(r.review_status) || 'Not submitted';
      const slider = canEdit ? `<label class="rb-progress-control"><span class="rb-progress-control-title">Update progress</span><span class="rb-progress-input-row"><input type="range" min="0" max="100" step="5" value="${p}" data-ms-progress="${r.id}" aria-label="Progress for ${esc(r.title)}"><output data-ms-progress-label="${r.id}">${p}%</output></span></label>` : '';
      const submit = canEdit ? `<button type="button" class="rb-outline-link rb-submit-review" data-ms-open="${r.id}" aria-expanded="${open === r.id}">${r.review_status === 'revision_requested' ? 'Update & resubmit' : 'Submit for review'}</button>` : '';
      const projectFiles = filesByProject[r.project_id] || (Number(r.project_id) === projectID ? files : []);
      const form = open === r.id && canEdit ? `<form class="rb-meeting-form rb-milestone-submit-form" data-ms-submit="${r.id}" data-ms-project="${r.project_id}"><label>Short submission note<textarea name="note" rows="3" maxlength="2000" placeholder="Summarize the work completed…"></textarea></label><label>Upload a file directly (PDF, DOCX, ZIP, CSV, code, image · max 8 MB)<input name="file" type="file" accept=".pdf,.docx,.ppt,.pptx,.xlsx,.zip,.txt,.md,.csv,.png,.jpg,.jpeg,.go,.py,.cpp,.c,.js,.html"></label>${projectFiles.length ? `<fieldset><legend>Or attach existing team files</legend>${projectFiles.map(f => `<label><input type="checkbox" name="evidence" value="${esc(f.link)}"> ${esc(f.name)}</label>`).join('')}</fieldset>` : ''}<label>Additional evidence link (optional)<input name="link" type="url" placeholder="https://…"></label><p class="rb-form-message">The milestone is shared with every confirmed teammate. Your submission and review status are tracked separately for each student.</p><div class="rb-submit-form-actions"><button class="rb-primary-button" type="submit">Submit for review <span aria-hidden="true">→</span></button><button class="rb-outline-link" type="button" data-ms-cancel="${r.id}">Cancel</button></div></form>` : '';
      const history = (r.submissions || []).length ? `<details class="rb-milestone-history"><summary>Submission history (${r.submissions.length})</summary><ol>${r.submissions.slice().reverse().map((sub, i) => `<li><strong>Submission ${r.submissions.length-i}</strong><span>${esc(dateLabel(sub.submitted_at))}</span>${sub.note ? `<p>${esc(sub.note)}</p>` : ''}${(sub.evidence || []).map(link => `<p><a href="${esc(link)}" ${link.startsWith('/api/files/') ? '' : 'target="_blank" rel="noopener noreferrer"'}>Open evidence ↗</a></p>`).join('')}<small>${sub.decision === 'pending' ? 'Pending teacher review' : `${esc(statusLabel(sub.decision))}${sub.reviewed_by ? ` · ${esc(sub.reviewed_by)}` : ''}${sub.reviewed_at ? ` · ${esc(dateLabel(sub.reviewed_at))}` : ''}`}</small>${sub.reason ? `<p class="rb-form-message"><strong>Correction reason:</strong> ${esc(sub.reason)}</p>` : ''}</li>`).join('')}</ol></details>` : '';
      return `${groupHead}<article class="rb-milestone-card rb-managed-milestone-card" data-milestone-card="${r.id}">${marker}<div class="rb-milestone-main"><div class="rb-milestone-title-row"><h4>${esc(r.title)}</h4><span class="rb-milestone-deadline ${deadlineClass}">${esc(deadline)}</span></div><p>${esc(r.body || 'No additional description provided.')}</p><div class="rb-milestone-meta">${meta}</div><div class="rb-milestone-statuses"><div class="rb-milestone-status-item"><small>Student Work</small><strong>${esc(workLabel)}</strong></div><div class="rb-milestone-status-item"><small>Teacher Review</small><strong>${esc(reviewLabel)}</strong></div></div>${reason}<div class="rb-milestone-progress"><progress max="100" value="${p}" aria-label="${p}% complete"></progress><strong>${p}%</strong></div><div class="rb-milestone-actions">${slider}${submit}</div>${form}${history}</div></article>`;
    }).join('');
    const targetID = Number((location.hash.split('/')[1] || '').split('?')[0]);
    if (targetID && location.hash.startsWith('#milestones/')) {
      const card = target.querySelector(`[data-milestone-card="${targetID}"]`);
      if (card) { card.classList.add('rb-notification-target'); card.scrollIntoView({behavior:'smooth',block:'center'}); }
    }
  }

  function meetingActions(r) {
    if (r.status !== 'pending') return '';
    const alt = r.alt_at ? `<p><strong>Your supervisor suggests ${esc(dateLabel(r.alt_at))}.</strong> ${r.alt_note ? esc(r.alt_note) : ''}</p><button type="button" class="rb-outline-link" data-mt-accept="${r.id}">Accept new time</button> <button type="button" class="rb-outline-link" data-mt-decline="${r.id}">Keep my time</button> ` : '';
    return `${alt}<button type="button" class="rb-outline-link" data-mt-withdraw="${r.id}">Withdraw request</button>`;
  }
  function renderMeetings() {
    $('#meeting-count').textContent = `${meetings.length} session${meetings.length === 1 ? '' : 's'}`;
    const target = $('#meeting-list');
    if (!meetings.length) {
      target.innerHTML = '<div class="rb-empty-illustration"><span>◷</span><strong>No meetings scheduled yet</strong><p>Send a meeting request and your supervisor’s response will appear here.</p></div>';
      return;
    }
    target.innerHTML = meetings.map(r => {
      const detail = r.status === 'rejected' || r.status === 'cancelled' ? (r.reason ? `<p><strong>Reason:</strong> ${esc(r.reason)}</p>` : '') : (r.feedback && r.status !== 'pending' ? `<p><strong>Supervisor note:</strong> ${esc(r.feedback)}</p>` : '');
      const moved = r.rescheduled_from ? `<p>Rescheduled from ${esc(dateLabel(r.rescheduled_from))}.</p>` : '';
      const sharedNotes = r.shared_notes !== undefined ? r.shared_notes : r.notes;
      const notes = sharedNotes ? `<section class="rb-meeting-shared-notes"><p><strong>Supervisor shared notes:</strong></p><p>${esc(sharedNotes)}</p>${r.shared_notes_by ? `<small>Shared by ${esc(r.shared_notes_by)} · ${esc(dateLabel(r.shared_notes_at))}</small>` : ''}</section>` : '';
      const canNote = r.status === 'scheduled' || r.status === 'completed';
      const personalNote = canNote ? `<form class="rb-meeting-personal-note" data-mt-note="${r.id}"><label>Your private notes<textarea name="notes" rows="3" maxlength="10000" placeholder="Write your personal notes for this meeting. Only you can see these.">${esc(r.personal_notes || '')}</textarea></label><button class="rb-outline-link" type="submit">Save private notes</button><small>Private notes are visible only to your account.</small></form>` : '';
      const items = (r.items || []).map(i => i.kind === 'decision' ? `<li>Decision: ${esc(i.body)}</li>` : `<li><label><input type="checkbox" data-mt-done="${i.id}" ${i.done ? 'checked' : ''}> Action: ${esc(i.body)}</label>${i.assignee_name ? ` — ${esc(i.assignee_name)}` : ''}${i.due_at ? ` · by ${esc(dateLabel(i.due_at))}` : ''}</li>`).join('');
      return `<article class="rb-meeting-item" data-meeting-id="${r.id}"><h4>${esc(r.title)}</h4><p><strong>${esc(dateLabel(r.due_at))}</strong> · ${esc(r.duration_min)} min · ${esc(statusLabel(r.status))}</p>${r.body ? `<p>${esc(r.body)}</p>` : ''}${detail}${moved}${notes}${personalNote}${items ? `<ul>${items}</ul>` : ''}${r.link && /^https?:\/\//i.test(r.link) && r.status === 'scheduled' ? `<a href="${esc(r.link)}" target="_blank" rel="noopener noreferrer">Join meeting ↗</a>` : ''}${meetingActions(r)}</article>`;
    }).join('');
    const targetID = Number((location.hash.split('/')[1] || '').split('?')[0]);
    if (targetID) {
      const card = target.querySelector(`[data-meeting-id="${targetID}"]`);
      if (card) { card.classList.add('rb-notification-target'); card.scrollIntoView({behavior:'smooth',block:'center'}); }
    }
  }

  function renderStudentCalendar() {
    const host = $('#student-meeting-calendar');
    if (!host) return;
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const first = new Date(year, month, 1);
    const days = new Date(year, month + 1, 0).getDate();
    const offset = first.getDay();
    const monthLabel = calendarMonth.toLocaleDateString([], { month: 'long', year: 'numeric' });
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const keyFor = (date) => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
    const eventsByDay = new Map();
    const monthEvents = calendarEvents.filter(event => {
      const date = new Date(Number(event.start_at || 0) * 1000);
      if (!Number.isFinite(date.getTime()) || !Number(event.start_at)) return false;
      if (date.getFullYear() !== year || date.getMonth() !== month) return false;
      const key = keyFor(date);
      if (!eventsByDay.has(key)) eventsByDay.set(key, []);
      eventsByDay.get(key).push(event);
      return true;
    }).sort((a,b) => Number(a.start_at)-Number(b.start_at));
    const todayKey = keyFor(new Date());
    let cells = dayNames.map(name => `<div class="rb-student-calendar-weekday">${name}</div>`).join('');
    for (let i=0; i<offset; i++) cells += '<div class="rb-student-calendar-day is-empty" aria-hidden="true"></div>';
    for (let day=1; day<=days; day++) {
      const key = keyFor(new Date(year, month, day));
      const dayEvents = eventsByDay.get(key) || [];
      cells += `<div class="rb-student-calendar-day${key===todayKey?' is-today':''}${dayEvents.length?' has-events':''}"><span class="rb-student-calendar-date">${day}</span>${dayEvents.slice(0,2).map(event => `<a class="rb-student-calendar-event ${event.kind==='meeting'?'is-meeting':'is-deadline'}" href="${esc(event.route || '#meetings') }" title="${esc(event.title)} · ${esc(event.project)}">${esc(event.title)}</a>`).join('')}${dayEvents.length>2?`<small class="rb-student-calendar-more">+${dayEvents.length-2} more</small>`:''}</div>`;
    }
    const remainder = (7 - ((offset + days) % 7)) % 7;
    for (let i=0; i<remainder; i++) cells += '<div class="rb-student-calendar-day is-empty" aria-hidden="true"></div>';
    const upcoming = monthEvents.length ? monthEvents.map(event => {
      const date = new Date(Number(event.start_at) * 1000);
      const label = date.toLocaleString([], { dateStyle:'medium', timeStyle:'short' });
      const kind = event.kind === 'meeting' ? 'Meeting' : 'Research deadline';
      return `<a class="rb-student-calendar-agenda-item" href="${esc(event.route || '#meetings')}"><span class="rb-student-calendar-agenda-date">${esc(label)}</span><strong>${esc(event.title)}</strong><small>${esc(kind)} · ${esc(event.project || 'Research project')} · ${esc(event.status || 'Scheduled')}</small></a>`;
    }).join('') : '<p class="rb-empty-illustration">No meetings or active deadlines in this month.</p>';
    host.innerHTML = `<div class="rb-student-calendar-toolbar"><div><h3>${esc(monthLabel)}</h3><p>${monthEvents.length} event${monthEvents.length===1?'':'s'} this month</p></div><div class="rb-student-calendar-controls"><button type="button" class="rb-outline-link" data-student-cal-step="-1" aria-label="Previous month">‹</button><button type="button" class="rb-outline-link" data-student-cal-today>Today</button><button type="button" class="rb-outline-link" data-student-cal-step="1" aria-label="Next month">›</button></div></div><div class="rb-student-calendar-grid">${cells}</div><div class="rb-student-calendar-agenda"><h4>Monthly schedule</h4>${upcoming}</div>`;
  }

  async function loadWorkspace() {
    const milestoneTarget = $('#milestone-list');
    try {
      const projects = await api('/api/projects');
      const projectList = Array.isArray(projects) ? projects : [];
      if (!projectList.length) {
        projectID = 0; records = []; milestones = []; meetings = []; files = []; filesByProject = {}; calendarEvents = []; renderMilestones(); renderMeetings(); renderStudentCalendar();
        $('#milestone-status').textContent = 'No project selected';
        return;
      }
      // Keep meeting/workspace actions attached to the first project, while
      // loading milestone data independently for every project membership.
      const project = projectList.find(p => p.supervision_status === 'accepted' || p.status === 'approved') || projectList[0];
      projectID = Number(project.id);
      filesByProject = {};
      const [rec, meetingSets, milestoneSets, calendar] = await Promise.all([
        api(`/api/workspace/${projectID}/records`),
        Promise.all(projectList.map(async p => {
          const data = await api(`/api/meetings?project_id=${Number(p.id)}`);
          return (data.meetings || []).map(m => ({...m, project_title:p.title, project_id:Number(p.id)}));
        })),
        Promise.all(projectList.map(async p => {
          const [data, projectFiles] = await Promise.all([
            api(`/api/milestones?project_id=${Number(p.id)}`),
            api(`/api/workspace/${Number(p.id)}/files`).catch(() => [])
          ]);
          filesByProject[Number(p.id)] = Array.isArray(projectFiles) ? projectFiles : [];
          return (data.milestones || []).map(m => ({...m, project_title:p.title, project_id:Number(p.id)}));
        })),
        api('/api/calendar').catch(() => [])
      ]);
      records = rec.map(r => ({...r, project_title:project.title, project_id:projectID})); milestones = milestoneSets.flat(); meetings = meetingSets.flat(); files = filesByProject[projectID] || [];
      calendarEvents = Array.isArray(calendar) ? calendar : [];
      renderMilestones(); renderMeetings(); renderStudentCalendar();
    } catch (error) {
      if (milestoneTarget) milestoneTarget.innerHTML = `<div class="rb-empty-illustration"><span>!</span><strong>Workspace unavailable</strong><p>${esc(error.message)}</p></div>`;
      $('#meeting-list').innerHTML = `<div class="rb-empty-illustration"><strong>Meetings unavailable</strong><p>${esc(error.message)}</p></div>`;
      const calendarHost = $('#student-meeting-calendar'); if (calendarHost) calendarHost.innerHTML = `<p class="rb-empty-illustration">Calendar unavailable: ${esc(error.message)}</p>`;
      $('#milestone-status').textContent = 'Could not connect';
    }
  }
  const form = $('#student-meeting-form');
  if (form) form.addEventListener('submit', async event => {
    event.preventDefault();
    const message = $('#meeting-form-message');
    const button = form.querySelector('button[type="submit"]');
    if (!projectID) { message.textContent = 'You need a project before requesting a meeting.'; return; }
    const values = new FormData(form);
    const timestamp = toEpoch(values.get('meeting_at'));
    if (!timestamp || timestamp <= Math.floor(Date.now()/1000)) { message.textContent = 'Choose a future date and time.'; return; }
    button.disabled = true; message.textContent = 'Sending your request…';
    try {
      await post('/api/meetings', {project_id:projectID, title:values.get('title'), body:values.get('body'), link:values.get('link'), due_at:timestamp, duration_min:Number(values.get('duration')) || 60});
      form.reset(); message.textContent = 'Meeting request sent. It will appear as pending until your supervisor responds.';
      await loadWorkspace();
    } catch (error) { message.textContent = error.message; }
    finally { button.disabled = false; }
  });
  const list = $('#milestone-list');
  if (list) {
    list.addEventListener('click', event => {
      const cancel = event.target.closest('[data-ms-cancel]');
      if (cancel) { open = 0; renderMilestones(); return; }
      const b = event.target.closest('[data-ms-open]');
      if (!b) return;
      open = open === Number(b.dataset.msOpen) ? 0 : Number(b.dataset.msOpen);
      renderMilestones();
    });
    list.addEventListener('input', event => {
      const r = event.target.closest('[data-ms-progress]');
      if (r) { const label = list.querySelector(`[data-ms-progress-label="${r.dataset.msProgress}"]`); if (label) label.textContent = r.value + '%'; }
    });
    list.addEventListener('change', async event => {
      const r = event.target.closest('[data-ms-progress]');
      if (!r) return;
      try { await post(`/api/milestones/${r.dataset.msProgress}/update`, {progress:Number(r.value)}); await loadWorkspace(); } catch (error) { alert(error.message); await loadWorkspace(); }
    });
    list.addEventListener('submit', async event => {
      const f = event.target.closest('[data-ms-submit]');
      if (!f) return;
      event.preventDefault();
      const data = new FormData(f);
      const evidence = data.getAll('evidence');
      const link = String(data.get('link') || '').trim();
      if (link) evidence.push(link);
      const file = data.get('file');
      const submitButton = f.querySelector('button[type="submit"]');
      if (submitButton) submitButton.disabled = true;
      try {
        if (file instanceof File && file.size > 0) {
          const projectID = Number(f.dataset.msProject || 0);
          if (!projectID) throw new Error('Could not identify the research team for this file.');
          const upload = new FormData();
          upload.append('file', file);
          upload.append('silent', '1');
          const response = await fetch(`/api/workspace/${projectID}/files`, {method:'POST', credentials:'same-origin', headers:{'X-Requested-With':'ResearchBridge'}, body:upload});
          let uploaded;
          try { uploaded = await response.json(); } catch { throw new Error('The file upload service returned an invalid response.'); }
          if (!response.ok) throw new Error(uploaded.error || 'Could not upload the milestone file.');
          evidence.push(uploaded.link);
        }
        await post(`/api/milestones/${f.dataset.msSubmit}/submit`, {note:String(data.get('note') || '').trim(), evidence});
        open = 0;
        await loadWorkspace();
      } catch (error) {
        alert(error.message);
        if (submitButton) submitButton.disabled = false;
      }
    });
  }
  const calendarHost = $('#student-meeting-calendar');
  if (calendarHost) calendarHost.addEventListener('click', event => {
    const step = event.target.closest('[data-student-cal-step]');
    if (step) { calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + Number(step.dataset.studentCalStep), 1); renderStudentCalendar(); return; }
    if (event.target.closest('[data-student-cal-today]')) { const now = new Date(); calendarMonth = new Date(now.getFullYear(), now.getMonth(), 1); renderStudentCalendar(); }
  });
    const mlist = $('#meeting-list');
  if (mlist) {
    mlist.addEventListener('submit', async event => {
      const form = event.target.closest('form[data-mt-note]');
      if (!form) return;
      event.preventDefault();
      const button = form.querySelector('button[type="submit"]');
      button.disabled = true;
      try {
        await post(`/api/meetings/${Number(form.dataset.mtNote)}/notes`, {notes:String(new FormData(form).get('notes') || ''), visibility:'private'});
        await loadWorkspace();
      } catch (error) { alert(error.message); }
      finally { button.disabled = false; }
    });
    mlist.addEventListener('click', async event => {
      const b = event.target.closest('button[data-mt-accept],button[data-mt-decline],button[data-mt-withdraw]');
      if (!b) return;
      const id = b.dataset.mtAccept || b.dataset.mtDecline || b.dataset.mtWithdraw;
      const action = b.dataset.mtAccept ? 'accept_alternative' : b.dataset.mtDecline ? 'decline_alternative' : 'withdraw';
      try { await post(`/api/meetings/${id}/reply`, {action}); await loadWorkspace(); } catch (error) { alert(error.message); }
    });
    mlist.addEventListener('change', async event => {
      const c = event.target.closest('[data-mt-done]');
      if (!c) return;
      try { await post(`/api/meeting-items/${c.dataset.mtDone}`, {done:c.checked}); } catch (error) { c.checked = !c.checked; alert(error.message); }
    });
  }
  loadWorkspace();
  window.addEventListener('hashchange', () => { const route = location.hash.split('/')[0]; if (['#milestones','#meetings'].includes(route)) loadWorkspace(); });
  setInterval(() => { if (!document.hidden && ['#milestones','#meetings'].includes(location.hash.split('/')[0]) && !open) loadWorkspace(); }, 30000);
})();
