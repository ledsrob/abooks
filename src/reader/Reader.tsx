import '@fontsource/literata/400.css'
import '@fontsource/literata/400-italic.css'
import '@fontsource/literata/600.css'
import { List, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { BookCover } from '../components/BookCover'
import { BottomSheet } from '../components/BottomSheet'
import { PillButton } from '../components/controls'
import { db } from '../db/db'
import type { Book, BookContent } from '../db/types'
import { useTheme } from '../theme/theme'
import { fadeOut, flyClose, flyOpen } from './coverFlight'
import { Paginator, type TextPoint } from './paginator'
import './Reader.css'

/**
 * Проста читалка (етап 1):
 *  - сторінки через CSS-колонки, гортання тапом по краю або свайпом (ковзання);
 *  - точна позиція читання (розділ → абзац → символ), зберігається автоматично;
 *  - тап по центру показує/ховає панелі; зміст; повзунок по книжці;
 *  - анімація: обкладинка летить з бібліотеки на весь екран і назад.
 * На етапі 2 тут з'являться загин сторінки, «Аа», теми читання, виділення й нотатки.
 */

interface Props {
  bookId: string
  /** Картка книжки з бібліотеки — щоб анімація обкладинки почалась миттєво */
  initialBook?: Book
  /** Обкладинка в бібліотеці, з якої відкрили книжку (для анімації) */
  origin: HTMLElement | null
  onClose: () => void
}

/** Куди перейти після завантаження розділу */
type Target = TextPoint | 'start' | 'end' | { fraction: number }

export function Reader({ bookId, initialBook, origin, onClose }: Props) {
  const { theme } = useTheme()
  const [book, setBook] = useState<Book | undefined>(initialBook)
  const [content, setContent] = useState<BookContent>()
  const [chapter, setChapter] = useState(0)
  const [page, setPage] = useState(0)
  const [pageCount, setPageCount] = useState(1)
  /** Розділ завантажено й розбито на сторінки */
  const [ready, setReady] = useState(false)
  /** Текст показано (після того, як обкладинка долетіла і розділ готовий) */
  const [revealed, setRevealed] = useState(false)
  const [chrome, setChrome] = useState(false)
  const [tocOpen, setTocOpen] = useState(false)
  const [finishOpen, setFinishOpen] = useState(false)
  const [sliderValue, setSliderValue] = useState<number | null>(null)
  const [flying, setFlying] = useState<'open' | 'close' | null>(origin && initialBook ? 'open' : null)

  const rootRef = useRef<HTMLDivElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const flyRef = useRef<HTMLDivElement>(null)
  const paginator = useRef<Paginator | null>(null)
  const arrived = useRef<Promise<void>>(Promise.resolve())
  const closeTarget = useRef<HTMLElement | null>(null)

  // Поточні значення в ref — для обробників жестів, щоб не залежати від перерендеру
  const state = useRef({ chapter: 0, page: 0, pageCount: 1, busy: false })
  const pointRef = useRef<TextPoint>({ block: 0, offset: 0 })
  const imageUrls = useRef(new Map<string, string>())
  const charsPerPage = useRef(1300)
  const saveTimer = useRef<number | undefined>(undefined)

  const chapterStartChars = useMemo(() => {
    const arr: number[] = []
    let sum = 0
    for (const ch of content?.chapters ?? []) {
      arr.push(sum)
      sum += ch.chars
    }
    return arr
  }, [content])
  const totalChars = book?.totalChars || 1

  const resolveImage = useCallback(
    async (key: string) => {
      const cached = imageUrls.current.get(key)
      if (cached) return cached
      const img = await db.images.get(`${bookId}/${key}`)
      if (!img) return undefined
      const url = URL.createObjectURL(img.blob)
      imageUrls.current.set(key, url)
      return url
    },
    [bookId],
  )

  /** Ставить зсув блоку з текстом напряму в DOM (без перерендеру React — так плавніше). */
  const applyTransform = (p: number, animate: boolean, dx = 0) => {
    const el = contentRef.current
    const pg = paginator.current
    if (!el || !pg) return
    el.style.transition = animate ? 'transform 0.34s cubic-bezier(0.2, 0.8, 0.2, 1)' : 'none'
    el.style.transform = `translate3d(${-p * pg.step + dx}px, 0, 0)`
  }

  // ——— Збереження позиції ———
  const save = useCallback(async () => {
    const pg = paginator.current
    if (!pg || !content) return
    const { chapter: ch, page: p, pageCount: n } = state.current
    const point = pg.pointAt(p)
    pointRef.current = point
    const chChars = content.chapters[ch]?.chars ?? 0
    const progress = Math.min(1, (chapterStartChars[ch] + chChars * ((p + 1) / n)) / totalChars)
    await db.positions.put({ bookId, chapter: ch, block: point.block, offset: point.offset, progress, updatedAt: Date.now() })
    await db.books.update(bookId, { progress, lastOpenedAt: Date.now() })
  }, [bookId, content, chapterStartChars, totalChars])

  const saveRef = useRef(save)
  saveRef.current = save
  const scheduleSave = () => {
    window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => saveRef.current(), 400)
  }

  /** Показати розділ index і перейти до потрібного місця. */
  const showChapter = async (c: BookContent, index: number, target: Target) => {
    const el = contentRef.current
    const vp = viewportRef.current
    if (!el || !vp) return
    state.current.busy = true
    if (!paginator.current) paginator.current = new Paginator(vp, el)
    const pg = paginator.current
    el.style.opacity = '0'
    applyTransform(0, false)
    try {
      await pg.setHtml(c.chapters[index].html, resolveImage)
    } finally {
      state.current.busy = false
    }
    const count = pg.layout()

    let p = 0
    if (target === 'end') p = count - 1
    else if (target === 'start') p = 0
    else if ('fraction' in target) p = Math.round(target.fraction * (count - 1))
    else p = pg.pageOf(target)

    if (count > 2) charsPerPage.current = Math.max(300, c.chapters[index].chars / count)
    state.current = { chapter: index, page: p, pageCount: count, busy: false }
    setChapter(index)
    setPage(p)
    setPageCount(count)
    applyTransform(p, false)
    el.style.opacity = '1'
    pointRef.current = typeof target === 'object' && 'block' in target ? target : pg.pointAt(p)
    scheduleSave()
  }

  // ——— Завантаження книжки ———
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const [b, c, pos] = await Promise.all([db.books.get(bookId), db.contents.get(bookId), db.positions.get(bookId)])
      if (cancelled || !b || !c) return
      setBook(b)
      setContent(c)
      await db.books.update(bookId, { lastOpenedAt: Date.now(), status: b.status === 'unread' ? 'reading' : b.status })
      const start = pos && pos.chapter < c.chapters.length ? pos : null
      await showChapter(c, start?.chapter ?? 0, start ? { block: start.block, offset: start.offset } : 'start')
      if (!cancelled) setReady(true)
    })()
    return () => {
      cancelled = true
    }
    // showChapter навмисно не в залежностях: завантажуємо книжку один раз
  }, [bookId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Звільняємо адреси картинок при закритті
  useEffect(() => {
    const urls = imageUrls.current
    return () => urls.forEach((u) => URL.revokeObjectURL(u))
  }, [])

  // Зберігаємо, коли застосунок згортають (на iPhone це може бути останній шанс)
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') saveRef.current()
    }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', onHide)
    }
  }, [])

  // ——— Поворот екрана / зміна розміру: перераховуємо сторінки, лишаючись на тому ж реченні ———
  useEffect(() => {
    let t: number | undefined
    const onResize = () => {
      window.clearTimeout(t)
      t = window.setTimeout(() => {
        const pg = paginator.current
        if (!pg || state.current.busy) return
        applyTransform(0, false)
        const count = pg.layout()
        const p = pg.pageOf(pointRef.current)
        const chChars = contentRef.current?.textContent?.length ?? 0
        if (count > 2 && chChars) charsPerPage.current = Math.max(300, chChars / count)
        state.current.page = p
        state.current.pageCount = count
        setPage(p)
        setPageCount(count)
        applyTransform(p, false)
      }, 150)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  // ——— Гортання ———
  const goTo = (p: number) => {
    state.current.page = p
    setPage(p)
    applyTransform(p, true)
    scheduleSave()
  }

  const next = () => {
    const s = state.current
    if (s.busy || !content) return
    if (s.page < s.pageCount - 1) goTo(s.page + 1)
    else if (s.chapter < content.chapters.length - 1) showChapter(content, s.chapter + 1, 'start')
    else {
      // кінець книжки — пропонуємо позначити прочитаною
      applyTransform(s.page, true)
      if (book?.status !== 'finished') setFinishOpen(true)
    }
  }

  const prev = () => {
    const s = state.current
    if (s.busy || !content) return
    if (s.page > 0) goTo(s.page - 1)
    else if (s.chapter > 0) showChapter(content, s.chapter - 1, 'end')
    else applyTransform(0, true)
  }

  // Жести: тап по краях / центру, свайп зі «ковзанням» сторінки за пальцем
  const gesture = useRef<{ x: number; y: number; t: number; dragging: boolean; id: number } | null>(null)
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    gesture.current = { x: e.clientX, y: e.clientY, t: performance.now(), dragging: false, id: e.pointerId }
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const g = gesture.current
    if (!g || g.id !== e.pointerId) return
    const dx = e.clientX - g.x
    const dy = e.clientY - g.y
    if (!g.dragging && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
      g.dragging = true
      ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    }
    if (g.dragging) {
      const s = state.current
      // на першій/останній сторінці книжки тягнеться «туго»
      const atStart = s.page === 0 && s.chapter === 0 && dx > 0
      const atEnd = !!content && s.page === s.pageCount - 1 && s.chapter === content.chapters.length - 1 && dx < 0
      applyTransform(s.page, false, atStart || atEnd ? dx / 3 : dx)
    }
  }
  const onPointerUp = (e: React.PointerEvent) => {
    const g = gesture.current
    gesture.current = null
    if (!g) return
    const dx = e.clientX - g.x
    const dt = performance.now() - g.t
    if (g.dragging) {
      const fast = Math.abs(dx) / dt > 0.35
      const far = Math.abs(dx) > (paginator.current?.step ?? 300) * 0.25
      if (fast || far) {
        if (dx < 0) next()
        else prev()
      } else applyTransform(state.current.page, true)
      return
    }
    // Тап: коли панелі показані — будь-який тап їх ховає
    if (chrome) {
      setChrome(false)
      return
    }
    const w = window.innerWidth
    if (e.clientX < w * 0.3) prev()
    else if (e.clientX > w * 0.7) next()
    else setChrome(true)
  }

  // ——— Відкриття / закриття з анімацією обкладинки ———
  // useLayoutEffect — щоб обкладинка стала на місце ще до першого малювання
  useLayoutEffect(() => {
    const fly = flyRef.current
    if (!fly) return
    if (flying === 'open' && origin) {
      arrived.current = flyOpen(fly, origin.getBoundingClientRect())
    } else if (flying === 'close' && closeTarget.current) {
      const anim = flyClose(fly, closeTarget.current.getBoundingClientRect())
      setRevealed(false) // текст і фон зникають, поки обкладинка зменшується
      anim.then(onClose)
    }
  }, [flying]) // eslint-disable-line react-hooks/exhaustive-deps

  // Коли обкладинка долетіла і розділ готовий — показуємо текст під нею і ховаємо обкладинку
  useEffect(() => {
    if (!ready) return
    if (flying !== 'open') {
      setRevealed(true)
      return
    }
    let alive = true
    arrived.current.then(async () => {
      if (!alive) return
      setRevealed(true)
      if (flyRef.current) await fadeOut(flyRef.current, 260)
      if (alive) setFlying(null)
    })
    return () => {
      alive = false
    }
  }, [ready]) // eslint-disable-line react-hooks/exhaustive-deps

  const close = async () => {
    window.clearTimeout(saveTimer.current)
    await save()
    setChrome(false)
    // Шукаємо обкладинку цієї книжки в бібліотеці (вона могла переміститися при сортуванні)
    const visible = (el: HTMLElement | null) => !!el && el.isConnected && el.getBoundingClientRect().width > 0
    const target = visible(origin)
      ? origin
      : (Array.from(document.querySelectorAll<HTMLElement>(`[data-book-id="${bookId}"]`)).find(visible) ?? null)
    if (!target || !book) {
      if (rootRef.current) await fadeOut(rootRef.current, 200)
      onClose()
      return
    }
    closeTarget.current = target
    setFlying('close')
  }

  // Клавіатура (зручно для перевірки на комп'ютері)
  const keys = useRef({ next, prev, close })
  keys.current = { next, prev, close }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ') keys.current.next()
      if (e.key === 'ArrowLeft') keys.current.prev()
      if (e.key === 'Escape') keys.current.close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // ——— Похідні значення для інтерфейсу ———
  const chapterTitle = useMemo(() => {
    if (!content) return ''
    const items = content.toc.filter((t) => t.chapter <= chapter)
    return items.length ? items[items.length - 1].title : (book?.title ?? '')
  }, [content, chapter, book])

  const chChars = content?.chapters[chapter]?.chars ?? 0
  const chStart = chapterStartChars[chapter] ?? 0
  const n = Math.max(pageCount, 1)
  const progress = Math.min(1, (chStart + chChars * ((page + 1) / n)) / totalChars)
  // «Сторінки книжки» — оцінка за кількістю символів на сторінці поточного розділу
  const totalPages = Math.max(1, Math.ceil(totalChars / charsPerPage.current))
  const globalPage = Math.min(totalPages, Math.floor((chStart + chChars * (page / n)) / charsPerPage.current) + 1)
  const leftInChapter = pageCount - page - 1

  const commitSlider = (v: number) => {
    setSliderValue(null)
    if (!content) return
    // знаходимо розділ, у якому лежить ця частка книжки
    const targetChars = v * totalChars
    let ch = 0
    while (ch < chapterStartChars.length - 1 && chapterStartChars[ch + 1] <= targetChars) ch++
    const frac = Math.min(1, Math.max(0, (targetChars - chapterStartChars[ch]) / (content.chapters[ch].chars || 1)))
    showChapter(content, ch, { fraction: frac })
  }

  const markFinished = async () => {
    await db.books.update(bookId, { status: 'finished', finishedAt: Date.now(), progress: 1 })
    setBook((b) => (b ? { ...b, status: 'finished' } : b))
    setFinishOpen(false)
  }

  const shownProgress = sliderValue ?? progress

  return (
    <div className={`reader reader--${theme}` + (revealed ? ' is-revealed' : '')} ref={rootRef}>
      <div className="reader__page">
        <div className="reader__running-head">{chapterTitle}</div>

        <div
          className="reader__viewport"
          ref={viewportRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            gesture.current = null
            applyTransform(state.current.page, true)
          }}
        >
          <div className="reader__content" ref={contentRef} lang={book?.language} />
        </div>

        <div className="reader__footer">
          <span>
            {globalPage} з {totalPages}
          </span>
          <span>{leftInChapter > 0 ? `${leftInChapter} стор. до кінця розділу` : 'Остання сторінка розділу'}</span>
        </div>
      </div>

      {/* Панелі, що з'являються по тапу в центрі */}
      <div className={'reader__chrome' + (chrome ? ' is-visible' : '')}>
        <div className="reader__topbar">
          <button className="reader__btn" onClick={close} aria-label="Закрити">
            <X size={22} />
          </button>
          <div className="reader__topbar-title">{book?.title}</div>
          <button className="reader__btn" onClick={() => setTocOpen(true)} aria-label="Зміст">
            <List size={22} />
          </button>
        </div>
        <div className="reader__bottombar">
          <input
            type="range"
            min={0}
            max={1}
            step={0.001}
            value={shownProgress}
            onChange={(e) => setSliderValue(Number(e.target.value))}
            onPointerUp={(e) => commitSlider(Number((e.target as HTMLInputElement).value))}
            onTouchEnd={(e) => commitSlider(Number((e.target as HTMLInputElement).value))}
            onKeyUp={(e) => commitSlider(Number((e.target as HTMLInputElement).value))}
            aria-label="Позиція в книжці"
          />
          <div className="reader__bottombar-info">
            {sliderValue !== null ? `≈ стор. ${Math.max(1, Math.round(sliderValue * totalPages))}` : `Стор. ${globalPage} з ${totalPages}`} ·{' '}
            {Math.round(shownProgress * 100)}%
          </div>
        </div>
      </div>

      <BottomSheet open={tocOpen} onClose={() => setTocOpen(false)} title="Зміст">
        {content && content.toc.length > 0 ? (
          <div className="list-group">
            {content.toc.map((t, i) => (
              <button
                key={i}
                className={'list-row toc-row' + (t.chapter === chapter ? ' is-current' : '')}
                style={{ paddingLeft: 16 + t.level * 16 }}
                onClick={() => {
                  setTocOpen(false)
                  setChrome(false)
                  showChapter(content, t.chapter, t.block ? { block: t.block, offset: 0 } : 'start')
                }}
              >
                <span className="list-row__label">{t.title}</span>
              </button>
            ))}
          </div>
        ) : (
          <p className="group-footer" style={{ textAlign: 'center' }}>
            У цій книжці немає змісту.
          </p>
        )}
      </BottomSheet>

      <BottomSheet open={finishOpen} onClose={() => setFinishOpen(false)}>
        <div className="finish">
          {book && (
            <div className="finish__cover">
              <BookCover book={book} large />
            </div>
          )}
          <h2>Ви дочитали книжку!</h2>
          <p>Позначити «{book?.title}» як прочитану? Вона з’явиться серед трофеїв у профілі.</p>
          <PillButton onClick={markFinished}>Позначити прочитаною</PillButton>
        </div>
      </BottomSheet>

      {flying && book && (
        <div className="reader__fly" ref={flyRef}>
          <BookCover book={book} large />
        </div>
      )}
    </div>
  )
}
