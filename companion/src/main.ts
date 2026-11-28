import { app, BrowserWindow, dialog, ipcMain, safeStorage } from "electron";
import { mkdirSync } from "node:fs";
import { readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { connectAudiobookshelf } from "./audiobookshelf";
import { durationsMatch, findSaveFiles, readBookmark, syncBookmark } from "./bookmarks";
import { Client, coverPreview, importSource, incomingPositions, listBooks, openInstallation, publishPositions, renameBook, setCover } from "./library";

// Keep the source and installed versions on the same profile.
const userData = join(app.getPath("appData"), "wowbook-companion");
mkdirSync(userData, { recursive: true });
app.setPath("userData", userData);
if (process.platform === "win32") app.setAppUserModelId("io.github.kuzyt.wowbook");

type Shelf = {
  url: string; userId: string; username: string; token: string; allowHttp: boolean;
  autoSync: boolean; bindings: Record<string, string>;
};
type Config = { active?: Client; paths?: Partial<Record<Client, string>>; shelf?: Shelf };
let config: Config = {};
let window: BrowserWindow | undefined;
let busy = false;
const configFile = () => join(app.getPath("userData"), "installations.json");

async function activeInstallation() {
  const path = config.active && config.paths?.[config.active];
  if (!path) throw new Error("Сначала выбери папку установленного WOWBook.");
  return openInstallation(path);
}

async function localBook(id: unknown) {
  const book = (await listBooks(await activeInstallation())).find(entry => entry.id === id);
  if (!book) throw new Error("Книга не найдена.");
  return book;
}

async function exclusive<T>(action: () => Promise<T>) {
  if (busy) throw new Error("Подожди завершения текущей операции.");
  busy = true;
  try {
    return await action();
  } finally {
    busy = false;
  }
}

async function state() {
  const path = config.active && config.paths?.[config.active];
  const installation = path ? await openInstallation(path) : null;
  const shelf = config.shelf;
  return {
    active: config.active, paths: config.paths, books: installation ? await listBooks(installation) : [],
    shelf: shelf ? {
      url: shelf.url, username: shelf.username, allowHttp: shelf.allowHttp,
      autoSync: shelf.autoSync, bindings: shelf.bindings,
    } : null,
  };
}

async function saveConfig(next: Config) {
  const temp = configFile() + ".tmp";
  await writeFile(temp, JSON.stringify(next, null, 2), "utf8");
  await rename(temp, configFile());
  config = next;
}

function savedToken(shelf: Shelf) {
  try {
    return safeStorage.decryptString(Buffer.from(shelf.token, "base64"));
  } catch {
    throw new Error("Не удалось прочитать сохранённый ключ. Введи ключ Audiobookshelf ещё раз.");
  }
}

async function shelfConnection() {
  const shelf = config.shelf;
  if (!shelf) throw new Error("Сначала подключи Audiobookshelf в настройках.");
  const api = await connectAudiobookshelf(shelf.url, savedToken(shelf), shelf.allowHttp);
  if (api.userId !== shelf.userId) throw new Error("Аккаунт Audiobookshelf изменился. Переподключи его в настройках.");
  return { api, shelf };
}

async function syncBooks(id?: string) {
  const installation = await activeInstallation();
  const { api, shelf } = await shelfConnection();
  const books = (await listBooks(installation)).filter(book => (!id || id === book.id) && shelf.bindings[book.id]);
  if (!books.length) throw new Error("В этой установке нет сопоставленных книг.");
  const saves = await findSaveFiles(installation);
  if (saves.length !== 1) {
    throw new Error(saves.length ? "Найдено несколько файлов закладок WoW. Синхронизация пока поддерживает один аккаунт на установку." :
      "Файл закладок ещё не создан. Запусти WOWBook в игре и выйди из неё или выполни /reload.");
  }
  const positions = await incomingPositions(installation);
  let changed = false;
  const lines: string[] = [];
  for (const book of books) {
    try {
      const remote = await api.getBook(shelf.bindings[book.id]);
      const local = await readBookmark(saves[0], book.id);
      const result = await syncBookmark(book, remote,
        () => api.getProgress(remote.id), (seconds, duration) => api.setProgress(remote.id, seconds, duration),
        local, positions[book.id] ?? null);
      if (result.state === "pulled" && result.position !== undefined && result.position !== positions[book.id]) {
        positions[book.id] = result.position;
        changed = true;
      } else if (positions[book.id] !== undefined && (result.state === "pushed" ||
          result.state === "finished" || (result.state === "same" && result.position === undefined))) {
        delete positions[book.id];
        changed = true;
      }
      const messages = {
        pushed: "Позиция отправлена в Audiobookshelf",
        pulled: "Позиция будет доступна после /reload или повторного входа",
        same: "Позиции совпадают",
        finished: "Книга отмечена прочитанной в Audiobookshelf",
        retry: "Позиция меняется на сервере. Повтори синхронизацию",
      };
      lines.push(book.title + " · " + messages[result.state]);
    } catch (error) {
      lines.push(book.title + " · " + (error instanceof Error ? error.message : "Ошибка синхронизации"));
    }
  }
  if (changed) await publishPositions(installation, positions);
  return lines.join("\n");
}

function createWindow() {
  window = new BrowserWindow({
    width: 820, height: 590, minWidth: 580, minHeight: 430,
    title: "WOWBook", backgroundColor: "#121815", autoHideMenuBar: true,
    icon: app.isPackaged ? join(process.resourcesPath, "wowbook-icon.png") :
      join(__dirname, "..", "..", "assets", "wowbook-curseforge.png"),
    webPreferences: { preload: join(__dirname, "preload.js"), contextIsolation: true, sandbox: true },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", event => event.preventDefault());
  void window.loadFile(join(__dirname, "..", "ui", "index.html"));
  window.on("close", event => { if (busy) event.preventDefault(); });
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
  ipcMain.handle("library:choose", () => exclusive(async () => {
    if (!window) return state();
    const { canceled, filePaths } = await dialog.showOpenDialog(window, {
      title: "Выберите установленную папку WOWBook", properties: ["openDirectory"],
    });
    if (!canceled) {
      const installation = await openInstallation(filePaths[0]);
      await saveConfig({ paths: { ...config.paths, [installation.client]: installation.addon }, active: installation.client });
    }
    return state();
  }));
  ipcMain.handle("library:switch", (_, client: unknown) => exclusive(async () => {
    if ((client === "forever" || client === "retail") && config.paths?.[client]) {
      await openInstallation(config.paths[client]);
      await saveConfig({ ...config, active: client });
    }
    return state();
  }));
  ipcMain.handle("library:import", ({ sender }, length: unknown) => exclusive(async () => {
    if (!window) return state();
    if (typeof length !== "number" || !Number.isInteger(length) || length < 1 || length > 30) {
      throw new Error("Допустимая длина фрагмента — от 1 до 30 секунд.");
    }
    const installation = await activeInstallation();
    const { canceled, filePaths } = await dialog.showOpenDialog(window, {
      title: "Папка с исходной аудиокнигой", properties: ["openDirectory"],
    });
    if (!canceled) {
      await importSource(installation, filePaths[0], length, (processed, total) => {
        if (!sender.isDestroyed()) sender.send("library:import-progress", processed, total);
      });
    }
    return state();
  }));
  ipcMain.handle("library:cover-read", async (_, id: string) => coverPreview(await activeInstallation(), id));
  ipcMain.handle("library:rename", (_, id: unknown, title: unknown) => exclusive(async () => {
    if (typeof id !== "string" || typeof title !== "string") throw new Error("Введи название книги.");
    await renameBook(await activeInstallation(), id, title);
    return state();
  }));
  ipcMain.handle("library:cover-set", (_, id: string, action: unknown) => exclusive(async () => {
    const installation = await activeInstallation();
    if (action === "file" && window) {
      const selected = await dialog.showOpenDialog(window, {
        title: "Обложка книги", properties: ["openFile"],
        filters: [{ name: "Изображения", extensions: ["png", "jpg", "jpeg", "webp", "bmp", "tga"] }],
      });
      if (!selected.canceled) await setCover(installation, id, selected.filePaths[0]);
    } else if (action === "remove") {
      await setCover(installation, id, null);
    } else if (action === "shelf") {
      const { api, shelf } = await shelfConnection();
      const item = Object.hasOwn(shelf.bindings, id) && shelf.bindings[id];
      if (!item) throw new Error("Сначала сопоставь книгу с Audiobookshelf.");
      await setCover(installation, id, await api.getCover(item));
    }
    return state();
  }));
  ipcMain.handle("shelf:connect", (_, url: unknown, key: unknown, allowHttp: unknown, autoSync: unknown) =>
    exclusive(async () => {
      if (typeof url !== "string" || typeof key !== "string") throw new Error("Введи адрес и ключ Audiobookshelf.");
      if (!safeStorage.isEncryptionAvailable()) throw new Error("Системное хранилище ключей недоступно.");
      const previous = config.shelf;
      const token = key.trim() || (previous ? savedToken(previous) : "");
      if (!key.trim() && previous && previous.url !== url.trim().replace(/\/+$/, "")) {
        throw new Error("Для нового адреса введи ключ этого сервера.");
      }
      const api = await connectAudiobookshelf(url, token, allowHttp === true);
      const same = previous?.url === api.url && previous.userId === api.userId;
      await saveConfig({ ...config, shelf: {
        url: api.url, userId: api.userId, username: api.username, token: safeStorage.encryptString(token).toString("base64"),
        allowHttp: allowHttp === true, autoSync: autoSync === true, bindings: same ? previous.bindings : {},
      } });
      return state();
    }));
  ipcMain.handle("shelf:disconnect", () => exclusive(async () => {
    await saveConfig({ ...config, shelf: undefined });
    return state();
  }));
  ipcMain.handle("shelf:books", async (_, id: unknown) => {
    const duration = (await localBook(id)).bounds.at(-1)!;
    const { api } = await shelfConnection();
    return (await api.listBooks())
      .filter(book => durationsMatch(duration, book.duration))
      .sort((a, b) => Math.abs(a.duration - duration) - Math.abs(b.duration - duration));
  });
  ipcMain.handle("shelf:bind", (_, id: string, item: unknown) => exclusive(async () => {
    const shelf = config.shelf;
    if (!shelf) throw new Error("Audiobookshelf не подключён.");
    const local = await localBook(id);
    const bindings = { ...shelf.bindings };
    if (typeof item === "string" && item) {
      const { api } = await shelfConnection();
      const remote = await api.getBook(item);
      if (!durationsMatch(local.bounds.at(-1)!, remote.duration)) {
        throw new Error("Длительность изменилась или не совпадает. Выбери то же издание книги.");
      }
      bindings[id] = remote.id;
    } else if (item === null) {
      delete bindings[id];
    }
    await saveConfig({ ...config, shelf: { ...shelf, bindings } });
    return state();
  }));
  ipcMain.handle("shelf:sync", (_, id: unknown) => exclusive(() => syncBooks(typeof id === "string" ? id : undefined)));
  setInterval(() => {
    if (busy || !window || !config.active || !config.shelf?.autoSync || !Object.keys(config.shelf.bindings).length) return;
    const sender = window.webContents;
    const send = (message: string) => { if (!sender.isDestroyed()) sender.send("shelf:sync-status", message); };
    void exclusive(() => syncBooks()).then(send, error => send(error.message));
  }, 30_000).unref();
  createWindow();
  app.on("activate", () => { if (!window) createWindow(); });
});

app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
