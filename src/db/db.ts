import Dexie, { type EntityTable } from 'dexie'
import type {
  Book,
  BookContent,
  BookFile,
  BookImage,
  Bookmark,
  Highlight,
  ReadingPosition,
  ReadingSession,
  Setting,
  WishItem,
} from './types'

/**
 * База даних у браузері (IndexedDB) через бібліотеку Dexie.
 * Dexie дає зручний API замість «сирого» IndexedDB і реактивні запити
 * (useLiveQuery): екран сам оновлюється, коли змінюються дані.
 *
 * Рядок схеми перелічує ЛИШЕ поля, за якими шукаємо/сортуємо (індекси).
 * Решту полів можна зберігати без оголошення. Якщо згодом знадобиться
 * новий індекс — додаємо `this.version(2).stores({...})`, Dexie сам оновить базу.
 */
export class ABooksDB extends Dexie {
  books!: EntityTable<Book, 'id'>
  contents!: EntityTable<BookContent, 'bookId'>
  images!: EntityTable<BookImage, 'id'>
  files!: EntityTable<BookFile, 'bookId'>
  positions!: EntityTable<ReadingPosition, 'bookId'>
  sessions!: EntityTable<ReadingSession, 'id'>
  highlights!: EntityTable<Highlight, 'id'>
  bookmarks!: EntityTable<Bookmark, 'id'>
  wishlist!: EntityTable<WishItem, 'id'>
  settings!: EntityTable<Setting, 'key'>

  constructor() {
    super('abooks')
    this.version(1).stores({
      books: 'id, title, author, language, status, addedAt, lastOpenedAt, catalogId',
      contents: 'bookId',
      images: 'id, bookId',
      files: 'bookId',
      positions: 'bookId',
      sessions: '++id, bookId, day, start',
      highlights: 'id, bookId, createdAt',
      bookmarks: 'id, bookId',
      wishlist: 'id, order',
      settings: 'key',
    })
  }
}

export const db = new ABooksDB()

/** Повністю видалити книжку з усіма її даними. */
export async function deleteBook(bookId: string) {
  await db.transaction(
    'rw',
    [db.books, db.contents, db.images, db.files, db.positions, db.highlights, db.bookmarks],
    async () => {
      await db.books.delete(bookId)
      await db.contents.delete(bookId)
      await db.images.where('bookId').equals(bookId).delete()
      await db.files.delete(bookId)
      await db.positions.delete(bookId)
      await db.highlights.where('bookId').equals(bookId).delete()
      await db.bookmarks.where('bookId').equals(bookId).delete()
    },
  )
}

/**
 * Просимо браузер зробити сховище «постійним»: тоді він не видалить дані
 * сам, коли на телефоні мало місця. На iPhone найнадійніше працює
 * в режимі «на початковому екрані».
 */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false
    if (await navigator.storage.persisted()) return true
    return await navigator.storage.persist()
  } catch {
    return false
  }
}
