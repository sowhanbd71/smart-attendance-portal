import { Component, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";

class PortalErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div
          style={{
            minHeight: "100vh",
            background: "#060b18",
            color: "#f8fafc",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "24px",
            fontFamily: "system-ui, sans-serif",
          }}
        >
          <div
            style={{
              maxWidth: "480px",
              width: "100%",
              background: "#0f172a",
              border: "1px solid rgba(244,63,94,0.4)",
              borderRadius: "16px",
              padding: "24px",
            }}
          >
            <h2 style={{ margin: "0 0 8px", color: "#fb7185", fontSize: "18px" }}>
              Portal Render Error
            </h2>
            <p style={{ margin: "0 0 12px", color: "#94a3b8", fontSize: "13px" }}>
              {String(this.state.error?.message || this.state.error)}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                background: "#2563eb",
                color: "#fff",
                border: "none",
                borderRadius: "10px",
                padding: "8px 16px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Reload Portal
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <PortalErrorBoundary>
      <App />
    </PortalErrorBoundary>
  </StrictMode>
);

// Register Offline PWA Service Worker (relative ./sw.js -> domain & subpath portable)
if (typeof window !== "undefined" && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("./sw.js", { scope: "./" })
      .then((reg) => {
        if (reg.waiting) {
          reg.waiting.postMessage({ type: "SKIP_WAITING" });
        }
      })
      .catch(() => {
        // Non-fatal in restricted/dev contexts
      });
  });
}
