const res = await fetch("http://127.0.0.1:5173/");
if (!res.ok) {
  console.error(`[smoke-test] bad status=${res.status}`);
  process.exit(1);
}

const html = await res.text();
if (!html.includes("Demo App")) {
  console.error("[smoke-test] expected content missing");
  process.exit(1);
}

console.log("[smoke-test] passed");
