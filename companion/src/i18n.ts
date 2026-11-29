export type Language = "en" | "ru";

let language: Language = "ru";

export function isLanguage(value: unknown): value is Language {
  return value === "en" || value === "ru";
}

export function selectLanguage(saved: unknown, system: string): Language {
  if (isLanguage(saved)) return saved;
  return /^ru(?:[-_]|$)/i.test(system) ? "ru" : "en";
}

export function setLanguage(value: Language) {
  language = value;
}

export function getLanguage(): Language {
  return language;
}

export function text(russian: string, english: string): string {
  return language === "ru" ? russian : english;
}
