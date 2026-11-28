import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowUpDown, BookOpen, BookPlus, Check, FileUp, LayoutGrid, Library as LibraryIcon, List, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { BookCover } from '../../components/BookCover'
import { BottomSheet } from '../../components/BottomSheet'
import { ContextMenu, type MenuAction } from '../../components/ContextMenu'
import { PillButton, ProgressBar } from '../../components/controls'
import { Screen } from '../../components/Screen'
import { useToast } from '../../components/Toast'
import { db } from '../../db/db'
import type { Book, BookStatus } from '../../db/types'
import { ImportError, importFile } from '../../import'
import { languageName } from '../../lib/language'
import { normalizeForSearch } from '../../lib/text'
import { DeleteBookSheet, EditBookSheet } from './BookSheets'
import { BookRow, BookTile, STATUS_LABEL, type TileHandlers } from './BookTile'
import './Library.css'

type SortKey = 'recent' | 'title' | 'author' | 'added'
const SORT_LABELS: Record<SortKey, string> = {
  recent: 'Нещодавно відкриті',
  title: 'Назва',
  author: 'Автор',
  added: 'Дата додавання',
}

/** Маленькі налаштування вигляду зберігаємо в localStorage — вони не важливі для резервної копії. */
function usePref<T extends string>(key: string, initial: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => (localStorage.getItem(key) as T) || initial)
  return [
    v,
    (nv: T) => {
      localStorage.setItem(key, nv)
      setV(nv)
    },
  ]
}

function sortBooks(books: Book[], key: SortKey): Book[] {
  const collator = new Intl.Collator('uk', { sensitivity: 'base' })
  const copy = [...books]
  switch (key) {
    case 'title':
      return copy.sort((a, b) => collator.compare(a.title, b.title))
    case 'author':
      return copy.sort((a, b) => collator.compare(a.author, b.author) || collator.compare(a.title, b.title))
    case 'added':
      return copy.sort((a, b) => b.addedAt - a.addedAt)
    default:
      return copy.sort((a, b) => (b.lastOpenedAt ?? b.addedAt) - (a.lastOpenedAt ?? a.addedAt))
  }
}

export function LibraryScreen({ hidden, onOpenBook }: { hidden: boolean; onOpenBook: (book: Book, coverEl: HTMLElement) => void }) {
  const books = useLiveQuery(() => db.books.toArray(), [])
  const toast = useToast()
  const fileInput = useRef<HTMLInputElement>(null)

  const [view, setView] = usePref<'grid' | 'list'>('abooks.library.view', 'grid')
  const [sort, setSort] = usePref<SortKey>('abooks.library.sort', 'recent')
  const [lang, setLang] = useState<string>('all')
  const [query, setQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)

  const [addOpen, setAddOpen] = useState(false)
  const [sortOpen, setSortOpen] = useState(false)
  const [importing, setImporting] = useState(false)
  const [menu, setMenu] = useState<{ book: Book; el: HTMLElement } | null>(null)
  const [editBook, setEditBook] = useState<Book | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Book | null>(null)

  const all = books ?? []
  const reading = useMemo(
    () => all.filter((b) => b.status === 'reading').sort((a, b) => (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0)),
    [all],
  )
  const current = reading[0]
  const recentlyAdded = useMemo(() => [...all].sort((a, b) => b.addedAt - a.addedAt).slice(0, 12), [all])
  const finished = useMemo(() => all.filter((b) => b.status === 'finished').sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0)), [all])
  const languages = useMemo(() => [...new Set(all.map((b) => b.language))].sort(), [all])

  const filtered = useMemo(() => {
    const q = normalizeForSearch(query.trim())
    return sortBooks(
      all.filter((b) => (lang === 'all' || b.language === lang) && (!q || normalizeForSearch(`${b.title} ${b.author}`).includes(q))),
      sort,
    )
  }, [all, lang, query, sort])

  const handlers: TileHandlers = {
    onOpen: onOpenBook,
    onMenu: (book, el) => setMenu({ book, el }),
  }

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return
    setAddOpen(false)
    setImporting(true)
    let ok = 0
    const errors: string[] = []
    for (const file of Array.from(files)) {
      try {
        await importFile(file)
        ok++
      } catch (e) {
        console.error(e)
        errors.push(e instanceof ImportError ? `«${file.name}»: ${e.message}` : `Не вдалося імпортувати «${file.name}».`)
      }
    }
    setImporting(false)
    // Одне підсумкове повідомлення: скільки додано і що не вдалося
    const added = ok === 0 ? '' : ok === 1 ? 'Книжку додано до бібліотеки.' : `Додано книжок: ${ok}.`
    const msg = [added, ...errors].filter(Boolean).join(' ')
    if (msg) toast(msg)
    if (fileInput.current) fileInput.current.value = ''
  }

  const setStatus = (book: Book, status: BookStatus) =>
    db.books.update(book.id, {
      status,
      finishedAt: status === 'finished' ? Date.now() : undefined,
      progress: status === 'finished' ? 1 : status === 'unread' ? 0 : book.progress,
    })

  const menuActions = (book: Book, el: HTMLElement): MenuAction[][] => [
    (['unread', 'reading', 'finished'] as BookStatus[]).map((s) => ({
      label: STATUS_LABEL[s],
      checked: book.status === s,
      onSelect: () => setStatus(book, s),
    })),
    [
      { label: 'Читати', icon: <BookOpen size={18} />, onSelect: () => onOpenBook(book, el) },
      { label: 'Редагувати', icon: <Pencil size={18} />, onSelect: () => setEditBook(book) },
    ],
    [{ label: 'Видалити', icon: <Trash2 size={18} />, danger: true, onSelect: () => setDeleteTarget(book) }],
  ]

  const actions = (
    <>
      <button className="bar-button" aria-label="Пошук" onClick={() => setSearchOpen((v) => !v)}>
        <Search size={22} />
      </button>
      <button className="bar-button" aria-label="Додати книжку" onClick={() => setAddOpen(true)}>
        <Plus size={26} />
      </button>
    </>
  )

  return (
    <Screen title="Бібліотека" actions={actions} hidden={hidden}>
      {searchOpen && (
        <div className="search-field library-search">
          <Search size={17} />
          <input autoFocus placeholder="Назва або автор" value={query} onChange={(e) => setQuery(e.target.value)} enterKeyHint="search" />
          {query && (
            <button aria-label="Очистити" onClick={() => setQuery('')}>
              <X size={17} />
            </button>
          )}
        </div>
      )}

      {books && all.length === 0 && (
        <div className="library-empty">
          <BookPlus size={56} strokeWidth={1.2} />
          <h2>Тут буде ваша бібліотека</h2>
          <p>Додайте книжку з Каталогу ABooks або власний файл EPUB чи TXT.</p>
          <PillButton onClick={() => setAddOpen(true)}>Додати книжку</PillButton>
        </div>
      )}

      {current && !query && (
        <section className="now-reading" onClick={() => {
          const el = document.querySelector<HTMLElement>(`.now-reading [data-book-id="${current.id}"]`)
          if (el) onOpenBook(current, el)
        }}>
          <div className="now-reading__cover" data-book-id={current.id}>
            <BookCover book={current} large />
          </div>
          <div className="now-reading__info">
            <div className="now-reading__caption">Читаю зараз</div>
            <div className="now-reading__title">{current.title}</div>
            <div className="now-reading__author">{current.author}</div>
            <div className="now-reading__progress">
              <ProgressBar value={current.progress} />
              <span>{Math.round(current.progress * 100)}%</span>
            </div>
            <PillButton>Продовжити</PillButton>
          </div>
        </section>
      )}

      {all.length > 0 && !query && (
        <>
          <Carousel title="Нещодавно додані" books={recentlyAdded} handlers={handlers} />
          {finished.length > 0 && <Carousel title="Прочитані" books={finished} handlers={handlers} />}
        </>
      )}

      {all.length > 0 && (
        <>
          <div className="section-title">
            <span>Усі книжки</span>
            <small>{filtered.length}</small>
          </div>
          <div className="library-toolbar">
            <button className="library-toolbar__sort" onClick={() => setSortOpen(true)}>
              <ArrowUpDown size={15} /> {SORT_LABELS[sort]}
            </button>
            <div className="library-toolbar__view">
              <button aria-label="Сітка" className={view === 'grid' ? 'is-active' : ''} onClick={() => setView('grid')}>
                <LayoutGrid size={18} />
              </button>
              <button aria-label="Список" className={view === 'list' ? 'is-active' : ''} onClick={() => setView('list')}>
                <List size={18} />
              </button>
            </div>
          </div>
          {languages.length > 1 && (
            <div className="chip-row library-langs">
              <button className={'chip' + (lang === 'all' ? ' is-active' : '')} onClick={() => setLang('all')}>
                Усі мови
              </button>
              {languages.map((l) => (
                <button key={l} className={'chip' + (lang === l ? ' is-active' : '')} onClick={() => setLang(l)}>
                  {languageName(l)}
                </button>
              ))}
            </div>
          )}
          {filtered.length === 0 && <p className="library-nothing">Нічого не знайдено</p>}
          {view === 'grid' ? (
            <div className="book-grid">
              {filtered.map((b) => (
                <BookTile key={b.id} book={b} {...handlers} />
              ))}
            </div>
          ) : (
            <div className="book-list">
              {filtered.map((b) => (
                <BookRow key={b.id} book={b} {...handlers} />
              ))}
            </div>
          )}
        </>
      )}

      {/* Без accept: на iPhone так у «Файлах» можна вибрати будь-який файл
          (з accept=".fb2" iOS часто робить такі файли сірими й недоступними). */}
      <input ref={fileInput} type="file" multiple hidden onChange={(e) => onFiles(e.target.files)} />

      <BottomSheet open={addOpen} onClose={() => setAddOpen(false)} title="Додати книжку">
        <div className="list-group">
          <button className="list-row" disabled onClick={() => {}}>
            <span className="list-row__icon">
              <LibraryIcon size={22} />
            </span>
            <span className="list-row__label">
              Каталог ABooks
              <small>З’явиться на етапі 3</small>
            </span>
          </button>
          <button className="list-row" onClick={() => fileInput.current?.click()}>
            <span className="list-row__icon">
              <FileUp size={22} />
            </span>
            <span className="list-row__label">
              Свій файл
              <small>EPUB або TXT — з «Файлів» iPhone чи завантажень</small>
            </span>
          </button>
        </div>
      </BottomSheet>

      <BottomSheet open={sortOpen} onClose={() => setSortOpen(false)} title="Сортування">
        <div className="list-group">
          {(Object.keys(SORT_LABELS) as SortKey[]).map((k) => (
            <button
              key={k}
              className="list-row"
              onClick={() => {
                setSort(k)
                setSortOpen(false)
              }}
            >
              <span className="list-row__label">{SORT_LABELS[k]}</span>
              {sort === k && <Check size={20} color="var(--accent)" />}
            </button>
          ))}
        </div>
      </BottomSheet>

      {menu && (
        <ContextMenu
          anchor={menu.el.getBoundingClientRect()}
          preview={<BookCover book={menu.book} large />}
          actions={menuActions(menu.book, menu.el)}
          onClose={() => setMenu(null)}
        />
      )}
      <EditBookSheet book={editBook} onClose={() => setEditBook(null)} />
      <DeleteBookSheet book={deleteTarget} onClose={() => setDeleteTarget(null)} />

      {importing && <div className="toast">Додаю книжку…</div>}
    </Screen>
  )
}

/** Горизонтальна карусель обкладинок, що гортається пальцем. */
function Carousel({ title, books, handlers }: { title: string; books: Book[]; handlers: TileHandlers }) {
  return (
    <section>
      <div className="section-title">
        <span>{title}</span>
      </div>
      <div className="carousel">
        {books.map((b) => (
          <div className="carousel__item" key={b.id}>
            <BookTile book={b} {...handlers} />
            <div className="carousel__title">{b.title}</div>
            <div className="carousel__author">{b.author}</div>
          </div>
        ))}
      </div>
    </section>
  )
}
