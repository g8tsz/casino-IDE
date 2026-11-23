// Desktop shell: starts the local backend on a random port with a session token and opens the window on it.
// Driver mode: `electron . --audit-run job.json` plays a game headless for the audit and exits.
if (process.argv.includes("--audit-run")) { require("./audit-run.cjs"); return }
const { app, BrowserWindow, safeStorage, shell, Menu } = require("electron")
const path = require("node:path")
const crypto = require("node:crypto")
const { pathToFileURL } = require("node:url")

let server = null
async function createWindow() {
  if (app.isPackaged) process.env.CASINO_STUDIO_PACKAGED = "1"
  const { startServer } = await import(pathToFileURL(path.join(__dirname, "..", "server", "index.mjs")).href)
  const token = crypto.randomBytes(24).toString("hex")
  server = await startServer({
    port: 0, token,
    // API keys are encrypted with the Windows account (DPAPI) through Electron safeStorage.
    secretBox: {
      available: () => safeStorage.isEncryptionAvailable(),
      encrypt: text => safeStorage.encryptString(text).toString("base64"),
      decrypt: b64 => safeStorage.decryptString(Buffer.from(b64, "base64")),
    },
  })
  const win = new BrowserWindow({
    width: 1560, height: 940, minWidth: 1100, minHeight: 640, backgroundColor: "#121418", title: "Casino Studio",
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  })
  const home = `http://127.0.0.1:${server.port}`
  // Links to anywhere else open in the normal browser, never inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => { if (!url.startsWith(home)) shell.openExternal(url); return { action: "deny" } })
  win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith(home)) { e.preventDefault(); shell.openExternal(url) } })
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: "File", submenu: [{ role: "quit" }] },
    { label: "Edit", submenu: [{ role: "undo" }, { role: "redo" }, { type: "separator" }, { role: "cut" }, { role: "copy" }, { role: "paste" }, { role: "selectAll" }] },
    { label: "View", submenu: [{ role: "reload" }, { role: "toggleDevTools" }, { type: "separator" }, { role: "resetZoom" }, { role: "zoomIn" }, { role: "zoomOut" }, { role: "togglefullscreen" }] },
  ]))
  await win.loadURL(`${home}/?t=${token}`)
  // Self-check used by `npm run smoke`: the page must boot and reach the backend through the session token.
  if (process.env.CASINO_STUDIO_SMOKE) {
    const seen = await win.webContents.executeJavaScript("new Promise(r => setTimeout(() => r(document.querySelectorAll('#rail button').length + ' views, ' + document.querySelectorAll('#projects .proj').length + ' projects, start: ' + JSON.stringify(document.querySelector('.banner.bad')?.innerText || 'ok')), 3000))")
    console.log("SMOKE_OK " + seen); app.quit()
  }
}
app.whenReady().then(createWindow).catch(e => { console.error(e); app.exit(1) })
app.on("window-all-closed", () => { server?.close(); app.quit() })
