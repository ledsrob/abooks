import { useRef } from 'react'
import { BookCover } from '../../components/BookCover'
import { LangBadge, ProgressBar } from '../../components/controls'
import type { Book } from '../../db/types'
import { useLongPress } from '../../lib/hooks'
import { languageLabel } from '../../lib/language'

export const STATUS_LABEL: Record<Book['status'], string> = {
  unread: 'Не почато',
  reading: 'Читаю',
  finished: 'Прочитано',
}

export interface TileHandlers {
  onOpen: (book: Book, coverEl: HTMLElement) => void
  onMenu: (book: Book, coverEl: HTMLElement) => void
}

/** Підпис під обкладинкою: прогрес для «Читаю», статус для інших. */
function TileStatus({ book }: { book: Book }) {
  if (book.status === 'reading')
    return (
      <div className="tile__status">
        <ProgressBar value={book.progress} className="tile__progress" />
        <span>{Math.round(book.progress * 100)}%</span>
      </div>
    )
  return (
    <div className="tile__status">
      <span className={book.status === 'finished' ? 'tile__done' : ''}>{book.status === 'finished' ? 'Прочитано' : 'Нова'}</span>
      <LangBadge label={languageLabel(book.language)} />
    </div>
  )
}

/** Книжка в сітці або каруселі. */
export function BookTile({ book, onOpen, onMenu }: { book: Book } & TileHandlers) {
  const coverRef = useRef<HTMLDivElement>(null)
  const press = useLongPress(
    () => coverRef.current && onMenu(book, coverRef.current),
    () => coverRef.current && onOpen(book, coverRef.current),
  )
  return (
    <div className="tile" {...press}>
      <div className="tile__cover" ref={coverRef} data-book-id={book.id}>
        <BookCover book={book} />
      </div>
      <TileStatus book={book} />
    </div>
  )
}

/** Книжка у вигляді списку. */
export function BookRow({ book, onOpen, onMenu }: { book: Book } & TileHandlers) {
  const coverRef = useRef<HTMLDivElement>(null)
  const press = useLongPress(
    () => coverRef.current && onMenu(book, coverRef.current),
    () => coverRef.current && onOpen(book, coverRef.current),
  )
  return (
    <div className="book-row" {...press}>
      <div className="book-row__cover" ref={coverRef} data-book-id={book.id}>
        <BookCover book={book} />
      </div>
      <div className="book-row__info">
        <div className="book-row__title">{book.title}</div>
        <div className="book-row__author">{book.author}</div>
        <div className="book-row__meta">
          <LangBadge label={languageLabel(book.language)} />
          <span>{book.status === 'reading' ? `${Math.round(book.progress * 100)}%` : STATUS_LABEL[book.status]}</span>
        </div>
        {book.status === 'reading' && <ProgressBar value={book.progress} className="book-row__progress" />}
      </div>
    </div>
  )
}
