import type { BookFormat, Chapter, TocItem } from '../db/types'

/** Результат роботи будь-якого конвертера — книжка у внутрішньому форматі. */
export interface ParsedBook {
  format: BookFormat
  title: string
  author: string
  /** Мова з метаданих (якщо є); інакше визначимо за текстом */
  language?: string
  description?: string
  cover?: Blob
  chapters: Chapter[]
  toc: TocItem[]
  /** ключ → зображення (ключі використовуються в <img data-src>) */
  images: Map<string, Blob>
}

/** Помилка з повідомленням, яке можна показати користувачу як є. */
export class ImportError extends Error {}
