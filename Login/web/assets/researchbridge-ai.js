(() => {
  'use strict';
  if (document.getElementById('rb-ai-launcher')) return;

  const history = [];
  const el = (tag, attrs = {}, text = '') => {
    const node = document.createElement(tag);
    Object.entries(attrs).forEach(([key, value]) => {
      if (key === 'className') node.className = value;
      else if (key === 'type' || key === 'aria-label' || key === 'title' || key === 'placeholder' || key === 'role') node.setAttribute(key, value);
      else if (key === 'textContent') node.textContent = value;
    });
    if (text) node.textContent = text;
    return node;
  };

  const launcher = el('button', { type: 'button', className: 'rb-ai-launcher', 'aria-label': 'Open ResearchBridge AI assistant', title: 'ResearchBridge AI' }, '✦ AI Assistant');
  launcher.id = 'rb-ai-launcher';
  const panel = el('section', { className: 'rb-ai-panel', role: 'dialog', 'aria-label': 'ResearchBridge AI assistant' });
  panel.hidden = true;
  const header = el('header', { className: 'rb-ai-header' });
  const headerText = el('div');
  headerText.append(el('strong', {}, 'ResearchBridge AI'), el('small', {}, 'Academic research support'));
  const close = el('button', { type: 'button', className: 'rb-ai-close', 'aria-label': 'Close assistant' }, '×');
  header.append(headerText, close);
  const disclaimer = el('p', { className: 'rb-ai-disclaimer' }, 'AI-generated guidance can be wrong. Verify facts, citations and institutional requirements. Do not share confidential participant data or passwords.');
  const topicWrap = el('label', { className: 'rb-ai-topic-label' });
  topicWrap.append(document.createTextNode('Research area '));
  const topic = el('select', { className: 'rb-ai-topic', 'aria-label': 'Research area' });
  [['general','General research'],['proposal','Proposal & research questions'],['literature','Literature review'],['methodology','Methodology & experiments'],['ethics','Research ethics'],['dataset','Dataset & reproducibility'],['feedback','Feedback resolution'],['budget','Research budget'],['writing','Academic writing']].forEach(([value,label]) => {
    const option = el('option', { }); option.value = value; option.textContent = label; topic.append(option);
  });
  topicWrap.append(topic);
  const messages = el('div', { className: 'rb-ai-messages', 'aria-live': 'polite' });
  const welcome = el('div', { className: 'rb-ai-message rb-ai-assistant' });
  welcome.textContent = 'Hello! I can help you plan research, understand methods, improve academic writing and organize research tasks. What are you working on?';
  messages.append(welcome);
  const quick = el('div', { className: 'rb-ai-quick' });
  ['Help refine my research question','Suggest a literature review structure','Check my experiment reproducibility checklist'].forEach(label => {
    const b = el('button', { type: 'button' }, label);
    b.addEventListener('click', () => { input.value = label; input.focus(); });
    quick.append(b);
  });
  const form = el('form', { className: 'rb-ai-form' });
  const input = el('textarea', { className: 'rb-ai-input', placeholder: 'Ask a research question…', 'aria-label': 'Message ResearchBridge AI' });
  input.rows = 2; input.maxLength = 6000;
  const send = el('button', { type: 'submit', className: 'rb-ai-send' }, 'Send');
  form.append(input, send);
  const status = el('p', { className: 'rb-ai-status', role: 'status' });
  panel.append(header, disclaimer, topicWrap, messages, quick, form, status);
  document.body.append(launcher, panel);

  const addMessage = (text, who) => {
    const bubble = el('div', { className: `rb-ai-message ${who === 'user' ? 'rb-ai-user' : 'rb-ai-assistant'}` });
    bubble.textContent = text;
    messages.append(bubble);
    messages.scrollTop = messages.scrollHeight;
    return bubble;
  };
  const setBusy = busy => {
    send.disabled = busy; input.disabled = busy;
    send.textContent = busy ? 'Thinking…' : 'Send';
  };
  const open = () => { panel.hidden = false; launcher.hidden = true; input.focus(); };
  const shut = () => { panel.hidden = true; launcher.hidden = false; launcher.focus(); };
  launcher.addEventListener('click', open);
  close.addEventListener('click', shut);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const message = input.value.trim();
    if (!message || send.disabled) return;
    addMessage(message, 'user'); input.value = ''; status.textContent = 'Connecting to Gemini…'; setBusy(true);
    try {
      const response = await fetch('/api/ai/assistant', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'ResearchBridge' },
        body: JSON.stringify({ message, topic: topic.value, history: history.slice(-8) })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'The AI assistant could not answer. Please try again.');
      addMessage(data.answer, 'assistant');
      history.push({ role: 'user', text: message }, { role: 'model', text: data.answer });
      if (history.length > 8) history.splice(0, history.length - 8);
      status.textContent = `Answered by ${data.model || 'Gemini'}.`;
    } catch (error) {
      addMessage(error.message || 'Something went wrong. Please try again.', 'assistant');
      status.textContent = 'Request was not completed.';
    } finally { setBusy(false); input.focus(); }
  });
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); form.requestSubmit(); }
  });
})();
