(function () {
  'use strict';
  const root = document.getElementById('final-submission-root');
  if (!root) return;

  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const dateLabel = (seconds) => {
    if (!seconds) return 'Not recorded';
    const date = new Date(Number(seconds) * 1000);
    return Number.isNaN(date.getTime()) ? 'Not recorded' : date.toLocaleString([], {dateStyle:'medium', timeStyle:'short'});
  };
  const statusLabel = (status) => ({pending_review:'Pending Review',revision_requested:'Revision Requested',approved:'Approved'}[status] || status || 'Not submitted');
  const json = async (path, body) => {
    const response = await fetch(path, {method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-Requested-With':'ResearchBridge'},body:JSON.stringify(body)});
    const data = await response.json();
    if (response.status === 401) { location.replace('/login/student'); throw new Error('Please log in again.'); }
    if (!response.ok) throw new Error(data.error || 'The request could not be completed.');
    return data;
  };
  const get = async () => {
    const response = await fetch('/api/final-submissions', {credentials:'same-origin',headers:{'X-Requested-With':'ResearchBridge'}});
    const data = await response.json();
    if (response.status === 401) { location.replace('/login/student'); throw new Error('Please log in again.'); }
    if (!response.ok) throw new Error(data.error || 'Could not load final submissions.');
    return Array.isArray(data.projects) ? data.projects : [];
  };
  const upload = async (projectId, file) => {
    const body = new FormData();
    body.append('file', file);
    body.append('silent', '1');
    const response = await fetch(`/api/workspace/${projectId}/files`, {method:'POST',credentials:'same-origin',headers:{'X-Requested-With':'ResearchBridge'},body});
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `Could not upload ${file.name}.`);
    return {id:Number(data.id),name:file.name,link:data.link};
  };

  let projects = [];
  let current = 0;
  let busy = false;
  let messageTimer = 0;
  const notice = (message, error) => {
    const node = root.querySelector('[data-final-message]');
    if (!node) return;
    node.textContent = message;
    node.className = 'rb-final-message' + (error ? ' is-error' : '');
  };
  const selected = () => projects.find(project => Number(project.id) === Number(current)) || projects[0] || null;
  const fileCard = (file, label) => file ? `<div class="rb-final-file"><span class="rb-final-file-icon">▤</span><div><strong>${esc(label)}</strong><a href="${esc(file.link)}">${esc(file.name || 'Open attachment')} ↗</a></div></div>` : '';
  const statusPill = (status) => `<span class="rb-final-status ${status === 'approved' ? 'is-approved' : status === 'revision_requested' ? 'is-revision' : status === 'pending_review' ? 'is-pending' : 'is-neutral'}">${esc(statusLabel(status))}</span>`;

  function render() {
    const project = selected();
    if (!project) {
      root.innerHTML = `<div class="rb-final-hero"><p class="rb-final-eyebrow">PROJECT HANDOVER</p><h2>Final Submission</h2><p>Submit the complete research project package after your supervisor has approved every required milestone.</p></div><div class="rb-final-empty"><strong>No assigned project found</strong><p>Join a research team and wait for your supervisor to accept the project before preparing the final package.</p></div>`;
      return;
    }
    const versions = project.versions || [];
    const latest = versions.length ? versions[versions.length - 1] : null;
    const blocked = latest && ['pending_review','approved'].includes(latest.status);
    const canSubmit = project.eligible && !blocked;
    // When a teacher requests revisions, prefill the editor from the latest
    // reviewed version until the student saves a new draft.
    const draft = project.draft || latest || {};
    const draftFiles = draft.files || {}; 
    const latestDecision = latest ? `<section class="rb-final-decision"><div class="rb-final-decision-head"><div><p class="rb-final-eyebrow">LATEST TEACHER DECISION · VERSION ${latest.version_no}</p><h3>${statusLabel(latest.status)}</h3></div>${statusPill(latest.status)}</div>${latest.reviewed_at ? `<p>Reviewed ${esc(dateLabel(latest.reviewed_at))}${latest.reviewed_by ? ` by ${esc(latest.reviewed_by)}` : ''}.</p>` : '<p>Your supervisor has not completed the review yet.</p>'}${latest.correction_reason ? `<div class="rb-final-correction"><strong>Correction reason</strong><p>${esc(latest.correction_reason)}</p></div>` : ''}${latest.status === 'revision_requested' ? '<p class="rb-final-hint">Update the package below and submit a new version. Earlier versions and decisions will remain in the history.</p>' : ''}</section>` : '';
    const versionsHTML = versions.length ? versions.slice().reverse().map(version => {
      const f = version.files || {};
      const attachments = [fileCard(f.final_paper,'Final research paper'),fileCard(f.source_code,'Source code ZIP'),fileCard(f.dataset,'Dataset'),fileCard(f.slides,'Presentation slides'),...(f.supporting_documents || []).map(file => fileCard(file,'Supporting document'))].filter(Boolean).join('');
      return `<article class="rb-final-version"><div class="rb-final-version-head"><div><span class="rb-final-version-number">VERSION ${version.version_no}</span><h4>Submitted ${esc(dateLabel(version.submitted_at))}</h4><p>Submitted by ${esc(version.submitted_by || 'Project team')}</p></div>${statusPill(version.status)}</div><p class="rb-final-abstract">${esc(version.abstract)}</p>${version.repository_url ? `<p><strong>Repository:</strong> <a href="${esc(version.repository_url)}" target="_blank" rel="noopener noreferrer">${esc(version.repository_url)} ↗</a></p>` : ''}${version.demonstration_link ? `<p><strong>Demonstration:</strong> <a href="${esc(version.demonstration_link)}" target="_blank" rel="noopener noreferrer">Open demonstration ↗</a></p>` : ''}${version.notes ? `<p><strong>Submission note:</strong> ${esc(version.notes)}</p>` : ''}<div class="rb-final-file-grid">${attachments || '<span class="rb-final-muted">No attached files in this version.</span>'}</div>${version.reviewed_at ? `<p class="rb-final-review-meta">Reviewed ${esc(dateLabel(version.reviewed_at))}${version.reviewed_by ? ` by ${esc(version.reviewed_by)}` : ''}</p>` : ''}${version.correction_reason ? `<div class="rb-final-correction"><strong>Teacher correction reason</strong><p>${esc(version.correction_reason)}</p></div>` : ''}</article>`;
    }).join('') : '<div class="rb-final-empty"><strong>No final package submitted yet</strong><p>Save a draft at any time. Submit the final package after every required milestone has been approved.</p></div>';
    const selector = projects.length > 1 ? `<label class="rb-final-project-picker">Research project<select id="rb-final-project-select">${projects.map(p => `<option value="${p.id}" ${Number(p.id) === Number(project.id) ? 'selected' : ''}>${esc(p.title)}</option>`).join('')}</select></label>` : '';
    root.innerHTML = `
      <div class="rb-final-hero"><p class="rb-final-eyebrow">PROJECT HANDOVER</p><h2>Final Submission</h2><p>Submit your complete research package for final evaluation. This is separate from the teacher-created Final Report milestone.</p><div class="rb-final-project-meta"><div><small>PROJECT</small><strong>${esc(project.title)}</strong></div><div><small>STUDENT / PROJECT LEAD</small><strong>${esc(project.student_name || 'Not available')}</strong></div><div><small>TEAM MEMBERS</small><strong>${esc((project.team_members || []).join(', ') || project.student_name)}</strong></div><div><small>SUPERVISOR</small><strong>${esc(project.supervisor_name || 'Not assigned')}</strong></div></div>${selector}</div>
      <section class="rb-final-eligibility"><div class="rb-final-eligibility-head"><div><p class="rb-final-eyebrow">SUBMISSION CHECK</p><h3>Milestone eligibility</h3></div><span class="rb-final-status ${project.eligible ? 'is-approved' : 'is-revision'}">${project.eligible ? 'Eligible to submit' : 'Submission locked'}</span></div><div class="rb-final-stats"><div><strong>${project.total_required_milestones}</strong><span>Required milestones</span></div><div><strong>${project.approved_milestones}</strong><span>Approved</span></div><div><strong>${project.pending_milestones}</strong><span>Pending / incomplete</span></div><div><strong>${project.revision_requested_milestones}</strong><span>Revision requested</span></div></div><p class="rb-final-eligibility-message">${esc(project.eligibility_message)}</p></section>
      ${latestDecision}
      <section class="rb-final-form-section"><div class="rb-final-section-heading"><div><p class="rb-final-eyebrow">FINAL RESEARCH PACKAGE</p><h3>${latest && latest.status === 'revision_requested' ? 'Prepare revised version' : 'Submission details'}</h3></div>${latest ? `<span class="rb-final-muted">Latest: Version ${latest.version_no}</span>` : ''}</div>
        ${blocked ? `<div class="rb-final-locked">${latest.status === 'approved' ? 'Your final submission has been approved. The reviewed package is locked.' : 'Your final package is awaiting your supervisor’s review. You can update it after a revision request.'}</div>` : ''}
        <form id="rb-final-form" class="rb-final-form" data-project="${project.id}">
          <label class="rb-final-field rb-final-field-wide">Final Abstract / Project Summary <span>Required · at least 50 characters to submit</span><textarea name="abstract" rows="6" maxlength="12000" required ${blocked ? 'disabled' : ''} placeholder="Summarize the research problem, objectives, methodology, key findings and contribution…">${esc(draft.abstract || '')}</textarea></label>
          <label class="rb-final-field">GitHub Repository URL <span>Optional · HTTPS GitHub repository</span><input name="repository_url" type="url" maxlength="2000" value="${esc(draft.repository_url || '')}" ${blocked ? 'disabled' : ''} placeholder="https://github.com/owner/repository"></label>
          <label class="rb-final-field">Demonstration Link <span>Optional</span><input name="demonstration_link" type="url" maxlength="2000" value="${esc(draft.demonstration_link || '')}" ${blocked ? 'disabled' : ''} placeholder="https://…"></label>
          <label class="rb-final-field">Final Research Paper (PDF) <span>Required · PDF only · up to 8 MB</span><input name="final_paper" type="file" accept=".pdf,application/pdf" ${blocked ? 'disabled' : ''} ${draftFiles.final_paper ? '' : 'required'}>${fileCard(draftFiles.final_paper,'Saved paper')}</label>
          <label class="rb-final-field">Source Code ZIP <span>Optional · ZIP only</span><input name="source_code" type="file" accept=".zip,application/zip" ${blocked ? 'disabled' : ''}>${fileCard(draftFiles.source_code,'Saved source code')}</label>
          <label class="rb-final-field">Dataset <span>Optional · CSV, XLSX, ZIP or TXT</span><input name="dataset" type="file" accept=".csv,.xlsx,.zip,.txt" ${blocked ? 'disabled' : ''}>${fileCard(draftFiles.dataset,'Saved dataset')}</label>
          <label class="rb-final-field">Final Presentation Slides <span>Optional · PPT, PPTX or PDF</span><input name="slides" type="file" accept=".ppt,.pptx,.pdf" ${blocked ? 'disabled' : ''}>${fileCard(draftFiles.slides,'Saved slides')}</label>
          <label class="rb-final-field rb-final-field-wide">Supporting Documents <span>Optional · up to 10 files, 8 MB each</span><input name="supporting_documents" type="file" multiple accept=".pdf,.docx,.ppt,.pptx,.xlsx,.txt,.md,.csv,.png,.jpg,.jpeg" ${blocked ? 'disabled' : ''}>${(draftFiles.supporting_documents || []).map(file => fileCard(file,'Saved supporting document')).join('')}</label>
          <label class="rb-final-field rb-final-field-wide">Submission Notes <span>Optional</span><textarea name="notes" rows="3" maxlength="4000" ${blocked ? 'disabled' : ''} placeholder="Any information your supervisor should know about this package…">${esc(draft.notes || '')}</textarea></label>
          <div class="rb-final-form-actions"><button type="button" class="rb-final-secondary" id="rb-final-save-draft" ${blocked ? 'disabled' : ''}>Save as Draft</button><button type="submit" class="rb-final-primary" ${canSubmit ? '' : 'disabled'}>${latest && latest.status === 'revision_requested' ? 'Submit Revised Version' : 'Submit Final Project'}</button></div>
          <p class="rb-final-form-note">The final paper PDF is required. File type, project ownership and milestone eligibility are checked again by the server before submission.</p><p class="rb-final-message" data-final-message role="status" aria-live="polite"></p>
        </form>
      </section>
      <section class="rb-final-history"><div class="rb-final-section-heading"><div><p class="rb-final-eyebrow">AUDIT TRAIL</p><h3>Submission version history</h3></div><span class="rb-final-muted">${versions.length} version${versions.length === 1 ? '' : 's'}</span></div>${versionsHTML}</section>`;
    const picker = root.querySelector('#rb-final-project-select');
    if (picker) picker.addEventListener('change', () => { current = Number(picker.value); render(); });
    const form = root.querySelector('#rb-final-form');
    const save = root.querySelector('#rb-final-save-draft');
    if (save) save.addEventListener('click', () => saveDraft(form));
    if (form) form.addEventListener('submit', submitFinal);
  }

  async function collectInput(form, forSubmit) {
    const projectId = Number(form.dataset.project);
    const project = selected();
    const previous = (project && project.draft && project.draft.files) ||
      (project && project.versions && project.versions.length ? project.versions[project.versions.length - 1].files : {}) || {};
    const files = {
      final_paper: previous.final_paper || null,
      source_code: previous.source_code || null,
      dataset: previous.dataset || null,
      slides: previous.slides || null,
      supporting_documents: [...(previous.supporting_documents || [])]
    };
    const fieldNames = ['final_paper','source_code','dataset','slides'];
    for (const name of fieldNames) {
      const file = form.elements[name]?.files?.[0];
      if (file) files[name] = await upload(projectId, file);
    }
    const supports = form.elements.supporting_documents?.files || [];
    if (supports.length) {
      if (files.supporting_documents.length + supports.length > 10) throw new Error('You can attach up to 10 supporting documents in total.');
      for (const file of supports) files.supporting_documents.push(await upload(projectId, file));
    }
    const data = new FormData(form);
    return {
      project_id:projectId,
      abstract:String(data.get('abstract') || '').trim(),
      repository_url:String(data.get('repository_url') || '').trim(),
      demonstration_link:String(data.get('demonstration_link') || '').trim(),
      notes:String(data.get('notes') || '').trim(),
      files
    };
  }

  async function saveDraft(form) {
    if (busy || !form) return;
    busy = true;
    const button = root.querySelector('#rb-final-save-draft');
    if (button) button.disabled = true;
    notice('Uploading selected documents and saving the draft…');
    try {
      const data = await collectInput(form, false);
      const result = await json('/api/final-submissions/draft', data);
      notice(result.message || 'Draft saved.');
      await refresh();
    } catch (error) { notice(error.message, true); }
    finally { busy = false; if (button && document.getElementById('rb-final-save-draft')) button.disabled = false; }
  }

  async function submitFinal(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const project = selected();
    if (!project || !project.eligible) { notice(project?.eligibility_message || 'Final submission is not eligible yet.', true); return; }
    if (project.latest_version_status && ['pending_review','approved'].includes(project.latest_version_status)) { notice('This submission cannot be changed while it is pending review or after approval.', true); return; }
    const abstract = String(new FormData(form).get('abstract') || '').trim();
    if (abstract.length < 50) { notice('Write a project abstract of at least 50 characters.', true); return; }
    const savedPaper = project.draft?.files?.final_paper || (project.versions?.length ? project.versions[project.versions.length - 1].files?.final_paper : null);
    if (!form.elements.final_paper.files.length && !savedPaper) { notice('Upload the required final research paper PDF.', true); return; }
    if (!window.confirm('Submit the complete final research package to your assigned supervisor?')) return;
    busy = true;
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    notice('Uploading selected documents and submitting the final project…');
    try {
      const data = await collectInput(form, true);
      const result = await json('/api/final-submissions/submit', data);
      notice(`Version ${result.version_no} submitted to your supervisor.`);
      await refresh();
    } catch (error) { notice(error.message, true); }
    finally { busy = false; if (button && document.getElementById('rb-final-form')) button.disabled = false; }
  }

  async function refresh() {
    if (!root || busy && document.activeElement?.id === 'rb-final-project-select') return;
    try {
      projects = await get();
      if (!projects.some(p => Number(p.id) === Number(current))) current = projects[0]?.id || 0;
      render();
    } catch (error) {
      root.innerHTML = `<div class="rb-final-hero"><p class="rb-final-eyebrow">PROJECT HANDOVER</p><h2>Final Submission</h2></div><div class="rb-final-error">${esc(error.message)}</div>`;
    }
  }

  refresh();
  window.addEventListener('hashchange', () => { if (location.hash === '#final-submission') refresh(); });
  window.addEventListener('focus', () => { if (location.hash === '#final-submission') refresh(); });
  window.setInterval(() => { if (!document.hidden && location.hash === '#final-submission' && !busy) refresh(); }, 30000);
})();
