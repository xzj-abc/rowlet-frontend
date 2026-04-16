import { spawn } from "node:child_process";

function getOpenCommand(url: string): { cmd: string; args: string[] } {
  if (process.platform === "darwin") {
    return { cmd: "open", args: [url] };
  }
  if (process.platform === "win32") {
    return { cmd: "cmd", args: ["/c", "start", "", url] };
  }
  return { cmd: "xdg-open", args: [url] };
}

export async function openBrowser(url: string): Promise<void> {
  const { cmd, args } = getOpenCommand(url);
  await new Promise<void>((resolve, reject) => {
    const child = spawn(cmd, args, {
      stdio: "ignore",
      detached: true
    });
    child.on("error", reject);
    child.on("spawn", () => {
      child.unref();
      resolve();
    });
  });
}

