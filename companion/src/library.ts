import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import type { Dirent } from "node:fs";
import { lstat, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, extname, join } from "node:path";
import { promisify } from "node:util";
import { text as uiText } from "./i18n";

export type Client = "forever" | "retail";
export type Installation = { client: Client; addon: string; library: string };
export type Book = { version: 1; id: string; title: string; bounds: number[]; cover?: true };

const idPattern = /^[a-f0-9]{32}$/;
const formats = new Set([".mp3", ".m4a", ".m4b", ".aac", ".ogg", ".opus", ".flac", ".wav", ".wma"]);
const pictureFormats = new Set([".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tga"]);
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
    throw new Error(uiText("Выбери папку WOWBook в Interface/AddOns установленного Forever или Retail.", "Choose the WOWBook folder in Interface/AddOns for your Forever or Retail installation."));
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
  if (!(await lstat(path)).isDirectory()) throw new Error(uiText("Папка библиотеки не должна быть ссылкой.", "The library folder cannot be a symbolic link."));
}

function luaString(value: string) {
  return '"' + value.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
}

async function writeCatalog(installation: Installation, temp: string, positions?: Record<string, number>) {
  const books = await listBooks(installation);
  const queued = positions ?? await incomingPositions(installation);
  const rows = books.map(book =>
    "    {id = " + luaString(book.id) + ", title = " + luaString(book.title) +
    ", bounds = {" + book.bounds.join(", ") + "}, cover = " + (book.cover === true) +
    (queued[book.id] === undefined ? "" : ", incoming = " + queued[book.id]) + "},");
  await writeFile(join(temp, "Books.lua"), "WOWBook_RegisterLibrary(1, {\n" + rows.join("\n") + "\n})\n", "utf8");
  await writeFile(join(temp, "WOWBook_Library.toc"), libraryToc, "utf8");
  await rename(join(temp, "Books.lua"), join(installation.library, "Books.lua"));
  await rename(join(temp, "WOWBook_Library.toc"), join(installation.library, "WOWBook_Library.toc"));
}

export async function incomingPositions(installation: Installation): Promise<Record<string, number>> {
  try {
    const data: unknown = JSON.parse(await readFile(join(installation.library, "Incoming.json"), "utf8"));
    if (data && typeof data === "object" && !Array.isArray(data)) {
      return Object.fromEntries(Object.entries(data).filter(([id, seconds]) =>
        idPattern.test(id) && typeof seconds === "number" && Number.isFinite(seconds) && seconds >= 0));
    }
  } catch (error) {
    if (!hasCode(error, "ENOENT")) throw error;
  }
  return {};
}

export async function publishPositions(installation: Installation, positions: Record<string, number>) {
  await ensureDirectory(installation.library);
  const temp = await mkdtemp(join(installation.library, ".positions-"));
  try {
    await writeFile(join(temp, "Incoming.json"), JSON.stringify(positions), "utf8");
    await writeCatalog(installation, temp, positions);
    await rename(join(temp, "Incoming.json"), join(installation.library, "Incoming.json"));
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

async function encodeCover(source: string, destination: string) {
  await run("ffmpeg", [
    "-nostdin", "-hide_banner", "-loglevel", "error", "-protocol_whitelist", "file,pipe",
    "-i", source, "-map", "0:v:0", "-frames:v", "1",
    "-vf", "scale=256:256:force_original_aspect_ratio=decrease,pad=256:256:(ow-iw)/2:(oh-ih)/2:color=0x121815",
    "-c:v", "targa", "-pix_fmt", "bgra", destination,
  ], { windowsHide: true });
  if (!(await lstat(destination)).isFile()) throw new Error(uiText("FFmpeg не создал обложку.", "FFmpeg did not create the cover."));
}

async function bookDirectory(installation: Installation, id: string) {
  if (!idPattern.test(id)) throw new Error(uiText("Неверный ID книги.", "Invalid book ID."));
  const books = join(installation.library, "Books");
  const directory = join(books, id);
  for (const part of [installation.library, books, directory]) {
    if (!(await lstat(part)).isDirectory()) throw new Error(uiText("Папка книги недоступна.", "The book folder is unavailable."));
  }
  return directory;
}

async function saveBook(installation: Installation, directory: string, temp: string, book: Book) {
  const manifest = join(temp, "book.json");
  await writeFile(manifest, JSON.stringify(book, null, 2) + "\n", "utf8");
  await rename(manifest, join(directory, "book.json"));
  await writeCatalog(installation, temp);
}

export async function renameBook(installation: Installation, id: string, title: string) {
  const name = title.trim();
  if (!name || name.length > 256 || /[\x00-\x1f]/.test(name)) {
    throw new Error(uiText("Введи название от 1 до 256 символов без переносов строки.", "Enter a title between 1 and 256 characters with no line breaks."));
  }
  const directory = await bookDirectory(installation, id);
  const book = (await listBooks(installation)).find(entry => entry.id === id);
  if (!book) throw new Error(uiText("Книга не найдена.", "Book not found."));
  const temp = await mkdtemp(join(installation.library, ".rename-"));
  try {
    await saveBook(installation, directory, temp, { ...book, title: name });
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

export async function coverPreview(installation: Installation, id: string): Promise<string | null> {
  const cover = join(await bookDirectory(installation, id), "cover.tga");
  try {
    if (!(await lstat(cover)).isFile()) return null;
  } catch (error) {
    if (hasCode(error, "ENOENT")) return null;
    throw error;
  }
  const { stdout } = await run("ffmpeg", [
    "-nostdin", "-hide_banner", "-loglevel", "error", "-protocol_whitelist", "file,pipe",
    "-i", cover, "-vf", "scale=160:160", "-frames:v", "1", "-f", "image2pipe", "-c:v", "png", "pipe:1",
  ], { encoding: "buffer", windowsHide: true });
  return "data:image/png;base64," + stdout.toString("base64");
}

export async function setCover(installation: Installation, id: string, image: string | Buffer | null) {
  const book = (await listBooks(installation)).find(entry => entry.id === id);
  if (!book) throw new Error(uiText("Книга не найдена.", "Book not found."));
  const directory = await bookDirectory(installation, id);
  const destination = join(directory, "cover.tga");
  const temp = await mkdtemp(join(installation.library, ".cover-"));
  try {
    const stagedCover = join(temp, "cover.tga");
    if (image === null) {
      delete book.cover;
    } else {
      const source = typeof image === "string" ? image : join(temp, "incoming");
      if (Buffer.isBuffer(image)) await writeFile(source, image);
      try {
        await encodeCover(source, stagedCover);
      } catch (error) {
        if (hasCode(error, "ENOENT")) throw new Error(uiText("FFmpeg не найден. Установи FFmpeg и добавь его в PATH.", "FFmpeg was not found. Install FFmpeg and add it to PATH."));
        throw new Error(uiText("Не удалось прочитать изображение обложки.", "Could not read the cover image."));
      }
      await rename(stagedCover, destination);
      book.cover = true;
    }
    await saveBook(installation, directory, temp, book);
    if (image === null) await rm(destination, { force: true });
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

export async function importSource(
  installation: Installation, folder: string, segment: number,
  onProgress?: (processed: number, total: number) => void,
): Promise<Book> {
  if (!Number.isInteger(segment) || segment < 1 || segment > 30) throw new Error(uiText("Фрагмент должен длиться от 1 до 30 секунд.", "Segment length must be from 1 to 30 seconds."));
  const source = await realpath(folder);
  const files = await readdir(source, { withFileTypes: true });
  const input: string[] = [];
  async function collectAudio(directory: string, entries: Dirent[]) {
    const sorted = [...entries].sort(({ name: a }, { name: b }) =>
      collator.compare(a, b) || (a === b ? 0 : a < b ? -1 : 1));
    for (const entry of sorted) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        await collectAudio(path, await readdir(join(source, path), { withFileTypes: true }));
      } else if (entry.isFile() && formats.has(extname(entry.name).toLowerCase())) {
        input.push(path);
      }
    }
  }
  await collectAudio("", files);
  if (input.length === 0) throw new Error(uiText("В выбранной папке и её подпапках нет поддерживаемых аудиофайлов.", "No supported audio files were found in the selected folder or its subfolders."));
  onProgress?.(0, input.length);
  const installationRoot = await openInstallation(installation.addon);
  await ensureDirectory(installationRoot.library);
  const books = join(installationRoot.library, "Books");
  await ensureDirectory(books);
  const temp = await mkdtemp(join(installationRoot.library, ".import-"));
  const book: Book = { version: 1, id: randomUUID().replace(/-/g, ""), title: basename(source).replace(/[\x00-\x1f]/g, " ").trim() || uiText("Аудиокнига", "Audiobook"), bounds: [0] };
  const staged = join(temp, book.id);
  const dest = join(books, book.id);
  try {
    await mkdir(join(staged, "Audio"), { recursive: true });
    for (const [trackIndex, track] of input.entries()) {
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
        if (hasCode(error, "ENOENT")) throw new Error(uiText("FFmpeg не найден. Установи FFmpeg и добавь его в PATH.", "FFmpeg was not found. Install FFmpeg and add it to PATH."));
        throw new Error(uiText(`Не удалось преобразовать «${track}».`, `Could not convert “${track}”.`));
      }
      const index = await readFile(join(staged, "segments.csv"), "utf8");
      for (const line of index.trim().split(/\r?\n/)) {
        const [name, start, end] = line.split(",");
        const expected = String(book.bounds.length - 1).padStart(6, "0") + ".ogg";
        const prev = book.bounds.at(-1)!;
        if (name !== expected || !Number.isFinite(Number(end)) || !(offset + Number(end) > prev) ||
            !(Math.abs(offset + Number(start) - prev) < 0.002) || !(await lstat(join(staged, "Audio", expected))).isFile()) {
          throw new Error(uiText(`FFmpeg выдал некорректную разметку «${track}».`, `FFmpeg returned invalid segment timing for “${track}”.`));
        }
        book.bounds.push(offset + Number(end));
      }
      onProgress?.(trackIndex + 1, input.length);
    }
    await rm(join(staged, "segments.csv"));
    const folderCover = files.find(entry => entry.isFile() &&
      /^(cover|folder|front)\./i.test(entry.name) && pictureFormats.has(extname(entry.name).toLowerCase()));
    try {
      await encodeCover(join(source, folderCover?.name ?? input[0]), join(staged, "cover.tga"));
      book.cover = true;
    } catch {
      // Embedded cover art is optional.
    }
    await writeFile(join(staged, "book.json"), JSON.stringify(book, null, 2) + "\n", "utf8");
    await rename(staged, dest);
    try {
      await writeCatalog(installationRoot, temp);
    } catch (error) {
      // Keep the prepared book recoverable if the catalog could not be replaced.
      throw new Error(uiText(`Книга подготовлена, но не удалось обновить каталог. Проверь доступ к ${installationRoot.library}.`, `The book was prepared, but the catalog could not be updated. Check access to ${installationRoot.library}.`), { cause: error });
    }
    return book;
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}
