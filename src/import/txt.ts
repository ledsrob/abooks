import type { Chapter, TocItem } from '../db/types'
import { normalizeHtml } from './normalize'
import { ImportError, type ParsedBook } from './types'

/**
 * Імпорт TXT.
 *  - кодування: UTF-8 / UTF-16 (за BOM) або Windows-1251 (старі російські й
 *    українські файли) — визначаємо автоматично;
 *  - абзаци: за порожніми рядками або за кожним рядком;
 *  - розділи: рядки на кшталт «Розділ 1», «Глава II», «Chapter 3», «IV».
 */

export function decodeText(buf: ArrayBuffer): string {
  const b = new Uint8Array(buf)
  if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) return new TextDecoder('utf-8').decode(b.subarray(3))
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b.subarray(2))
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b.subarray(2))
  try {
    // fatal: true — кидає помилку, якщо байти не є коректним UTF-8
    return new TextDecoder('utf-8', { fatal: true }).decode(b)
  } catch {
    // Не UTF-8 → найімовірніше Windows-1251 (кирилиця). KOI8 сьогодні майже не трапляється.
    return new TextDecoder('windows-1251').decode(b)
  }
}

const HEADING_RE =
  /^(розділ|глава|частина|часть|книга|том|пролог|епілог|эпилог|передмова|предисловие|післямова|послесловие|вступ|введение|chapter|part|book|prologue|epilogue|preface|introduction)(\s+[\p{L}\p{N}.\-–—:]+.*)?$/iu
const ROMAN_OR_NUMBER_RE = /^((?=[IVXLC])[IVXLC]+|\d{1,3})\.?$/
const SEPARATOR_RE = /^[\s*·•~#=-]{3,}$/

function escapeHtml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/** Чи схожий рядок на заголовок розділу (а не на звичайне речення «Книга лежала на столі.») */
function isHeading(line: string) {
  const t = line.trim()
  if (!t || t.length > 80) return false
  if (ROMAN_OR_NUMBER_RE.test(t)) return true
  const words = t.split(/\s+/).length
  if (!HEADING_RE.test(t) || words > 8 || /[,;]/.test(t)) return false
  // «Глава 1.» — заголовок, «Книга лежала на столі.» — ні
  return !(/[.!?…]$/.test(t) && words > 3)
}

/** "Іван Франко - Захар Беркут.txt" → { author, title } */
export function metaFromFileName(name: string): { title: string; author?: string } {
  const base = name.replace(/\.(txt|fb2|epub|zip|html?|docx|pdf)$/gi, '').replace(/_/g, ' ').trim()
  const m = base.match(/^(.+?)\s+[-–—]\s+(.+)$/)
  if (m) return { author: m[1].trim(), title: m[2].trim() }
  return { title: base }
}

export async function parseTxt(file: File): Promise<ParsedBook> {
  const raw = decodeText(await file.arrayBuffer()).replace(/\r\n?/g, '\n')
  if (!raw.trim()) throw new ImportError('Файл порожній.')

  const lines = raw.split('\n')
  const blankLines = lines.filter((l) => !l.trim()).length
  // Якщо порожні рядки розділяють абзаци — рядки всередині абзацу склеюємо
  // (це текст з «жорсткими» переносами). Інакше кожен рядок — окремий абзац.
  const paragraphs =
    blankLines > lines.length / 8
      ? raw.split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
      : lines.map((l) => l.trim())

  // Збираємо розділи
  const sections: { title?: string; html: string[] }[] = [{ html: [] }]
  for (const p of paragraphs) {
    if (!p) continue
    if (isHeading(p)) {
      sections.push({ title: p, html: [`<h2>${escapeHtml(p)}</h2>`] })
    } else if (SEPARATOR_RE.test(p)) {
      sections[sections.length - 1].html.push('<hr>')
    } else {
      sections[sections.length - 1].html.push(`<p>${escapeHtml(p)}</p>`)
    }
  }

  const chapters: Chapter[] = []
  const toc: TocItem[] = []
  for (const s of sections) {
    if (!s.html.length) continue
    const parts = normalizeHtml(s.html.join('\n'))
    if (s.title) toc.push({ title: s.title, chapter: chapters.length, level: 0 })
    for (const part of parts) chapters.push({ html: part.html, chars: part.chars })
  }
  if (!chapters.length) throw new ImportError('У файлі не знайдено тексту.')

  const meta = metaFromFileName(file.name)
  return {
    format: 'txt',
    title: meta.title || 'Без назви',
    author: meta.author ?? 'Невідомий автор',
    chapters,
    toc,
    images: new Map(),
  }
}
