const { test } = require("node:test");
const assert = require("node:assert/strict");
const { selectLanguage, setLanguage } = require("../dist/i18n");
const { importSource } = require("../dist/library");
const { connectAudiobookshelf } = require("../dist/audiobookshelf");

test("the saved language overrides the system language and translates validation", async () => {
  assert.equal(selectLanguage(undefined, "ru-RU"), "ru");
  assert.equal(selectLanguage("invalid", "de-DE"), "en");
  assert.equal(selectLanguage("ru", "en-US"), "ru");
  setLanguage(selectLanguage("en", "ru-RU"));
  try {
    await assert.rejects(() => importSource({}, "", 0), /1 to 30 seconds/);
    await assert.rejects(() => connectAudiobookshelf("invalid", ""), /full Audiobookshelf server address/);
  } finally {
    setLanguage("ru");
  }
  await assert.rejects(() => importSource({}, "", 0), /от 1 до 30 секунд/);
  await assert.rejects(() => connectAudiobookshelf("invalid", ""), /полный адрес сервера Audiobookshelf/);
});
