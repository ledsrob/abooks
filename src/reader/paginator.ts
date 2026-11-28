/**
 * Розбивка розділу на сторінки.
 *
 * Як це працює: текст розділу кладемо в блок з CSS-колонками, де кожна колонка
 * рівно завширшки зі сторінку. Браузер сам переносить текст з колонки в колонку
 * (з переносами слів, картинками тощо), а ми лише зсуваємо блок вліво на ширину
 * екрана — і бачимо наступну сторінку. Це найшвидший спосіб на iPhone: жодного
 * ручного вимірювання слів.
 *
 * Крок сторінки = ширина екрана (ширина колонки + проміжок = поля зліва і справа).
 */

export interface TextPoint {
  block: number
  offset: number
}

export class Paginator {
  /** Крок однієї сторінки в пікселях (= ширина області читання) */
  step = 1
  pageCount = 1

  constructor(
    private viewport: HTMLElement,
    private content: HTMLElement,
  ) {}

  /** Вставляє HTML розділу. Повертає Promise, що завершується, коли картинки завантажились. */
  async setHtml(html: string, resolveImage: (key: string) => Promise<string | undefined>) {
    this.content.innerHTML = html

    const imgs = Array.from(this.content.querySelectorAll<HTMLImageElement>('img[data-src]'))
    await Promise.all(
      imgs.map(async (img) => {
        const url = await resolveImage(img.dataset.src!)
        if (!url) {
          img.remove()
          return
        }
        img.src = url
        // чекаємо, поки картинка завантажиться (щоб знати її розмір), але не довше 3 с
        await Promise.race([img.decode().catch(() => {}), new Promise((r) => setTimeout(r, 3000))])
      }),
    )
    // Шрифт для читання має завантажитися до вимірювань, інакше сторінки «попливуть»
    await document.fonts?.ready
  }

  /** Перераховує розміри і кількість сторінок (після вставки тексту чи повороту екрана). */
  layout(): number {
    this.step = this.viewport.clientWidth || window.innerWidth
    // Остання сторінка — та, де закінчується останній елемент розділу
    const last = this.content.lastElementChild
    const rects = last?.getClientRects()
    if (!rects?.length) return (this.pageCount = 1)
    const x = this.relX(rects[rects.length - 1].left)
    this.pageCount = Math.max(1, Math.floor((x + 2) / this.step) + 1)
    return this.pageCount
  }

  /** X-координата відносно початку розділу (з урахуванням поточного зсуву). */
  private relX(clientX: number) {
    return clientX - this.content.getBoundingClientRect().left
  }

  private pageOfX(clientX: number) {
    return Math.min(this.pageCount - 1, Math.max(0, Math.floor((this.relX(clientX) + 2) / this.step)))
  }

  private blocks(): HTMLElement[] {
    return Array.from(this.content.querySelectorAll<HTMLElement>('[data-b]'))
  }

  /** На якій сторінці знаходиться символ offset абзацу block. */
  pageOf(point: TextPoint): number {
    const el = this.content.querySelector<HTMLElement>(`[data-b="${point.block}"]`)
    if (!el) return 0
    if (point.offset > 0) {
      const r = charRect(el, point.offset)
      if (r) return this.pageOfX(r.left)
    }
    const rects = el.getClientRects()
    return rects.length ? this.pageOfX(rects[0].left) : 0
  }

  /** Перший символ, видимий на сторінці page, — це і є «позиція читання». */
  pointAt(page: number): TextPoint {
    const blocks = this.blocks()
    if (!blocks.length) return { block: 0, offset: 0 }
    const lastPage = (el: HTMLElement) => {
      const rects = el.getClientRects()
      return rects.length ? this.pageOfX(rects[rects.length - 1].left) : 0
    }
    // Двійковий пошук: перший абзац, який закінчується на цій сторінці або пізніше
    let lo = 0
    let hi = blocks.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (lastPage(blocks[mid]) >= page) hi = mid
      else lo = mid + 1
    }
    const el = blocks[lo]
    const block = Number(el.dataset.b)
    const firstRect = el.getClientRects()[0]
    if (!firstRect || this.pageOfX(firstRect.left) >= page) return { block, offset: 0 }

    // Абзац почався на попередній сторінці — шукаємо перший символ на цій
    const len = textLength(el)
    let a = 0
    let b = len
    while (a < b) {
      const mid = (a + b) >> 1
      const r = charRect(el, mid)
      if (r && this.pageOfX(r.left) >= page) b = mid
      else a = mid + 1
    }
    return { block, offset: Math.min(a, len) }
  }
}

/** Довжина тексту елемента (сума текстових вузлів). */
function textLength(el: HTMLElement) {
  return (el.textContent ?? '').length
}

/** Прямокутник символу з номером offset усередині елемента. */
function charRect(el: HTMLElement, offset: number): DOMRect | null {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  let remaining = offset
  let node = walker.nextNode() as Text | null
  while (node) {
    const len = node.data.length
    if (remaining < len) {
      const range = document.createRange()
      range.setStart(node, remaining)
      range.setEnd(node, remaining + 1)
      const rects = range.getClientRects()
      return rects[0] ?? range.getBoundingClientRect()
    }
    remaining -= len
    node = walker.nextNode() as Text | null
  }
  return null
}
