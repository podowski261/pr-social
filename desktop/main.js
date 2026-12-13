// PR.SOCIAL Desk - desktop shell. Mampiseho ny tranonkala + browser anatiny (ho an'ny task).
// Ianao no manao ny action ao anaty browser: tsy misy script na automatisation voapetraka ao.
const { app, BrowserWindow, WebContentsView, ipcMain, session, shell } = require("electron");
const fs = require("fs");
const path = require("path");

function appUrl() {
  if (process.env.PR_DESK_URL) return process.env.PR_DESK_URL;
  try {
    return JSON.parse(fs.readFileSync(path.join(__dirname, "config.json"), "utf8")).url;
  } catch {
    return "http://localhost:3000";
  }
}
const APP_URL = appUrl();
const APP_ORIGIN = new URL(APP_URL).origin;

let win = null;
let current = null; // account misokatra ankehitriny
const views = new Map(); // account -> WebContentsView (cookies misaraka isaky ny kaonty)
let lastBounds = { x: 0, y: 0, width: 0, height: 0 };

const isHttp = (u) => {
  try {
    const p = new URL(u).protocol;
    return p === "http:" || p === "https:";
  } catch {
    return false;
  }
};
const safeAccount = (a) => (/^[a-z0-9._-]{1,60}$/i.test(String(a || "")) ? String(a).toLowerCase() : "default");
const trusted = (e) => {
  try {
    return new URL(e.senderFrame.url).origin === APP_ORIGIN;
  } catch {
    return false;
  }
};

function sendState(account) {
  const v = views.get(account);
  if (!win || win.isDestroyed() || !v || account !== current) return;
  const wc = v.webContents;
  win.webContents.send("browser:state", {
    account, url: wc.getURL(), title: wc.getTitle(), loading: wc.isLoading(),
    canGoBack: wc.navigationHistory.canGoBack(), canGoForward: wc.navigationHistory.canGoForward(),
  });
}

function getView(account) {
  if (views.has(account)) return views.get(account);
  const ses = session.fromPartition("persist:pr-" + account);
  ses.setPermissionRequestHandler((_wc, _perm, cb) => cb(false)); // tsy mamela camera/micro/toerana...
  const view = new WebContentsView({
    webPreferences: { session: ses, contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  const wc = view.webContents;
  // UA mahazatra (tsy misy teny "Electron"): ho an'ny fifanarahana amin'ny site
  wc.setUserAgent(wc.getUserAgent().replace(/\sElectron\/\S+/, "").replace(/\s[\w.-]*desk-desktop\/\S+/, ""));
  wc.setWindowOpenHandler(({ url }) => {
    if (isHttp(url)) wc.loadURL(url);
    return { action: "deny" };
  });
  wc.on("will-navigate", (e, url) => { if (!isHttp(url)) e.preventDefault(); });
  for (const ev of ["did-navigate", "did-navigate-in-page", "page-title-updated", "did-start-loading", "did-stop-loading"]) {
    wc.on(ev, () => sendState(account));
  }
  views.set(account, view);
  return view;
}

function applyBounds() {
  const v = current && views.get(current);
  if (!win || !v) return;
  const [cw, ch] = win.getContentSize();
  const b = lastBounds;
  const x = Math.max(0, Math.min(Math.round(b.x), cw)), y = Math.max(0, Math.min(Math.round(b.y), ch));
  v.setBounds({ x, y, width: Math.max(0, Math.min(Math.round(b.width), cw - x)), height: Math.max(0, Math.min(Math.round(b.height), ch - y)) });
}

function hideAll() {
  for (const v of views.values()) {
    v.setVisible(false);
    if (win && !win.isDestroyed() && win.contentView.children.includes(v)) win.contentView.removeChildView(v);
  }
  current = null;
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, backgroundColor: "#0a0b0d", title: "PR.SOCIAL Desk",
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  win.setMenuBarVisibility(false);
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isHttp(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    let same = false;
    try { same = new URL(url).origin === APP_ORIGIN; } catch {}
    if (!same) { e.preventDefault(); if (isHttp(url)) shell.openExternal(url); }
  });
  win.on("resize", applyBounds);
  win.on("closed", () => { win = null; views.clear(); current = null; });
  win.loadURL(APP_URL);
}

ipcMain.handle("browser:open", (e, { url, account } = {}) => {
  if (!trusted(e) || !win) return { ok: false };
  if (!isHttp(url) || String(url).length > 2048) return { ok: false, error: "bad_url" };
  const acc = safeAccount(account);
  const view = getView(acc);
  if (current && current !== acc) {
    const prev = views.get(current);
    prev?.setVisible(false);
    if (prev && win.contentView.children.includes(prev)) win.contentView.removeChildView(prev);
  }
  current = acc;
  if (!win.contentView.children.includes(view)) win.contentView.addChildView(view);
  view.setVisible(true);
  applyBounds();
  view.webContents.loadURL(url).catch(() => {});
  sendState(acc);
  return { ok: true };
});
ipcMain.on("browser:bounds", (e, b) => {
  if (!trusted(e) || !b) return;
  const n = (k) => (Number.isFinite(b[k]) ? b[k] : 0);
  lastBounds = { x: n("x"), y: n("y"), width: n("width"), height: n("height") };
  applyBounds();
});
ipcMain.on("browser:nav", (e, action) => {
  if (!trusted(e) || !current) return;
  const wc = views.get(current).webContents;
  if (action === "back" && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
  else if (action === "forward" && wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward();
  else if (action === "reload") wc.reload();
  else if (action === "stop") wc.stop();
});
ipcMain.on("browser:close", (e) => {
  if (!trusted(e)) return;
  hideAll();
});

app.whenReady().then(createWindow);
app.on("window-all-closed", () => app.quit());
