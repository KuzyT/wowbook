const { mkdtemp, mkdir, readFile, writeFile, rm } = require("node:fs/promises");
const { execFileSync } = require("node:child_process");
const { join } = require("node:path");
const { tmpdir } = require("node:os");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { importSource, openInstallation, listBooks } = require("../dist/library");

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

test("FFmpeg import publishes a segmented book beside the installed addon", async () => {
  const root = await mkdtemp(join(tmpdir(), "wowbook-import-"));
  try {
    const addon = join(root, "_retail_", "Interface", "AddOns", "WOWBook");
    const source = join(root, "Моя книга");
    const toc = join(addon, "WOWBook.toc");
    await mkdir(addon, { recursive: true });
    await mkdir(source);
    await writeFile(toc, "## Interface: 16001, 120105");
    for (const [number, duration] of [[10, 0.28], [2, 0.53], [1, 0.78]]) {
      execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "sine=frequency=440",
        "-t", String(duration), join(source, number + ".wav")], { windowsHide: true });
    }
    const installation = await openInstallation(addon);
    const book = await importSource(installation, source, 5);
    assert.equal(book.title, "Моя книга");
    assert.equal(book.bounds.length, 4);
    for (const [index, original] of [0.78, 0.53, 0.28].entries()) {
      const clip = book.bounds[index + 1] - book.bounds[index];
      // Vorbis packet timing can add a small encoder delay per track.
      assert.ok(Math.abs(clip - original) < 0.035, "Incorrect track order or duration: " + book.bounds);
    }
    assert.deepEqual(await listBooks(installation), [book]);
    const catalog = await readFile(join(installation.library, "Books.lua"), "utf8");
    assert.ok(catalog.includes(book.id) && catalog.includes("WOWBook_RegisterLibrary(1, {"));
    assert.equal(await readFile(toc, "utf8"), "## Interface: 16001, 120105");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
