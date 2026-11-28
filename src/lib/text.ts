/**
 * Нормалізація тексту для пошуку: нечутливий до регістру, «ё = е»,
 * а для неточного пошуку ще «ґ = г», «ї = і», «й = и» тощо.
 * Пошук по бібліотеці використовує неточний варіант.
 */
export function normalizeForSearch(s: string, fuzzy = true): string {
  let t = s.toLocaleLowerCase('uk').normalize('NFC').replace(/ё/g, 'е')
  if (fuzzy) {
    t = t
      .replace(/ґ/g, 'г')
      .replace(/[їі]/g, 'і')
      .replace(/є/g, 'е')
      .replace(/[ыи]/g, 'и')
      .replace(/э/g, 'е')
      .replace(/[ʼ'’`]/g, '')
  }
  return t
}

/** Генерація id без залежностей (crypto.randomUUID є в усіх сучасних браузерах). */
export function uid(): string {
  return crypto.randomUUID()
}

/** Простий хеш рядка → число (для кольорів згенерованих обкладинок). */
export function hashString(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}
