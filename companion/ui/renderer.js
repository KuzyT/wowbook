"use strict";

const client = document.querySelector("#client");
const choose = document.querySelector("#choose");
const add = document.querySelector("#import");
const length = document.querySelector("#length");
const list = document.querySelector("#books");
const status = document.querySelector("#status");
const progress = document.querySelector("#import-progress");
const settingsOpen = document.querySelector("#settings-open");
const syncAll = document.querySelector("#sync-all");
const settingsDialog = document.querySelector("#settings-dialog");
const bookDialog = document.querySelector("#book-dialog");
const controls = Object.fromEntries([...document.querySelectorAll("[id]")].map(element => [element.id, element]));
const api = window.wowbook;
let current = {};
let bookId = null;
let remoteBooks = [];

function time(seconds) {
  seconds = Math.floor(seconds);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((value, index) => index ? String(value).padStart(2, "0") : String(value)).join(":");
}

function refreshSyncAll() {
  const shelf = current.shelf;
  const linked = current.books?.some(book => shelf?.bindings[book.id]);
  syncAll.hidden = !shelf;
  syncAll.disabled = !linked;
  syncAll.title = linked ? "" : "Сначала сопоставь книгу с Audiobookshelf в её настройках.";
}

function render(next) {
  current = next;
  const books = next.books ?? [];
  client.value = next.active ?? "";
  for (const option of client.options) option.disabled = !next.paths?.[option.value];
  client.disabled = !next.active;
  add.disabled = !next.active;
  document.querySelector("#path").textContent =
    next.paths?.[next.active] ?? "Установи WOWBook и выбери его папку в Interface/AddOns.";
  document.querySelector("#empty").hidden = books.length > 0;
  refreshSyncAll();
  list.replaceChildren(...books.map(book => {
    const row = document.createElement("li");
    const name = document.createElement("strong");
    name.textContent = book.title;
    const duration = document.createElement("span");
    duration.textContent = time(book.bounds.at(-1));
    const action = document.createElement("button");
    action.type = "button";
    action.textContent = "Настроить";
    action.setAttribute("aria-label", "Настроить книгу «" + book.title + "»");
    action.onclick = () => openBook(book.id);
    const actions = document.createElement("div");
    actions.className = "actions";
    actions.append(duration, action);
    row.append(name, actions);
    return row;
  }));
}

async function run(action, busyMessage = "", completeMessage = "") {
  client.disabled = choose.disabled = add.disabled = settingsOpen.disabled = syncAll.disabled = true;
  status.className = "";
  status.textContent = busyMessage;
  try {
    const next = await action();
    const changed = next.books.length > (current.books?.length ?? 0);
    render(next);
    status.textContent = changed ? completeMessage : "";
  } catch (error) {
    client.value = current.active ?? "";
    status.className = "error";
    status.textContent = errorText(error);
  } finally {
    progress.hidden = true;
    choose.disabled = settingsOpen.disabled = false;
    refreshSyncAll();
    client.disabled = add.disabled = !current.active;
  }
}

function showImportProgress(processed, total) {
  progress.max = total;
  progress.value = processed;
  progress.hidden = false;
  status.textContent = "Обработано " + processed + " из " + total + " файлов";
  if (processed === total) status.textContent += " · Сохраняю книгу…";
}

function errorText(error) {
  return String(error?.message ?? error).replace(/^Error invoking remote method '[^']+': Error: /, "");
}

async function feedback(output, fields, message, action) {
  fields.disabled = true;
  output.className = "";
  output.textContent = message;
  try {
    output.textContent = await action() ?? "";
  } catch (error) {
    output.className = "error";
    output.textContent = errorText(error);
  } finally {
    fields.disabled = false;
  }
}

function fillSettings() {
  const shelf = current.shelf;
  controls["shelf-url"].value = shelf?.url ?? "";
  controls["shelf-key"].value = "";
  controls["shelf-key"].required = !shelf;
  controls["shelf-key"].placeholder = shelf ? "Ключ сохранён. Оставь пустым, чтобы его не менять" : "";
  controls["shelf-http"].checked = !!shelf?.allowHttp;
  controls["shelf-autosync"].checked = !!shelf?.autoSync;
  controls["shelf-connection"].textContent = shelf
    ? "Подключено · " + shelf.username : "Подключи сервер, чтобы синхронизировать закладки книг.";
  controls["shelf-disconnect"].hidden = !shelf;
}

settingsOpen.onclick = () => {
  fillSettings();
  controls["settings-status"].textContent = "";
  controls["settings-status"].className = "";
  settingsDialog.showModal();
};
const settingsForm = controls["settings-form"];
const settingsFeedback = (text, action) => feedback(controls["settings-status"], settingsForm.querySelector("fieldset"), text, action);
settingsForm.onsubmit = event => {
  event.preventDefault();
  void settingsFeedback("Проверяю подключение…", async () => {
    render(await api.connectShelf(controls["shelf-url"].value, controls["shelf-key"].value,
      controls["shelf-http"].checked, controls["shelf-autosync"].checked));
    fillSettings();
    return "Настройки сохранены.";
  });
};
controls["shelf-disconnect"].onclick = () => settingsFeedback("Отключаю…", async () => {
  render(await api.disconnectShelf());
  fillSettings();
  return "Audiobookshelf отключён.";
});

function selectedBook() {
  return current.books?.find(book => book.id === bookId);
}

async function refreshCover() {
  const id = bookId;
  const preview = controls["cover-preview"];
  const hasCover = selectedBook()?.cover === true;
  preview.hidden = true;
  preview.removeAttribute("src");
  controls["cover-remove"].hidden = !hasCover;
  controls["cover-status"].textContent = hasCover ? "Обложка установлена." : "Обложка не выбрана.";
  if (hasCover) {
    try {
      const image = await api.coverPreview(id);
      if (bookId === id && image) {
        preview.src = image;
        preview.hidden = false;
      }
    } catch {
      if (bookId === id) controls["cover-status"].textContent = "Предпросмотр недоступен.";
    }
  }
}

function refreshMatch() {
  const shelf = current.shelf;
  const related = shelf?.bindings[bookId];
  controls["shelf-match"].hidden = !shelf;
  for (const id of ["cover-shelf", "match-remove"]) controls[id].hidden = !related;
  controls["sync-one"].disabled = !related;
  const remote = remoteBooks.find(book => book.id === related);
  controls["match-status"].textContent = related ? (remote ? "Связано · " + remote.title : "Книга сопоставлена.") :
    "Чтобы синхронизировать закладку, сначала выбери на сервере то же издание.";
}

function openBook(id) {
  if (choose.disabled) return;
  bookId = id;
  const book = selectedBook();
  if (!book) return;
  remoteBooks = [];
  controls["book-heading"].textContent = book.title;
  controls["book-title"].value = book.title;
  controls["book-status"].textContent = "";
  controls["book-status"].className = "";
  controls["match-picker"].hidden = true;
  controls["match-search"].value = "";
  refreshMatch();
  void refreshCover();
  bookDialog.showModal();
}

const bookFeedback = (text, action) => feedback(controls["book-status"], controls["book-actions"], text, action);
controls["book-rename"].onsubmit = event => {
  event.preventDefault();
  void bookFeedback("Сохраняю название…", async () => {
    render(await api.renameBook(bookId, controls["book-title"].value));
    const title = selectedBook().title;
    controls["book-heading"].textContent = title;
    controls["book-title"].value = title;
    return "Название сохранено. Выполни /reload, чтобы обновить его в WoW.";
  });
};
for (const action of ["file", "remove", "shelf"]) {
  controls["cover-" + action].onclick = () => bookFeedback("Обновляю обложку…", async () => {
    render(await api.setCover(bookId, action));
    await refreshCover();
  });
}

function showMatches() {
  const search = controls["match-search"].value.toLowerCase().trim();
  const suggested = remoteBooks.filter(book => (book.title + " " + book.author).toLowerCase().includes(search));
  const picker = controls["match-item"];
  const binding = current.shelf?.bindings[bookId] ?? "";
  const first = new Option(suggested.length ? "Выбери издание" : "Совпадений нет", "", true, !binding);
  first.disabled = true;
  picker.replaceChildren(first, ...suggested.map(book => new Option(
    [book.title, book.author, time(book.duration)].filter(Boolean).join(" · "), book.id, false, book.id === binding)));
  if (!suggested.some(book => book.id === binding)) picker.value = "";
  controls["match-save"].disabled = !picker.value;
}

controls["match-load"].onclick = () => bookFeedback("Загружаю каталог Audiobookshelf…", async () => {
  remoteBooks = await api.shelfBooks(bookId);
  showMatches();
  controls["match-picker"].hidden = !remoteBooks.length;
  return remoteBooks.length ? "" : "На сервере нет книг с близкой длительностью.";
});
controls["match-search"].oninput = showMatches;
controls["match-item"].onchange = () => { controls["match-save"].disabled = !controls["match-item"].value; };
controls["match-save"].onclick = () => bookFeedback("Сохраняю сопоставление…", async () => {
  render(await api.bindShelf(bookId, controls["match-item"].value));
  refreshMatch();
  controls["match-picker"].hidden = true;
  return "Книга сопоставлена.";
});
controls["match-remove"].onclick = () => bookFeedback("Отвязываю…", async () => {
  render(await api.bindShelf(bookId, null));
  refreshMatch();
  controls["match-picker"].hidden = true;
  return "Книга отвязана.";
});
controls["sync-one"].onclick = () => bookFeedback("Синхронизирую…", () => api.syncShelf(bookId));
syncAll.onclick = async () => {
  client.disabled = choose.disabled = add.disabled = settingsOpen.disabled = syncAll.disabled = true;
  try {
    status.className = "";
    status.textContent = "Синхронизирую книги…";
    status.textContent = await api.syncShelf();
  } catch (error) {
    status.className = "error";
    status.textContent = errorText(error);
  } finally {
    client.disabled = choose.disabled = add.disabled = settingsOpen.disabled = false;
    refreshSyncAll();
  }
};

for (const dialog of [settingsDialog, bookDialog]) {
  dialog.querySelector("[data-close]").onclick = () => {
    if (!dialog.querySelector("fieldset").disabled) dialog.close();
  };
  dialog.addEventListener("cancel", event => {
    if (dialog.querySelector("fieldset").disabled) event.preventDefault();
  });
}

api.onSyncStatus(message => {
  if (!choose.disabled && !bookDialog.open && !settingsDialog.open) {
    status.className = "";
    status.textContent = message;
  }
});
choose.onclick = () => run(api.choose);
client.onchange = () => run(() => api.switchClient(client.value));
add.onclick = () => {
  if (length.reportValidity()) {
    void run(() => api.importSource(length.valueAsNumber, showImportProgress),
      "Подготовка книги…", "Книга готова. Перезапусти WoW, чтобы загрузить каталог.");
  }
};
void run(api.state);
