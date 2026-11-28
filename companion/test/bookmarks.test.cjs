const { mkdir, mkdtemp, rm, writeFile } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { findSaveFiles, readBookmark, syncBookmark } = require("../dist/bookmarks");

const first = "a".repeat(32);
const second = "b".repeat(32);
const revision = "f".repeat(32);

test("reads only the requested WoWBook history entry and supports legacy saves", async () => {
  const root = await mkdtemp(join(tmpdir(), "wowbook-save-"));
  try {
    const client = join(root, "_forever_");
    const account = join(client, "WTF", "Account", "WOWUSER", "SavedVariables");
    const path = join(account, "WoWBook.lua");
    await mkdir(account, { recursive: true });
    assert.deepEqual(await findSaveFiles({ addon: join(client, "Interface", "AddOns", "WOWBook") }), []);
    await writeFile(path, [
      'WOWBookSettings = {["test"] = {["' + second + '"] = {["position"] = 4444}}}',
      "WoWBookHistory = {",
      '  ["' + first + '"] = {["position"] = 0, ["resume"] = false},',
      '  ["' + second + '"] = {["bookmark"] = "' + second + ":" + revision + ':97.25"},',
      "}",
      'WoWBookBookmark = "' + first + ":" + revision + ':198.5"',
    ].join("\r\n"), "utf8");
    assert.deepEqual(await findSaveFiles({ addon: join(client, "Interface", "AddOns", "WOWBook") }), [path]);
    assert.equal(await readBookmark(path, first), 0);
    assert.equal(await readBookmark(path, second), 97.25);
    assert.equal(await readBookmark(path, "c".repeat(32)), null);
    await writeFile(path, 'WoWBookBookmark = "' + first + ":" + revision + ':42.5"', "utf8");
    assert.equal(await readBookmark(path, first), 42.5);
    assert.equal(await readBookmark(path, second), null);
    await writeFile(path, 'WoWBookHistory = {["' + first + '"] = {["position"] = 99}', "utf8");
    await assert.rejects(() => readBookmark(path, first), /сохранени/u);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("furthest sync scales to the matching timeline and never restores a stale queued import remotely", async () => {
  const book = { id: first, bounds: [0, 500, 1004] };
  const remote = { id: "remote_book", duration: 1000 };
  const set = [];
  const write = async (position, duration) => set.push([position, duration]);
  const progress = (position, updatedAt = 1, finished = false) => ({ position, finished, updatedAt });
  assert.deepEqual(await syncBookmark(book, remote, async () => progress(200), write, 502, null),
    { state: "pushed", position: 502 });
  assert.deepEqual(set, [[500, 1000]]);
  assert.deepEqual(await syncBookmark(book, remote, async () => progress(500), write, 100, null),
    { state: "pulled", position: 502 });
  assert.deepEqual(await syncBookmark(book, remote, async () => progress(500), write, 100, 502),
    { state: "same", position: 502 });
  assert.deepEqual(await syncBookmark(book, remote, async () => progress(100), write, null, 502),
    { state: "pulled", position: 100.4 });
  assert.deepEqual(await syncBookmark(book, remote, async () => null, write, null, 502), { state: "same" });
  let reads = 0;
  assert.deepEqual(await syncBookmark(book, remote, async () => progress(200, ++reads), write, 502, null),
    { state: "retry" });
  assert.deepEqual(await syncBookmark(book, remote, async () => progress(900, 1, true), write, 502, null),
    { state: "finished" });
  assert.deepEqual(set, [[500, 1000]]);
  const shortRemote = { ...remote, duration: 120 };
  const shortBook = { ...book, bounds: [0, 60, 125] };
  assert.equal((await syncBookmark(shortBook, shortRemote, async () => null, write, null, null)).state, "same");
  await assert.rejects(() => syncBookmark(book, { ...remote, duration: 950 }, async () => null, write, 502, null),
    /длительност/iu);
});
