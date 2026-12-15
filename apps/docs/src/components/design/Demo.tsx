import { Component, lazy, Suspense } from "react";

// One chunk per example: a page loads only the ones it shows.
const demos = Object.fromEntries(
  Object.entries(import.meta.glob<{ default: React.ComponentType }>("../../examples/**/*.tsx")).map(([path, load]) => [
    path.replace("../../examples/", "").replace(/\.tsx$/, ""),
    lazy(load),
  ]),
);

/** Without it, an example that fails leaves an empty frame and no word. */
class Failed extends Component<{ children: React.ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <p role="alert" className="text-oi-ink-weak">
        This example did not load.{" "}
        {/* Not our Button: it needs the hooks that may have just failed. */}
        <button type="button" className="oi-root oi-link" onClick={() => location.reload()}>
          Reload the page
        </button>
      </p>
    );
  }
}

/** A live example of the design system, by its path under src/examples. */
export default function Demo({ id }: { id: string }) {
  const Example = demos[id];
  if (!Example) throw new Error(`<Example id="${id}" />: no file src/examples/${id}.tsx`);
  return (
    <Failed>
      <Suspense fallback={null}>
        <Example />
      </Suspense>
    </Failed>
  );
}
