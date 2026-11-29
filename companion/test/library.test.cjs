const { mkdtemp, mkdir, readFile, writeFile, rm } = require("node:fs/promises");
const { execFileSync } = require("node:child_process");
const { join } = require("node:path");
const { tmpdir } = require("node:os");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { coverPreview, importSource, openInstallation, listBooks, publishPositions, renameBook, setCover } = require("../dist/library");

test("Forever and Retail keep their local libraries separate", async () => {
  const root = await mkdtemp(join(tmpdir(), "wowbook-"));
  try {
    const id = "a".repeat(32);
    const open = async (client) => {
      const addon = join(root, client, "Interface", "AddOns", "WOWBook");
      await mkdir(addon, { recursive: true });
      await writeFile(join(addon, "WOWBook.toc"), "## Interface: 16001, 120105");
      return openInstallation(addon);
    };
    const forever = await open("_forever_");
    const retail = await open("_retail_");
    assert.equal(forever.client, "forever");
    assert.equal(retail.client, "retail");
    const book = join(forever.library, "Books", id);
    const manifest = { version: 1, id, title: "Делай деньги", bounds: [0, 5, 8] };
    await mkdir(book, { recursive: true });
    await writeFile(join(book, "book.json"), JSON.stringify(manifest));
    assert.deepEqual(await listBooks(forever), [manifest]);
    assert.deepEqual(await listBooks(retail), []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("FFmpeg import reports each finished audio file and publishes the segmented book", async () => {
  const root = await mkdtemp(join(tmpdir(), "wowbook-import-"));
  try {
    const addon = join(root, "_retail_", "Interface", "AddOns", "WOWBook");
    const source = join(root, "Моя книга");
    const toc = join(addon, "WOWBook.toc");
    await mkdir(addon, { recursive: true });
    await mkdir(source);
    await writeFile(toc, "## Interface: 16001, 120105");
    await writeFile(join(source, "notes.txt"), "Not an audio file.");
    const cover = join(source, "cover.png");
    execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=purple:s=32x24",
      "-frames:v", "1", "-threads", "1", cover], { windowsHide: true });
    const tracks = [
      [["Часть 10", "1.wav"], 0.28],
      [["Часть 2", "Диск 1", "10.wav"], 0.41],
      [["Часть 2", "Диск 1", "2.WAV"], 0.53],
      [["1.wav"], 0.78],
    ];
    for (const [path, duration] of tracks) {
      await mkdir(join(source, ...path.slice(0, -1)), { recursive: true });
      execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "sine=frequency=440",
        "-t", String(duration), join(source, ...path)], { windowsHide: true });
    }
    const installation = await openInstallation(addon);
    const progress = [];
    const book = await importSource(installation, source, 5, (processed, total) => progress.push([processed, total]));
    assert.deepEqual(progress, [[0, 4], [1, 4], [2, 4], [3, 4], [4, 4]]);
    assert.equal(book.title, "Моя книга");
    assert.equal(book.cover, true);
    assert.equal(book.bounds.length, 5);
    for (const [index, original] of [0.78, 0.53, 0.41, 0.28].entries()) {
      const clip = book.bounds[index + 1] - book.bounds[index];
      // Vorbis packet timing can add a small encoder delay per track.
      assert.ok(Math.abs(clip - original) < 0.035, "Incorrect track order or duration: " + book.bounds);
    }
    assert.deepEqual(await listBooks(installation), [book]);
    const catalog = await readFile(join(installation.library, "Books.lua"), "utf8");
    assert.ok(catalog.includes(book.id) && catalog.includes("WOWBook_RegisterLibrary(1, {"));
    assert.match(await coverPreview(installation, book.id), /^data:image\/png;base64,iVBOR/);
    await setCover(installation, book.id, null);
    assert.equal((await listBooks(installation))[0].cover, undefined);
    assert.equal(await coverPreview(installation, book.id), null);
    await setCover(installation, book.id, await readFile(cover));
    assert.equal((await listBooks(installation))[0].cover, true);
    await publishPositions(installation, { [book.id]: 1.4 });
    await renameBook(installation, book.id, '  Пратчетт — "На всех парах"  ');
    assert.deepEqual(await listBooks(installation), [{ ...book, title: 'Пратчетт — "На всех парах"' }]);
    const revised = await readFile(join(installation.library, "Books.lua"), "utf8");
    assert.match(revised, /incoming = 1\.4/);
    assert.ok(revised.includes('Пратчетт — \\"На всех парах\\"'));
    await assert.rejects(() => renameBook(installation, book.id, "   "), /название/i);
    assert.equal(await readFile(toc, "utf8"), "## Interface: 16001, 120105");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
