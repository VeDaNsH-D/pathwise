chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "CAPTURE_SCREEN") {
    chrome.tabs.captureVisibleTab({ format: "png" }, (dataUrl) => {
      if (chrome.runtime.lastError || !dataUrl) {
        sendResponse({ ok: false, error: chrome.runtime.lastError?.message });
        return;
      }
      sendResponse({ ok: true, dataUrl });
    });
    return true;
  }

  if (message?.type === "SAVE_NOTE") {
    (async () => {
      try {
        const form = new FormData();
        const blob = new Blob([String(message.content ?? "")], {
          type: "text/plain",
        });
        form.append("file", blob, "web-clip.txt");
        const res = await fetch(`${message.apiUrl}/documents`, {
          method: "POST",
          headers: { Authorization: `Bearer ${message.token}` },
          body: form,
        });
        sendResponse({ ok: res.ok, status: res.status });
      } catch (err) {
        sendResponse({ ok: false, error: String(err) });
      }
    })();
    return true;
  }

  if (message?.type === "QUICK_FLOWCHART") {
    (async () => {
      try {
        const res = await fetch(`${message.apiUrl}/diagrams/flowchart`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${message.token}`,
          },
          body: JSON.stringify({ topic: message.topic }),
        });
        if (!res.ok) {
          sendResponse({ ok: false, status: res.status });
          return;
        }
        const data = await res.json();
        sendResponse({ ok: true, data });
      } catch (err) {
        sendResponse({ ok: false, error: String(err) });
      }
    })();
    return true;
  }

  return false;
});

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== "pw-stream") return;
  port.onMessage.addListener(async (msg) => {
    try {
      const res = await fetch(`${msg.apiUrl}/chat/screen`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${msg.token}`,
        },
        body: JSON.stringify(msg.body),
      });
      if (!res.ok || !res.body) {
        port.postMessage({
          type: "error",
          error: `Request failed (${res.status}). Re-authenticate in popup.`,
        });
        return;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split("\n\n");
        buffer = blocks.pop() ?? "";
        for (const block of blocks) {
          if (block.includes("event: token")) {
            const dataLine = block.split("\n").find((l) => l.startsWith("data:"));
            if (dataLine) {
              const parsed = JSON.parse(dataLine.slice(5).trim()) as {
                text?: string;
              };
              if (parsed.text) {
                port.postMessage({ type: "token", text: parsed.text });
              }
            }
          }
        }
      }
      port.postMessage({ type: "done" });
    } catch {
      port.postMessage({ type: "error", error: "Unable to reach Pathwise API." });
    }
  });
});
