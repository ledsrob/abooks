import { useEffect, useState } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { PillButton } from '../../components/controls'
import { db, deleteBook } from '../../db/db'
import type { Book } from '../../db/types'
import { LANGUAGE_NAMES } from '../../lib/language'

/** Аркуш редагування: назва, автор, мова. */
export function EditBookSheet({ book, onClose }: { book: Book | null; onClose: () => void }) {
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [language, setLanguage] = useState('uk')

  useEffect(() => {
    if (book) {
      setTitle(book.title)
      setAuthor(book.author)
      setLanguage(book.language)
    }
  }, [book])

  const save = async () => {
    if (!book) return
    await db.books.update(book.id, {
      title: title.trim() || book.title,
      author: author.trim() || book.author,
      language,
    })
    onClose()
  }

  // Якщо мови книжки немає в списку — все одно показуємо її як варіант
  const languages = { ...LANGUAGE_NAMES, ...(book && !LANGUAGE_NAMES[book.language] ? { [book.language]: book.language.toUpperCase() } : {}) }

  return (
    <BottomSheet open={!!book} onClose={onClose} title="Редагувати">
      <div className="list-group">
        <label className="list-row">
          <span className="list-row__label">Назва</span>
          <input className="text-input" value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="list-row">
          <span className="list-row__label">Автор</span>
          <input className="text-input" value={author} onChange={(e) => setAuthor(e.target.value)} />
        </label>
        <label className="list-row">
          <span className="list-row__label">Мова</span>
          <select className="text-input" value={language} onChange={(e) => setLanguage(e.target.value)}>
            {Object.entries(languages).map(([code, name]) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="group-footer">Мову використовує читалка для правильних переносів слів і пошуку.</p>
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: 20 }}>
        <PillButton onClick={save}>Зберегти</PillButton>
      </div>
    </BottomSheet>
  )
}

/** Підтвердження видалення. */
export function DeleteBookSheet({ book, onClose }: { book: Book | null; onClose: () => void }) {
  return (
    <BottomSheet open={!!book} onClose={onClose}>
      <p style={{ textAlign: 'center', margin: '4px 8px 18px', color: 'var(--text-2)', fontSize: 15 }}>
        Видалити «{book?.title}» з бібліотеки? Прогрес читання цієї книжки теж буде видалено.
      </p>
      <div className="list-group">
        <button
          className="list-row list-row--danger"
          style={{ justifyContent: 'center' }}
          onClick={async () => {
            if (book) await deleteBook(book.id)
            onClose()
          }}
        >
          Видалити книжку
        </button>
      </div>
      <div className="list-group" style={{ marginTop: 8 }}>
        <button className="list-row" style={{ justifyContent: 'center', fontWeight: 600, color: 'var(--accent)' }} onClick={onClose}>
          Скасувати
        </button>
      </div>
    </BottomSheet>
  )
}
