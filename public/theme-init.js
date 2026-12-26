// Applies the saved light/dark theme before the app draws, so the page never flashes the wrong colours.
// A file (not inline) because the Content-Security-Policy only allows scripts from this site.
(function () {
  try {
    var choice = localStorage.getItem("mogo-admin-theme") || "system";
    var dark = choice === "dark" || (choice === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
  } catch (e) { /* storage blocked: stay light */ }
})();
