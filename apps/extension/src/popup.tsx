import { StrictMode, useEffect, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";

const DEFAULT_API_URL = "http://localhost:8000";

function Popup() {
  const [apiUrl, setApiUrl] = useState(DEFAULT_API_URL);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [connectedEmail, setConnectedEmail] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    chrome.storage.local.get(
      ["apiUrl", "accessToken", "userEmail"],
      (items) => {
        if (typeof items.apiUrl === "string") setApiUrl(items.apiUrl);
        if (typeof items.accessToken === "string" && items.accessToken) {
          setConnectedEmail(
            typeof items.userEmail === "string" ? items.userEmail : "Connected",
          );
        }
      },
    );
  }, []);

  async function handleSignIn(e: FormEvent) {
    e.preventDefault();
    setStatus("Signing in...");
    try {
      const res = await fetch(`${apiUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        let msg = `Sign in failed (${res.status})`;
        try {
          const errBody = (await res.json()) as { detail?: string };
          if (errBody.detail) msg = errBody.detail;
        } catch {
          // ignore
        }
        setStatus(msg);
        return;
      }
      const data = (await res.json()) as { access_token: string };
      await chrome.storage.local.set({
        apiUrl,
        accessToken: data.access_token,
        userEmail: email,
      });
      setConnectedEmail(email);
      setPassword("");
      setStatus("Connected! Open any webpage to use the Pathwise overlay.");
    } catch {
      setStatus("Unable to reach Pathwise API.");
    }
  }

  async function handleDisconnect() {
    await chrome.storage.local.remove(["accessToken", "userEmail"]);
    setConnectedEmail(null);
    setStatus("Disconnected.");
  }

  return (
    <div style={{ padding: 16, background: "#111216", color: "#fff" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
        <img
          src="icon.png"
          alt="Pathwise"
          style={{
            width: 26,
            height: 26,
            borderRadius: 6,
            background: "#fff",
            objectFit: "contain",
          }}
        />
        <strong style={{ fontSize: 15 }}>Pathwise</strong>
      </div>

      {connectedEmail ? (
        <div style={{ fontSize: 13 }}>
          <p style={{ color: "#a1a1aa", margin: "0 0 10px" }}>
            Signed in as <strong style={{ color: "#fff" }}>{connectedEmail}</strong>
          </p>
          <button
            type="button"
            onClick={handleDisconnect}
            style={{
              width: "100%",
              padding: "8px 12px",
              borderRadius: 8,
              border: "1px solid #3f3f46",
              background: "#1c1d24",
              color: "#fff",
              cursor: "pointer",
            }}
          >
            Sign out
          </button>
        </div>
      ) : (
        <form onSubmit={handleSignIn} style={{ display: "grid", gap: 8 }}>
          <input
            type="url"
            value={apiUrl}
            onChange={(e) => setApiUrl(e.target.value)}
            placeholder="API URL"
            required
            style={{
              padding: 8,
              borderRadius: 6,
              border: "1px solid #27272a",
              background: "#1c1d24",
              color: "#fff",
              fontSize: 12,
            }}
          />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
            required
            style={{
              padding: 8,
              borderRadius: 6,
              border: "1px solid #27272a",
              background: "#1c1d24",
              color: "#fff",
              fontSize: 12,
            }}
          />
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            required
            style={{
              padding: 8,
              borderRadius: 6,
              border: "1px solid #27272a",
              background: "#1c1d24",
              color: "#fff",
              fontSize: 12,
            }}
          />
          <button
            type="submit"
            style={{
              padding: "8px 12px",
              borderRadius: 8,
              border: "none",
              background: "#635bff",
              color: "#fff",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Connect Extension
          </button>
        </form>
      )}
      {status && (
        <p style={{ fontSize: 11, color: "#a1a1aa", marginTop: 8 }}>{status}</p>
      )}
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Popup />
  </StrictMode>,
);
