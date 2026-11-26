import { app, BrowserWindow, dialog, ipcMain } from "electron";
import { readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Client, importSource, listBooks, openInstallation } from "./library";

type Config = { active?: Client; paths?: Partial<Record<Client, string>> };
let config: Config = {};
let window: BrowserWindow | undefined;
let importing = false;
const configFile = () => join(app.getPath("userData"), "installations.json");

async function state() {
  const path = config.active && config.paths?.[config.active];
  const installation = path ? await openInstallation(path) : null;
  return { active: config.active, paths: config.paths, books: installation ? await listBooks(installation) : [] };
}

async function saveConfig(next: Config) {
  const temp = configFile() + ".tmp";
  await writeFile(temp, JSON.stringify(next, null, 2), "utf8");
  await rename(temp, configFile());
  config = next;
}

function createWindow() {
  window = new BrowserWindow({
    width: 820, height: 590, minWidth: 580, minHeight: 430,
    title: "WOWBook", backgroundColor: "#121815", autoHideMenuBar: true,
    webPreferences: { preload: join(__dirname, "preload.js"), contextIsolation: true, sandbox: true },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", event => event.preventDefault());
  void window.loadFile(join(__dirname, "..", "ui", "index.html"));
  window.on("close", event => { if (importing) event.preventDefault(); });
  window.on("closed", () => { window = undefined; });
}

if (!app.requestSingleInstanceLock()) app.quit();
else void app.whenReady().then(async () => {
  try {
    config = JSON.parse(await readFile(configFile(), "utf8")) ?? {};
  } catch {
    config = {};
  }
  ipcMain.handle("library:state", () => state());
  ipcMain.handle("library:choose", async () => {
    if (importing || !window) return state();
    const { canceled, filePaths } = await dialog.showOpenDialog(window, {
      title: "Выберите установленную папку WOWBook", properties: ["openDirectory"],
    });
    if (!canceled) {
      const installation = await openInstallation(filePaths[0]);
      await saveConfig({ paths: { ...config.paths, [installation.client]: installation.addon }, active: installation.client });
    }
    return state();
  });
  ipcMain.handle("library:switch", async (_, client: unknown) => {
    if (!importing && (client === "forever" || client === "retail") && config.paths?.[client]) {
      await openInstallation(config.paths[client]);
      await saveConfig({ ...config, active: client });
    }
    return state();
  });
  ipcMain.handle("library:import", async (_, length: unknown) => {
    const path = config.active && config.paths?.[config.active];
    if (!path || !window || importing) return state();
    if (typeof length !== "number" || !Number.isInteger(length) || length < 1 || length > 30) {
      throw new Error("Допустимая длина фрагмента — от 1 до 30 секунд.");
    }
    importing = true;
    try {
      const { canceled, filePaths } = await dialog.showOpenDialog(window, {
        title: "Папка с исходной аудиокнигой", properties: ["openDirectory"],
      });
      if (!canceled) await importSource(await openInstallation(path), filePaths[0], length);
      return state();
    } finally {
      importing = false;
    }
  });
  createWindow();
  app.on("activate", () => { if (!window) createWindow(); });
});

app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
