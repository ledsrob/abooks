/**
 * Модель даних ABooks. Усе зберігається локально в IndexedDB (див. db.ts).
 *
 * Важлива ідея: книжка будь-якого формату (EPUB, TXT, а згодом FB2, DOCX, PDF)
 * при імпорті перетворюється на ЄДИНИЙ внутрішній формат — список розділів
 * з очищеним HTML. Читалка працює лише з ним і нічого не знає про формати файлів.
 */

export type BookStatus = 'unread' | 'reading' | 'finished'
export type BookFormat = 'epub' | 'txt' | 'fb2' | 'html' | 'docx' | 'pdf'

/** Картка книжки в бібліотеці (легкий запис, без тексту). */
export interface Book {
  id: string
  title: string
  author: string
  /** Код мови ISO 639-1: "uk", "ru", "en"… */
  language: string
  format: BookFormat
  /** Звідки книжка: власний файл або Каталог ABooks */
  source: 'file' | 'catalog'
  /** id запису в catalog.json (для книжок з каталогу) */
  catalogId?: string
  description?: string
  /** Обкладинка (зображення з файлу). Якщо немає — малюємо згенеровану. */
  cover?: Blob
  status: BookStatus
  /** 0…1 — частка прочитаного (для смужок прогресу) */
  progress: number
  addedAt: number
  lastOpenedAt?: number
  finishedAt?: number
  /** Загальна кількість символів тексту — для % і оцінки сторінок */
  totalChars: number
  chapterCount: number
}

/** Один розділ внутрішнього формату. Розділ — це одиниця відображення в читалці. */
export interface Chapter {
  /** Очищений HTML: лише p, h1–h6, em, strong, blockquote, ul/ol/li, img… */
  html: string
  /** Кількість символів тексту в розділі */
  chars: number
}

/** Пункт змісту. Зміст окремо від розділів: довгий розділ можна розбити на кілька. */
export interface TocItem {
  title: string
  chapter: number
  /** Абзац усередині розділу (якщо пункт змісту вказує не на початок розділу) */
  block?: number
  level: number
}

/** Повний вміст книжки (зберігається окремо від картки, щоб бібліотека була швидкою). */
export interface BookContent {
  bookId: string
  chapters: Chapter[]
  toc: TocItem[]
}

/** Зображення всередині книжки; у HTML на нього посилається <img data-src="key">. */
export interface BookImage {
  /** `${bookId}/${key}` */
  id: string
  bookId: string
  blob: Blob
}

/** Оригінальний файл — для резервної копії і повторної конвертації кращим конвертером. */
export interface BookFile {
  bookId: string
  name: string
  blob: Blob
}

/**
 * Позиція читання — точне місце в тексті, а не номер сторінки:
 * розділ → абзац (data-b) → символ в абзаці. Тож після зміни шрифту
 * чи повороту екрана книжка відкривається на тому самому реченні.
 */
export interface ReadingPosition {
  bookId: string
  chapter: number
  block: number
  offset: number
  /** 0…1 по всій книжці (для повзунка і %) */
  progress: number
  updatedAt: number
}

/** Сесія читання — для статистики (етап 4). */
export interface ReadingSession {
  id?: number
  bookId: string
  start: number
  end: number
  /** Активні секунди (без пауз) */
  seconds: number
  pages: number
  /** Дата у форматі YYYY-MM-DD (місцевий час) — для шкали днів */
  day: string
}

/** Виділення або нотатка (етап 2). */
export interface Highlight {
  id: string
  bookId: string
  chapter: number
  startBlock: number
  startOffset: number
  endBlock: number
  endOffset: number
  text: string
  color: 'yellow' | 'green' | 'blue' | 'pink' | 'purple'
  note?: string
  createdAt: number
}

/** Закладка (етап 2). */
export interface Bookmark {
  id: string
  bookId: string
  chapter: number
  block: number
  offset: number
  label: string
  createdAt: number
}

/** Твір у списку «Бажані» (етап 4). */
export interface WishItem {
  id: string
  title: string
  author: string
  note?: string
  priority: 'low' | 'normal' | 'high'
  order: number
  createdAt: number
}

/** Налаштування — проста пара «ключ → значення». */
export interface Setting {
  key: string
  value: unknown
}
