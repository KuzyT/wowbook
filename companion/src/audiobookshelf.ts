export type RemoteBook = { id: string; title: string; author: string; duration: number };
export type RemoteProgress = { position: number; finished: boolean; updatedAt: number };

export type Audiobookshelf = {
  url: string;
  userId: string;
  username: string;
  listBooks(): Promise<RemoteBook[]>;
  getBook(id: string): Promise<RemoteBook>;
  getProgress(id: string): Promise<RemoteProgress | null>;
  setProgress(id: string, position: number, duration: number): Promise<void>;
  getCover(id: string): Promise<Buffer>;
};

const idPattern = /^[A-Za-z0-9_-]{1,128}$/;
const maxCoverBytes = 4 * 1024 * 1024;
const maxJsonBytes = 16 * 1024 * 1024;

function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function endpointId(id: unknown): string {
  if (typeof id !== "string" || !idPattern.test(id)) throw new Error("Некорректный ID Audiobookshelf.");
  return id;
}

function numberAtLeastZero(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function readBook(value: unknown): RemoteBook | null {
  const book = object(value);
  const media = object(book.media);
  const metadata = object(media.metadata);
  if (book.mediaType !== "book" || book.isMissing === true || book.isInvalid === true ||
      typeof book.id !== "string" || !idPattern.test(book.id) ||
      !numberAtLeastZero(media.duration) || media.duration === 0 ||
      typeof metadata.title !== "string" || !metadata.title.trim()) return null;
  const author = typeof metadata.authorName === "string" ? metadata.authorName :
    Array.isArray(metadata.authors) ? metadata.authors.map(value => object(value).name)
      .filter(name => typeof name === "string").join(", ") : "";
  return { id: book.id, title: metadata.title, author, duration: media.duration };
}

function normalizeUrl(input: string, allowHttp: boolean): string {
  let parsed: URL;
  try {
    parsed = new URL(input.trim());
  } catch {
    throw new Error("Введи полный адрес сервера Audiobookshelf, начиная с https://.");
  }
  if (parsed.protocol !== "https:" && !(allowHttp && parsed.protocol === "http:")) {
    throw new Error("Для Audiobookshelf нужен HTTPS. Незащищённый HTTP надо разрешить отдельно.");
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error("Укажи базовый адрес Audiobookshelf без учётных данных, запроса или ссылки на раздел.");
  }
  return parsed.origin + parsed.pathname.replace(/\/+$/, "");
}

async function bodyBytes(response: Response, limit: number): Promise<Buffer> {
  const reader = response.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      let next: ReadableStreamReadResult<Uint8Array>;
      try {
        next = await reader.read();
      } catch {
        throw new Error("Сервер Audiobookshelf прервал передачу данных или не ответил вовремя.");
      }
      if (next.done) return Buffer.concat(chunks, length);
      length += next.value.byteLength;
      if (length > limit) {
        void reader.cancel().catch(() => {});
        throw new Error("Ответ Audiobookshelf слишком большой.");
      }
      chunks.push(next.value);
    }
  } finally {
    reader.releaseLock();
  }
}

async function readJson(response: Response): Promise<unknown> {
  const payload = await bodyBytes(response, maxJsonBytes);
  try {
    return JSON.parse(payload.toString("utf8"));
  } catch {
    throw new Error("Audiobookshelf вернул ответ не в формате JSON. Проверь адрес сервера.");
  }
}

function discard(response: Response) {
  void response.body?.cancel().catch(() => {});
}

export async function connectAudiobookshelf(input: string, token: string, allowHttp = false): Promise<Audiobookshelf> {
  const url = normalizeUrl(input, allowHttp);
  const key = token.trim();
  if (!/^[A-Za-z0-9._~+/=-]+$/.test(key)) throw new Error("Введи действующий API-ключ Audiobookshelf.");

  async function request(path: string, init?: RequestInit, allowMissing = false): Promise<Response> {
    let response: Response;
    try {
      response = await fetch(url + path, {
        ...init,
        headers: {
          "User-Agent": "WOWBook/0.3",
          Authorization: "Bearer " + key,
          Accept: "application/json",
          ...init?.headers,
        },
        redirect: "manual",
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new Error("Не удалось подключиться к Audiobookshelf. Проверь адрес сервера и соединение.");
    }
    if (response.ok || (allowMissing && response.status === 404)) return response;
    discard(response);
    const status = "Audiobookshelf вернул HTTP " + response.status + ".";
    if (response.status === 401 || response.status === 403) {
      throw new Error(status + " Проверь ключ и доступ к библиотеке.");
    }
    if (response.status >= 300 && response.status < 400) {
      throw new Error(status + " Введи конечный адрес сервера, без перенаправления.");
    }
    throw new Error(status);
  }

  const user = object(await readJson(await request("/api/me")));
  if (typeof user.id !== "string" || !user.id || typeof user.username !== "string" || !user.username) {
    throw new Error("Сервер не вернул учётную запись Audiobookshelf.");
  }
  return {
    url, userId: user.id, username: user.username,
    async listBooks() {
      const result = new Map<string, RemoteBook>();
      const data = object(await readJson(await request("/api/libraries")));
      if (!Array.isArray(data.libraries)) throw new Error("Audiobookshelf не вернул список библиотек.");
      for (const value of data.libraries) {
        const lib = object(value);
        if (lib.mediaType !== "book" || typeof lib.id !== "string" || !idPattern.test(lib.id)) continue;
        let received = 0;
        for (let page = 0; ; page++) {
          if (page >= 1000) throw new Error("В библиотеке Audiobookshelf слишком много страниц.");
          const path = "/api/libraries/" + lib.id + "/items?limit=100&minified=1&page=" + page;
          const data = object(await readJson(await request(path)));
          const { results, total } = data;
          if (!Array.isArray(results) || !numberAtLeastZero(total) || !Number.isSafeInteger(total)) {
            throw new Error("Audiobookshelf не вернул страницу каталога.");
          }
          for (const value of results) {
            const book = readBook(value);
            if (book) result.set(book.id, book);
          }
          received += results.length;
          if (!results.length || received >= total) break;
        }
      }
      return [...result.values()];
    },
    async getBook(id) {
      const book = readBook(await readJson(await request("/api/items/" + endpointId(id) + "?expanded=1")));
      if (!book || book.id !== id) throw new Error("Audiobookshelf не вернул выбранную аудиокнигу.");
      return book;
    },
    async getProgress(id) {
      const response = await request("/api/me/progress/" + endpointId(id), undefined, true);
      if (response.status === 404) {
        discard(response);
        return null;
      }
      const data = object(await readJson(response));
      if (data.libraryItemId !== id || !numberAtLeastZero(data.currentTime) ||
          typeof data.isFinished !== "boolean" || !numberAtLeastZero(data.lastUpdate)) {
        throw new Error("Audiobookshelf вернул некорректную позицию аудиокниги.");
      }
      return { position: data.currentTime, finished: data.isFinished, updatedAt: data.lastUpdate };
    },
    async setProgress(id, position, duration) {
      if (!numberAtLeastZero(position) || !numberAtLeastZero(duration) || duration === 0 || position > duration) {
        throw new Error("Некорректная позиция для синхронизации с Audiobookshelf.");
      }
      const response = await request("/api/me/progress/" + endpointId(id), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentTime: position, duration, progress: position / duration }),
      });
      discard(response);
    },
    async getCover(id) {
      const response = await request("/api/items/" + endpointId(id) + "/cover?width=512&format=jpeg", {
        headers: { Accept: "image/jpeg" },
      });
      if (!/^image\/(?:jpeg|png|webp)(?:;|$)/i.test(response.headers.get("content-type") ?? "")) {
        discard(response);
        throw new Error("Audiobookshelf не вернул изображение обложки.");
      }
      const bytes = await bodyBytes(response, maxCoverBytes);
      if (!bytes.length) throw new Error("Audiobookshelf вернул пустую обложку.");
      return bytes;
    },
  };
}
