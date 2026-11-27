"use strict";
(() => {
  const button = document.querySelector("[data-go-back]");
  if (!button) return;
  const safePreviousPage = () => {
    try {
      if (!document.referrer) return false;
      const previous = new URL(document.referrer, location.href);
      return previous.origin === location.origin &&
        !/\/login(?:\/|$)/i.test(previous.pathname) &&
        previous.pathname !== "/logout";
    } catch (_) { return false; }
  };
  button.addEventListener("click", () => {
    button.disabled = true;
    if (history.length > 1 && safePreviousPage()) {
      history.back();
      window.setTimeout(() => { button.disabled = false; }, 900);
      return;
    }
    if (location.hash && location.hash !== "#dashboard" && location.hash !== "#overview") {
      location.hash = document.body.classList.contains("teacher-design") ? "#overview" : "#dashboard";
    } else {
      const fallback = button.dataset.backFallback ||
        (document.body.classList.contains("teacher-design") ? "/dashboard/teacher" : "/dashboard/student");
      location.assign(fallback);
    }
    button.disabled = false;
  });
})();
