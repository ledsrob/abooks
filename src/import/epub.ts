import JSZip from 'jszip'
import type { Chapter, TocItem } from '../db/types'
import { htmlToText, normalizeNode } from './normalize'
import { ImportError, type ParsedBook } from './types'

/**
 * Імпорт EPUB.
 *
 * EPUB — це ZIP-архів з XHTML-файлами. Ми не беремо готову читалку (epub.js),
 * бо нам потрібен власний внутрішній формат для читалки, пошуку, виділень
 * і однакової поведінки для всіх форматів. Розбір EPUB — це лише:
 *   1) META-INF/container.xml → де лежить файл OPF;
 *   2) OPF: метадані (назва, автор, мова, обкладинка), список файлів (manifest)
 *      і порядок читання (spine);
 *   3) зміст: EPUB 3 (nav.xhtml) або EPUB 2 (toc.ncx);
 *   4) кожен файл зі spine → normalizeNode().
 */

interface ManifestItem {
  id: string
  path: string
  mediaType: string
  properties: string
}

const IMAGE_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
}

/** Розв'язує відносний шлях (../images/a.jpg) відносно файлу всередині архіву. */
function resolvePath(fromFile: string, href: string): string {
  const clean = href.split('#')[0]
  try {
    const url = new URL(clean, 'https://epub.local/' + fromFile)
    return decodeURIComponent(url.pathname.slice(1))
  } catch {
    return clean
  }
}

function parseXml(text: string, type: DOMParserSupportedType = 'application/xml'): Document {
  return new DOMParser().parseFromString(text, type)
}

/** XHTML іноді «битий» (напр. &nbsp; без DTD) — тоді читаємо його як звичайний HTML. */
function parseXhtml(text: string): Document {
  const xml = parseXml(text, 'application/xhtml+xml')
  if (!xml.getElementsByTagName('parsererror').length) return xml
  return parseXml(text, 'text/html')
}

function byTag(root: Document | Element, name: string): Element[] {
  return Array.from(root.getElementsByTagNameNS('*', name))
}

function text(el: Element | undefined | null): string {
  return (el?.textContent ?? '').replace(/\s+/g, ' ').trim()
}

export async function parseEpub(file: Blob): Promise<ParsedBook> {
  let zip: JSZip
  try {
    zip = await JSZip.loadAsync(file)
  } catch {
    throw new ImportError('Не вдалося відкрити EPUB: файл пошкоджений або це не EPUB.')
  }

  const readText = async (path: string) => {
    const f = zip.file(path)
    if (!f) return null
    return f.async('text')
  }

  // 1. container.xml → шлях до OPF
  const container = await readText('META-INF/container.xml')
  if (!container) throw new ImportError('Це не схоже на EPUB: немає META-INF/container.xml.')
  const opfPath = byTag(parseXml(container), 'rootfile')[0]?.getAttribute('full-path')
  const opfText = opfPath ? await readText(opfPath) : null
  if (!opfPath || !opfText) throw new ImportError('EPUB пошкоджений: не знайдено опис книжки (OPF).')
  const opf = parseXml(opfText)

  // 2. Метадані
  const title = text(byTag(opf, 'title')[0]) || 'Без назви'
  const author = byTag(opf, 'creator').map(text).filter(Boolean).join(', ') || 'Невідомий автор'
  const language = text(byTag(opf, 'language')[0]) || undefined
  const rawDescription = text(byTag(opf, 'description')[0])
  const description = rawDescription ? htmlToText(rawDescription).slice(0, 2000) : undefined

  // Manifest: id → файл
  const manifest = new Map<string, ManifestItem>()
  const byPath = new Map<string, ManifestItem>()
  for (const item of byTag(opf, 'item')) {
    const id = item.getAttribute('id') ?? ''
    const href = item.getAttribute('href') ?? ''
    const m: ManifestItem = {
      id,
      path: resolvePath(opfPath, href),
      mediaType: item.getAttribute('media-type') ?? '',
      properties: item.getAttribute('properties') ?? '',
    }
    manifest.set(id, m)
    byPath.set(m.path, m)
  }

  // Обкладинка: EPUB 3 (properties="cover-image") або EPUB 2 (<meta name="cover">)
  const coverMetaId = byTag(opf, 'meta').find((m) => m.getAttribute('name') === 'cover')?.getAttribute('content')
  const coverItem =
    [...manifest.values()].find((m) => m.properties.split(/\s+/).includes('cover-image')) ??
    (coverMetaId ? manifest.get(coverMetaId) : undefined) ??
    [...manifest.values()].find((m) => m.mediaType.startsWith('image/') && /cover/i.test(m.id + m.path))
  let cover: Blob | undefined
  if (coverItem) {
    const data = await zip.file(coverItem.path)?.async('arraybuffer')
    if (data) cover = new Blob([data], { type: coverItem.mediaType || guessImageType(coverItem.path) })
  }

  // 3. Зміст (шлях файлу + якір → назва)
  const spineEl = byTag(opf, 'spine')[0]
  const tocEntries = await readToc(zip, manifest, spineEl)

  // 4. Розділи у порядку spine
  const spine = byTag(opf, 'itemref')
    .map((ref) => manifest.get(ref.getAttribute('idref') ?? ''))
    .filter((m): m is ManifestItem => !!m && /html|xml/.test(m.mediaType))

  const images = new Map<string, Blob>()
  const usedImagePaths = new Set<string>()
  const chapters: Chapter[] = []
  /** шлях файлу → індекс першого розділу та якорі */
  const fileStart = new Map<string, { chapter: number; anchors: Map<string, { chapter: number; block: number }> }>()
  const headings: { chapter: number; title: string }[] = []

  for (const item of spine) {
    const src = await readText(item.path)
    if (!src) continue
    const doc = parseXhtml(src)
    const body = doc.body ?? byTag(doc, 'body')[0]
    if (!body) continue

    const parts = normalizeNode(body, {
      resolveImage: (href) => {
        const p = resolvePath(item.path, href)
        if (!zip.file(p)) return null
        usedImagePaths.add(p)
        return p
      },
    })

    const anchors = new Map<string, { chapter: number; block: number }>()
    const start = chapters.length
    for (const part of parts) {
      // Пропускаємо сторінку, яка лише повторює обкладинку
      const onlyCover = part.chars === 0 && part.images.length <= 1 && (!part.images[0] || part.images[0] === coverItem?.path)
      if (onlyCover || (part.chars === 0 && part.images.length === 0)) continue
      const idx = chapters.length
      part.anchors.forEach((block, id) => anchors.set(id, { chapter: idx, block }))
      if (part.heading) headings.push({ chapter: idx, title: part.heading })
      chapters.push({ html: part.html, chars: part.chars })
    }
    // Якщо файл виявився порожнім, пункт змісту поведе на наступний розділ.
    fileStart.set(item.path, { chapter: start, anchors })
  }

  if (!chapters.length) throw new ImportError('У цьому EPUB не знайдено тексту.')

  // Витягуємо зображення, які справді використовуються
  for (const p of usedImagePaths) {
    const data = await zip.file(p)?.async('arraybuffer')
    if (data) images.set(p, new Blob([data], { type: byPath.get(p)?.mediaType || guessImageType(p) }))
  }

  // Будуємо зміст з прив'язкою до розділів/абзаців
  let toc: TocItem[] = []
  for (const e of tocEntries) {
    const target = fileStart.get(e.path)
    if (!target) continue
    const anchor = e.fragment ? target.anchors.get(e.fragment) : undefined
    const chapter = Math.min(anchor?.chapter ?? target.chapter, chapters.length - 1)
    toc.push({ title: e.title, level: e.level, chapter, block: anchor?.block })
  }
  // Якщо змісту в книжці немає — збираємо його із заголовків
  if (!toc.length) toc = headings.map((h) => ({ title: h.title, chapter: h.chapter, level: 0 }))

  return { format: 'epub', title, author, language, description, cover, chapters, toc, images }
}

function guessImageType(path: string): string {
  return IMAGE_TYPES[path.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream'
}

interface RawTocEntry {
  title: string
  path: string
  fragment?: string
  level: number
}

async function readToc(zip: JSZip, manifest: Map<string, ManifestItem>, spineEl: Element | undefined): Promise<RawTocEntry[]> {
  const entries: RawTocEntry[] = []
  const push = (title: string, fromFile: string, href: string, level: number) => {
    if (!title || !href) return
    const fragment = href.includes('#') ? decodeURIComponent(href.split('#')[1]) : undefined
    entries.push({ title, path: resolvePath(fromFile, href), fragment, level })
  }

  // EPUB 3: документ навігації
  const navItem = [...manifest.values()].find((m) => m.properties.split(/\s+/).includes('nav'))
  if (navItem) {
    const src = await zip.file(navItem.path)?.async('text')
    if (src) {
      const doc = parseXhtml(src)
      const navs = byTag(doc, 'nav')
      const tocNav =
        navs.find((n) => (n.getAttribute('epub:type') ?? n.getAttributeNS('http://www.idpf.org/2007/ops', 'type') ?? '').includes('toc')) ??
        navs[0]
      const walk = (ol: Element, level: number) => {
        for (const li of Array.from(ol.children).filter((c) => c.localName === 'li')) {
          const a = Array.from(li.children).find((c) => c.localName === 'a' || c.localName === 'span')
          if (a?.localName === 'a') push(text(a), navItem.path, a.getAttribute('href') ?? '', level)
          const sub = Array.from(li.children).find((c) => c.localName === 'ol')
          if (sub) walk(sub, level + 1)
        }
      }
      const ol = tocNav ? byTag(tocNav, 'ol')[0] : undefined
      if (ol) walk(ol, 0)
      if (entries.length) return entries
    }
  }

  // EPUB 2: toc.ncx
  const ncxId = spineEl?.getAttribute('toc')
  const ncxItem = (ncxId && manifest.get(ncxId)) || [...manifest.values()].find((m) => m.mediaType === 'application/x-dtbncx+xml')
  if (ncxItem) {
    const src = await zip.file(ncxItem.path)?.async('text')
    if (src) {
      const doc = parseXml(src)
      const walk = (parent: Element, level: number) => {
        for (const np of Array.from(parent.children).filter((c) => c.localName === 'navPoint')) {
          const label = text(byTag(np, 'text')[0])
          const href = byTag(np, 'content')[0]?.getAttribute('src') ?? ''
          push(label, ncxItem.path, href, level)
          walk(np, level + 1)
        }
      }
      const navMap = byTag(doc, 'navMap')[0]
      if (navMap) walk(navMap, 0)
    }
  }
  return entries
}
