import type { Book } from '../db/types'
import { useObjectUrl } from '../lib/hooks'
import { hashString } from '../lib/text'
import './BookCover.css'

/** Палітра для згенерованих обкладинок: спокійні «книжкові» кольори. */
const PALETTE: [string, string][] = [
  ['#2f4858', '#33658a'],
  ['#5b3a29', '#8c5e3c'],
  ['#3d405b', '#5a5f8a'],
  ['#264d3b', '#3f7a5c'],
  ['#6b2737', '#9b3d52'],
  ['#4a4e69', '#7a6f9b'],
  ['#1d3557', '#457b9d'],
  ['#7f5539', '#b08968'],
  ['#3a3a3a', '#666666'],
  ['#5f0f40', '#9a031e'],
]

/**
 * Обкладинка книжки (≈2:3, заокруглені кути, тінь як у книжки на полиці).
 * Якщо в книжці немає картинки — малюємо просту гарну обкладинку з назвою й автором.
 */
export function BookCover({
  book,
  className = '',
  large = false,
}: {
  book: Pick<Book, 'title' | 'author' | 'cover'>
  className?: string
  large?: boolean
}) {
  const url = useObjectUrl(book.cover)
  const cls = `cover ${large ? 'cover--large' : ''} ${className}`

  if (url) {
    return (
      <div className={cls}>
        <img src={url} alt="" draggable={false} />
      </div>
    )
  }

  const [c1, c2] = PALETTE[hashString(book.title + book.author) % PALETTE.length]
  return (
    <div className={cls + ' cover--generated'} style={{ background: `linear-gradient(160deg, ${c2}, ${c1})` }}>
      <div className="cover__gen">
        <div className="cover__gen-title">{book.title}</div>
        <div className="cover__gen-rule" />
        <div className="cover__gen-author">{book.author}</div>
      </div>
    </div>
  )
}
