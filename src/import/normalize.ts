/**
 * Перетворення довільного HTML/XHTML (з EPUB, TXT, а згодом FB2/DOCX/HTML)
 * у внутрішній формат ABooks.
 *
 * Що робить:
 *  - лишає тільки «безпечні» й потрібні для читання теги (p, h1–h6, em, strong,
 *    blockquote, ul/ol/li, pre, hr, sup/sub, br, img) — скрипти, стилі, атрибути
 *    зникають, тож HTML можна безпечно вставляти в сторінку;
 *  - «розплющує» вкладені div/section у плаский список абзаців;
 *  - нумерує кожен абзац атрибутом data-b (на цьому побудована позиція читання);
 *  - розбиває надто довгі розділи на частини (щоб читалка на iPhone не гальмувала);
 *  - запам'ятовує якорі (id), щоб пункти змісту вели в потрібне місце.
 */

/** Елементи-«абзаци», яким присвоюється data-b. Вони ніколи не вкладені одне в одне. */
export const BLOCK_SELECTOR = 'p,h1,h2,h3,h4,h5,h6,li,pre,hr'

const SKIP_TAGS = new Set(['script', 'style', 'head', 'title', 'meta', 'link', 'noscript', 'template', 'iframe', 'object', 'video', 'audio'])
const HEADINGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6'])
const INLINE_TAGS = new Set([
  'a', 'abbr', 'b', 'bdi', 'bdo', 'big', 'cite', 'code', 'dfn', 'em', 'font', 'i', 'kbd', 'mark', 'q', 'rp', 'rt',
  'ruby', 's', 'samp', 'small', 'span', 'strike', 'strong', 'sub', 'sup', 'time', 'tt', 'u', 'var', 'wbr', 'br', 'img', 'image', 'svg',
])

/** Максимальний розмір одного розділу в символах; довші діляться на частини. */
const MAX_CHAPTER_CHARS = 40_000
const TARGET_PART_CHARS = 25_000

export interface NormalizeOptions {
  /** Перетворює src зображення на ключ у сховищі (або null, якщо файлу немає). */
  resolveImage?: (src: string) => string | null
}

export interface NormalizedPart {
  html: string
  chars: number
  /** Текст першого заголовка (для змісту, якщо його немає в метаданих) */
  heading?: string
  /** id якоря → номер абзацу в цій частині */
  anchors: Map<string, number>
  /** Ключі зображень, використаних у цій частині */
  images: string[]
}

// Окремий «паперовий» документ для побудови вихідного DOM — він не прив'язаний
// до сторінки, тож зображення не вантажаться і скрипти не виконуються.
const outDoc = document.implementation.createHTMLDocument('')

function tagOf(n: Element) {
  return n.localName.toLowerCase()
}

class Builder {
  root = outDoc.createElement('div')
  private pending: HTMLElement | null = null
  /** id, що трапились перед наступним абзацом */
  private anchorQueue: string[] = []
  private opts: NormalizeOptions

  constructor(opts: NormalizeOptions) {
    this.opts = opts
  }

  /** Обробка «блочного» вмісту: дочірні вузли стають абзацами. */
  blocks(src: Node, parent: HTMLElement) {
    for (const node of Array.from(src.childNodes)) {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent ?? ''
        if (!this.pending && !text.trim()) continue
        this.inlineNode(node, this.ensurePending())
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as Element
        const tag = tagOf(el)
        if (SKIP_TAGS.has(tag)) continue
        if (INLINE_TAGS.has(tag) && !this.isBlockImage(el)) {
          if (tag === 'br' && !this.pending) continue
          this.inlineNode(el, this.ensurePending())
        } else {
          this.flush(parent)
          this.block(el, parent)
        }
      }
    }
    this.flush(parent)
  }

  private isBlockImage(el: Element) {
    const tag = tagOf(el)
    return (tag === 'svg' || tag === 'image') && !this.pending
  }

  /** «Незакритий» абзац для тексту, що лежить просто в div/section без <p>. */
  private ensurePending(): HTMLElement {
    if (!this.pending) this.pending = outDoc.createElement('p')
    return this.pending
  }

  private flush(parent: HTMLElement) {
    if (!this.pending) return
    const p = this.pending
    this.pending = null
    this.append(p, parent)
  }

  /** Додає абзац, якщо в ньому є текст або зображення. */
  private append(el: HTMLElement, parent: HTMLElement) {
    trimEdges(el)
    const hasContent = (el.textContent ?? '').trim() !== '' || el.querySelector('img') || tagOf(el) === 'hr'
    if (!hasContent) return
    if (this.anchorQueue.length) {
      const prev = el.getAttribute('data-anchor')
      el.setAttribute('data-anchor', [...this.anchorQueue, ...(prev ? [prev] : [])].join(' '))
      this.anchorQueue = []
    }
    parent.appendChild(el)
  }

  private rememberId(el: Element) {
    const id = el.getAttribute('id')
    if (id) this.anchorQueue.push(id)
  }

  private block(el: Element, parent: HTMLElement) {
    const tag = tagOf(el)
    this.rememberId(el)

    if (HEADINGS.has(tag)) {
      const h = outDoc.createElement(tag)
      this.inlineChildren(el, h)
      this.append(h, parent)
      return
    }
    switch (tag) {
      case 'p':
      case 'dt':
      case 'dd':
      case 'figcaption':
      case 'caption': {
        const p = outDoc.createElement('p')
        if (tag === 'figcaption' || tag === 'caption') p.className = 'caption'
        this.inlineChildren(el, p)
        this.append(p, parent)
        return
      }
      case 'blockquote': {
        const bq = outDoc.createElement('blockquote')
        this.blocks(el, bq)
        if (bq.childNodes.length) parent.appendChild(bq)
        return
      }
      case 'ul':
      case 'ol': {
        const list = outDoc.createElement(tag)
        for (const child of Array.from(el.children)) {
          this.rememberId(child)
          const li = outDoc.createElement('li')
          this.inlineChildren(child, li)
          this.append(li, list)
        }
        if (list.childNodes.length) parent.appendChild(list)
        return
      }
      case 'li': {
        const p = outDoc.createElement('p')
        this.inlineChildren(el, p)
        this.append(p, parent)
        return
      }
      case 'pre': {
        const pre = outDoc.createElement('pre')
        pre.textContent = el.textContent ?? ''
        this.append(pre, parent)
        return
      }
      case 'hr': {
        this.append(outDoc.createElement('hr'), parent)
        return
      }
      case 'img':
      case 'image':
      case 'svg': {
        const p = outDoc.createElement('p')
        p.className = 'img'
        this.image(el, p)
        this.append(p, parent)
        return
      }
      case 'table': {
        // Таблиці в художніх книжках рідкісні — показуємо кожен рядок абзацом.
        for (const tr of Array.from(el.querySelectorAll('tr'))) {
          const p = outDoc.createElement('p')
          p.className = 'table-row'
          Array.from(tr.children).forEach((cell, i) => {
            if (i > 0) p.appendChild(outDoc.createTextNode(' · '))
            this.inlineChildren(cell, p)
          })
          this.append(p, parent)
        }
        return
      }
      default:
        // div, section, article, figure, body… — просто заходимо всередину.
        this.blocks(el, parent)
    }
  }

  private inlineChildren(src: Element, target: HTMLElement) {
    for (const node of Array.from(src.childNodes)) this.inlineNode(node, target)
  }

  private inlineNode(node: Node, target: HTMLElement) {
    if (node.nodeType === Node.TEXT_NODE) {
      // Згортаємо пробіли і прибираємо м'які переноси (переноси робить CSS hyphens:auto).
      const text = (node.textContent ?? '').replace(/­/g, '').replace(/[\s ]+/g, (m) => (m.includes(' ') ? ' ' : ' '))
      if (text) target.appendChild(outDoc.createTextNode(text))
      return
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return
    const el = node as Element
    const tag = tagOf(el)
    if (SKIP_TAGS.has(tag)) return

    // Якір усередині абзацу — прив'язуємо до поточного абзацу.
    const id = el.getAttribute('id')
    if (id) {
      const block = target.closest(BLOCK_SELECTOR) ?? target
      const prev = block.getAttribute('data-anchor')
      block.setAttribute('data-anchor', prev ? `${prev} ${id}` : id)
    }

    let wrap: HTMLElement | null = null
    if (tag === 'em' || tag === 'i' || tag === 'cite' || tag === 'dfn' || tag === 'var') wrap = outDoc.createElement('em')
    else if (tag === 'strong' || tag === 'b') wrap = outDoc.createElement('strong')
    else if (tag === 'sup' || tag === 'sub' || tag === 'code') wrap = outDoc.createElement(tag)
    else if (tag === 'br') {
      target.appendChild(outDoc.createElement('br'))
      return
    } else if (tag === 'img' || tag === 'image' || tag === 'svg') {
      this.image(el, target)
      return
    } else if (tag === 'span' || tag === 'font') {
      // Курсив/жирний, задані через style або клас (часто в EPUB).
      const style = (el.getAttribute('style') ?? '').toLowerCase()
      const cls = (el.getAttribute('class') ?? '').toLowerCase()
      if (style.includes('italic') || /\b(italic|ital|emph|em)\b/.test(cls)) wrap = outDoc.createElement('em')
      else if (/font-weight:\s*(bold|[6-9]00)/.test(style) || /\b(bold|strong)\b/.test(cls)) wrap = outDoc.createElement('strong')
    }

    if (wrap) {
      this.inlineChildren(el, wrap)
      if (wrap.childNodes.length) target.appendChild(wrap)
    } else {
      // Невідомий або «обгортковий» тег (a, span, u, вкладений p…) — лише вміст.
      this.inlineChildren(el, target)
    }
  }

  private image(el: Element, target: HTMLElement) {
    const tag = tagOf(el)
    let src: string | null = null
    if (tag === 'img') src = el.getAttribute('src')
    else {
      const imgEl = tag === 'image' ? el : el.querySelector('image')
      src = imgEl?.getAttribute('href') ?? imgEl?.getAttributeNS('http://www.w3.org/1999/xlink', 'href') ?? imgEl?.getAttribute('xlink:href') ?? null
    }
    if (!src || !this.opts.resolveImage) return
    const key = this.opts.resolveImage(src)
    if (!key) return
    const img = outDoc.createElement('img')
    img.setAttribute('data-src', key)
    const alt = el.getAttribute('alt')
    if (alt) img.setAttribute('alt', alt)
    target.appendChild(img)
  }
}

/** Прибирає пробіли на початку й у кінці абзацу. */
function trimEdges(el: HTMLElement) {
  const first = firstText(el)
  if (first) first.textContent = (first.textContent ?? '').replace(/^\s+/, '')
  const last = lastText(el)
  if (last) last.textContent = (last.textContent ?? '').replace(/\s+$/, '')
}
function firstText(n: Node): Text | null {
  for (const c of Array.from(n.childNodes)) {
    if (c.nodeType === Node.TEXT_NODE) return c as Text
    if (c.nodeName.toLowerCase() === 'img' || c.nodeName.toLowerCase() === 'br') return null
    const t = firstText(c)
    if (t) return t
  }
  return null
}
function lastText(n: Node): Text | null {
  const kids = Array.from(n.childNodes)
  for (let i = kids.length - 1; i >= 0; i--) {
    const c = kids[i]
    if (c.nodeType === Node.TEXT_NODE) return c as Text
    if (c.nodeName.toLowerCase() === 'img' || c.nodeName.toLowerCase() === 'br') return null
    const t = lastText(c)
    if (t) return t
  }
  return null
}

/** Ділить корінь на частини за верхньорівневими вузлами, якщо розділ задовгий. */
function splitRoot(root: HTMLElement): HTMLElement[] {
  const total = (root.textContent ?? '').length
  if (total <= MAX_CHAPTER_CHARS) return [root]
  const parts: HTMLElement[] = []
  let cur = outDoc.createElement('div')
  let curChars = 0
  for (const node of Array.from(root.childNodes)) {
    const len = (node.textContent ?? '').length
    // Не розриваємо одразу після заголовка — він має бути разом зі своїм текстом.
    const lastIsHeading = cur.lastElementChild && HEADINGS.has(tagOf(cur.lastElementChild))
    if (curChars >= TARGET_PART_CHARS && curChars + len > TARGET_PART_CHARS && !lastIsHeading) {
      parts.push(cur)
      cur = outDoc.createElement('div')
      curChars = 0
    }
    cur.appendChild(node)
    curChars += len
  }
  if (cur.childNodes.length) parts.push(cur)
  return parts
}

/** Фінальна обробка: нумерація абзаців, збір якорів і зображень. */
function finalize(root: HTMLElement): NormalizedPart {
  const anchors = new Map<string, number>()
  const images: string[] = []
  root.querySelectorAll(BLOCK_SELECTOR).forEach((el, i) => {
    el.setAttribute('data-b', String(i))
    // Абзац, що складається лише із зображення, — окремий клас для центрування.
    if (el.localName === 'p' && el.querySelector('img') && !(el.textContent ?? '').trim()) el.classList.add('img')
    const a = el.getAttribute('data-anchor')
    if (a) {
      for (const id of a.split(' ')) if (!anchors.has(id)) anchors.set(id, i)
      el.removeAttribute('data-anchor')
    }
  })
  root.querySelectorAll('img[data-src]').forEach((img) => images.push(img.getAttribute('data-src')!))
  const heading = root.querySelector('h1,h2,h3,h4,h5,h6')?.textContent?.trim() || undefined
  return { html: root.innerHTML, chars: (root.textContent ?? '').length, heading, anchors, images }
}

/**
 * Головна функція: бере вузол-джерело (наприклад, <body> розділу EPUB)
 * і повертає одну або кілька частин внутрішнього формату.
 */
export function normalizeNode(src: Node, opts: NormalizeOptions = {}): NormalizedPart[] {
  const b = new Builder(opts)
  b.blocks(src, b.root)
  return splitRoot(b.root).map(finalize)
}

/** Те саме для рядка HTML (використовується TXT-імпортом і згодом HTML/DOCX). */
export function normalizeHtml(html: string, opts: NormalizeOptions = {}): NormalizedPart[] {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  return normalizeNode(doc.body, opts)
}

/** Чистий текст з HTML (для визначення мови, описів тощо). */
export function htmlToText(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  return (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim()
}
