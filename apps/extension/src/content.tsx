import { StrictMode, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";

const SHADOW_STYLES = `
  .pw-fab {
    position: fixed;
    right: 20px;
    bottom: 20px;
    z-index: 2147483647;
    background: #635bff;
    color: #fff;
    border: none;
    border-radius: 999px;
    padding: 10px 16px;
    font: 600 13px/1 system-ui, sans-serif;
    cursor: pointer;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);
  }
  .pw-panel {
    position: fixed;
    right: 20px;
    bottom: 68px;
    width: 360px;
    max-height: 520px;
    z-index: 2147483647;
    background: #111216;
    color: #f4f4f5;
    border: 1px solid #27272a;
    border-radius: 16px;
    padding: 14px;
    font: 13px/1.45 system-ui, sans-serif;
    box-shadow: 0 16px 40px rgba(0, 0, 0, 0.35);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .pw-actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
  }
  .pw-btn {
    background: #1c1d24;
    color: #e4e4e7;
    border: 1px solid #2e2f38;
    border-radius: 8px;
    padding: 7px 8px;
    font-size: 12px;
    cursor: pointer;
    text-align: left;
  }
  .pw-btn:hover { border-color: #635bff; }
  .pw-form {
    display: flex;
    gap: 6px;
  }
  .pw-input {
    flex: 1;
    background: #1c1d24;
    color: #fff;
    border: 1px solid #2e2f38;
    border-radius: 8px;
    padding: 7px 10px;
    font-size: 12px;
    outline: none;
  }
  .pw-submit {
    background: #635bff;
    color: #fff;
    border: none;
    border-radius: 8px;
    padding: 7px 12px;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
  }
  .pw-output {
    background: #181920;
    border-radius: 10px;
    padding: 10px;
    font-size: 12px;
    overflow-y: auto;
    max-height: 230px;
    white-space: pre-wrap;
  }
`;

async function getAuthConfig(): Promise<{ apiUrl: string; token: string | null }> {
  return new Promise((resolve) => {
    chrome.storage.local.get(["apiUrl", "accessToken"], (items) => {
      resolve({
        apiUrl:
          typeof items.apiUrl === "string"
            ? items.apiUrl
            : "http://localhost:8000",
        token:
          typeof items.accessToken === "string" ? items.accessToken : null,
      });
    });
  });
}

async function captureVisibleScreen(): Promise<string | null> {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: "CAPTURE_SCREEN" }, (response) => {
      if (chrome.runtime.lastError || !response?.ok) {
        resolve(null);
        return;
      }
      resolve(typeof response.dataUrl === "string" ? response.dataUrl : null);
    });
  });
}

function PathwiseOverlay() {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [output, setOutput] = useState(
    "Ask anything about this screen, highlight text, or save this page to your notes.",
  );
  const [busy, setBusy] = useState(false);

  async function streamViaBackground(
    apiUrl: string,
    body: Record<string, unknown>,
    token: string,
  ) {
    return new Promise<void>((resolve) => {
      const port = chrome.runtime.connect({ name: "pw-stream" });
      let text = "";
      port.onMessage.addListener((msg) => {
        if (msg.type === "token") {
          text += String(msg.text ?? "");
          setOutput(text);
        } else if (msg.type === "error") {
          setOutput(String(msg.error ?? "Stream error"));
          port.disconnect();
          resolve();
        } else if (msg.type === "done") {
          port.disconnect();
          resolve();
        }
      });
      port.postMessage({ apiUrl, body, token });
    });
  }

  async function askScreen(customQuestion: string, includeScreenshot = true) {
    const { apiUrl, token } = await getAuthConfig();
    if (!token) {
      setOutput("Please sign in from the Pathwise extension popup first.");
      return;
    }
    setBusy(true);
    setOutput("Reading screen content...");
    try {
      const screenshot = includeScreenshot ? await captureVisibleScreen() : null;
      const selection = window.getSelection()?.toString().trim() || "";
      const pageText = selection
        ? `Selected text:\n${selection}\n\nPage excerpt:\n${document.body.innerText.slice(0, 6000)}`
        : document.body.innerText.slice(0, 8000);

      await streamViaBackground(
        apiUrl,
        {
          question: customQuestion,
          page_title: document.title,
          page_url: location.href,
          page_text: pageText,
          screenshot_base64: screenshot,
        },
        token,
      );
    } catch {
      setOutput("Unable to reach Pathwise API.");
    } finally {
      setBusy(false);
    }
  }

  async function addToNotes() {
    const { apiUrl, token } = await getAuthConfig();
    if (!token) {
      setOutput("Please sign in from the Pathwise extension popup first.");
      return;
    }
    const content =
      window.getSelection()?.toString().trim() ||
      document.body.innerText.slice(0, 8000);
    setBusy(true);
    setOutput("Saving to your Pathwise notes...");
    chrome.runtime.sendMessage(
      {
        type: "SAVE_NOTE",
        apiUrl,
        token,
        content: `${document.title}\n${location.href}\n\n${content}`,
      },
      (res) => {
        setBusy(false);
        if (res?.ok) {
          setOutput("Saved to your Pathwise study material!");
        } else {
          setOutput(`Save failed (${res?.status ?? "network error"}).`);
        }
      },
    );
  }

  async function quickFlowchart() {
    const { apiUrl, token } = await getAuthConfig();
    if (!token) {
      setOutput("Please sign in from the Pathwise extension popup first.");
      return;
    }
    const topic =
      window.getSelection()?.toString().trim() ||
      document.body.innerText.slice(0, 2000);
    setBusy(true);
    setOutput("Generating flowchart...");
    chrome.runtime.sendMessage(
      { type: "QUICK_FLOWCHART", apiUrl, token, topic },
      (res) => {
        setBusy(false);
        if (res?.ok && res.data) {
          setOutput(`${res.data.title}\n\n${res.data.source_text}`);
        } else {
          setOutput(`Flowchart failed (${res?.status ?? "network error"}).`);
        }
      },
    );
  }

  function handleCustomSubmit(e: FormEvent) {
    e.preventDefault();
    const q = question.trim();
    if (!q || busy) return;
    setQuestion("");
    askScreen(q, true);
  }

  return (
    <>
      <button
        type="button"
        className="pw-fab"
        onClick={() => setOpen((v) => !v)}
      >
        {open ? "Close Pathwise" : "Pathwise"}
      </button>

      {open && (
        <div className="pw-panel">
          <strong style={{ fontSize: 14 }}>Pathwise Screen Tutor</strong>
          <div className="pw-actions">
            <button
              type="button"
              className="pw-btn"
              disabled={busy}
              onClick={() =>
                askScreen(
                  "Explain what is currently visible on my screen in simple terms.",
                  true,
                )
              }
            >
              Explain screen
            </button>
            <button
              type="button"
              className="pw-btn"
              disabled={busy}
              onClick={() => {
                const sel = window.getSelection()?.toString().trim();
                if (!sel) {
                  setOutput("Highlight some text on the page first.");
                  return;
                }
                askScreen(`Explain this selected text clearly:\n\n${sel}`, false);
              }}
            >
              Ask selection
            </button>
            <button
              type="button"
              className="pw-btn"
              disabled={busy}
              onClick={addToNotes}
            >
              Add to notes
            </button>
            <button
              type="button"
              className="pw-btn"
              disabled={busy}
              onClick={quickFlowchart}
            >
              Quick flowchart
            </button>
          </div>

          <form onSubmit={handleCustomSubmit} className="pw-form">
            <input
              className="pw-input"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about this screen..."
              disabled={busy}
            />
            <button type="submit" className="pw-submit" disabled={busy}>
              Ask
            </button>
          </form>

          <div className="pw-output">{output}</div>
        </div>
      )}
    </>
  );
}

function mountShadowWidget() {
  if (document.getElementById("pathwise-extension-host")) return;
  const host = document.createElement("div");
  host.id = "pathwise-extension-host";
  document.body.appendChild(host);

  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = SHADOW_STYLES;
  shadow.appendChild(style);

  const mountPoint = document.createElement("div");
  shadow.appendChild(mountPoint);

  createRoot(mountPoint).render(
    <StrictMode>
      <PathwiseOverlay />
    </StrictMode>,
  );
}

mountShadowWidget();
