(() => {
  const $ = (id) => document.getElementById(id);
  const state = { user: null, channels: [], active: null, socket: null, messages: [], members: [], notifications: [], reconnect: null, replyTo: null, replyThreads: {} };
  let chatAudio = null, chatSoundEnabled = false, chatWantsSound = false, chatSoundKey = "researchbridge-chat-sound";
  const soundButton = $("chat-sound-toggle");
  function updateChatSoundLabel() {
    if (!soundButton) return;
    soundButton.textContent = chatSoundEnabled ? "🔊 Sound on · Mute" : chatWantsSound ? "🔔 Resume sound" : "🔔 Enable sound";
    soundButton.setAttribute("aria-pressed", String(chatSoundEnabled));
  }
  async function enableChatSound(test = false) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) throw new Error("This browser does not support notification sound.");
    chatAudio ||= new AudioContextClass();
    await chatAudio.resume();
    if (chatAudio.state !== "running") throw new Error("Browser blocked notification sound.");
    chatSoundEnabled = true; updateChatSoundLabel();
    if (test) playChatChime();
  }
  function playChatChime() {
    if (!chatSoundEnabled || !chatAudio || chatAudio.state !== "running") return;
    const start = chatAudio.currentTime;
    [784, 1046].forEach((frequency, index) => {
      const oscillator = chatAudio.createOscillator(), gain = chatAudio.createGain(), at = start + index * .12;
      oscillator.type = "sine"; oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(.07, at + .02);
      gain.gain.exponentialRampToValueAtTime(.001, at + .22);
      oscillator.connect(gain); gain.connect(chatAudio.destination); oscillator.start(at); oscillator.stop(at + .24);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    });
  }
  const escapeHTML = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const initials = (name) => String(name || "?").trim().split(/\s+/).slice(0,2).map(x => x[0] || "").join("").toUpperCase();
  const timeLabel = (unix) => { const d = new Date(Number(unix) * 1000); return Number.isNaN(d.getTime()) ? "" : d.toLocaleString([], {month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}); };
  function toast(message) { const el=$("toast"); el.textContent=message; el.classList.add("show"); setTimeout(()=>el.classList.remove("show"),2600); }
  async function api(path, options={}) {
    const headers = new Headers(options.headers || {});
    const method = String(options.method || "GET").toUpperCase();
    if (method !== "GET" && method !== "HEAD") headers.set("X-Requested-With","ResearchBridge");
    if (options.body && !(options.body instanceof FormData)) headers.set("Content-Type","application/json");
    const response = await fetch(path,{credentials:"same-origin",...options,headers});
    const type=response.headers.get("content-type")||"";
    const data=type.includes("application/json")?await response.json():null;
    if(!response.ok) throw new Error(data?.error || `Request failed (${response.status})`);
    return data;
  }
  function renderChannels() {
    const host=$("channel-list"); host.innerHTML="";
    if(!state.channels.length){host.innerHTML='<p class="chat-muted">No conversations yet. Create a project or join a team.</p>';return;}
    const groups=new Map();
    state.channels.forEach(ch=>{const key=ch.project_id; if(!groups.has(key))groups.set(key,{title:ch.project_title,items:[]});groups.get(key).items.push(ch);});
    groups.forEach((group)=>{
      const label=document.createElement("div");label.className="project-label";label.textContent=group.title;host.appendChild(label);
      group.items.forEach(ch=>{
        const btn=document.createElement("button");btn.className="channel-button"+(state.active?.id===ch.id?" active":"");
        const prefix=ch.type==="dm"?"↗": "#";
        btn.innerHTML=`<span>${prefix} ${escapeHTML(ch.name)}</span>${ch.unread_count?`<small>${ch.unread_count}</small>`:""}`;
        btn.addEventListener("click",()=>openChannel(ch));host.appendChild(btn);
      });
    });
  }
  async function loadChannels() { state.channels=await api("/api/chat/channels");renderChannels();if(state.socket?.readyState===WebSocket.OPEN)state.channels.forEach(ch=>joinChannel(ch.id)); }
  function connectSocket() {
    if(state.socket && (state.socket.readyState===WebSocket.OPEN||state.socket.readyState===WebSocket.CONNECTING))return;
    const scheme=location.protocol==="https:"?"wss:":"ws:";
    const ws=new WebSocket(`${scheme}//${location.host}/api/chat/ws`);state.socket=ws;
    ws.addEventListener("open",()=>{state.channels.forEach(ch=>joinChannel(ch.id));if(state.active)joinChannel(state.active.id);});
    ws.addEventListener("message",(event)=>{let packet;try{packet=JSON.parse(event.data)}catch{return}
      if(packet.type==="message.created"){if(Number(packet.data?.sender_id)>0 && Number(packet.data.sender_id)!==Number(state.user.id))playChatChime();if(packet.channel_id===state.active?.id){if(!state.messages.some(m=>m.id===packet.data.id)){state.messages.push(packet.data);renderMessages();}}else{const ch=state.channels.find(x=>x.id===packet.channel_id);if(ch)ch.unread_count=(ch.unread_count||0)+1;renderChannels();}loadNotifications().catch(()=>{});}
      if(packet.type==="message.reply.created" && packet.channel_id===state.active?.id){const parent=Number(packet.data?.parent_message_id);if(parent){loadThread(parent).catch(()=>{});}loadNotifications().catch(()=>{});}
      if(packet.type==="message.updated" && packet.channel_id===state.active?.id){const m=state.messages.find(x=>x.id===packet.data.id);if(m)m.message=packet.data.message;renderMessages();}
      if(packet.type==="message.deleted" && packet.channel_id===state.active?.id){const m=state.messages.find(x=>x.id===packet.data.id);if(m){m.deleted=true;m.message="This message was deleted.";}renderMessages();}
      if(packet.type==="channel.access_revoked"){if(packet.channel_id===state.active?.id){state.active=null;$("composer-wrap").hidden=true;$("conversation-view").innerHTML='<div class="empty-state"><h2>Access revoked</h2><p>You are no longer a member of this project conversation.</p></div>';toast("Your project chat access was revoked.");}loadChannels();}
      if(packet.type==="message.reaction" && packet.channel_id===state.active?.id){api(`/api/chat/channels/${state.active.id}/messages?limit=30`).then(rows=>{state.messages=rows.reverse();renderMessages();}).catch(()=>{});}
      if(packet.type==="notification.new")loadNotifications();
    });
    ws.addEventListener("close",()=>{if(state.reconnect)clearTimeout(state.reconnect);api("/api/me").then(()=>{state.reconnect=setTimeout(connectSocket,2500);}).catch(()=>{location.href="/";});});
  }
  function joinChannel(id){if(state.socket?.readyState===WebSocket.OPEN)state.socket.send(JSON.stringify({type:"channel.join",channel_id:id}));}
  async function openChannel(ch) {
    state.active=ch;state.replyTo=null;state.replyThreads={};clearReplyTarget();renderChannels();$("chat-title").textContent=ch.type==="dm"?"Direct message":"# "+ch.name;
    $("chat-project").textContent=ch.project_title.toUpperCase();$("chat-subtitle").textContent=ch.type==="dm"?"Private conversation with a project teammate":"Project channel · Private to this research team";
    $("details-project").textContent=ch.project_title;$("composer-wrap").hidden=false;
    $("conversation-view").innerHTML='<div class="chat-muted">Loading conversation…</div>';
    try {const [messages,members]=await Promise.all([api(`/api/chat/channels/${ch.id}/messages?limit=30`),api(`/api/chat/projects/${ch.project_id}/members`)]);if(state.active?.id!==ch.id)return;state.messages=messages.reverse();state.members=members;renderMessages();renderMembers();await api(`/api/chat/channels/${ch.id}/read`,{method:"POST",headers:{"Content-Type":"application/json","X-Requested-With":"ResearchBridge"},body:"{}"});joinChannel(ch.id);await loadChannels();}
    catch(e){toast(e.message);}
  }
  function formatBytes(bytes){const n=Number(bytes)||0;if(n<1024)return `${n} B`;if(n<1024*1024)return `${(n/1024).toFixed(1)} KB`;return `${(n/(1024*1024)).toFixed(2)} MB`;}
  function fileIcon(mime,name){if(String(mime).startsWith("image/"))return "▧";if(mime==="application/pdf"||/\.pdf$/i.test(name))return "PDF";if(/word|document/i.test(mime)||/\.docx?$/i.test(name))return "DOC";if(/sheet|excel/i.test(mime)||/\.xlsx?$/i.test(name))return "XLS";if(/presentation|powerpoint/i.test(mime)||/\.pptx?$/i.test(name))return "PPT";return "FILE";}
  function renderAttachment(m){if(!m.attachment_id||m.deleted)return "";const url=`/api/chat/attachments/${m.attachment_id}`;const inline=`${url}?inline=1`;const name=escapeHTML(m.file_name||"Shared file");const mime=m.attachment_mime||"";const size=formatBytes(m.attachment_size);let preview="";if(mime.startsWith("image/"))preview=`<a class="chat-image-preview" href="${inline}" target="_blank" rel="noopener"><img src="${inline}" alt="${name}" loading="lazy"></a>`;else if(mime==="application/pdf")preview=`<iframe class="chat-pdf-preview" src="${inline}#toolbar=0" title="${name}" loading="lazy"></iframe>`;return `<div class="chat-attachment">${preview}<div class="chat-attachment-info"><span class="chat-file-icon">${fileIcon(mime,m.file_name||"")}</span><span class="chat-file-meta"><strong title="${name}">${name}</strong><small>${escapeHTML(mime||"File")} · ${size}</small></span><a class="chat-file-download" href="${url}">Download</a></div></div>`;}
  function renderMessages(){
    const host=$("conversation-view");
    if(!state.messages.length){host.innerHTML='<div class="empty-state"><div class="empty-icon">✦</div><h2>Start the conversation</h2><p>Share a research update, ask a question or give your team feedback.</p></div>';return;}
    host.innerHTML=state.messages.map(m=>{
      const own=Number(m.sender_id)===Number(state.user.id);
      const replies=state.replyThreads[m.id]||[];
      const thread=replies.length?`<div class="thread-replies">${replies.map(r=>`<div class="thread-reply"><strong>${escapeHTML(r.sender_name)}</strong><span>${escapeHTML(r.message)}</span><time>${timeLabel(r.created_at)}</time></div>`).join("")}</div>`:"";
      const reactions=Array.isArray(m.reactions)&&m.reactions.length?`<div class="message-reactions">${m.reactions.map(r=>`<span>${escapeHTML(r.emoji)} ${r.count}</span>`).join("")}</div>`:"";
      return `<article class="message-row ${own?"is-own":"is-other"}" data-message="${m.id}">
        ${own?"":`<div class="avatar">${escapeHTML(initials(m.sender_name))}</div>`}
        <div class="message-body">
          <div class="message-meta ${own?"own-meta":""}"><strong>${own?"You":escapeHTML(m.sender_name)}</strong><time>${timeLabel(m.created_at)}${m.edited_at?" · edited":""}</time></div>
          <div class="message-bubble"><div class="message-text">${escapeHTML(m.message)}</div>${renderAttachment(m)}</div>
          ${reactions}${thread}
          <div class="message-actions ${own?"own-actions":""}">${!m.deleted?`<button data-action="reply" data-id="${m.id}">↩ Reply</button><button data-action="react" data-id="${m.id}">☺ React</button>`:""}${!m.deleted&&own?`<button data-action="edit" data-id="${m.id}">Edit</button>`:""}${!m.deleted&&(own||state.user.role==="teacher")?`<button class="danger-action" data-action="delete" data-id="${m.id}">Delete</button>`:""}</div>
        </div>
        ${own?`<div class="avatar own-avatar">${escapeHTML(initials(state.user.name))}</div>`:""}
      </article>`;
    }).join("");
    host.scrollTop=host.scrollHeight;
  }
  async function loadThread(messageID){
    const rows=await api(`/api/chat/messages/${messageID}/replies`);
    state.replyThreads[messageID]=rows;
    renderMessages();
    return rows;
  }
  function setReplyTarget(message){
    state.replyTo=message;
    const preview=$("reply-preview");
    preview.hidden=false;
    preview.innerHTML=`<div><strong>Replying to ${escapeHTML(message.sender_name)}</strong><span>${escapeHTML(message.message).slice(0,180)}</span></div><button type="button" id="cancel-reply" aria-label="Cancel reply">×</button>`;
    $("message-input").placeholder=`Reply to ${message.sender_name}…`;
    $("message-input").focus();
  }
  function clearReplyTarget(){
    state.replyTo=null;
    const preview=$("reply-preview");preview.hidden=true;preview.innerHTML="";
    $("message-input").placeholder="Message this project…";
  }
  function renderMembers(){const host=$("member-list");host.innerHTML=state.members.length?state.members.map(m=>`<div class="member-item"><span class="member-dot"></span><span>${escapeHTML(m.name)}${m.self?" (you)":""}<small>${escapeHTML(m.role||"student")}</small></span></div>`).join(""):'<p class="chat-muted">No other student members.</p>';}
  async function sendMessage(message){if(!state.active)return;const parent=state.replyTo?.id||0;const saved=await api(`/api/chat/channels/${state.active.id}/messages`,{method:"POST",body:JSON.stringify({message,parent_message_id:parent})});if(parent){await loadThread(parent);}else if(!state.messages.some(m=>m.id===saved.id)){state.messages.push(saved);renderMessages();}return saved;}
  $("message-form").addEventListener("submit",async(e)=>{e.preventDefault();const input=$("message-input");const value=input.value.trim();if(!value||!state.active)return;try{await sendMessage(value);input.value="";clearReplyTarget();}catch(err){toast(err.message);}});
  $("reply-preview").addEventListener("click",e=>{if(e.target.closest("#cancel-reply"))clearReplyTarget();});
  $("message-input").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();$("message-form").requestSubmit();}});
  $("conversation-view").addEventListener("click",async(e)=>{const btn=e.target.closest("button[data-action]");if(!btn)return;const id=Number(btn.dataset.id);const m=state.messages.find(x=>x.id===id);try{
    if(btn.dataset.action==="edit"){const value=prompt("Edit your message:",m?.message||"");if(value===null)return;await api(`/api/chat/messages/${id}`,{method:"PUT",body:JSON.stringify({message:value})});if(m)m.message=value;renderMessages();}
    if(btn.dataset.action==="delete"){if(!confirm("Delete this message? It will be replaced with a deleted-message notice for everyone."))return;btn.disabled=true;await api(`/api/chat/messages/${id}`,{method:"DELETE"});if(m){m.deleted=true;m.message="This message was deleted.";}renderMessages();toast("Message deleted.");}
    if(btn.dataset.action==="react"){const row=btn.closest(".message-row");let picker=row.querySelector(".reaction-picker");if(picker){picker.remove();return;}picker=document.createElement("div");picker.className="reaction-picker";picker.innerHTML=["👍","❤️","😂","🎉","🤔","👏"].map(emoji=>`<button type="button" data-emoji="${emoji}">${emoji}</button>`).join("");btn.closest(".message-actions").appendChild(picker);}
    if(btn.dataset.action==="reply"){setReplyTarget(m);await loadThread(id);}
  }catch(err){toast(err.message);}});
  $("conversation-view").addEventListener("click",async(e)=>{const emojiButton=e.target.closest("button[data-emoji]");if(!emojiButton)return;const row=emojiButton.closest(".message-row");const messageID=Number(row?.dataset.message);try{await api(`/api/chat/messages/${messageID}/reactions`,{method:"POST",body:JSON.stringify({emoji:emojiButton.dataset.emoji})});emojiButton.closest(".reaction-picker")?.remove();const rows=await api(`/api/chat/channels/${state.active.id}/messages?limit=30`);state.messages=rows.reverse();renderMessages();}catch(err){toast(err.message);}});
  $("new-dm").addEventListener("click",()=>{const projects=[...new Map(state.channels.map(ch=>[ch.project_id,{id:ch.project_id,title:ch.project_title}])).values()];if(!projects.length){toast("You need to be a member of a project team first.");return;}const select=$("dm-project");select.innerHTML=projects.map(p=>`<option value="${p.id}">${escapeHTML(p.title)}</option>`).join("");$("dm-dialog").showModal();loadDMMembers(Number(select.value));});
  async function loadDMMembers(projectID){const select=$("dm-member");select.innerHTML='<option value="">Loading team members…</option>';try{const members=(await api(`/api/chat/projects/${projectID}/members`)).filter(m=>m.role==="student"&&!m.self);select.innerHTML=members.length?members.map(m=>`<option value="${m.id}">${escapeHTML(m.name)} · ${escapeHTML(m.email)}</option>`).join(""):'<option value="">No other accepted student members</option>';}catch(err){select.innerHTML='<option value="">Could not load members</option>';toast(err.message);}}
  $("dm-project").addEventListener("change",e=>loadDMMembers(Number(e.target.value)));
  $("dm-cancel").addEventListener("click",()=>$("dm-dialog").close());
  $("dm-start").addEventListener("click",async()=>{const projectID=Number($("dm-project").value),userID=Number($("dm-member").value);if(!projectID||!userID){toast("Choose a project and a team member.");return;}try{const result=await api("/api/chat/dm",{method:"POST",body:JSON.stringify({project_id:projectID,user_id:userID})});$("dm-dialog").close();await loadChannels();const channel=state.channels.find(c=>c.id===result.channel_id);if(channel)openChannel(channel);}catch(err){toast(err.message);}});
  $("refresh-channels").addEventListener("click",()=>loadChannels().catch(e=>toast(e.message)));
  $("all-channels").addEventListener("click",()=>{loadChannels().catch(e=>toast(e.message));$("conversation-view").innerHTML='<div class="empty-state"><div class="empty-icon">✉</div><h2>Select a conversation</h2><p>Choose a project channel from the left to start collaborating.</p></div>';$("composer-wrap").hidden=true;state.active=null;});
  async function loadNotifications(){state.notifications=await api("/api/chat/notifications");const unread=state.notifications.filter(n=>!n.is_read).length;$("notification-count").textContent=unread?unread:"";}
  $("show-notifications").addEventListener("click",async()=>{try{await loadNotifications();$("chat-title").textContent="Notifications";$("chat-project").textContent="YOUR ACTIVITY";$("chat-subtitle").textContent="Updates from your project conversations.";$("composer-wrap").hidden=true;state.active=null;$("conversation-view").innerHTML=state.notifications.length?state.notifications.map(n=>`<div class="notification-item ${n.is_read?"":"unread"}"><strong>${escapeHTML(n.project_title||"Research project")}</strong><p>${escapeHTML(n.type.replaceAll("_"," "))} · ${timeLabel(n.created_at)}</p>${n.channel_id?`<button data-open-channel="${n.channel_id}">Open</button>`:""}${!n.is_read?`<button data-notification="${n.id}">Mark read</button>`:""}</div>`).join(""):'<div class="empty-state"><h2>No notifications</h2><p>You are all caught up.</p></div>';}catch(e){toast(e.message);}});
  $("conversation-view").addEventListener("click",async(e)=>{const b=e.target.closest("button[data-notification]");if(!b)return;try{await api("/api/chat/notifications",{method:"POST",body:JSON.stringify({id:Number(b.dataset.notification)})});b.closest(".notification-item").classList.remove("unread");b.remove();loadNotifications();}catch(err){toast(err.message);}});
  $("conversation-view").addEventListener("click",async(e)=>{const b=e.target.closest("button[data-open-channel]");if(!b)return;const channel=state.channels.find(ch=>ch.id===Number(b.dataset.openChannel));if(channel)openChannel(channel);else toast("This conversation is no longer available.");});
  $("chat-file").addEventListener("change",async(e)=>{const file=e.target.files?.[0];if(!file||!state.active)return;const form=new FormData();form.append("channel_id",String(state.active.id));form.append("file",file);$("upload-status").textContent="Uploading…";try{await api("/api/chat/attachments",{method:"POST",body:form});$("upload-status").textContent="Uploaded";toast("File shared with the channel.");}catch(err){$("upload-status").textContent="";toast(err.message);}e.target.value="";});
  $("logout").addEventListener("click",async()=>{try{await api("/api/logout",{method:"POST",body:"{}"});location.href="/";}catch(e){location.href="/";}});
  if (soundButton) soundButton.addEventListener("click", async () => {
    if (chatSoundEnabled) { chatSoundEnabled = false; chatWantsSound = false; try { localStorage.setItem(chatSoundKey, "off"); } catch (_) {} updateChatSoundLabel(); return; }
    try { await enableChatSound(true); chatWantsSound = true; try { localStorage.setItem(chatSoundKey, "on"); } catch (_) {} }
    catch (error) { chatSoundEnabled = false; updateChatSoundLabel(); toast(error.message); }
  });
  document.addEventListener("pointerdown", event => { if (chatWantsSound && !chatSoundEnabled && !event.target.closest("#chat-sound-toggle")) enableChatSound().catch(() => { chatSoundEnabled = false; updateChatSoundLabel(); }); });
  document.addEventListener("keydown", event => { if (["Enter", " "].includes(event.key) && chatWantsSound && !chatSoundEnabled && !event.target.closest("#chat-sound-toggle")) enableChatSound().catch(() => { chatSoundEnabled = false; updateChatSoundLabel(); }); });
  async function init(){
    try { state.user=await api("/api/me"); } catch { location.href="/"; return; }
    chatSoundKey = `researchbridge-chat-sound-${state.user.id}`;
    try { chatWantsSound = localStorage.getItem(chatSoundKey) === "on"; } catch (_) {}
    updateChatSoundLabel();
    document.body.dataset.role=state.user.role==="teacher"?"teacher":"student";
    $("current-user").textContent=state.user.name;
    $("back-dashboard").dataset.backFallback=state.user.role==="teacher"?"/dashboard/teacher":"/dashboard/student";
    if(state.user.role!=="student")$("new-dm").hidden=true;
    try { await loadChannels(); await loadNotifications(); } catch(e) { toast(e.message); }
    connectSocket();
  }
  init();
})();
