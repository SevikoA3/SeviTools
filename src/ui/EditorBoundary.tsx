import { Component, type ReactNode } from "react";

export class EditorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="settings-page" role="alert">
        <h1>Editor failed to load</h1>
        <p>
          The editor module could not run. Reload to fetch the latest module. If
          this happened during development, stop and restart the development
          server.
        </p>
        <p>
          Saved projects remain in this browser. Unsaved changes may not be
          recoverable. Do not clear browser data.
        </p>
        <div className="storage-card">
          <button
            type="button"
            className="btn primary"
            onClick={() => location.reload()}
          >
            Reload application
          </button>
          <a className="btn" href="#home">
            Back to tools
          </a>
        </div>
      </section>
    );
  }
}
