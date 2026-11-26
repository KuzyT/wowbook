import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { lstat, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, extname, join } from "node:path";
import { promisify } from "node:util";

export type Client = "forever" | "retail";
export type Installation = { client: Client; addon: string; library: string };
export type Book = { version: 1; id: string; title: string; bounds: number[]; cover?: true };

const idPattern = /^[a-f0-9]{32}$/;
const formats = new Set([".mp3", ".m4a", ".m4b", ".aac", ".ogg", ".opus", ".flac", ".wav", ".wma"]);
const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
const run = promisify(execFile);

function hasCode(error: unknown, code: string): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}

export async function openInstallation(selected: string): Promise<Installation> {
  const addon = await realpath(selected);
  const addons = dirname(addon);
  const ui = dirname(addons);
  const game = basename(dirname(ui)).toLowerCase();
  if (basename(addon).toLowerCase() !== "wowbook" || basename(addons).toLowerCase() !== "addons" ||
      basename(ui).toLowerCase() !== "interface" || (game !== "_forever_" && game !== "_retail_")) {
    throw new Error("Выбери папку WOWBook в Interface/AddOns установленного Forever или Retail.");
  }
  await readFile(join(addon, "WOWBook.toc"));
  return { client: game === "_forever_" ? "forever" : "retail", addon, library: join(addons, "WOWBook_Library") };
}

function isBook(value: unknown): value is Book {
  if (!value || typeof value !== "object") return false;
  const { version, id, title, bounds, cover } = value as Partial<Book>;
  return version === 1 && typeof id === "string" && idPattern.test(id) &&
    typeof title === "string" && title.trim() !== "" && !/[\x00-\x1f]/.test(title) &&
    Array.isArray(bounds) && bounds.length >= 2 && bounds[0] === 0 &&
    bounds.every((point, i) => Number.isFinite(point) && (i === 0 || point > bounds[i - 1])) &&
    (cover === undefined || cover === true);
}

export async function listBooks(installation: Installation): Promise<Book[]> {
  const books = join(installation.library, "Books");
  let entries;
  try {
    entries = await readdir(books, { withFileTypes: true });
  } catch (error) {
    if (hasCode(error, "ENOENT")) return [];
    throw error;
  }
  const result: Book[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || !idPattern.test(entry.name)) continue;
    try {
      const record: unknown = JSON.parse(await readFile(join(books, entry.name, "book.json"), "utf8"));
      if (isBook(record) && record.id === entry.name) result.push(record);
    } catch (error) {
      if (!(error instanceof SyntaxError) && !hasCode(error, "ENOENT")) throw error;
    }
  }
  return result.sort((a, b) => collator.compare(a.title, b.title));
}

const libraryToc = [
  "## Interface: 16001, 120105",
  "## Title: WOWBook Library (local data)",
  "## Dependencies: WOWBook",
  "## LoadOnDemand: 1",
  "",
  "Books.lua",
  "",
].join("\n");

async function ensureDirectory(path: string) {
  await mkdir(path, { recursive: true });
  if (!(await lstat(path)).isDirectory()) throw new Error("Папка библиотеки не должна быть ссылкой.");
}

function luaString(value: string) {
  return '"' + value.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
}

async function writeCatalog(installation: Installation, temp: string) {
  const books = await listBooks(installation);
  const rows = books.map(book =>
    "    {id = " + luaString(book.id) + ", title = " + luaString(book.title) +
    ", bounds = {" + book.bounds.join(", ") + "}, cover = " + (book.cover === true) + "},");
  await writeFile(join(temp, "Books.lua"), "WOWBook_RegisterLibrary(1, {\n" + rows.join("\n") + "\n})\n", "utf8");
  await writeFile(join(temp, "WOWBook_Library.toc"), libraryToc, "utf8");
  await rename(join(temp, "Books.lua"), join(installation.library, "Books.lua"));
  await rename(join(temp, "WOWBook_Library.toc"), join(installation.library, "WOWBook_Library.toc"));
}

export async function importSource(installation: Installation, folder: string, segment: number): Promise<Book> {
  if (!Number.isInteger(segment) || segment < 1 || segment > 30) throw new Error("Фрагмент должен длиться от 1 до 30 секунд.");
  const source = await realpath(folder);
  const input = (await readdir(source, { withFileTypes: true }))
    .filter(entry => entry.isFile() && formats.has(extname(entry.name).toLowerCase()))
    .map(entry => entry.name)
    .sort((a, b) => collator.compare(a, b) || (a === b ? 0 : a < b ? -1 : 1));
  if (input.length === 0) throw new Error("В выбранной папке нет поддерживаемых аудиофайлов.");
  const installationRoot = await openInstallation(installation.addon);
  await ensureDirectory(installationRoot.library);
  const books = join(installationRoot.library, "Books");
  await ensureDirectory(books);
  const temp = await mkdtemp(join(installationRoot.library, ".import-"));
  const book: Book = { version: 1, id: randomUUID().replace(/-/g, ""), title: basename(source).replace(/[\x00-\x1f]/g, " ").trim() || "Аудиокнига", bounds: [0] };
  const staged = join(temp, book.id);
  const dest = join(books, book.id);
  try {
    await mkdir(join(staged, "Audio"), { recursive: true });
    for (const track of input) {
      const offset = book.bounds.at(-1)!;
      try {
        await run("ffmpeg", [
          "-nostdin", "-hide_banner", "-loglevel", "error", "-protocol_whitelist", "file,pipe",
          "-i", join(source, track), "-map", "0:a:0", "-map_metadata", "-1", "-ac", "1", "-ar", "24000",
          "-c:a", "libvorbis", "-q:a", "4", "-f", "segment", "-segment_time", String(segment),
          "-segment_start_number", String(book.bounds.length - 1), "-reset_timestamps", "1",
          "-segment_list", "segments.csv", "Audio/%06d.ogg",
        ], { cwd: staged, windowsHide: true });
      } catch (error) {
        if (hasCode(error, "ENOENT")) throw new Error("FFmpeg не найден. Установи FFmpeg и добавь его в PATH.");
        throw new Error("Не удалось преобразовать «" + track + "».");
      }
      const index = await readFile(join(staged, "segments.csv"), "utf8");
      for (const line of index.trim().split(/\r?\n/)) {
        const [name, start, end] = line.split(",");
        const expected = String(book.bounds.length - 1).padStart(6, "0") + ".ogg";
        const prev = book.bounds.at(-1)!;
        if (name !== expected || !Number.isFinite(Number(end)) || !(offset + Number(end) > prev) ||
            !(Math.abs(offset + Number(start) - prev) < 0.002) || !(await lstat(join(staged, "Audio", expected))).isFile()) {
          throw new Error("FFmpeg выдал некорректную разметку «" + track + "».");
        }
        book.bounds.push(offset + Number(end));
      }
    }
    await rm(join(staged, "segments.csv"));
    await writeFile(join(staged, "book.json"), JSON.stringify(book, null, 2) + "\n", "utf8");
    await rename(staged, dest);
    try {
      await writeCatalog(installationRoot, temp);
    } catch (error) {
      // Keep the prepared book recoverable if the catalog could not be replaced.
      throw new Error("Книга подготовлена, но не удалось обновить каталог. Проверь доступ к " + installationRoot.library, { cause: error });
    }
    return book;
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}
