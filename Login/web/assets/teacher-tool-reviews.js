"use strict";
(() => {
  const style = document.createElement("style");
  style.textContent = `#rb-tool-review-panel{position:fixed;inset:22px 22px 22px 300px;z-index:1200;background:var(--surface,#fff);color:var(--ink,#24352b);border:1px solid var(--line,#cbd8ce);border-radius:18px;box-shadow:0 12px 42px rgba(5,15,25,.28);padding:22px;overflow:auto;isolation:isolate;opacity:1}
#rb-tool-review-panel[hidden]{display:none!important}
body.sidebar-collapsed #rb-tool-review-panel{left:96px}
@media(max-width:1024px){#rb-tool-review-panel{inset:10px;z-index:1200;padding:16px}}
@media(max-width:600px){#rb-tool-review-panel{inset:6px;padding:12px;border-radius:12px}}
#rb-tool-review-panel h2,#rb-tool-review-panel h3,#rb-tool-review-panel p,#rb-tool-review-panel pre,#rb-tool-review-panel strong{color:var(--ink,#24352b)}
.rb-review-top{display:flex;justify-content:space-between;align-items:center;gap:12px;position:sticky;top:-22px;background:var(--surface,#fff);padding:8px 0;z-index:2;border-bottom:1px solid var(--line,#d8e1da)}
.rb-review-card{border:1px solid var(--line,#d8e1da);background:var(--soft,transparent);border-radius:13px;padding:16px;margin:13px 0}
.rb-review-card h3{margin:0 0 5px}
.rb-review-card pre{max-height:240px;overflow:auto;background:var(--surface,#fff);border:1px solid var(--line,#d8e1da);border-radius:8px;padding:10px;font-size:.85rem}
.rb-review-card textarea,.rb-review-card select{background:var(--surface,#fff);color:var(--ink,#24352b);border:1px solid var(--line,#cbd8ce);border-radius:8px;font:inherit}
.rb-review-card textarea{width:100%;min-height:76px;margin:8px 0;padding:10px;box-sizing:border-box}
.rb-review-card select{padding:9px;margin:7px 8px 7px 0}
.rb-review-card textarea::placeholder{color:var(--muted,#647568);opacity:1}
.rb-review-card button,.rb-review-top button{padding:9px 13px;border:0;border-radius:8px;background:#315b45;color:#fff;cursor:pointer}
.rb-review-card button:disabled{opacity:.6;cursor:default}
.rb-review-muted,#rb-tool-review-panel .rb-review-muted{color:var(--muted,#647568);font-size:.9rem}`;
  document.head.appendChild(style);
  const panel=document.createElement("section"); panel.id="rb-tool-review-panel"; panel.hidden=true; panel.setAttribute("aria-label","Student research tool submissions"); panel.innerHTML='<div class="rb-review-top"><div><h2>Student Research Tool Submissions</h2><p class="rb-review-muted">Review records from your assigned projects. Approval here is supervisor review only.</p></div><button type="button" id="rb-tool-review-close">Close</button></div><div id="rb-tool-review-list">Loading…</div>';
  document.body.append(panel);
  const list=panel.querySelector("#rb-tool-review-list");
  const labels={"risk-decision-log":"Risk Register & Decision Log","dataset-registry":"Dataset Registry — Approval Required","research-budget":"Research Budget Tracker — Approval Required","experiment-reproducibility":"Experiment Reproducibility","feedback-resolution":"Feedback Resolution Tracker","research-question-map":"Research Question Map","research-gap-tracker":"Research Gap Tracker","task-dependencies":"Task Dependencies","authorship-agreement":"Authorship & Contribution Agreement","citation-manager":"Citation Manager","project-export":"Project Export & Handover","data-access-settings":"Data Access & Embargo Settings","research-impact":"Research Impact Tracker"};
  const decisions={
    "risk-decision-log":[["Comment","Suggestion / comment"],["Reviewed","Reviewed"]],
    "dataset-registry":[["Approved","Approve dataset"],["Rejected","Reject dataset"],["Changes Requested","Request changes"]],
    "research-budget":[["Approved","Approve budget"],["Rejected","Reject budget"],["Changes Requested","Request changes"],["Comment","Suggestion / comment"]],
    "experiment-reproducibility":[["Comment","Comment"],["Reviewed","Reviewed"],["Changes Requested","Changes requested"]],
    "feedback-resolution":[["Comment","Suggestion"],["Reviewed","Reviewed"],["Changes Requested","Changes requested"]]
  };
  function routeFilter(){
    const parts=location.hash.replace(/^#/,"").split("/");
    return parts[0]==="research-tool-reviews" ? (parts[1]||"") : "";
  }
  function openPanel(){panel.hidden=false;load();}
  function closePanel(){panel.hidden=true;}
  async function load(){
    list.textContent="Loading submissions…";
    try{
      const r=await fetch("/api/supervisor/tool-review-queue",{credentials:"same-origin",cache:"no-store"}); const data=await r.json(); if(!r.ok) throw new Error(data.error||"Could not load submissions.");
      const filter=routeFilter();
      const visible=filter?data.filter(item=>item.feature===filter):data;
      list.replaceChildren();
      if(!visible.length){list.textContent=filter?"No pending "+(labels[filter]||filter)+" requests for review.":"No student research tool submissions yet.";return;}
      visible.forEach(item=>{
        const card=document.createElement("article");card.className="rb-review-card";
        const h=document.createElement("h3");h.textContent=labels[item.feature]||item.feature;
        const title=document.createElement("p");title.textContent=item.title||"Research record";
        const meta=document.createElement("p");meta.className="rb-review-muted";meta.textContent=`${item.project_title} · ${item.student_name}`;
        const details=document.createElement("pre");details.style.whiteSpace="pre-wrap";details.style.font="inherit";details.textContent=item.fields?JSON.stringify(item.fields,null,2):"Open the student's tool for full record details.";
        const status=document.createElement("select");
        (decisions[item.feature]||[["Comment","Comment"],["Reviewed","Reviewed"],["Changes Requested","Changes requested"]]).forEach(([value,label])=>{const o=document.createElement("option");o.value=value;o.textContent=label;status.append(o)});
        const comment=document.createElement("textarea");
        comment.placeholder=item.feature==="experiment-reproducibility"?"Comment on the experiment method, settings or results…":item.feature==="feedback-resolution"?"Suggest how the student can resolve this feedback…":item.feature==="risk-decision-log"?"Suggest risk mitigation or explain the decision…":item.feature==="dataset-registry"?"Explain approval or the dataset changes required…":"Check the budget and add your decision or suggestion…";
        comment.required=true;
        const save=document.createElement("button");save.type="button";save.textContent="Submit supervisor review";
        save.addEventListener("click",async()=>{
          if(comment.required && !comment.value.trim()){alert("Please add a comment or suggestion before submitting this review.");comment.focus();return;}
          save.disabled=true;
          try{
            const response=await fetch("/api/supervisor/tool-reviews",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json","X-Requested-With":"ResearchBridge"},body:JSON.stringify({project_id:item.project_id,feature:item.feature,record_id:item.id,status:status.value,comment:comment.value.trim()})});
            const result=await response.json();if(!response.ok)throw new Error(result.error||"Review failed");
            save.textContent="Review submitted";save.disabled=true;
            const confirmation=document.createElement("p");confirmation.className="rb-review-muted";confirmation.textContent=result.message||"Review saved. The student has been notified.";card.append(confirmation);setTimeout(()=>{if(!panel.hidden)load()},1200);
          }catch(e){alert(e.message);save.disabled=false;}
        });
        const history=document.createElement("section");history.className="rb-review-muted";history.textContent="Loading review history…";
        fetch(`/api/supervisor/tool-reviews?project_id=${encodeURIComponent(item.project_id)}&feature=${encodeURIComponent(item.feature)}&record_id=${encodeURIComponent(item.id)}`,{credentials:"same-origin",cache:"no-store"}).then(res=>res.ok?res.json():Promise.reject()).then(reviews=>{
          history.replaceChildren();
          if(!Array.isArray(reviews)||!reviews.length){history.textContent="No supervisor review yet.";return;}
          const latest=document.createElement("strong");latest.textContent="Latest review: "+reviews[0].status;history.append(latest);
          reviews.slice(0,3).forEach(rv=>{const line=document.createElement("p");line.textContent=`${rv.status} · ${new Date(rv.created_at*1000).toLocaleString()}${rv.comment?" — "+rv.comment:""}`;history.append(line);});
        }).catch(()=>{history.textContent="Review history is unavailable.";});
        let budgetState=null;
        if(["research-budget","dataset-registry"].includes(item.feature)&&item.fields){const state=document.createElement("p");state.className="rb-review-muted";state.textContent="Current approval status: "+(item.fields.approval_status||"Pending");budgetState=state;}
        card.append(h,title,meta);if(budgetState)card.append(budgetState);card.append(details,history,status,comment,save);list.append(card);
      });
    }catch(e){list.textContent=e.message;}
  }
  document.addEventListener("click",event=>{
    const link=event.target.closest("[data-open-tool-reviews]");
    if(link){
      event.preventDefault();
      if(location.hash.startsWith("#research-tool-reviews")) openPanel();
      else location.hash="#research-tool-reviews";
      return;
    }
    // Selecting any other teacher section closes the review overlay immediately,
    // even before the browser dispatches hashchange.
    const otherSectionLink = event.target.closest(".research-sidebar a[href^='#']");
    if(otherSectionLink && !otherSectionLink.hasAttribute("data-open-tool-reviews")) closePanel();
  });
  window.addEventListener("hashchange",()=>{
    if(location.hash.startsWith("#research-tool-reviews")) openPanel();
    else closePanel();
  });
  if(location.hash.startsWith("#research-tool-reviews")) openPanel();
  panel.querySelector("#rb-tool-review-close").addEventListener("click",()=>{
    closePanel();
    if(location.hash.startsWith("#research-tool-reviews")) location.hash="#overview";
  });
  window.RBToolReviewPanel={open:openPanel,close:closePanel,reload:load};
})();
