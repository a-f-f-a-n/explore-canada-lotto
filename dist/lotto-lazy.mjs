export function deferSection(
  target,
  render,
  { Observer = globalThis.IntersectionObserver, rootMargin = "250px" } = {},
) {
  let latest,
    hasValue = false,
    initialized = !Observer,
    disposed = false,
    observer;
  const ensure = () => {
    if (disposed) return;
    initialized = true;
    observer?.disconnect();
    observer = null;
    if (hasValue) render(latest);
  };
  if (Observer) {
    observer = new Observer(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) ensure();
      },
      { rootMargin },
    );
    observer.observe(target);
  }
  return {
    update(value) {
      if (disposed) return;
      latest = value;
      hasValue = true;
      if (initialized) render(value);
    },
    ensure,
    dispose() {
      disposed = true;
      observer?.disconnect();
      observer = null;
    },
  };
}
export function deferDisclosure(details, target, render) {
  let latest,
    hasValue = false,
    disposed = false;
  const refresh = () => {
    if (disposed) return;
    if (details.open && hasValue) render(latest);
    else target.textContent = "";
  };
  details.addEventListener("toggle", refresh);
  return {
    update(value) {
      if (disposed) return;
      latest = value;
      hasValue = true;
      refresh();
    },
    dispose() {
      disposed = true;
      details.removeEventListener("toggle", refresh);
    },
  };
}
