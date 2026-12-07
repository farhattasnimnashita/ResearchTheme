(() => {
  'use strict';
  const sidebar = document.querySelector('body.teacher-design .research-sidebar') || document.querySelector('body:not(.teacher-design) .sidebar');
  if (!sidebar || sidebar.querySelector('.rb-sidebar-resize-handle')) return;

  const teacher = document.body.classList.contains('teacher-design');
  const root = document.documentElement;
  const variable = teacher ? '--rb-teacher-sidebar-width' : '--rb-student-sidebar-width';
  const storageKey = teacher ? 'researchbridge.teacher.sidebarWidth' : 'researchbridge.student.sidebarWidth';
  const minWidth = teacher ? 210 : 200;
  const maxWidth = teacher ? 390 : 370;
  const defaultWidth = teacher ? 270 : 240;
  const mobileQuery = window.matchMedia(teacher ? '(max-width: 760px)' : '(max-width: 800px)');

  let saved = Number.parseInt(localStorage.getItem(storageKey) || '', 10);
  if (!Number.isFinite(saved)) saved = defaultWidth;
  saved = Math.max(minWidth, Math.min(maxWidth, saved));
  root.style.setProperty(variable, `${saved}px`);

  const handle = document.createElement('button');
  handle.type = 'button';
  handle.className = 'rb-sidebar-resize-handle';
  handle.setAttribute('role', 'separator');
  handle.setAttribute('aria-orientation', 'vertical');
  handle.setAttribute('aria-label', 'Resize sidebar. Use left and right arrow keys, or drag. Double-click to reset width.');
  handle.setAttribute('aria-valuemin', String(minWidth));
  handle.setAttribute('aria-valuemax', String(maxWidth));
  handle.setAttribute('aria-valuenow', String(saved));
  handle.title = 'Drag to resize sidebar; double-click to reset';
  sidebar.appendChild(handle);

  const currentWidth = () => Number.parseFloat(getComputedStyle(root).getPropertyValue(variable)) || defaultWidth;
  const setWidth = (width, persist = true) => {
    const next = Math.round(Math.max(minWidth, Math.min(maxWidth, width)));
    root.style.setProperty(variable, `${next}px`);
    handle.setAttribute('aria-valuenow', String(next));
    if (persist) {
      try { localStorage.setItem(storageKey, String(next)); } catch (_) { /* storage may be unavailable */ }
    }
  };

  let startX = 0;
  let startWidth = 0;
  let pointerId = null;
  handle.addEventListener('pointerdown', event => {
    if (mobileQuery.matches || (teacher && document.body.classList.contains('sidebar-collapsed'))) return;
    if (event.button !== 0) return;
    event.preventDefault();
    pointerId = event.pointerId;
    startX = event.clientX;
    startWidth = currentWidth();
    handle.classList.add('is-dragging');
    document.body.classList.add('rb-sidebar-resizing');
    handle.setPointerCapture(pointerId);
  });
  handle.addEventListener('pointermove', event => {
    if (pointerId === null || event.pointerId !== pointerId) return;
    setWidth(startWidth + event.clientX - startX, false);
  });
  const finishDrag = event => {
    if (pointerId === null || (event && event.pointerId !== pointerId)) return;
    pointerId = null;
    handle.classList.remove('is-dragging');
    document.body.classList.remove('rb-sidebar-resizing');
    setWidth(currentWidth(), true);
  };
  handle.addEventListener('pointerup', finishDrag);
  handle.addEventListener('pointercancel', finishDrag);
  handle.addEventListener('lostpointercapture', finishDrag);
  handle.addEventListener('keydown', event => {
    if (mobileQuery.matches || (teacher && document.body.classList.contains('sidebar-collapsed'))) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      setWidth(currentWidth() + (event.key === 'ArrowRight' ? 10 : -10));
    } else if (event.key === 'Home') {
      event.preventDefault(); setWidth(minWidth);
    } else if (event.key === 'End') {
      event.preventDefault(); setWidth(maxWidth);
    }
  });
  handle.addEventListener('dblclick', event => {
    event.preventDefault();
    setWidth(defaultWidth);
  });
  mobileQuery.addEventListener?.('change', () => {
    handle.classList.remove('is-dragging');
    document.body.classList.remove('rb-sidebar-resizing');
    pointerId = null;
  });
})();
