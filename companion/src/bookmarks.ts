import { readFile, readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { text as uiText } from "./i18n";

async function children(path: string) {
  try {
    return await readdir(path, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return [];
  }
}

export async function findSaveFiles(installation: { addon: string }): Promise<string[]> {
  const game = dirname(dirname(dirname(installation.addon)));
  const accounts = join(game, "WTF", "Account");
  const paths: string[] = [];
  for (const account of await children(accounts)) {
    if (!account.isDirectory()) continue;
    const directory = join(accounts, account.name, "SavedVariables");
    const matches = (await children(directory))
      .filter(entry => entry.isFile() && entry.name.toLowerCase() === "wowbook.lua")
      .map(entry => entry.name)
      .sort();
    const name = matches.find(candidate => candidate === "WOWBook.lua") ?? matches[0];
    if (name) paths.push(join(directory, name));
  }
  return paths.sort();
}

type LuaValue = string | number | boolean | null | Map<string | number, LuaValue>;

function malformed(): never {
  throw new Error(uiText("Не удалось прочитать файл сохранения WOWBook. Дождись выхода из WoW или перезагрузки интерфейса.", "Could not read the WOWBook save file. Wait for WoW to exit or its interface to finish reloading."));
}

function parseSave(text: string): Map<string, LuaValue> {
  // Only serialized literals are accepted, including Lua's quoted and numeric table keys.
  const tokens = /\s+|--(?!\[=*\[)[^\r\n]*|"(?:[^"\\\r\n]|\\(?:\r?\n|.))*"|'(?:[^'\\\r\n]|\\(?:\r?\n|.))*'|[a-zA-Z_]\w*|[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|[{}[\]=,;]/y;
  const name = /^[a-zA-Z_]\w*$/;
  let cursor = 0;
  function next(): string | undefined {
    while (cursor < text.length) {
      tokens.lastIndex = cursor;
      const token = tokens.exec(text)?.[0] ?? malformed();
      cursor = tokens.lastIndex;
      if (!token.startsWith("--") && token.trim()) return token;
    }
  }
  let token = next();
  const take = () => {
    const current = token ?? malformed();
    token = next();
    return current;
  };
  const expect = (expected: string) => {
    if (take() !== expected) malformed();
  };
  function literal(current: string, depth: number): LuaValue {
    if (current === "{") {
      if (depth > 16) malformed();
      const map = new Map<string | number, LuaValue>();
      let index = 1;
      while (token !== "}") {
        const head = take();
        let key: string | number;
        let field: LuaValue;
        if (head === "[") {
          const bracket = literal(take(), depth + 1);
          if (typeof bracket !== "string" && typeof bracket !== "number") malformed();
          key = bracket;
          expect("]");
          expect("=");
          field = literal(take(), depth + 1);
        } else if (name.test(head) && token === "=") {
          key = head;
          expect("=");
          field = literal(take(), depth + 1);
        } else {
          key = index++;
          field = literal(head, depth + 1);
        }
        if (map.has(key)) malformed();
        map.set(key, field);
        if (token === "," || token === ";") take();
        else if (token !== "}") malformed();
      }
      expect("}");
      return map;
    }
    if (current.startsWith('"') || current.startsWith("'")) {
      return current.slice(1, -1).replace(/\\(\d{1,3}|\r?\n|.)/g, (_, escape: string) => {
        if (/^\d/.test(escape)) {
          const value = Number(escape);
          return value <= 255 ? String.fromCharCode(value) : malformed();
        }
        switch (escape) {
          case "\n": case "\r\n": case "n": return "\n";
          case "r": return "\r";
          case "t": return "\t";
          case "a": return "\u0007";
          case "b": return "\b";
          case "f": return "\f";
          case "v": return "\v";
          case "\\": case '"': case "'": return escape;
          default: return malformed();
        }
      });
    }
    if (current === "true" || current === "false") return current === "true";
    if (current === "nil") return null;
    const number = Number(current);
    if (!Number.isFinite(number)) malformed();
    return number;
  }
  const save = new Map<string, LuaValue>();
  while (token !== undefined) {
    const key = take();
    if (!name.test(key) || save.has(key)) malformed();
    expect("=");
    save.set(key, literal(take(), 0));
    if (token === ";") take();
  }
  return save;
}

export async function readBookmark(path: string, id: string): Promise<number | null> {
  if (!/^[a-f0-9]{32}$/.test(id)) throw new Error(uiText("Некорректный ID книги WOWBook.", "Invalid WOWBook book ID."));
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
  if (text.length > 2_000_000) malformed();
  const save = parseSave(text);
  const history = save.get("WoWBookHistory");
  if (history != null && !(history instanceof Map)) malformed();
  const entry = history?.get(id);
  if (entry != null && !(entry instanceof Map)) malformed();
  const position = entry?.get("position");
  if (position != null) {
    if (typeof position !== "number" || position < 0) malformed();
    return position;
  }
  for (const bookmark of [entry?.get("bookmark"), save.get("WoWBookBookmark")]) {
    if (typeof bookmark !== "string" || !bookmark.startsWith(id + ":")) continue;
    const match = /^[a-f0-9]{32}:[a-f0-9]{32}:(\d+(?:\.\d+)?)$/.exec(bookmark);
    if (!match || !Number.isFinite(Number(match[1]))) malformed();
    return Number(match[1]);
  }
  return null;
}

type Progress = { position: number; finished: boolean; updatedAt: number };
type SyncResult = {
  state: "pushed" | "pulled" | "same" | "finished" | "retry";
  position?: number;
};

export function durationsMatch(local: number, remote: number): boolean {
  return Number.isFinite(local) && local > 0 && Number.isFinite(remote) && remote > 0 &&
    Math.abs(local - remote) <= Math.max(5, remote * 0.005);
}

export async function syncBookmark(
  book: { id: string; bounds: number[] },
  remote: { id: string; duration: number },
  getProgress: () => Promise<Progress | null>,
  setProgress: (seconds: number, duration: number) => Promise<void>,
  local: number | null,
  queued: number | null,
): Promise<SyncResult> {
  const duration = book.bounds.at(-1) ?? 0;
  const remoteDuration = remote.duration;
  if (!durationsMatch(duration, remoteDuration)) {
    throw new Error(uiText("Не совпадает длительность книги в WoW и Audiobookshelf. Проверь, что это одно и то же издание.", "The book durations in WoW and Audiobookshelf differ. Check that both are the same edition."));
  }
  const tolerance = 0.05;
  if (local !== null && (!Number.isFinite(local) || local < 0 || local > duration + tolerance)) malformed();
  const previous = await getProgress();
  if (previous?.finished) return { state: "finished" };
  const serverSeconds = previous?.position ?? 0;
  if (!Number.isFinite(serverSeconds) || serverSeconds < 0 || serverSeconds > remoteDuration + tolerance) {
    throw new Error(uiText("Audiobookshelf вернул закладку за пределами длительности книги.", "Audiobookshelf returned a bookmark outside the book’s duration."));
  }
  const localSeconds = Math.min(duration, local ?? 0);
  const scaled = localSeconds / duration * remoteDuration;
  if (scaled > serverSeconds + tolerance) {
    // shortcut: without conditional PATCH, recheck the remote bookmark immediately before writing
    const latest = await getProgress();
    if ((previous === null) !== (latest === null) || previous?.updatedAt !== latest?.updatedAt ||
        previous?.position !== latest?.position || previous?.finished !== latest?.finished) {
      return { state: "retry" };
    }
    await setProgress(scaled, remoteDuration);
    return { state: "pushed", position: localSeconds };
  }
  if (serverSeconds > scaled + tolerance) {
    const position = Math.min(duration, serverSeconds / remoteDuration * duration);
    return queued !== null && Math.abs(position - queued) <= tolerance
      ? { state: "same", position: queued }
      : { state: "pulled", position };
  }
  return { state: "same" };
}
