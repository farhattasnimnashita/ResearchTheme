
(function () {
    "use strict";

    const KEY = "researchbridge-theme";

    function initializeTheme() {
        const button = document.createElement("button");

        button.type = "button";
        button.id = "student-theme-toggle";
        button.dataset.themeToggle = "";
        button.className = "floating-theme";
        button.type = "button";
        button.setAttribute("aria-pressed", "false");

        let savedTheme = "light";

        try {
            savedTheme = localStorage.getItem(KEY) || "light";
        } catch (error) {
            console.warn("Theme preference unavailable", error);
        }

        function applyTheme(theme) {
            document.documentElement.dataset.theme = theme;

            const dark = theme === "dark";

            button.textContent = dark
                ? "☀ Light mode"
                : "☾ Dark mode";

            button.setAttribute(
                "aria-label",
                dark ? "Switch to light mode" : "Switch to dark mode"
            );

            button.setAttribute("aria-pressed", String(dark));
        }

        applyTheme(savedTheme);

        button.addEventListener("click", function () {
            const current =
                document.documentElement.dataset.theme;

            const next = current === "dark" ? "light" : "dark";

            applyTheme(next);

            try {
                localStorage.setItem(KEY, next);
            } catch (error) {
                console.warn("Could not save theme", error);
            }
        });

        const headerActions = document.querySelector(".header-actions");
        const notificationBell = headerActions?.querySelector(".bell-wrapper");

        if (headerActions) {
            if (notificationBell) {
                headerActions.insertBefore(button, notificationBell);
            } else {
                headerActions.appendChild(button);
            }
        } else {
            // Safe fallback for pages that do not use the Student Dashboard header.
            document.body.appendChild(button);
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initializeTheme,
            { once: true }
        );
    } else {
        initializeTheme();
    }
})();
