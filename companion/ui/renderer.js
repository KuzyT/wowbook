"use strict";

const client = document.querySelector("#client");
const choose = document.querySelector("#choose");
const add = document.querySelector("#import");
const length = document.querySelector("#length");
const list = document.querySelector("#books");
const status = document.querySelector("#status");
let current = {};

function time(seconds) {
  seconds = Math.floor(seconds);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((value, index) => index ? String(value).padStart(2, "0") : String(value)).join(":");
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
  list.replaceChildren(...books.map(book => {
    const row = document.createElement("li");
    const name = document.createElement("strong");
    name.textContent = book.title;
    const duration = document.createElement("span");
    duration.textContent = time(book.bounds.at(-1));
    row.append(name, duration);
    return row;
  }));
}

async function run(action, busyMessage = "", completeMessage = "") {
  client.disabled = choose.disabled = add.disabled = true;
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
    status.textContent = error.message.replace(/^Error invoking remote method '[^']+': Error: /, "");
  } finally {
    choose.disabled = false;
    client.disabled = add.disabled = !current.active;
  }
}

choose.onclick = () => run(window.wowbook.choose);
client.onchange = () => run(() => window.wowbook.switchClient(client.value));
add.onclick = () => {
  if (length.reportValidity()) {
    void run(() => window.wowbook.importSource(length.valueAsNumber),
      "Подготовка книги…", "Книга готова. Перезапусти WoW, чтобы загрузить каталог.");
  }
};
void run(window.wowbook.state);
