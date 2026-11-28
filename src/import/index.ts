import { db } from '../db/db'
import type { Book } from '../db/types'
import { detectLanguage, normalizeLangCode } from '../lib/language'
import { uid } from '../lib/text'
import { htmlToText } from './normalize'
import { ImportError, type ParsedBook } from './types'

export { ImportError }

/** Формати, які вже вміє ABooks (на етапі 2 додамо FB2, HTML, DOCX, PDF). */
export const SUPPORTED_HINT = 'Підтримуються EPUB і TXT. FB2, HTML, DOCX і PDF з’являться згодом.'

async function sniff(file: File): Promise<'epub' | 'txt' | 'zip' | null> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  const head = new Uint8Array(await file.slice(0, 64).arrayBuffer())
  const isZip = head[0] === 0x50 && head[1] === 0x4b // "PK"
  if (isZip) {
    // У справжньому EPUB першим файлом лежить "mimetype" з текстом application/epub+zip
    const asText = new TextDecoder().decode(head)
    if (ext === 'epub' || asText.includes('application/epub+zip')) return 'epub'
    return 'zip'
  }
  if (ext === 'txt' || file.type === 'text/plain') return 'txt'
  return null
}

/**
 * Імпортує файл у бібліотеку: розпізнає формат, конвертує у внутрішній формат
 * і зберігає в IndexedDB. Повертає id нової книжки.
 */
export async function importFile(file: File): Promise<string> {
  const kind = await sniff(file)
  let parsed: ParsedBook
  if (kind === 'epub') {
    const { parseEpub } = await import('./epub')
    parsed = await parseEpub(file)
  } else if (kind === 'txt') {
    const { parseTxt } = await import('./txt')
    parsed = await parseTxt(file)
  } else {
    const ext = file.name.includes('.') ? '.' + file.name.split('.').pop() : 'цього типу'
    throw new ImportError(`Файли ${ext} поки не підтримуються. ${SUPPORTED_HINT}`)
  }

  // Мова: з метаданих, а якщо їх немає — за текстом перших розділів.
  const sample = parsed.chapters
    .slice(0, 6)
    .map((c) => htmlToText(c.html))
    .join(' ')
    .slice(0, 20_000)
  const language = normalizeLangCode(parsed.language) ?? detectLanguage(sample)

  const id = uid()
  const book: Book = {
    id,
    title: parsed.title,
    author: parsed.author,
    language,
    format: parsed.format,
    source: 'file',
    description: parsed.description,
    cover: parsed.cover,
    status: 'unread',
    progress: 0,
    addedAt: Date.now(),
    totalChars: parsed.chapters.reduce((s, c) => s + c.chars, 0),
    chapterCount: parsed.chapters.length,
  }

  // Копіюємо файл у пам'ять: Safari надійніше зберігає в IndexedDB такі Blob,
  // ніж File, отриманий напряму з вибору файлу.
  const original = new Blob([await file.arrayBuffer()], { type: file.type || 'application/octet-stream' })

  // Транзакція: або зберігається все, або нічого (без «напівкнижок» у базі).
  await db.transaction('rw', [db.books, db.contents, db.images, db.files], async () => {
    await db.books.add(book)
    await db.contents.add({ bookId: id, chapters: parsed.chapters, toc: parsed.toc })
    await db.images.bulkAdd([...parsed.images].map(([key, blob]) => ({ id: `${id}/${key}`, bookId: id, blob })))
    await db.files.add({ bookId: id, name: file.name, blob: original })
  })
  return id
}
