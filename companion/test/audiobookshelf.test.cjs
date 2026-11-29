const { test } = require("node:test");
const assert = require("node:assert/strict");
const { connectAudiobookshelf } = require("../dist/audiobookshelf");

test("reads both pages of books through a subpath and syncs one item", async (t) => {
  const book = (id, duration) => ({
    id, mediaType: "book", media: { metadata: { title: "Книга " + id, authorName: "Автор" }, duration },
  });
  const requests = [];
  const cover = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async (input, request) => {
    const url = new URL(input);
    requests.push({
      url, auth: request.headers.Authorization, userAgent: request.headers["User-Agent"], redirect: request.redirect,
      body: request.body ? JSON.parse(request.body) : null,
    });
    let data;
    switch (url.pathname) {
      case "/abs/api/me":
        data = { id: "user_123", username: "test user", token: "never-return-this" };
        break;
      case "/abs/api/libraries":
        data = { libraries: [{ id: "lib_1", mediaType: "book" }, { id: "lib_2", mediaType: "podcast" }] };
        break;
      case "/abs/api/libraries/lib_1/items":
        data = {
          results: url.searchParams.get("page") === "0" ? [book("li_a", 100)] : [book("li_b", 120)],
          total: 2,
        };
        break;
      case "/abs/api/items/li_a":
        data = book("li_a", 100);
        break;
      case "/abs/api/items/li_a/cover":
        return new Response(cover, { headers: { "Content-Type": "image/jpeg" } });
      case "/abs/api/items/li_oversize/cover":
        return new Response(Buffer.alloc(4 * 1024 * 1024 + 1), { headers: { "Content-Type": "image/jpeg" } });
      case "/abs/api/me/progress/li_a":
        if (request.method === "PATCH") {
          return new Response(null, { status: 200 });
        }
        data = { libraryItemId: "li_a", currentTime: 25, isFinished: false, lastUpdate: 12345 };
        break;
      case "/abs/api/me/progress/li_b":
        return new Response(null, { status: 404 });
      case "/abs/api/items/li_redirect":
        return new Response(null, { status: 302, headers: { Location: "https://elsewhere.invalid/" } });
      default:
        return new Response(null, { status: 500 });
    }
    return Response.json(data);
  };
  const url = "http://shelf.invalid/abs";
  await assert.rejects(connectAudiobookshelf(url, "test-key"), /HTTPS/);
  assert.equal(requests.length, 0);
  const client = await connectAudiobookshelf(url + "/", "test-key", true);
  assert.equal(client.url, url);
  assert.equal(client.userId, "user_123");
  assert.equal(client.username, "test user");
  assert.equal(client.token, undefined);
  assert.deepEqual(await client.listBooks(), [
    { id: "li_a", title: "Книга li_a", author: "Автор", duration: 100 },
    { id: "li_b", title: "Книга li_b", author: "Автор", duration: 120 },
  ]);
  assert.deepEqual(await client.getBook("li_a"), { id: "li_a", title: "Книга li_a", author: "Автор", duration: 100 });
  assert.equal(await client.getProgress("li_b"), null);
  assert.deepEqual(await client.getProgress("li_a"), { position: 25, finished: false, updatedAt: 12345 });
  await client.setProgress("li_a", 40, 100);
  assert.deepEqual(requests.at(-1).body, { currentTime: 40, duration: 100, progress: 0.4 });
  assert.deepEqual(await client.getCover("li_a"), cover);
  await assert.rejects(client.getCover("li_oversize"), /слишком большой/);
  const before = requests.length;
  await assert.rejects(client.getBook("li_redirect"), /302/);
  await assert.rejects(client.getBook("../li_a"), /ID/);
  assert.equal(requests.length, before + 1);
  for (const request of requests) {
    assert.equal(request.auth, "Bearer test-key");
    assert.equal(request.url.origin, "http://shelf.invalid");
    assert.equal(request.redirect, "manual");
    assert.match(request.userAgent, /^WOWBook\/0\.3/);
  }
});
