"use strict";
const content=document.getElementById('research-content'),statusNode=document.getElementById('app-status'),editor=document.getElementById('editor');
const h=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const words=value=>String(value||'').replaceAll('_',' ');
const date=(value,ms=false)=>value?new Date(ms?value:value*1000).toLocaleString(): 'Not scheduled';
const pad=value=>String(value).padStart(2,'0');
const S={user:null,profile:{},capacity:null,projects:[],proposals:[],notifications:[],records:[],members:[],files:[],permissions:{},project:0,module:'team',page:'overview',version:0,finalSubmissionFilter:0,finalSubmissionTarget:0};
const teacher=()=>S.user?.role==='teacher';
const teacherHiddenKinds=['task','note','paper','evaluation','correction'];
const moduleHiddenForTeacher=k=>teacher()&&teacherHiddenKinds.includes(k);
const modules={
 team:['Assigned Teams','Team members and their assigned project.'],
 milestone:['Milestone Review','Set research stages, record progress and approve completed work.'],
 task:['Team Workspace','Assign tasks and record the next steps for this team.'],
 submission:['Submission Review','Review reports, source code and successive submission versions.'],
 feedback:['Feedback','Share comments, corrections and approval with your students.'],
 extension:['Deadline Extension Review','Review deadline requests when assigned this responsibility.'],
 contribution:['Contribution Review','Review each member’s recorded work and evidence.'],
 paper:['Paper Review','Discuss papers, reading notes and related work.'],
 experiment:['Experiment Review','Review methods, observations and experiment results.'],
 meeting:['Meeting Management','Request or schedule meetings. Scheduled bookings reserve one hour.'],
 note:['Meeting Notes','Write decisions and link them to assigned follow-up tasks.'],
 blocker:['Blocker Support','Record a problem and receive advice from your supervisor.'],
 final_submission:['Final Submission Review','Review complete research packages submitted after all required milestones are approved.'],
 evaluation:['Evaluation','Record a mark out of 100 against explicit criteria when assigned as reviewer.'],
 correction:['Final Corrections Review','Check revisions and record completion decisions.'],
 mentorship:['Mentorship Support','Record mentoring guidance and follow-up feedback.'],
 publication:['Publication Tracking','Track writing, revision, submission and publication progress.'],
 showcase:['Project Showcase','Share a project demo within this project workspace.'],
 files:['Files & Versions','Upload reports, slides and code. Earlier uploads remain available.'],
 progress:['Progress Monitoring','See milestone progress, completed tasks and upcoming deadlines.'],
 permissions:['Review Responsibilities','The project owner assigns evaluation and deadline-extension responsibilities.'],
 budget_requests:['Research Budget Requests','Review student spending requests. Accepted requests count toward the approved budget total.'],
 research:['Advanced Research Portal','Search academic literature, save papers and prepare literature-review notes.'],
 logs:['View Logs','Review activity and research log entries submitted by students in your assigned projects.'],
 opportunity:['Opportunity Board','Post paid or unpaid research openings and application instructions.'],
 lab:['Lab Pages','Manage your lab/group description, members, projects and recruitment.'],
 campus_problem:['Campus Problem Bank','Turn real campus problems into research and project ideas.']
};
const toolIcons={"team": "👥", "milestone": "🚩", "task": "📋", "submission": "📤", "feedback": "💬", "extension": "⏳", "contribution": "📊", "paper": "📚", "experiment": "🧪", "meeting": "📅", "note": "📝", "blocker": "🛟", "final_submission": "🎓", "evaluation": "✅", "correction": "✏️", "mentorship": "🤝", "publication": "📰", "showcase": "🖥️", "files": "📁", "progress": "📈", "permissions": "🔐", "budget_requests": "💰", "opportunity": "💡", "lab": "🔬", "campus_problem": "🏫", "logs": "📜"};
const globalKinds=['opportunity','lab','campus_problem','research'];
const studentKinds=['submission','extension','contribution','paper','experiment','meeting','blocker','correction','publication','note'];
function notice(message,error=false){statusNode.textContent=message;statusNode.classList.toggle('error',error);}
async function api(path,data,method){const options={credentials:'same-origin'};if(data!==undefined){options.method=method||'POST';options.headers={'X-Requested-With':'ResearchBridge'};if(data instanceof FormData) options.body=data;else {options.headers['Content-Type']='application/json';options.body=JSON.stringify(data)}}const response=await fetch(path,options);if(response.status===401){location.replace('/login/'+(teacher()?'teacher':'student'));throw Error('Your session expired. Please log in.')}let result;try{result=await response.json()}catch{throw Error('The server did not return a valid response. Please try again.')}if(!response.ok)throw Error(result.error||'Request failed.');return result;}
// Load a project's complete team from both authorized sources and merge by user ID.
async function loadProjectMembers(projectID) {
    const results = await Promise.allSettled([
        api('/api/workspace/' + projectID + '/members'),
        api('/api/projects/' + projectID + '/team-academics')
    ]);

    const merged = new Map();

    for (const result of results) {
        if (result.status !== 'fulfilled' || !Array.isArray(result.value)) {
            continue;
        }

        for (const member of result.value) {
            const id = Number(member.id ?? member.user_id ?? 0);
            const key = id || String(member.email || member.name || 'unknown-member');

            const previous = merged.get(key) || {};
            merged.set(key, {
                ...previous,
                ...member,
                id: id || previous.id || 0,
                name: member.name || previous.name || 'Unknown member'
            });
        }
    }

    return [...merged.values()].sort((a, b) =>
        String(a.name).localeCompare(String(b.name))
    );
}
function blank(title,description){return `<div class="empty"><span class="empty-icon" aria-hidden="true">♧</span><h3>${h(title)}</h3><p>${h(description)}</p></div>`}
function heading(title,description){document.getElementById('page-title').textContent=title;return `<div class="heading"><p>${h(description)}</p></div>`}
function badge(status){return `<span class="badge ${h(status)}">${h(words(status))}</span>`}
function proposalDetails(project) {
    if (
        project.proposal_started !== true &&
        project.proposal_started !== 1
    ) {
        return "";
    }

    const items = [
        ["Problem Statement", project.problem_statement],
        ["Aim and Objectives", project.objectives],
        ["Proposed Methodology", project.methodology],
        ["Expected Outcomes and Contribution", project.expected_outcomes],
        ["Scope and Limitations", project.scope_limitations]
    ].filter(([, value]) => String(value || "").trim());

    if (!items.length) {
        return "";
    }

    return `
        <details class="proposal-detail-panel">
            <summary>Read full research plan</summary>
            <dl>
                ${items.map(([label, value]) => `
                    <div>
                        <dt>${h(label)}</dt>
                        <dd>${h(value)}</dd>
                    </div>
                `).join("")}
            </dl>
        </details>
    `;
}

function projectCard(project, review = false) {
    return `
        <article class="project-card">
            <div class="card-top">
                <div>
                    <p class="eyebrow">
                        ${h(project.supervision_status === "pending" ? "Supervision request" : (project.area || "Research proposal"))}
                    </p>
                    <h3>${h(project.title)}</h3>
                </div>

                ${badge(project.supervision_status === "pending" ? "supervision pending" : project.status)}${project.supervision_status === 'accepted' ? '<span class="badge approved">Supervision accepted</span>' : ''}
            </div>

            <p class="mini">
                ${teacher()
                    ? "Student: " + h(project.student)
                    : "Research team project"}
            </p>

            ${project.supervision_status !== "pending" && project.abstract
                ? `<p class="record-body">${h(project.abstract)}</p>`
                : ""}

            ${proposalDetails(project)}

            ${project.feedback
                ? `<div class="feedback-box">
                    <strong>Supervisor feedback</strong><br>
                    ${h(project.feedback)}
                   </div>`
                : ""}

            <div class="actions">
                ${teacher() && project.supervision_status === "pending"
                    ? `<button class="button" data-supervision-review="${project.id}">Review supervision request →</button>`
                    : teacher() && project.status === "submitted"
                    ? `<button class="button" data-review-project="${project.id}">Review full proposal →</button>`
                    : ""}

                <a
                    class="button secondary"
                    href="#projects/${project.id}/team"
                >Open research workspace →</a>
            </div>
        </article>
    `;
}
function featureNavigation(){
 // Keep team coordination separate, and place every research/review tool together.
 // Removed from navigation: Blocker Support, Deadline Extension Review,
 // and Contribution Review (as requested).
 // Team Workspace (task) and Meeting Notes (note) were removed from the teacher dashboard.
 const workflow=['feedback','progress','logs'];
 const researchReviews=[
  'research','submission','experiment','permissions','budget_requests'
 ];
 const link=k=>`<a href="#tools/${k}" data-tool="${k}"><span class="menu-emoji" aria-hidden="true">${toolIcons[k]||"🔹"}</span> ${h(modules[k][0])}</a>`;
 const researchReviewLinks=researchReviews.map(link).join('');
 const supervisorLinks=teacher()
  ? '<a href="#tools/ethics_review" data-tool="ethics_review"><span class="menu-emoji" aria-hidden="true">🛡️</span> Research Ethics & Approval</a><a href="#research-tool-reviews" data-open-tool-reviews="true"><span class="menu-emoji" aria-hidden="true">🧾</span> Research Tool Reviews</a>'
  : '';
 const nav=document.getElementById('tools-nav');
 if(!nav)return;
 nav.innerHTML=
  '<p class="tool-group-label">TEAM WORKFLOW</p>'+workflow.map(link).join('')+
  '<p class="tool-group-label">RESEARCH & REVIEWS</p>'+researchReviewLinks+supervisorLinks;
}
async function renderOverview(){
 const ticket=++S.version;
 content.innerHTML='<p class="loading">Loading your dashboard…</p>';
 try {
 const bundles=await Promise.all(S.projects.map(async p=>({project:p,records:await api('/api/workspace/'+p.id+'/records')})));
 if(ticket!==S.version)return;
 const rows=bundles.flatMap(b=>b.records.map(r=>({...r,project_id:b.project.id,project_title:b.project.title})));
 const pending=S.proposals.filter(p=>p.status==='submitted'), approved=S.projects.filter(p=>p.status==='approved');
 const milestones=rows.filter(r=>r.kind==='milestone'),progress=milestones.length?Math.round(milestones.reduce((n,r)=>n+r.progress,0)/milestones.length):null;
 const upcoming=rows.filter(r=>r.due_at>Date.now()/1000&&!['completed','approved','rejected','cancelled','closed'].includes(r.status)).sort((a,b)=>a.due_at-b.due_at);
 const meeting=upcoming.find(r=>r.kind==='meeting'&&r.status==='scheduled'),deadline=upcoming.find(r=>r.kind!=='meeting');
 const latest=S.projects[0],tasks=rows.filter(r=>r.kind==='task'&&!['completed','cancelled'].includes(r.status));
 const stat=(label,value,link,text)=>`<article class="stat"><p>${label}</p><strong>${h(value)}</strong><a href="${link}">${text} →</a></article>`;
 content.innerHTML=`<section class="hero thesis-hero" tabindex="0" aria-label="Research overview. Hover or focus to see supervision details."><div class="hero-shape"></div><div class="hero-copy"><p class="eyebrow">FROM IDEAS TO IMPACT</p><h2>Welcome to ThesisNest!</h2><p>${teacher()?'Guide your teams, shape their ideas, and inspire the next discovery.':'Keep your team, research and next steps together.'}</p><a class="button hero-button" href="#profile">Set up your profile →</a><button class="reveal-toggle" aria-expanded="false" aria-controls="supervision-details">View supervision details →</button></div><div class="supervision-reveal" id="supervision-details"><h3>${teacher()?'Your Supervision':'Your Research'}</h3><dl><div><a class="supervision-item-link" href="#tools/team"><dt>Assigned Teams <span aria-hidden="true">↗</span></dt><dd>${S.projects.length?S.projects.length+' research teams':'No teams assigned yet'}</dd></a></div><div><a class="supervision-item-link" href="#profile"><dt>Research Interests <span aria-hidden="true">↗</span></dt><dd>${h(S.profile.interests||'Add your research interests')}</dd></a></div><div><a class="supervision-item-link" href="${latest?'#projects/'+latest.id+'/team':'#requests'}"><dt>Current Research Topic <span aria-hidden="true">↗</span></dt><dd>${h(latest?.title||'No topic assigned yet')}</dd></a></div></dl><p class="mini supervision-open-hint">Select a row to open its section. Saved changes appear here when you return.</p></div></section>
 <section class="stats dashboard-stats" aria-label="Research summary">${stat('ASSIGNED TEAMS',S.projects.length||'No teams yet','#tools/team','View teams')}${stat('PROPOSALS',pending.length?pending.length+' awaiting review':'No pending proposals','#proposals','Review proposals')}${stat('PROGRESS',progress===null?'Not started':progress+'%','#tools/progress','View milestones')}${stat('NEXT DEADLINE',deadline?new Date(deadline.due_at*1000).toLocaleDateString():'Not scheduled',deadline?'#projects/'+deadline.project_id+'/'+deadline.kind:'#tools/milestone','View deadlines')}</section>
 <div class="dashboard-columns"><div><section class="panel"><h2>Current Projects</h2>${latest?S.projects.slice(0,3).map(p=>projectCard({...p,...S.proposals.find(x=>x.id===p.id)})).join(''):blank('Your supervision starts here.','Students can select you as supervisor when submitting their proposals.')}<a class="record-link" href="#requests">View supervision requests →</a></section><section class="panel"><h2>Getting Started</h2><a class="getting-step" href="#profile"><span>1</span><div><strong>Complete your profile</strong><p>Add your research interests and expertise.</p></div></a><a class="getting-step" href="#requests"><span>2</span><div><strong>Review supervision requests</strong><p>Read proposals and accept or request corrections.</p></div></a><a class="getting-step" href="#tools/milestone"><span>3</span><div><strong>Plan your team's next steps</strong><p>Set milestones, assign tasks and share feedback.</p></div></a></section></div>
 <div><section class="panel"><h2>Next Meeting</h2>${meeting?`<h3>${h(meeting.title)}</h3><p>${h(date(meeting.due_at))}</p><p class="subtle">${h(meeting.project_title)}</p>`:'<h3>No meeting scheduled</h3><p class="subtle">Your confirmed meetings will appear here.</p>'}<a class="record-link" href="${meeting?'#projects/'+meeting.project_id+'/meeting':'#tools/meeting'}">View meetings →</a></section><section class="panel"><h2>Pending Reviews</h2><p>${pending.length} supervision requests · ${rows.filter(r=>r.status==='pending'&&r.author_id!==S.user.id).length} work records</p><a class="record-link" href="#review">Open review queue →</a> </section><section class="panel"><h2>Recent Activity</h2>${S.notifications.length?S.notifications.slice(0,4).map(n=>`<a class="activity-item" data-notification-id="${Number(n.id)}" href="${h(teacherNotificationLink(n))}">${h(n.message)}<p>${h(date(n.created_at))}</p></a>`).join(''):'<p class="subtle">No activity yet. Team updates and submissions will appear here.</p>'}<a class="record-link" href="#review">All notifications →</a></section></div></div>`;
 }catch(error){if(ticket===S.version){content.innerHTML=blank('Could not load dashboard.', 'Refresh the page to try again.');notice(error.message,true)}}
}
async function renderSupervision() {
    const ticket = S.version;

    const pending = S.proposals.filter(
        project => project.supervision_status === 'pending'
    );
    const approved = S.projects.filter(
        project => project.status === 'approved'
    );
    const latest = S.projects[0];

    // Load complete team membership for every assigned project.
    const memberEntries = await Promise.all(
        S.projects.map(async project => {
            try {
                return [
                    project.id,
                    await loadProjectMembers(project.id)
                ];
            } catch (error) {
                console.error(
                    'Could not load team members for project:',
                    project.id,
                    error
                );
                return [project.id, []];
            }
        })
    );

    if (ticket !== S.version) return;

    const teamMembers = Object.fromEntries(memberEntries);

    const projectRows = S.projects.length
        ? S.projects.map(project => {
            const members = teamMembers[project.id] || [];
            const memberNames = members.length
                ? members.map(member => h(member.name)).join(', ')
                : 'Member information unavailable';

            return `
                <article class="project-card">
                    <div class="card-top">
                        <div>
                            <p class="eyebrow">ASSIGNED RESEARCH</p>
                            <h3>${h(project.title)}</h3>
                        </div>
                        ${badge(project.status)}
                    </div>

                    <p class="mini">${h(project.area || 'Research project')}</p>

                    <div class="team-member-summary">
                        <strong>Team Members (${members.length})</strong>
                        <p>${memberNames}</p>
                    </div>

                    <a class="button secondary"
                       href="#projects/${project.id}/team">
                        View team details →
                    </a>
                </article>
            `;
        }).join('')
        : blank(
            'No assigned teams yet.',
            'Accepted supervision projects will appear here.'
        );

    const requestRows = pending.length
        ? pending.map(project => projectCard(project, true)).join('')
        : blank(
            'No pending supervision requests.',
            'New student requests will appear here after a supervision request is sent.'
        );

    if (ticket !== S.version) return;

    content.innerHTML =
        heading(
            'Your Supervision',
            'Everything you are currently supervising, reviewing and guiding in one place.'
        ) +
        `
        <section class="stats dashboard-stats supervision-summary"
                 aria-label="Supervision summary">
            <article class="stat">
                <p>ASSIGNED TEAMS</p>
                <strong>${h(S.projects.length)}</strong>
                <a href="#tools/team">View teams →</a>
            </article>
            <article class="stat">
                <p>PENDING REQUESTS</p>
                <strong>${h(pending.length)}</strong>
                <a href="#requests">Review requests →</a>
            </article>
            <article class="stat">
                <p>APPROVED PROJECTS</p>
                <strong>${h(approved.length)}</strong>
                <a href="#proposals">Proposal review →</a>
            </article>
            <article class="stat">
                <p>CURRENT TOPIC</p>
                <strong>${h(latest?.title || 'Not assigned')}</strong>
                <a href="#tools/team">Open workspace →</a>
            </article>
        </section>

        <div class="dashboard-columns">
            <div>
                <section class="panel">
                    <div class="section-title">
                        <h2>Assigned Research Teams</h2>
                        <span>${S.projects.length} ${S.projects.length === 1 ? 'team' : 'teams'}</span>
                    </div>
                    ${projectRows}
                </section>

                <section class="panel">
                    <div class="section-title">
                        <h2>Pending Supervision Requests</h2>
                        <span>${pending.length} pending</span>
                    </div>
                    ${requestRows}
                    <a class="record-link" href="#requests">
                        Open all supervision requests →
                    </a>
                </section>
            </div>

            <div>
                <section class="panel">
                    <h2>Your Research Profile</h2>
                    <p class="eyebrow">RESEARCH INTERESTS</p>
                    <p class="record-body">
                        ${h(S.profile.interests || 'Add your research interests from My Profile.')}
                    </p>
                    <p class="eyebrow">EXPERTISE / SKILLS</p>
                    <p class="record-body">
                        ${h(S.profile.expertise || 'Add your expertise and skills from My Profile.')}
                    </p>
                    <a class="record-link" href="#profile">Edit research profile →</a>
                </section>

                <section class="panel">
                    <h2>Supervision Shortcuts</h2>
                    <a class="getting-step" href="#requests">
                        <span>1</span>
                        <div>
                            <strong>Review requests</strong>
                            <p>Accept, reject or ask students for corrections.</p>
                        </div>
                    </a>
                    <a class="getting-step" href="#tools/milestone">
                        <span>2</span>
                        <div>
                            <strong>Track milestones</strong>
                            <p>Follow research stages and progress.</p>
                        </div>
                    </a>
                    <a class="getting-step" href="#tools/files">
                        <span>3</span>
                        <div>
                            <strong>Review files & feedback</strong>
                            <p>Open submitted files, versions and feedback.</p>
                        </div>
                    </a>
                    <a class="getting-step" href="#tools/meeting">
                        <span>4</span>
                        <div>
                            <strong>Manage meetings</strong>
                            <p>Schedule and review supervision meetings.</p>
                        </div>
                    </a>
                </section>
            </div>
        </div>
        `;
}

function renderProposals(requests=false){const rows=requests?S.proposals.filter(p=>p.supervision_status==='pending'):S.proposals.filter(p=>p.status==='submitted');content.innerHTML=heading(requests?'Supervision Requests':'Proposal Review',requests?'Accept supervision requests, decline them or ask for corrections.':'Review proposals and track your decisions.')+(rows.length?rows.map(p=>projectCard(p,true)).join(''):blank(requests?'No pending supervision requests.':'No proposals assigned yet.','A student must select you as supervisor and submit a proposal before it appears here.'));}
function renderTeacherResearchPortal(){
 S.project=0;
 content.innerHTML=heading('Advanced Research Portal','Search academic literature, compare sources, save papers and prepare literature-review notes.')+`<article class="research-feature-card teacher-research-portal"><header class="research-feature-header"><p class="research-eyebrow">RESEARCH DISCOVERY WORKSPACE</p><h2>Advanced Research Portal</h2><p>Search OpenAlex, Semantic Scholar, arXiv and Crossref. Use Google Scholar and IEEE Xplore links for publisher-side discovery.</p></header><section class="advanced-search-panel"><form id="advanced-research-form"><label for="advanced-research-query">Research topic or keywords</label><div class="advanced-search-row"><input id="advanced-research-query" type="search" maxlength="200" placeholder="e.g. explainable AI for medical diagnosis" required><button class="advanced-primary-button" id="advanced-research-submit" type="submit">Search papers</button></div><div class="advanced-filter-grid"><div><label for="advanced-research-source">Academic source</label><select id="advanced-research-source"><option value="all">All API sources</option><option value="openalex">OpenAlex</option><option value="semantic">Semantic Scholar</option><option value="arxiv">arXiv</option><option value="crossref">Crossref</option></select></div><div><label for="advanced-year-from">Year from</label><input id="advanced-year-from" type="number" min="1900" max="2100" placeholder="Any"></div><div><label for="advanced-year-to">Year to</label><input id="advanced-year-to" type="number" min="1900" max="2100" placeholder="Any"></div><div><label for="advanced-min-citations">Minimum citations</label><input id="advanced-min-citations" type="number" min="0" max="1000000" value="0"></div><div><label for="advanced-sort">Sort results</label><select id="advanced-sort"><option value="citations">Most cited</option><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></div></div></form><p id="advanced-research-status" class="research-feature-status" role="status" aria-live="polite"></p><div id="advanced-research-source-status" class="advanced-source-status"></div><div class="advanced-external-links"><a class="advanced-secondary-button" id="teacher-scholar-link" target="_blank" rel="noopener noreferrer">Search Google Scholar ↗</a><a class="advanced-secondary-button" id="teacher-ieee-link" target="_blank" rel="noopener noreferrer">Search IEEE Xplore ↗</a></div></section><section class="advanced-results-section"><div class="advanced-results-heading"><div><h3>Search results</h3><p id="advanced-results-count">Search across academic databases.</p></div><div class="advanced-export-actions"><button type="button" class="advanced-secondary-button" id="advanced-export-apa">Export APA references (.txt)</button><button type="button" class="advanced-secondary-button" id="advanced-export-bibtex">Export BibTeX (.bib)</button></div></div><div id="advanced-research-results" class="advanced-paper-grid" aria-live="polite"></div><div class="advanced-pagination"><button type="button" id="advanced-prev-page" class="advanced-secondary-button" disabled>Previous</button><span id="advanced-page-label">Page 1</span><button type="button" id="advanced-next-page" class="advanced-secondary-button" disabled>Next</button></div></section><section class="advanced-saved-section"><div class="advanced-results-heading"><div><p class="research-eyebrow">PERSONAL LIBRARY</p><h3>My Research & Literature Review</h3><p>Your saved papers and notes are private to your account.</p></div><span id="advanced-saved-count" class="advanced-count">0 saved</span></div><p id="advanced-saved-status" class="research-feature-status" role="status"></p><div id="advanced-saved-papers" class="advanced-paper-grid"></div></section></article>`;
 const q=document.getElementById('advanced-research-query');
 const scholar=document.getElementById('teacher-scholar-link'), ieee=document.getElementById('teacher-ieee-link');
 const updateExternal=()=>{const term=encodeURIComponent(q.value.trim());scholar.href='https://scholar.google.com/scholar?q='+term;ieee.href='https://ieeexplore.ieee.org/search/searchresult.jsp?queryText='+term};
 q.addEventListener('input',updateExternal);updateExternal();
 document.dispatchEvent(new CustomEvent('researchbridge:mount-advanced-research'));
}
async function renderStudentLogs(){
 const ticket=S.version;
 content.innerHTML=heading('View Logs','Review saved research activity and work records from students in your assigned projects.')+'<p class="loading">Loading student logs…</p>';
 try{
  const logs=await api('/api/teacher/student-logs');
  if(ticket!==S.version)return;
  if(!Array.isArray(logs))throw Error('The server returned an invalid logs response.');
  const projectOptions=[...new Map(logs.map(x=>[Number(x.project_id),x.project_name])).entries()].sort((a,b)=>String(a[1]).localeCompare(String(b[1])));
  const studentOptions=[...new Set(logs.map(x=>String(x.student_name||'Unknown student')))].sort((a,b)=>a.localeCompare(b));
  content.innerHTML=heading('View Logs','Review saved research activity and work records from students in your assigned projects.')+`
   <section class="panel student-logs-filters">
    <div class="grid-two">
     <label class="field">Project<select id="student-log-project"><option value="">All assigned projects</option>${projectOptions.map(([id,name])=>`<option value="${id}">${h(name)}</option>`).join('')}</select></label>
     <label class="field">Student<select id="student-log-student"><option value="">All students</option>${studentOptions.map(name=>`<option value="${h(name)}">${h(name)}</option>`).join('')}</select></label>
    </div>
    <label class="field">Search logs<input id="student-log-search" type="search" placeholder="Search project, student, title or details"></label>
    <p class="mini" id="student-log-count" role="status">${logs.length} log entries</p>
   </section>
   <div id="student-log-results" class="student-log-results"></div>`;
  const project=document.getElementById('student-log-project');
  const student=document.getElementById('student-log-student');
  const search=document.getElementById('student-log-search');
  const results=document.getElementById('student-log-results');
  const count=document.getElementById('student-log-count');
  const draw=()=>{
   const query=search.value.trim().toLowerCase();
   const visible=logs.filter(item=>
    (!project.value||String(item.project_id)===project.value)&&
    (!student.value||String(item.student_name||'Unknown student')===student.value)&&
    (!query||[item.project_name,item.student_name,item.category,item.title,item.details,item.status].some(v=>String(v||'').toLowerCase().includes(query)))
   );
   count.textContent=`${visible.length} of ${logs.length} log entries`;
   results.innerHTML=visible.length?visible.map(item=>`<article class="panel student-log-card">
    <div class="card-top"><div><p class="eyebrow">${h(item.category||'Student activity')}</p><h3>${h(item.title||'Untitled log')}</h3></div>${badge(item.status||'Logged')}</div>
    <p class="mini"><strong>Student:</strong> ${h(item.student_name||'Unknown student')} · <strong>Project:</strong> ${h(item.project_name||'Research project')}</p>
    <p class="mini"><strong>Date:</strong> ${h(date(item.created_at))}</p>
    ${item.details?`<details class="student-log-details"><summary>View log details</summary><pre>${h(item.details)}</pre></details>`:''}
   </article>`).join(''):blank('No matching logs.','Try another project, student or search term.');
  };
  [project,student].forEach(el=>el.addEventListener('change',draw));
  search.addEventListener('input',draw);
  draw();
 }catch(error){if(ticket===S.version){content.innerHTML=heading('View Logs','Review student activity in your assigned projects.')+blank('Could not load student logs.',error.message);notice(error.message,true)}}
}

async function openTool(k, options={}){
 if(!modules[k]||moduleHiddenForTeacher(k)){location.hash='#overview';return}
 S.module=k;
 if(k==='final_submission'&&teacher())S.finalSubmissionTarget=Number(options.meeting)||0;
 if(k==='logs'&&teacher()){await renderStudentLogs();return;}
 if(teacher()&&(k==='milestone'||k==='meeting')&&window.RBTeacherWM){await window.RBTeacherWM.open(k,{project:S.projects.some(p=>p.id===S.project)?S.project:0,meeting:Number(options.meeting)||0});return}
 if(k==='research'){renderTeacherResearchPortal();return;}
 if(globalKinds.includes(k)){S.project=0;await loadWorkspace();return}
 S.project=S.projects.some(p=>p.id===S.project)?S.project:S.projects[0]?.id||0;
 if(!S.project){content.innerHTML=heading(modules[k][0],modules[k][1])+blank('No assigned team yet.','This feature becomes available when a student selects you as supervisor and submits a proposal.')+'<a class="button secondary" href="#requests">View supervision requests →</a>';return}
 await loadWorkspace();
}
function workspaceShell(){let choices=S.projects.map(p=>`<option value="${p.id}" ${S.project===p.id?'selected':''}>${h(p.title)}</option>`).join('');choices+=`<option value="0" ${S.project===0?'selected':''}>Research resources — Opportunities, Labs & Campus problems</option>`;const kinds=(S.project?Object.keys(modules).filter(k=>!globalKinds.includes(k)):globalKinds).filter(k=>!moduleHiddenForTeacher(k));return heading(modules[S.module][0],'Choose a project to manage its research work.')+`<div class="workspace-toolbar"><label class="field">Project or research resources<select id="project-picker">${choices}</select></label>${!teacher()?'<a class="button secondary" href="/workspace/student#projects">Create or submit a proposal →</a>':''}</div><div id="module-body"></div>`}
function recordCard(record) {
    const canEdit = teacher()
        ? (S.project > 0 || record.author_id === S.user.id)
        : (
            record.author_id === S.user.id &&
            ["pending", "changes_requested"].includes(record.status)
        );

    const progress = [
        "milestone",
        "publication",
        "task"
    ].includes(record.kind);

    const project = S.projects.find(
        p => p.id === S.project
    );

    const showTeamDetails =
        teacher() &&
        S.project > 0 &&
        (record.kind === "correction" || record.parent_id);

    const teamDetails = showTeamDetails
        ? `
            <div class="revision-team-details">
                <p>
                    <strong>Project:</strong>
                    ${h(project?.title || "Research project")}
                </p>

                <p>
                    <strong>Team Members:</strong>
                    ${
                        S.members.length
                            ? S.members.map(m => h(m.name)).join(", ")
                            : "No member information available"
                    }
                </p>

                <p>
                    <strong>Submitted by:</strong>
                    ${h(record.author || "Unknown")}
                </p>
            </div>
        `
        : "";

    return `
        <article class="record-card">

            <div class="card-top">
                <div>
                    <p class="eyebrow">${h(words(record.kind))}</p>
                    <h3>${h(record.title)}</h3>
                </div>

                ${badge(record.status)}
            </div>

            ${teamDetails}

            <p class="record-body">
                ${h(record.body)}
            </p>

            ${
                record.link
                    ? `
                        <a
                            class="record-link"
                            href="${h(record.link)}"
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            Open supporting file or link ↗
                        </a>
                    `
                    : ""
            }

            ${
                record.due_at
                    ? `
                        <p class="mini">
                            ${record.kind === "meeting" ? "Meeting time" : "Due / target date"}:
                            ${h(date(record.due_at))}
                        </p>
                    `
                    : ""
            }

            ${
                record.assignee_id
                    ? `
                        <p class="mini">
                            Assigned to:
                            ${h(
                                S.members.find(
                                    m => m.id === record.assignee_id
                                )?.name || "Team member"
                            )}
                        </p>
                    `
                    : ""
            }

            ${
                progress
                    ? `
                        <p class="mini">Progress: ${record.progress}%</p>
                        <progress
                            class="progress"
                            value="${record.progress}"
                            max="100"
                        >
                            ${record.progress}%
                        </progress>
                    `
                    : ""
            }

            ${
                record.kind === "evaluation"
                    ? `
                        <p><strong>${record.score}/100</strong></p>
                        ${(() => { let rubric; try { rubric=JSON.parse(record.criteria||'{}'); } catch { rubric=null; } const labels={problem:'Research problem & objectives',literature:'Literature review & gap',method:'Methodology',feasibility:'Feasibility',originality:'Originality',writing:'Writing & references'}; return rubric?.scores ? `<ul class="rubric-result">${Object.entries(rubric.scores).map(([key,value])=>`<li>${h(labels[key]||key)}: <strong>${Number(value)}/${Number(rubric.weights?.[key]||0)}</strong></li>`).join('')}</ul>${rubric.notes?`<p class="record-body">${h(rubric.notes)}</p>`:''}` : `<p class="record-body">Criteria: ${h(record.criteria)}</p>`; })()}
                    `
                    : ""
            }

            ${
                record.feedback
                    ? `
                        <div class="feedback-box">
                            <strong>Feedback / decision notes</strong>
                            <br>
                            ${h(record.feedback)}
                        </div>
                    `
                    : ""
            }

            <p class="mini">
                ${h(record.author)}
                · Updated ${h(date(record.updated_at, true))}
                ${record.parent_id ? " · Revised from record #" + record.parent_id : ""}
            </p>

            <div class="actions">

                ${
                    canEdit
                        ? `
                            <button
                                class="button secondary"
                                data-edit="${record.id}"
                            >
                                ${
                                    teacher() && record.author_id !== S.user.id
                                        ? "Review"
                                        : "Edit / update"
                                }
                            </button>
                        `
                        : ""
                }

                ${
                    !teacher() && studentKinds.includes(record.kind)
                        ? `
                            <button
                                class="button secondary"
                                data-revise="${record.id}"
                            >
                                Submit new version
                            </button>
                        `
                        : ""
                }

                <button
                    class="text-button"
                    data-history="${record.id}"
                >
                    Version history
                </button>

            </div>

        </article>
    `;
}
function renderModule(){const target=document.getElementById('module-body');if(!target)return;const k=S.module;target.innerHTML=`<div class="feature-heading"><div><p>${h(modules[k][1])}</p></div>${!['team','files','progress','permissions','budget_requests','final_submission'].includes(k)&&(teacher()||studentKinds.includes(k))?'<button class="button" id="new-record">＋ Add '+h(k==='meeting'&&!teacher()?'request':words(k))+'</button>':''}</div>`;if(k==='final_submission'){loadFinalSubmissionReviews(target);return}if(k==='team'){target.innerHTML+=`<section class="panel"><h3>${h(S.projects.find(p=>p.id===S.project)?.title)}</h3><ul class="member-list">${S.members.map(m=>`<li><strong>${h(m.name)}</strong><br><span class="mini">${h(m.email)}</span></li>`).join('')}</ul>${!teacher()&&S.projects.find(p=>p.id===S.project)?.student_id===S.user.id?`<form id="invite-form"><label class="field">Invite a verified student<input name="email" type="email" placeholder="student@university.edu" required></label><button class="button" type="submit">Send team invitation</button><p class="mini">The student must accept before gaining project access.</p></form>`:''}</section>`;return}
 if(k==='budget_requests'){loadBudgetRequests(target);return}
 if(k==='permissions'){const owner=!teacher()&&S.projects.find(p=>p.id===S.project)?.student_id===S.user.id;target.innerHTML+=`<section class="panel"><p class="role-note">In this project, the student project owner delegates reviewer responsibilities to the assigned supervisor. These are project permissions, not university or administrator appointments.</p><form id="permissions-form"><label class="check"><input type="checkbox" name="can_evaluate" ${S.permissions.can_evaluate?'checked':''} ${owner?'':'disabled'}> Allow assigned supervisor to evaluate work</label><label class="check"><input type="checkbox" name="can_extend" ${S.permissions.can_extend?'checked':''} ${owner?'':'disabled'}> Allow assigned supervisor to decide deadline extensions</label>${owner?'<button class="button">Save responsibilities</button>':'<p class="mini">Only the student project owner can change these responsibilities.</p>'}</form></section>`;return}
 if(k==='files'){target.innerHTML+=`<section class="panel"><form id="file-form"><label class="field">Upload a report, slides, code or supporting file<input name="file" type="file" required><small>Up to 8 MB per file; 64 MB per project. Same-name uploads are kept as separate versions.</small></label><button class="button">Upload file</button></form><ul class="file-list">${S.files.map(f=>`<li><div><a href="${h(f.link)}" class="record-link">${h(f.name)} ↓</a><div class="mini">${h(f.author)} · ${Math.ceil(f.size/1024)} KB · ${h(date(f.created_at))}</div><code>${h(f.link)}</code></div><button class="text-button" data-use-file="${f.id}">Submit for review</button></li>`).join('')}</ul></section>`;return}
 if(k==='progress'){const milestones=S.records.filter(r=>r.kind==='milestone'),tasks=S.records.filter(r=>r.kind==='task');const avg=milestones.length?Math.round(milestones.reduce((n,r)=>n+r.progress,0)/milestones.length):0;target.innerHTML+=`<section class="stats"><article class="stat"><p>MILESTONE PROGRESS</p><strong>${avg}%</strong></article><article class="stat"><p>COMPLETED TASKS</p><strong>${tasks.filter(r=>r.status==='completed').length}/${tasks.length}</strong></article><article class="stat"><p>BLOCKERS NEEDING HELP</p><strong>${S.records.filter(r=>r.kind==='blocker'&&r.status==='pending').length}</strong></article></section>`+(milestones.length?milestones.map(recordCard).join(''):blank('No milestones yet.','The supervisor can add milestones and update their progress.'));return}
 const rows=S.records.filter(r=>r.kind===k);target.innerHTML+=rows.length?rows.map(recordCard).join(''):blank('No '+words(k)+' records yet.',S.project?'Add a record to begin this part of your research.':teacher()?'Publish your first resource for the verified research community.':'Published resources from supervisors will appear here.');
 if(k==='showcase')target.innerHTML+='<p class="role-note">Project demos are visible only to members and the assigned supervisor. Public publishing is not enabled.</p>';
}
async function loadBudgetRequests(target){
 if(!teacher()){target.innerHTML+=blank('Supervisor access required.','Only the assigned supervisor can review budget requests.');return;}
 if(!S.project){target.innerHTML+=blank('Choose a project first.','Open an assigned research project to review its budget requests.');return;}
 target.innerHTML+='<p class="loading">Loading budget requests…</p>';
 try{
  const records=await api('/api/research-tools/research-budget?project_id='+encodeURIComponent(S.project));
  const requests=(Array.isArray(records)?records:[]).filter(r=>r.fields?.approval_status==='Pending');
  const approved=(Array.isArray(records)?records:[]).filter(r=>r.fields?.approval_status==='Approved');
  const totalByCurrency={};approved.forEach(r=>{const c=r.fields.currency||'Other';totalByCurrency[c]=(totalByCurrency[c]||0)+(Number(r.fields.estimated_cost)||0)});
  const totals=Object.entries(totalByCurrency).map(([c,v])=>`${h(c)} ${v.toLocaleString(undefined,{maximumFractionDigits:2})}`).join(' · ')||'No accepted requests yet';
  target.querySelector('.loading')?.remove();
  target.innerHTML+=`<section class="stats"><article class="stat"><p>PENDING REQUESTS</p><strong>${requests.length}</strong></article><article class="stat"><p>ACCEPTED REQUESTS</p><strong>${approved.length}</strong></article><article class="stat"><p>APPROVED BUDGET TOTAL</p><strong>${totals}</strong></article></section>`;
  if(!requests.length){target.innerHTML+=blank('No pending budget requests.','New student requests will appear here after submission.');return;}
  target.innerHTML+=`<section class="record-grid">${requests.map(r=>`<article class="panel"><div class="record-head"><h3>${h(r.title)}</h3>${badge('pending')}</div><p>${h(r.fields.description||r.fields.category||'Budget request')}</p><p><strong>${h(r.fields.currency)} ${Number(r.fields.estimated_cost||0).toLocaleString()}</strong> · Qty ${h(r.fields.quantity)} · ${h(r.fields.category)}</p><p class="mini">Requested by ${h(r.fields.requested_by||'Student')} · ${h(r.fields.funding_source||'Funding source not specified')}</p><div class="record-actions"><button class="button" data-budget-accept="${r.id}">Accept request</button><button class="button secondary" data-budget-reject="${r.id}">Reject</button></div></article>`).join('')}</section>`;
 }catch(error){target.innerHTML+=`<p class="status error">${h(error.message)}</p>`;}
}

async function loadFinalSubmissionReviews(target) {
    if (!teacher()) {
        target.innerHTML += blank('Supervisor access required.', 'Only the assigned supervisor can review final project submissions.');
        return;
    }
    target.innerHTML = '<div class="feature-heading"><div><p>Review complete research packages submitted by your assigned teams. Each resubmission remains a separate version.</p></div></div><p class="loading">Loading final project submissions…</p>';
    try {
        const response = await api('/api/final-submissions');
        const projects = Array.isArray(response.projects) ? response.projects : [];
        const pending = projects.reduce((count, project) => count + (Number(project.pending_review_count) || 0), 0);
        const versions = projects.reduce((count, project) => count + (project.versions || []).length, 0);
        const options = '<option value="0">All assigned teams</option>' + projects.map(project => `<option value="${project.id}" ${Number(S.project)===Number(project.id)?'selected':''}>${h(project.title)}</option>`).join('');
        const toolbar = `<div class="workspace-toolbar"><label class="field">Research team<select id="final-review-project-filter">${options}</select></label><span class="badge ${pending?'pending':'approved'}">${pending} awaiting review</span></div>`;
        target.querySelector('.loading')?.remove();
        if (!projects.length) {
            target.innerHTML += toolbar + blank('No assigned research teams.', 'Final project packages from your accepted supervision projects will appear here.');
            return;
        }
        if (S.finalSubmissionTarget > 0) {
            const owner = projects.find(project => (project.versions || []).some(version => Number(version.id) === Number(S.finalSubmissionTarget)));
            if (owner) S.finalSubmissionFilter = Number(owner.id);
        }
        const visible = Number(S.finalSubmissionFilter || 0) > 0 ? projects.filter(project => Number(project.id) === Number(S.finalSubmissionFilter)) : projects;
        const cards = visible.map(project => {
            const items = (project.versions || []).slice().reverse();
            const members = (project.team_members || []).join(', ') || project.student_name || 'Team details unavailable';
            const versionCards = items.map(version => {
                const files = version.files || {};
                const fileLinks = [
                    files.final_paper ? ['Final research paper (PDF)', files.final_paper] : null,
                    files.source_code ? ['Source code (ZIP)', files.source_code] : null,
                    files.dataset ? ['Dataset', files.dataset] : null,
                    files.slides ? ['Final presentation', files.slides] : null,
                    ...(files.supporting_documents || []).map(file => ['Supporting document', file])
                ].filter(Boolean).map(([label, file]) => `<a class="record-link" href="${h(file.link)}"><strong>${h(label)}:</strong> ${h(file.name)} ↓</a>`).join('');
                const decisionForm = version.status === 'pending_review' ? `
                    <form class="final-submission-review" data-final-review-form="${version.id}">
                        <label class="field">Correction reason <span class="mini">Required only when requesting revision</span><textarea name="reason" rows="3" maxlength="1000" placeholder="Explain clearly what the team must correct before final approval."></textarea></label>
                        <div class="record-actions"><button type="button" class="button" data-final-review="${version.id}" data-final-decision="approve">✓ Approve Final Submission</button><button type="button" class="button secondary" data-final-review="${version.id}" data-final-decision="revision">↺ Request Revision</button></div>
                    </form>` : '';
                return `<article class="panel final-submission-version" data-final-submission-version="${version.id}"><div class="record-head"><div><p class="eyebrow">VERSION ${version.version_no}</p><h3>${h(version.status.replaceAll('_',' '))}</h3></div>${badge(version.status)}</div>
                    <p class="mini"><strong>Submitted:</strong> ${h(date(version.submitted_at))} · <strong>By:</strong> ${h(version.submitted_by)}</p>
                    <div class="record-body final-submission-abstract">${h(version.abstract)}</div>
                    ${version.repository_url?`<p><strong>GitHub repository:</strong> <a href="${h(version.repository_url)}" target="_blank" rel="noopener noreferrer">${h(version.repository_url)} ↗</a></p>`:''}
                    ${version.demonstration_link?`<p><strong>Demonstration:</strong> <a href="${h(version.demonstration_link)}" target="_blank" rel="noopener noreferrer">Open demonstration ↗</a></p>`:''}
                    ${version.notes?`<p><strong>Student notes:</strong> ${h(version.notes)}</p>`:''}
                    <div class="final-submission-files">${fileLinks || '<p class="mini">No linked documents.</p>'}</div>
                    ${version.reviewed_at?`<p class="mini"><strong>Reviewed:</strong> ${h(date(version.reviewed_at))}${version.reviewed_by?` by ${h(version.reviewed_by)}`:''}</p>`:''}
                    ${version.correction_reason?`<div class="feedback-box"><strong>Correction reason / decision note</strong><p>${h(version.correction_reason)}</p></div>`:''}
                    ${decisionForm}</article>`;
            }).join('');
            return `<section class="panel final-submission-project"><div class="record-head"><div><p class="eyebrow">FINAL PROJECT PACKAGE</p><h2>${h(project.title)}</h2></div><span class="badge ${project.pending_review_count?'pending':'approved'}">${project.pending_review_count} pending</span></div>
                <div class="grid-two"><p><strong>Student:</strong><br>${h(project.student_name)}</p><p><strong>Supervisor:</strong><br>${h(project.supervisor_name || 'Not assigned')}</p><p><strong>Research team:</strong><br>${h(members)}</p><p><strong>Current milestone eligibility:</strong><br>${project.eligible?'Eligible':'Not eligible'} · ${project.approved_milestones}/${project.total_required_milestones} approved</p></div>
                <p class="mini">${h(project.eligibility_message)}</p>
                <h3>Submitted versions (${items.length})</h3>
                ${versionCards || blank('No final project submitted yet.', 'When this team submits the complete package, each version will appear here automatically.')}
            </section>`;
        }).join('');
        target.innerHTML += toolbar + `<section class="stats"><article class="stat"><p>ASSIGNED PROJECTS</p><strong>${projects.length}</strong></article><article class="stat"><p>SUBMITTED VERSIONS</p><strong>${versions}</strong></article><article class="stat"><p>PENDING FINAL REVIEWS</p><strong>${pending}</strong></article></section>` + (cards || blank('No final submissions match this team.', 'Choose another assigned team.'));
        const select = target.querySelector('#final-review-project-filter');
        if (S.finalSubmissionTarget > 0) {
            const versionCard = target.querySelector(`[data-final-submission-version="${S.finalSubmissionTarget}"]`);
            if (versionCard) { versionCard.classList.add('rb-notification-target'); versionCard.scrollIntoView({behavior:'smooth', block:'center'}); }
            S.finalSubmissionTarget = 0;
        }
        if (select) {
            select.value = String(S.finalSubmissionFilter || 0);
            select.addEventListener('change', () => {
                S.finalSubmissionFilter = Number(select.value) || 0;
                loadFinalSubmissionReviews(target);
            });
        }
    } catch (error) {
        target.innerHTML += `<p class="status error">${h(error.message)}</p>`;
    }
}

async function loadBudgetRequests(target){
 if(!teacher()){target.innerHTML+=blank('Supervisor access required.','Only the assigned supervisor can review budget requests.');return;}
 if(!S.project){target.innerHTML+=blank('Choose a project first.','Open an assigned research project to review its budget requests.');return;}
 target.innerHTML+='<p class="loading">Loading budget requests…</p>';
 try{
  const records=await api('/api/research-tools/research-budget?project_id='+encodeURIComponent(S.project));
  const requests=(Array.isArray(records)?records:[]).filter(r=>r.fields?.approval_status==='Pending');
  const approved=(Array.isArray(records)?records:[]).filter(r=>r.fields?.approval_status==='Approved');
  const totalByCurrency={};approved.forEach(r=>{const c=r.fields.currency||'Other';totalByCurrency[c]=(totalByCurrency[c]||0)+(Number(r.fields.estimated_cost)||0)});
  const totals=Object.entries(totalByCurrency).map(([c,v])=>`${h(c)} ${v.toLocaleString(undefined,{maximumFractionDigits:2})}`).join(' · ')||'No accepted requests yet';
  target.querySelector('.loading')?.remove();
  target.innerHTML+=`<section class="stats"><article class="stat"><p>PENDING REQUESTS</p><strong>${requests.length}</strong></article><article class="stat"><p>ACCEPTED REQUESTS</p><strong>${approved.length}</strong></article><article class="stat"><p>APPROVED BUDGET TOTAL</p><strong>${totals}</strong></article></section>`;
  if(!requests.length){target.innerHTML+=blank('No pending budget requests.','New student requests will appear here after submission.');return;}
  target.innerHTML+=`<section class="record-grid">${requests.map(r=>`<article class="panel"><div class="record-head"><h3>${h(r.title)}</h3>${badge('pending')}</div><p>${h(r.fields.description||r.fields.category||'Budget request')}</p><p><strong>${h(r.fields.currency)} ${Number(r.fields.estimated_cost||0).toLocaleString()}</strong> · Qty ${h(r.fields.quantity)} · ${h(r.fields.category)}</p><p class="mini">Requested by ${h(r.fields.requested_by||'Student')} · ${h(r.fields.funding_source||'Funding source not specified')}</p><div class="record-actions"><button class="button" data-budget-accept="${r.id}">Accept request</button><button class="button secondary" data-budget-reject="${r.id}">Reject</button></div></article>`).join('')}</section>`;
 }catch(error){target.innerHTML+=`<p class="status error">${h(error.message)}</p>`;}
}

async function loadWorkspace(){if(teacher()&&S.project&&(S.module==='milestone'||S.module==='meeting')&&window.RBTeacherWM){location.hash='#tools/'+S.module;return}content.innerHTML=workspaceShell();document.getElementById('module-body').innerHTML='<p class="loading">Loading project records…</p>';const version=++S.version,pid=S.project;try{const data=await Promise.all([api('/api/workspace/'+pid+'/records'),...(pid?[api('/api/workspace/'+pid+'/members'),api('/api/workspace/'+pid+'/files'),api('/api/workspace/'+pid+'/permissions')]:[])]);if(version!==S.version)return;[S.records,S.members=[],S.files=[],S.permissions={}]=data;renderModule()}catch(error){if(version===S.version)notice(error.message,true)}}


async function renderReview() {
    const ticket = ++S.version;

    content.innerHTML =
        heading(
            teacher()
                ? "Pending work dashboard"
                : "Requests & notifications",
            "Proposal reviews, pending work and upcoming meetings in one place."
        ) +
        '<p class="loading">Loading review queue…</p>';

    try {
        // Load records and team members for every project.
        const bundles = await Promise.all(
            S.projects.map(async project => {
                const [records, members] = await Promise.all([
                    api('/api/workspace/' + project.id + '/records'),
                    loadProjectMembers(project.id)
                ]);

                return {
                    project,
                    records: Array.isArray(records) ? records : [],
                    members: Array.isArray(members) ? members : []
                };
            })
        );

        if (ticket !== S.version) return;

        // Pending records awaiting teacher attention.
        const pending = bundles.flatMap(bundle =>
            bundle.records
                .filter(record =>
                    record.status === 'pending' &&
                    record.author_id !== S.user.id
                )
                .map(record => ({
                    record,
                    project: bundle.project,
                    members: bundle.members
                }))
        );

        // Upcoming scheduled meetings.
        const meetings = bundles
            .flatMap(bundle =>
                bundle.records
                    .filter(record =>
                        record.kind === 'meeting' &&
                        record.status === 'scheduled' &&
                        record.due_at > Date.now() / 1000
                    )
                    .map(record => ({
                        record,
                        project: bundle.project
                    }))
            )
            .sort((a, b) =>
                a.record.due_at - b.record.due_at
            );

        let html = heading(
            teacher()
                ? "Pending work dashboard"
                : "Requests & notifications",
            "Proposal reviews, pending work and upcoming meetings in one place."
        );

        // Proposal and supervision requests.
        const proposals = S.proposals.filter(project =>
            project.supervision_status === 'pending' ||
            project.status === 'submitted'
        );

        html +=
            '<div class="section-title">' +
                '<h2>Proposal & supervision requests</h2>' +
                '<span>' + proposals.length + ' pending</span>' +
            '</div>' +
            (
                proposals.length
                    ? proposals.map(project =>
                        projectCard(project, true)
                    ).join('')
                    : blank(
                        'No pending proposals.',
                        'New supervision requests appear here after students submit.'
                    )
            );

        // Work awaiting attention.
        html +=
            '<div class="section-title">' +
                '<h2>Work awaiting attention</h2>' +
                '<span>' + pending.length + ' records</span>' +
            '</div>';

        html += pending.length
            ? pending.map(({ record, project, members }) => {

                const teamMembers = Array.isArray(members)
                    ? members
                    : [];

                const memberNames = teamMembers.length
                    ? teamMembers
                        .map(member => h(member.name || 'Unknown'))
                        .join(', ')
                    : 'Member information unavailable';

                return `
                    <article class="project-card">

                        <p class="eyebrow">
                            ${record.parent_id ? 'REVISION SUBMISSION' : h(words(record.kind))}
                        </p>

                        <h3>${h(record.title || 'Untitled record')}</h3>

                        <p class="mini">
                            <strong>Project:</strong>
                            ${h(project.title || 'Untitled project')}
                        </p>

                        <p class="mini">
                            <strong>Team Members (${teamMembers.length}):</strong>
                            ${memberNames}
                        </p>

                        <p class="mini">
                            <strong>Submitted by:</strong>
                            ${h(record.author || 'Unknown')}
                        </p>

                        ${
                            record.parent_id
                                ? `
                                    <p class="mini">
                                        <strong>Revision:</strong>
                                        Revised from record #${h(String(record.parent_id))}
                                    </p>
                                `
                                : ''
                        }

                        <a
                            class="button secondary"
                            href="#projects/${project.id}/${record.kind}"
                        >
                            Open for review →
                        </a>

                    </article>
                `;
            }).join('')
            : blank(
                'Your review queue is clear.',
                'Submitted work, blockers and meeting requests appear here.'
            );

        // Upcoming meetings.
        html +=
            '<div class="section-title">' +
                '<h2>Upcoming meetings</h2>' +
            '</div>';

        html += meetings.length
            ? meetings.map(({ record, project }) => `
                <article class="panel">

                    <h3>${h(record.title || 'Untitled meeting')}</h3>

                    <p>${h(date(record.due_at))}</p>

                    <a
                        class="record-link"
                        href="#projects/${project.id}/meeting"
                    >
                        ${h(project.title)} →
                    </a>

                </article>
            `).join('')
            : blank(
                'No upcoming meetings.',
                'Schedule a meeting inside the relevant project workspace.'
            );

        // Student team invitations.
        if (!teacher()) {
            const invites = await api('/api/invitations');

            if (ticket !== S.version) return;

            html +=
                '<div class="section-title">' +
                    '<h2>Team invitations</h2>' +
                '</div>' +
                (
                    invites.length
                        ? invites.map(invitation => `
                            <article class="panel">

                                <h3>${h(invitation.title)}</h3>

                                <p>
                                    Invited by ${h(invitation.name)}
                                </p>

                                <div class="actions">

                                    <button
                                        class="button"
                                        data-invitation="${invitation.id}"
                                        data-accept="true"
                                    >
                                        Accept
                                    </button>

                                    <button
                                        class="button secondary"
                                        data-invitation="${invitation.id}"
                                        data-accept="false"
                                    >
                                        Decline
                                    </button>

                                </div>

                            </article>
                        `).join('')
                        : blank(
                            'No invitations.',
                            'A project owner can invite you using your signup email.'
                        )
                );
        }

        // Notifications.
        html +=
            '<div class="section-title">' +
                '<h2>Notifications</h2>' +
                '<button class="text-button" id="read-notifications">' +
                    'Mark all read' +
                '</button>' +
            '</div>' +

            '<section class="panel">' +

                (
                    S.notifications.length
                        ? S.notifications.map(notification => `
                            <div class="notification ${
                                notification.read_at ? '' : 'unread'
                            }">

                                <a data-notification-id="${Number(notification.id)}" href="${h(
                                    teacherNotificationLink(notification)
                                )}">
                                    ${h(notification.message)}
                                </a>

                                <p class="mini">
                                    ${h(date(notification.created_at))}
                                </p>

                            </div>
                        `).join('')
                        : 'No notifications yet.'
                ) +

            '</section>';

        if (ticket === S.version) {
            content.innerHTML = html;
        }

    } catch (error) {
        if (ticket === S.version) {
            notice(error.message, true);
        }
    }
}


function profileAvatar(){return S.profile.photo?`<img class="profile-avatar" src="${h(S.profile.photo)}" alt="Profile photo">`:`<span class="profile-avatar placeholder" aria-label="No profile photo">${h(S.user?.name?.trim()?.charAt(0)||'U')}</span>`}
function renderProfile(){const u=S.user,p=S.profile;content.innerHTML=heading('My Profile','Personal information, qualifications and notification preferences.')+`<div class="grid-two"><section class="panel profile-summary"><div id="profile-avatar-wrap">${profileAvatar()}</div><h2>${h(u.name)}</h2><p>${h(u.email)}</p><p>${h(u.institution)}</p><p class="mini">${teacher()?'Teacher / Supervisor':'Student researcher'} · Email verified</p>${p.qualification?`<h3>Education</h3><p class="record-body">${h(p.qualification)}</p>`:''}<a class="record-link" href="/forgot-password">Reset your password →</a></section><section class="panel"><form id="profile-form"><label class="field">Profile picture (PNG / JPG / WebP, max 300 KB)<input id="profile-photo" type="file" accept="image/png,image/jpeg,image/webp"></label><button class="button secondary" type="button" id="remove-profile-photo">Remove photo</button><label class="field">${teacher()?'Educational qualifications (optional)':'Education (optional)'}<textarea name="qualification" maxlength="2000" placeholder="e.g. MSc in Computer Science, PhD in Machine Learning, University name">${h(p.qualification)}</textarea></label><label class="field">About you<textarea name="bio" maxlength="3000">${h(p.bio)}</textarea></label><label class="field">Research interests<textarea name="interests" maxlength="1500">${h(p.interests)}</textarea></label><label class="field">Expertise / skills<textarea name="expertise" maxlength="1500">${h(p.expertise)}</textarea></label><h3>Notification preferences</h3><label class="check"><input name="notify_requests" type="checkbox" ${p.notify_requests?'checked':''}> Requests and blocker notifications</label><label class="check"><input name="notify_submissions" type="checkbox" ${p.notify_submissions?'checked':''}> Submission and review notifications</label><label class="check"><input name="notify_meetings" type="checkbox" ${p.notify_meetings?'checked':''}> Meeting and notes notifications</label><p class="mini">Your profile information is saved to your account.</p><button class="button">Save profile & settings</button></form></section></div>${teacher()?capacityForm():''}`};

async function route(){
 if(!S.user)return;notice('');const parts=location.hash.slice(1).split('/');
 S.page=['overview','supervision','projects','review','profile','requests','proposals','tools'].includes(parts[0])?parts[0]:'overview';S.version++;
 const selectedTool=S.page==='tools'?parts[1]:S.page==='projects'?parts[2]:null;
 document.querySelectorAll('[data-page],[data-tool]').forEach(a=>{const active=a.dataset.tool?a.dataset.tool===selectedTool:a.dataset.page===S.page;a.classList.toggle('active',active);if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
 const titles={overview:(teacher()?'Teacher':'Student')+' Dashboard',supervision:'Your Supervision',profile:'My Profile',requests:'Supervision Requests',proposals:'Proposal Review',review:'Pending Work',projects:'Research Workspace'};
 document.getElementById('page-title').textContent=titles[S.page]||modules[selectedTool]?.[0]||'Research Workspace';
 document.getElementById('breadcrumb').textContent='Workspace / '+S.page;document.title=(teacher()?'Teacher':'Student')+' Dashboard | ResearchBridge';
 if(S.page==='overview'){await renderOverview();return}if(S.page==='supervision'){renderSupervision();return}if(S.page==='profile'){renderProfile();return}if(S.page==='review'){await renderReview();return}if(S.page==='requests'||S.page==='proposals'){renderProposals(S.page==='requests');return}if(S.page==='tools'){await openTool(parts[1],{meeting:Number(parts[2])||0});return}
 const requested=parts.length>1?Number(parts[1]):S.projects[0]?.id||0;S.project=S.projects.some(p=>p.id===requested)?requested:0;
 let candidate=parts[2]||(S.project?'team':'opportunity');if(moduleHiddenForTeacher(candidate))candidate='team';S.module=modules[candidate]&&(S.project?!globalKinds.includes(candidate):globalKinds.includes(candidate))?candidate:S.project?'team':'opportunity';await loadWorkspace();
}
function input(name,label,value='',type='text',extra=''){return `<label class="field">${h(label)}<input name="${name}" type="${type}" value="${h(value)}" ${extra}></label>`}
function area(name,label,value='',extra=''){return `<label class="field">${h(label)}<textarea name="${name}" ${extra}>${h(value)}</textarea></label>`}
function openEditor(title,body){document.getElementById('editor-title').textContent=title;document.getElementById('editor-body').innerHTML=body;editor.showModal()}
function editRecord(record=null,file=null,revision=false){const k=record?.kind||S.module;if(!teacher()&&!studentKinds.includes(k))return;const review=teacher()&&record&&record.author_id!==S.user.id;const current=record||{kind:k,title:'',body:'',link:file?.link||'',status:teacher()?'active':'pending',feedback:'',due_at:0,progress:0,score:0,criteria:'',assignee_id:0,parent_id:0};if(revision){current.parent_id=current.id;current.id=0;current.status='pending';current.feedback='';current.updated_at=0}const disabled=review?'disabled':'';const states=S.project?['pending','planned','active','approved','changes_requested','rejected','completed','scheduled','cancelled']:['active','published','closed'];let fields=input('title','Title',current.title,'text',`required minlength="2" maxlength="180" ${disabled}`)+area('body',k==='lab'?'Lab overview, members, projects & recruitment':k==='opportunity'?'Paid / unpaid, eligibility & how to apply':k==='contribution'?'Member, work completed & supporting evidence':k==='experiment'?'Method, observations & results':k==='note'?'Decisions and follow-up tasks':'Description / research notes',current.body,`maxlength="10000" ${disabled}`)+input('link','Supporting URL or protected /api/files/... link',current.link,'text',disabled);if(S.project){const timeValue=current.due_at?new Date(current.due_at*1000-new Date(current.due_at*1000).getTimezoneOffset()*60000).toISOString().slice(0,16):'';fields+='<div class="grid-two">'+input('due_at',k==='meeting'?'Meeting date & time (your local time)':'Due / target date (optional)',timeValue,'datetime-local',review&&!['meeting','extension'].includes(k)?'disabled':'')+`<label class="field">Team member (optional)<select name="assignee_id" ${disabled}><option value="0">Whole team</option>${S.members.map(m=>`<option value="${m.id}" ${m.id===current.assignee_id?'selected':''}>${h(m.name)}</option>`).join('')}</select></label></div>`}if(teacher()){fields+=`<label class="field">Status / decision<select name="status">${states.map(v=>`<option value="${v}" ${v===current.status?'selected':''}>${h(words(v))}</option>`).join('')}</select></label>`+area('feedback','Feedback / decision notes',current.feedback,'maxlength="5000"');if(['milestone','task','publication'].includes(k))fields+=input('progress','Progress (%)',current.progress,'number','min="0" max="100"');if(k==='evaluation'){
 const rubricItems=[['problem','Research problem & objectives',20],['literature','Literature review & research gap',15],['method','Methodology & technical soundness',25],['feasibility','Feasibility & work plan',15],['originality','Originality & expected contribution',15],['writing','Structure, clarity & references',10]];
 let savedRubric={};try{savedRubric=JSON.parse(current.criteria||'{}')}catch{savedRubric={notes:current.criteria||''}};
 const scores=savedRubric.scores||{};
 fields+=`<section class="rubric-editor"><h3>Evaluation rubric · 100 marks</h3><p class="mini">Enter marks for each criterion. The total is calculated automatically; each criterion is capped at its assigned weight.</p><div class="rubric-grid">${rubricItems.map(([key,label,weight])=>`<label class="field">${h(label)} <span class="mini">/ ${weight}</span><input type="number" name="rubric_${key}" min="0" max="${weight}" step="1" required value="${Math.round(Number(scores[key]||0))}"></label>`).join('')}</div><label class="field">Total score<input id="rubric-total" type="number" value="${Number(current.score)||0}" readonly></label></section>`+area('rubric_notes','Rubric reasoning / evidence',savedRubric.notes||'', 'maxlength="1800"');
 }}else fields+='<p class="role-note">Your work is submitted as pending. The supervisor will review it. A new version preserves the earlier submission.</p>';openEditor((revision?'New version: ':review?'Review: ':'')+modules[k][0],`<form id="record-form">${fields}<p id="form-error" class="status" role="status"></p><button class="button">${review?'Save review':'Save record'}</button></form>`);if(k==='evaluation'){const form=document.getElementById('record-form'),total=document.getElementById('rubric-total');const updateTotal=()=>{total.value=['problem','literature','method','feasibility','originality','writing'].reduce((sum,key)=>sum+(Number(form.elements['rubric_'+key]?.value)||0),0)};form.addEventListener('input',e=>{if(e.target.name?.startsWith('rubric_'))updateTotal()});updateTotal();}document.getElementById('record-form').onsubmit=async event=>{event.preventDefault();const button=event.submitter;button.disabled=true;const values=Object.fromEntries(new FormData(event.target));const data={...current,...values,project_id:S.project};delete data.author;data.assignee_id=Number(values.assignee_id??current.assignee_id)||0;data.progress=Number(values.progress??current.progress)||0;data.score=Number(values.score??current.score)||0;if(k==='evaluation'){const weights={problem:20,literature:15,method:25,feasibility:15,originality:15,writing:10};const scores={};let total=0;for(const [key,max] of Object.entries(weights)){const value=Number(values['rubric_'+key]);if(!Number.isFinite(value)||value<0||value>max){document.getElementById('form-error').textContent='Each rubric score must stay within its assigned weight.';button.disabled=false;return;}scores[key]=value;total+=value;}data.score=total;data.criteria=JSON.stringify({scores,weights,notes:String(values.rubric_notes||'').slice(0,1800)});}data.due_at=values.due_at?Math.floor(new Date(values.due_at).getTime()/1000):review&&!['meeting','extension'].includes(k)?current.due_at:0;try{await api('/api/workspace/'+S.project+'/records',data);editor.close();await loadWorkspace();notice('Record saved and shared with this project.')}catch(error){document.getElementById('form-error').textContent=error.message;button.disabled=false}}}
async function reviewSupervision(id){
 const p=S.proposals.find(p=>p.id===id); if(!p)return;
 try { const [members,academics,c]=await Promise.all([api('/api/workspace/'+id+'/members'),api('/api/projects/'+id+'/team-academics'),api('/api/supervision-capacity')]);S.capacity=c;updateCapacityViews();const fits=c.remaining_teams>=1&&c.remaining_students>=members.length;
 const academicHTML=academics.map(m=>`<article class="academic-review-member"><h4>${h(m.name)}</h4><p>${h(m.email)}</p><strong>Year-wise CGPA</strong><ul>${(m.records||[]).map(r=>`<li>${r.year} Year: ${Number(r.cgpa).toFixed(2)}</li>`).join('')||'<li>Not provided</li>'}</ul><strong>Skills</strong><p>${h((m.skills||[]).join(', ')||'Not provided')}</p><strong>Research interests</strong><p>${h(m.interests||'Not provided')}</p></article>`).join('');
 openEditor('Supervision request',`<h3>${h(p.title)}</h3><p>Review the academic profile of every team member before deciding.</p><h4>Team members (${members.length})</h4><p class="mini">Current capacity: ${c.used_teams}/${c.max_teams} teams · ${c.used_students}/${c.max_students} students · ${c.remaining_teams} team slots and ${c.remaining_students} student slots remaining.</p>${!fits?'<p class="feedback-box">This team does not fit your current supervision capacity. Increase your capacity in Profile before accepting.</p>':''}${academicHTML}<form id="supervision-decision"><label class="field">Feedback / reason for decline<textarea name="feedback" maxlength="3000"></textarea></label><p id="form-error" class="status" role="status"></p><div class="actions"><button class="button" name="decision" value="accepted" ${fits?"":"disabled"}>Accept request</button><button class="button secondary" name="decision" value="declined">Decline request</button></div></form>`);
 const form=document.getElementById('supervision-decision'); form.onsubmit=async e=>{e.preventDefault();const status=e.submitter?.value;const feedback=form.elements.feedback.value.trim();if(status==='declined'&&feedback.length<5){document.getElementById('form-error').textContent='Please provide a reason of at least 5 characters.';return}const buttons=[...form.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);try{await api('/api/projects/'+id+'/supervision-review',{status,feedback});editor.close();await refresh();notice(status==='accepted'?'Supervision accepted. The team can now submit its full proposal.':'Supervision request declined. The team has been notified.')}catch(error){document.getElementById('form-error').textContent=error.message;buttons.forEach(b=>b.disabled=false)}};
 } catch(error){notice(error.message,true)}
}
async function reviewProposal(id){
 const p=S.proposals.find(p=>p.id===id);if(!p)return;
 try{
 const [members,c]=await Promise.all([api('/api/workspace/'+id+'/members'),api('/api/supervision-capacity')]);S.capacity=c;updateCapacityViews();
 const fits=c.used_teams<=c.max_teams&&c.used_students<=c.max_students;
 openEditor('Review full proposal',`<h3>${h(p.title)}</h3><p>${h(p.area)}</p><h4>Team members (${members.length})</h4><ul>${members.map(m=>`<li>${h(m.name)}</li>`).join('')}</ul><p>${c.used_teams}/${c.max_teams} teams · ${c.used_students}/${c.max_students} students supervised.</p>${!fits?'<p class="feedback-box">The reserved team exceeds your current capacity settings. Increase the limit before approving this proposal.</p>':''}<p class="record-body">${h(p.abstract)}</p>${proposalDetails(p)}<form id="proposal-review"><label class="field">Feedback (optional for Accept; required for other decisions)<textarea name="feedback" maxlength="3000">${h(p.feedback||'')}</textarea></label><p class="mini">This is the full proposal decision. Supervision acceptance was completed in the previous step. All team members receive this review outcome.</p><p id="form-error" class="status" role="status"></p><div class="actions"><button type="submit" class="button" name="decision" value="approved" ${fits?'':'disabled'}>Approve proposal</button><button type="submit" class="button secondary" name="decision" value="changes_requested">Ask for changes</button><button type="submit" class="button secondary" name="decision" value="rejected">Decline</button></div></form>`);
 const form=document.getElementById('proposal-review');
 form.onsubmit=async event=>{event.preventDefault();const status=event.submitter?.value;if(!status)return;const feedback=form.elements.feedback.value.trim();if(status!=='approved'&&feedback.length<5){document.getElementById('form-error').textContent='Please explain your decision in at least 5 characters.';return}const buttons=[...form.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);try{await api('/api/projects/'+id+'/review',{status,feedback});editor.close();await refresh();notice(status==='approved'?'Proposal approved. The team has been notified.':'Proposal review decision sent to the team.')}catch(error){document.getElementById('form-error').textContent=error.message;buttons.forEach(b=>b.disabled=b.value==='approved'&&!fits)}};
 }catch(error){notice(error.message,true)}
}
function teacherNotificationLink(n){
 if(n?.route)return String(n.route);
 const kind=String(n?.kind||'');
 if(kind==='request')return '#requests';
 if(kind==='final_submission')return '#tools/final_submission';
 if(kind==='ethics_review')return '#tools/ethics_review';
 if(kind==='dataset-registry')return '#research-tool-reviews/dataset-registry';
 if(kind==='research-budget')return '#research-tool-reviews/research-budget';
 if(kind==='supervisor_tool_review')return '#research-tool-reviews';
 return '#projects/'+Number(n.project_id)+'/'+(modules[kind]?kind:'team');
}
async function refresh(){[S.projects,S.proposals,S.profile,S.notifications,S.capacity]=await Promise.all([api('/api/collaboration-projects'),api('/api/projects'),api('/api/researcher-profile'),api('/api/notifications'),teacher()?api('/api/supervision-capacity'):Promise.resolve(null)]);if(teacher())S.projects=S.projects.filter(p=>p.status==='approved'||p.supervision_status==='accepted');updateCapacityViews();window.RBTeacherNotifications?.update(S.notifications);window.RBTeacherNotifications?.updateRequests(S.proposals);const count=S.notifications.filter(n=>!n.read_at).length;document.getElementById('pending-badge').textContent=count||'';const bell=document.getElementById('teacher-notification-count');if(bell){bell.textContent=count||'';bell.hidden=!count}await route()}
document.getElementById('close-editor').onclick=()=>editor.close();
document.addEventListener('click',event=>{const link=event.target.closest('a[data-notification-id]');if(!link)return;fetch('/api/notifications/'+Number(link.dataset.notificationId)+'/read',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-Requested-With':'ResearchBridge'},body:'{}'}).catch(()=>{});});
document.addEventListener('change',event=>{if(event.target.id==='profile-photo'){const file=event.target.files?.[0];if(!file)return;if(file.size>300*1024||!['image/png','image/jpeg','image/webp'].includes(file.type)){notice('Select a PNG, JPG or WebP image under 300 KB.',true);event.target.value='';return}const reader=new FileReader();reader.onload=()=>{S.profile.photo=reader.result;const wrap=document.getElementById('profile-avatar-wrap');if(wrap)wrap.innerHTML=profileAvatar();notice('Photo ready. Click Save profile to keep it.')};reader.readAsDataURL(file)}else if(event.target.id==='project-picker'){const id=Number(event.target.value);location.hash='#projects/'+id+'/'+(id?(!globalKinds.includes(S.module)?S.module:'team'):'opportunity')}});
document.addEventListener('click',async event=>{const button=event.target.closest('button');if(!button)return;try{if(button.dataset.finalReview){const id=Number(button.dataset.finalReview);const decision=button.dataset.finalDecision;const form=button.closest('.final-submission-review');const reason=String(form?.elements.reason?.value||'').trim();if(decision==='revision'&&reason.length<3)throw Error('Write a correction reason of at least 3 characters before requesting revision.');button.disabled=true;await api('/api/final-submissions/'+id+'/review',{decision,reason});notice(decision==='approve'?'Final submission approved. The student team has been notified.':'Revision requested. The student team has been notified.');await loadFinalSubmissionReviews(document.getElementById('module-body'));}else if(button.dataset.budgetAccept||button.dataset.budgetReject){const id=Number(button.dataset.budgetAccept||button.dataset.budgetReject);const record=await api('/api/research-tools/research-budget?project_id='+encodeURIComponent(S.project));const item=record.find(r=>Number(r.id)===id);if(!item)throw Error('Budget request not found.');const status=button.dataset.budgetAccept?'Approved':'Rejected';const comment=window.prompt(status==='Approved'?'Add an approval comment for the student:':'Explain why this budget request is rejected:');if(comment===null)return;if(!comment.trim()){notice('A review comment is required so the student receives useful feedback.',true);return;}button.disabled=true;await api('/api/supervisor/tool-reviews',{project_id:S.project,feature:'research-budget',record_id:id,status,comment:comment.trim()},'POST');notice(status==='Approved'?'Budget request approved. The student has been notified.':'Budget request rejected. The student has been notified.');await renderModule();}else if(button.classList.contains('reveal-toggle')){const hero=button.closest('.thesis-hero');const open=hero.classList.toggle('is-revealed');button.setAttribute('aria-expanded',String(open));button.textContent=open?'Close supervision details ×':'View supervision details →'}else if(button.hasAttribute('data-logout')){button.disabled=true;await api('/api/logout',{});location.replace('/login/'+S.user.role)}else if(button.dataset.module){location.hash='#projects/'+S.project+'/'+button.dataset.module}else if(button.id==='new-record'){editRecord()}else if(button.dataset.edit){editRecord({...S.records.find(r=>r.id===Number(button.dataset.edit))})}else if(button.dataset.revise){editRecord({...S.records.find(r=>r.id===Number(button.dataset.revise))},null,true)}else if(button.dataset.reviewProject){reviewProposal(Number(button.dataset.reviewProject))}else if(button.dataset.supervisionReview){reviewSupervision(Number(button.dataset.supervisionReview))}else if(button.dataset.useFile){const file=S.files.find(f=>f.id===Number(button.dataset.useFile));editRecord({kind:'submission',title:file.name,body:'',link:file.link,status:teacher()?'active':'pending',feedback:'',due_at:0,progress:0,score:0,criteria:'',assignee_id:0,parent_id:0})}else if(button.dataset.history){const history=await api('/api/records/'+button.dataset.history+'/history');openEditor('Record version history',history.map(v=>`<article class="history"><strong>${h(v.actor)} · ${h(date(v.created_at))}</strong><p>${h(v.record.title)} · ${h(words(v.record.status))}</p><pre>${h(v.record.body)}</pre>${v.record.feedback?`<div class="feedback-box">${h(v.record.feedback)}</div>`:''}</article>`).join('')||'<p>No earlier versions.</p>')}else if(button.id==='remove-profile-photo'){S.profile.photo='';const wrap=document.getElementById('profile-avatar-wrap');if(wrap)wrap.innerHTML=profileAvatar();notice('Photo removed from preview. Save profile to confirm.')}else if(button.id==='read-notifications'){await api('/api/notifications',{});await refresh()}else if(button.dataset.invitation){await api('/api/invitations',{id:Number(button.dataset.invitation),accept:button.dataset.accept==='true'});await refresh()}}catch(error){notice(error.message,true);button.disabled=false}});
document.addEventListener('submit',async event=>{const form=event.target;if(!['profile-form','permissions-form','invite-form','file-form'].includes(form.id))return;event.preventDefault();const button=event.submitter;button.disabled=true;const data=Object.fromEntries(new FormData(form));try{if(form.id==='profile-form'){for(const name of ['notify_requests','notify_submissions','notify_meetings'])data[name]=form.elements[name].checked;data.photo=S.profile.photo||'';S.profile=await api('/api/researcher-profile',data);notice('Profile and notification settings saved.');renderProfile();}else if(form.id==='permissions-form'){S.permissions=await api('/api/workspace/'+S.project+'/permissions',{can_evaluate:form.elements.can_evaluate.checked,can_extend:form.elements.can_extend.checked});notice('Reviewer responsibilities saved.')}else if(form.id==='invite-form'){const result=await api('/api/workspace/'+S.project+'/members',{email:data.email,action:'invite'});notice(result.message);form.reset()}else if(form.id==='file-form'){const file=form.elements.file.files[0];if(!file||file.size>8*1024*1024)throw Error('Choose a file up to 8 MB.');const result=await api('/api/workspace/'+S.project+'/files',new FormData(form));await loadWorkspace();notice(result.message)}}catch(error){notice(error.message,true)}finally{button.disabled=false}});

window.addEventListener('hashchange',()=>{editor.close();refresh().catch(error=>notice(error.message,true))});
(async()=>{try{S.user=await api('/api/me');if(location.pathname==='/dashboard/teacher'&&!teacher()){location.replace('/dashboard/student');return}featureNavigation();document.getElementById('sidebar-user').textContent=S.user.name;document.getElementById('header-user').textContent=S.user.name+' ·';if(!teacher()){document.getElementById('role-label').textContent='STUDENT WORKSPACE';document.querySelector('[data-tool=team] span').textContent='My Team';document.querySelector('[data-page=requests] span').textContent='Submitted Requests';document.getElementById('student-back').hidden=false;document.querySelector('.research-brand').href='/dashboard/student'}await refresh()}catch(error){notice(error.message,true);content.innerHTML='<button class="button" id="reload-page">Retry loading</button>';document.getElementById('reload-page').onclick=()=>location.reload()}})();

// Teacher-only navigation safeguard: clickable sidebar even when opening the active hash again.
if(document.body.classList.contains('teacher-design')){
 document.querySelectorAll('.research-sidebar a[href^="#"],.session-actions a[href^="#"]').forEach(link=>{
   link.addEventListener('click',()=>{
     const target=link.getAttribute('href');
     if(target===location.hash && typeof route==='function'){
       Promise.resolve().then(()=>route()).catch(err=>notice(err.message||'Could not open section.',true));
     }
   });
 });
}

function capacityText(c){return `${c.used_teams}/${c.max_teams} teams · ${c.used_students}/${c.max_students} students · ${c.full?'Full':'Available'}`}
function capacityForm(){const c=S.capacity;if(!c)return '';return `<section class="panel capacity-panel"><h2>Supervision capacity</h2><p data-capacity-summary>${h(capacityText(c))}</p><form id="capacity-form"><div class="capacity-fields"><label class="field">Maximum teams<input type="number" name="max_teams" min="0" max="1000" step="1" required value="${c.max_teams}"></label><label class="field">Maximum students (total across teams)<input type="number" name="max_students" min="0" max="10000" step="1" required value="${c.max_students}"></label></div><p class="mini">Accepted supervision requests and approved projects reserve capacity, including the project owner as a student. Pending requests do not use capacity. Set either limit to 0 to close intake. Lowering limits keeps existing teams and blocks new approvals until space is available.</p><button class="button">Save capacity</button><p id="capacity-message" role="status"></p></form></section>`}
function updateCapacityViews(){const c=S.capacity;if(!c)return;let bar=document.getElementById('capacity-live');if(!bar){bar=document.createElement('a');bar.id='capacity-live';bar.className='capacity-live';bar.href='#profile';document.querySelector('.research-top')?.after(bar)}bar.textContent='Supervision: '+capacityText(c)+' — Manage capacity';bar.classList.toggle('capacity-full',c.full);document.querySelectorAll('[data-capacity-summary]').forEach(el=>el.textContent=capacityText(c))}
document.addEventListener('submit',async e=>{if(e.target.id!=='capacity-form')return;e.preventDefault();const form=e.target,button=e.submitter;button.disabled=true;try{S.capacity=await api('/api/supervision-capacity',{max_teams:Number(form.elements.max_teams.value),max_students:Number(form.elements.max_students.value)});updateCapacityViews();document.getElementById('capacity-message').textContent='Capacity saved.'}catch(error){document.getElementById('capacity-message').textContent=error.message}finally{button.disabled=false}});
let capacityPolling=false;
async function pollCapacity(){if(capacityPolling||!S.user||!teacher()||document.hidden)return;capacityPolling=true;try{const previous=JSON.stringify(S.capacity);S.capacity=await api('/api/supervision-capacity');updateCapacityViews();if(previous!==JSON.stringify(S.capacity)&&!editor.open&&['overview','requests','proposals'].includes(S.page)){await refresh()}}catch(_){const bar=document.getElementById('capacity-live');if(bar)bar.textContent='Capacity update unavailable — open Profile to retry.'}finally{capacityPolling=false}}
setInterval(pollCapacity,15000);window.addEventListener('focus',pollCapacity);
// Keep the teacher overview cards current when students submit work or update meetings.
setInterval(() => {
 if (!document.hidden && S.user && S.page === 'overview' && !document.querySelector('dialog[open]')) {
  refresh().catch(error => notice(error.message, true));
 }
}, 15000);


// Teacher sidebar collapse/expand control.
(() => {
  const storageKey = 'researchbridge-teacher-sidebar-collapsed';
  const getButton = () => document.querySelector('[data-sidebar-toggle]');
  const applySidebarState = (collapsed) => {
    document.body.classList.toggle('sidebar-collapsed', collapsed);
    const button = getButton();
    if (!button) return;
    button.setAttribute('aria-expanded', String(!collapsed));
    button.setAttribute('aria-label', collapsed ? 'Expand sidebar' : 'Collapse sidebar');
    button.title = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
    if (button.firstChild && button.firstChild.nodeType === Node.TEXT_NODE) {
      button.firstChild.nodeValue = collapsed ? '⇥ ' : '⇤ ';
    }
  };

  try {
    applySidebarState(localStorage.getItem(storageKey) === '1');
  } catch (_) {
    applySidebarState(false);
  }

  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-sidebar-toggle]');
    if (!button) return;
    const collapsed = !document.body.classList.contains('sidebar-collapsed');
    applySidebarState(collapsed);
    try { localStorage.setItem(storageKey, collapsed ? '1' : '0'); } catch (_) {}
  });
})();
