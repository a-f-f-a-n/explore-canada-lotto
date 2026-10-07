(() => {
  const key = "lottery-theme";
  const device = matchMedia("(prefers-color-scheme: dark)");
  let preference;
  try {
    preference = localStorage.getItem(key);
  } catch {
    /* Private browsing may block storage. */
  }
  if (!["light", "dark"].includes(preference)) preference = null;
  const root = document.documentElement;
  function apply(theme) {
    root.dataset.theme = theme;
    document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
      button.setAttribute("aria-pressed", String(theme === "dark"));
      button.setAttribute(
        "aria-label",
        theme === "dark" ? "Switch to light mode" : "Switch to dark mode",
      );
      button.textContent = theme === "dark" ? "☀ Light mode" : "☾ Dark mode";
    });
  }
  function bind() {
    apply(preference || (device.matches ? "dark" : "light"));
    document.querySelectorAll("[data-theme-toggle]").forEach((button) =>
      button.addEventListener("click", () => {
        preference = root.dataset.theme === "dark" ? "light" : "dark";
        try {
          localStorage.setItem(key, preference);
        } catch {
          /* Keep the in-page choice usable. */
        }
        apply(preference);
      }),
    );
  }
  root.dataset.theme = preference || (device.matches ? "dark" : "light");
  device.addEventListener("change", (event) => {
    if (!preference) apply(event.matches ? "dark" : "light");
  });
  addEventListener("storage", (event) => {
    if (event.key !== key) return;
    preference = ["light", "dark"].includes(event.newValue) ? event.newValue : null;
    apply(preference || (device.matches ? "dark" : "light"));
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
  else bind();
})();
