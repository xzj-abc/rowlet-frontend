import { createServer, type Server } from "node:http";
import type { EventBus, RunEvent } from "../event-bus/bus.js";

function renderHtml(port: number): string {
  return `<!doctype html>
<html>
<head><meta charset="utf-8"><title>AutoTest UI</title></head>
<body>
  <h1>AutoTest Live</h1>
  <div id="status">Connecting...</div>
  <pre id="events" style="height:420px;overflow:auto;background:#111;color:#eee;padding:12px"></pre>
  <script>
    const statusEl = document.getElementById("status");
    const eventsEl = document.getElementById("events");
    const es = new EventSource("/events");
    es.onopen = () => { statusEl.textContent = "Connected @ ${port}"; };
    es.onmessage = (evt) => {
      const line = JSON.stringify(JSON.parse(evt.data), null, 2);
      eventsEl.textContent += line + "\\n";
      eventsEl.scrollTop = eventsEl.scrollHeight;
    };
    es.onerror = () => { statusEl.textContent = "Disconnected"; };
  </script>
</body>
</html>`;
}

export function startUiServer(port: number, bus: EventBus): Server {
  const clients = new Set<import("node:http").ServerResponse>();
  const history: RunEvent[] = [];

  const unsubscribe = bus.onEvent((event) => {
    history.push(event);
    if (history.length > 1000) history.shift();
    const payload = `data: ${JSON.stringify(event)}\n\n`;
    for (const client of clients) {
      client.write(payload);
    }
  });

  const server = createServer((req, res) => {
    if (req.url === "/events") {
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive"
      });
      clients.add(res);
      for (const e of history) {
        res.write(`data: ${JSON.stringify(e)}\n\n`);
      }
      req.on("close", () => {
        clients.delete(res);
      });
      return;
    }

    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(renderHtml(port));
  });

  server.on("close", () => {
    unsubscribe();
  });
  server.listen(port);
  return server;
}

