const { app, BrowserWindow, protocol, net, shell } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const fs = require("node:fs");

protocol.registerSchemesAsPrivileged([{
  scheme: "mediassist",
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true }
}]);

const appRoot = path.resolve(__dirname, "..");

function resolveAppFile(urlString) {
  const url = new URL(urlString);
  let pathname = decodeURIComponent(url.pathname || "/");
  if (pathname === "/" || pathname === "") pathname = "/app.html";
  const target = path.resolve(appRoot, "." + pathname);
  if (target !== appRoot && !target.startsWith(appRoot + path.sep)) return null;
  if (!fs.existsSync(target) || !fs.statSync(target).isFile()) return null;
  return target;
}

async function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 940,
    minWidth: 900,
    minHeight: 650,
    show: false,
    backgroundColor: "#071426",
    title: "MediAssist",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  win.once("ready-to-show", () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://") || url.startsWith("mailto:") || url.startsWith("tel:")) {
      shell.openExternal(url);
    }
    return { action: "deny" };
  });

  await win.loadURL("mediassist://app/landing.html");
}

app.whenReady().then(async () => {
  protocol.handle("mediassist", async request => {
    const url = new URL(request.url);

    // Keep the renderer same-origin while securely proxying the AI endpoints.
    if (url.pathname.startsWith("/api/")) {
      const remoteUrl = new URL(url.pathname + url.search, "https://getmediassist.online");
      const method = request.method.toUpperCase();
      const body = method === "GET" || method === "HEAD" ? undefined : await request.arrayBuffer();
      const headers = new Headers(request.headers);
      headers.delete("host");
      headers.delete("origin");
      return net.fetch(remoteUrl.toString(), { method, headers, body });
    }

    const file = resolveAppFile(request.url);
    if (!file) return new Response("Not found", { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });

  await createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
